import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.clock import now_utc
from app.core.config import get_settings
from app.core.security import decrypt_text, encrypt_json, encrypt_text, hmac_fingerprint, mask_awb
from app.db.models import Conversation, Message, PollerCursor, Shipment
from app.domain.enums import ConversationState, MessageSender
from app.domain.policies import validate_outbound_text
from app.integrations.llm.provider import build_opening_message
from app.integrations.tms.client import TMSClient
from app.integrations.tms.schemas import NDREvent
from app.integrations.whatsapp.client import WhatsAppClient, normalize_phone_digits
from app.services.action_service import add_timeline_event
from app.services.brand_service import BrandService
from app.services.privacy_service import mask_for_display
from app.services.realtime import realtime_hub

logger = logging.getLogger(__name__)


class IngestionService:
    def __init__(self, tms_client: TMSClient | None = None):
        self.tms = tms_client or TMSClient()
        self.brands = BrandService()

    def upsert_ndr_event(self, db: Session, event: NDREvent) -> Shipment:
        existing = db.execute(select(Shipment).where(Shipment.awb == event.awb)).scalar_one_or_none()
        if existing is not None:
            existing.reason_code = event.reason_code
            existing.status = event.status or existing.status
            if event.attempted_at:
                existing.attempted_at = event.attempted_at
            db.commit()
            return existing

        cod_paise = int(round(float(event.cod_amount or 0) * 100))
        brand = self.brands.get_or_create_brand(db, event.brand)
        preferred_lang = (event.customer.preferred_language if event.customer else None) or "en"
        if preferred_lang not in {"en", "hinglish", "hi", "ta"}:
            preferred_lang = "en"
        shipment = Shipment(
            awb=event.awb,
            ndr_id=event.ndr_id,
            brand_id=brand.id if brand else None,
            brand_name=event.brand,
            reason_code=event.reason_code,
            status=event.status or "NDR",
            payment_mode=event.payment_mode or "COD",
            cod_amount_paise=cod_paise,
            preferred_language=preferred_lang,
            customer_name_encrypted=encrypt_text(event.customer.name) if event.customer and event.customer.name else None,
            phone_encrypted=encrypt_text(event.customer.phone) if event.customer and event.customer.phone else None,
            phone_hash=(
                hmac_fingerprint(normalize_phone_digits(event.customer.phone))
                if event.customer and event.customer.phone
                else None
            ),
            address_encrypted=encrypt_json(event.address.model_dump()) if event.address else None,
            attempted_at=event.attempted_at or now_utc(),
        )
        db.add(shipment)
        db.flush()
        add_timeline_event(
            db,
            shipment_id=shipment.id,
            conversation_id=None,
            event_type="NDR_INGESTED",
            summary_masked=f"Ingested NDR {mask_awb(event.awb)} ({event.reason_code})",
            metadata_redacted={"reason_code": event.reason_code},
        )
        db.commit()
        return shipment

    async def initiate_outreach_if_needed(
        self,
        db: Session,
        shipment: Shipment,
        *,
        tms_api_key: str | None = None,
        send_whatsapp: bool = True,
    ) -> Conversation:
        """Create initial conversation for an uncontacted shipment and dispatch WhatsApp if configured."""
        existing_conv = db.execute(
            select(Conversation)
            .where(Conversation.shipment_id == shipment.id)
            .order_by(Conversation.created_at.desc())
            .limit(1)
        ).scalar_one_or_none()
        if existing_conv is not None:
            return existing_conv

        settings = get_settings()
        brand_rules = self.brands.get_brand_rules(db, shipment)
        requested_lang = shipment.preferred_language if shipment.preferred_language in {"en", "hinglish", "hi", "ta"} else "en"
        lang = self.brands.resolve_language(brand_rules, requested_lang)
        high_value = (
            shipment.payment_mode == "COD"
            and shipment.cod_amount_paise >= settings.high_value_cod_threshold_inr * 100
        )
        initial_state = ConversationState.CONTACTED.value
        conv = Conversation(
            shipment_id=shipment.id,
            state=initial_state,
            language=lang,
            tms_credential_ciphertext=encrypt_text(tms_api_key) if tms_api_key else None,
            pending_slots={"high_value": True} if high_value else {},
            last_agent_message_at=now_utc(),
        )
        db.add(conv)
        db.flush()

        if high_value:
            add_timeline_event(
                db,
                shipment_id=shipment.id,
                conversation_id=conv.id,
                event_type="HIGH_VALUE_COD_FLAGGED",
                summary_masked=f"High-value COD (₹{round(shipment.cod_amount_paise / 100, 2)}) prioritized for SLA",
                actor_type="system",
                metadata_redacted={"cod_inr": round(shipment.cod_amount_paise / 100, 2)},
            )

        opening = validate_outbound_text(
            build_opening_message(
                reason_code=shipment.reason_code,
                language=lang,
                brand=shipment.brand_name,
                awb_masked=mask_awb(shipment.awb),
                tone_style=brand_rules["tone_style"],
                greeting_prefix=brand_rules.get("greeting_prefix"),
            )
        )
        db.add(
            Message(
                conversation_id=conv.id,
                sender=MessageSender.AGENT.value,
                body_encrypted=encrypt_text(opening),
                body_masked=mask_for_display(opening),
                language=lang,
            )
        )
        add_timeline_event(
            db,
            shipment_id=shipment.id,
            conversation_id=conv.id,
            event_type="CUSTOMER_CONTACTED",
            summary_masked=f"Started conversation in {lang} for {mask_awb(shipment.awb)}",
            actor_type="agent",
            metadata_redacted={"language": lang, "reason_code": shipment.reason_code},
        )
        db.commit()

        wa = WhatsAppClient()
        if send_whatsapp and wa.is_configured() and shipment.phone_encrypted:
            phone = decrypt_text(shipment.phone_encrypted)
            template_name = get_settings().whatsapp_ndr_template_name
            try:
                if template_name:
                    try:
                        await wa.send_template_message(
                            phone,
                            template_name,
                            language_code=lang,
                            body_params=[shipment.brand_name or "Dellivery", mask_awb(shipment.awb)],
                        )
                    except Exception:
                        # Fallback to free-form text if template isn't approved in this language/sandbox
                        await wa.send_text_message(phone, opening)
                else:
                    await wa.send_text_message(phone, opening)
                add_timeline_event(
                    db,
                    shipment_id=shipment.id,
                    conversation_id=conv.id,
                    event_type="WHATSAPP_OUTREACH_SENT",
                    summary_masked="Dispatched opening WhatsApp message",
                    actor_type="system",
                )
            except Exception as exc:
                logger.warning("WhatsApp outreach failed for %s: %s", mask_awb(shipment.awb), type(exc).__name__)
                add_timeline_event(
                    db,
                    shipment_id=shipment.id,
                    conversation_id=conv.id,
                    event_type="WHATSAPP_OUTREACH_FAILED",
                    summary_masked=f"WhatsApp dispatch error ({type(exc).__name__})",
                    actor_type="system",
                )
            db.commit()

        realtime_hub.publish(
            "shipment.ingested",
            {"shipment_id": str(shipment.id), "conversation_id": str(conv.id), "high_value": high_value},
        )
        return conv

    async def poll_open_ndrs(self, db: Session, api_key: str, per_page: int = 50) -> int:
        """Paginate through GET /v1/ndr?status=open until next_page is null."""
        page: int | None = 1
        ingested = 0
        while page is not None:
            resp = await self.tms.get_ndr_page(api_key, status="open", page=page, per_page=per_page, db=db)
            for ev in resp.data:
                shipment = self.upsert_ndr_event(db, ev)
                await self.initiate_outreach_if_needed(db, shipment, tms_api_key=api_key)
                ingested += 1
            page = resp.next_page

        cursor = db.get(PollerCursor, "tms_ndr_open")
        now = now_utc()
        if cursor is None:
            cursor = PollerCursor(feed_name="tms_ndr_open", last_page_or_cursor="done", last_success_at=now)
            db.add(cursor)
        else:
            cursor.last_page_or_cursor = "done"
            cursor.last_success_at = now
        db.commit()
        return ingested
