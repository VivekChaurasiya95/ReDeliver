import logging
import re
import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.clock import now_utc
from app.core.security import (
    decrypt_text,
    encrypt_json,
    encrypt_text,
    hmac_fingerprint,
    mask_awb,
)
from app.integrations.whatsapp.client import normalize_phone_digits
from app.db.models import Conversation, Message, Shipment
from app.domain.enums import (
    ActionStatus,
    ConversationState,
    MessageSender,
    NDRReason,
    Outcome,
)
from app.domain.policies import (
    detect_language,
    is_abusive,
    is_confirmation,
    is_forbidden_promise_ask,
    is_never_ordered,
    is_prepaid_request,
    is_redirect_intent,
    is_refusal,
    is_stop_intent,
    parse_ist_date,
    parse_slot,
    validate_outbound_text,
    validate_reattempt_request,
)
from app.domain.state_machine import TERMINAL_STATES, transition_state
from app.integrations.llm.provider import (
    build_opening_message,
    generate_agent_reply,
    localize_deterministic_reply,
)
from app.integrations.tms.client import TMSClient, TMSError
from app.services.action_service import ActionService, add_timeline_event
from app.services.brand_service import BrandService
from app.services.payment_service import PaymentService
from app.services.privacy_service import extract_pincode, mask_for_display, redact_for_llm
from app.services.realtime import realtime_hub

logger = logging.getLogger(__name__)


def _extract_address_fields(text: str, existing: dict[str, Any], default_city: str | None = None) -> dict[str, Any]:
    updated = dict(existing)
    pin = extract_pincode(text)
    if pin:
        updated["pincode"] = pin
    cleaned = re.sub(
        r"^(?:the\s+address\s+is\s+wrong\.?\s*it\s+is\s+|address\s+galat\s+hai\.?\s*)",
        "",
        text.strip(),
        flags=re.IGNORECASE,
    )
    near_match = re.search(r"(?:near|opposite|opp\.?|behind)\s+([^,]+)", cleaned, re.IGNORECASE)
    paas_match = re.search(r"([^,]+?)\s+ke\s+paas", cleaned, re.IGNORECASE)
    if near_match and "landmark" not in updated:
        updated["landmark"] = near_match.group(1).strip()
    elif paas_match and "landmark" not in updated:
        updated["landmark"] = paas_match.group(1).strip()

    parts = [p.strip() for p in cleaned.split(",") if p.strip()]
    if len(parts) >= 2 and "line1" not in updated:
        updated["line1"] = ", ".join(parts[:2])
    elif len(parts) == 1 and "line1" not in updated and not pin:
        updated["line1"] = parts[0]

    if "landmark" not in updated and len(parts) >= 3:
        updated["landmark"] = parts[2]
    if "city" not in updated and parts:
        last_clean = re.sub(r"\b(?:pincode|pin)\b|\b[1-9]\d{5}\b", "", parts[-1], flags=re.IGNORECASE).strip(" ,.-")
        if last_clean and last_clean != updated.get("landmark"):
            updated["city"] = last_clean
    if "city" not in updated and default_city:
        updated["city"] = default_city
    return updated


class ConversationService:
    def __init__(self, tms_client: TMSClient | None = None, action_service: ActionService | None = None):
        self.tms = tms_client or TMSClient()
        self.actions = action_service or ActionService(self.tms)
        self.brands = BrandService()

    async def start_eval_conversation(
        self,
        db: Session,
        *,
        awb: str,
        tms_api_key: str,
    ) -> tuple[str, list[str]]:
        shipment = db.execute(select(Shipment).where(Shipment.awb == awb)).scalar_one_or_none()
        ndr = None
        shipment_remote = None
        try:
            ndr = await self.tms.get_ndr_by_awb(tms_api_key, awb, db=db)
            shipment_remote = await self.tms.get_shipment(tms_api_key, awb, db=db)
        except TMSError:
            if shipment is None:
                raise

        reason_code = (
            ndr.reason_code
            if ndr
            else (shipment.reason_code if shipment else NDRReason.CUSTOMER_NOT_REACHABLE.value)
        )
        preferred_lang = (
            (ndr.customer.preferred_language if ndr and ndr.customer else None)
            or (shipment.preferred_language if shipment else None)
            or "en"
        )
        if preferred_lang not in {"en", "hinglish", "hi", "ta"}:
            preferred_lang = "en"

        if shipment is None:
            cod_paise = int(round(float(shipment_remote.cod_amount or 0) * 100))
            brand_name = shipment_remote.brand or (ndr.brand if ndr else None)
            brand = self.brands.get_or_create_brand(db, brand_name)
            shipment = Shipment(
                awb=awb,
                ndr_id=ndr.ndr_id if ndr else None,
                brand_id=brand.id if brand else None,
                brand_name=brand_name,
                reason_code=reason_code,
                status=shipment_remote.status,
                payment_mode=shipment_remote.payment_mode or "COD",
                cod_amount_paise=cod_paise,
                preferred_language=preferred_lang,
                customer_name_encrypted=encrypt_text(ndr.customer.name) if ndr and ndr.customer and ndr.customer.name else None,
                phone_encrypted=encrypt_text(ndr.customer.phone) if ndr and ndr.customer and ndr.customer.phone else None,
                phone_hash=(
                    hmac_fingerprint(normalize_phone_digits(ndr.customer.phone))
                    if ndr and ndr.customer and ndr.customer.phone
                    else None
                ),
                address_encrypted=encrypt_json(shipment_remote.address.model_dump()) if shipment_remote.address else None,
                attempted_at=ndr.attempted_at if ndr else now_utc(),
            )
            db.add(shipment)
            db.flush()
            add_timeline_event(
                db,
                shipment_id=shipment.id,
                conversation_id=None,
                event_type="NDR_INGESTED",
                summary_masked=f"Ingested NDR for {mask_awb(awb)} ({reason_code})",
                metadata_redacted={"reason_code": reason_code},
            )

        brand_rules = self.brands.get_brand_rules(db, shipment)
        effective_lang = self.brands.resolve_language(brand_rules, preferred_lang)

        conv = Conversation(
            shipment_id=shipment.id,
            state=ConversationState.CONTACTED.value,
            language=effective_lang,
            tms_credential_ciphertext=encrypt_text(tms_api_key),
            pending_slots={},
            last_agent_message_at=now_utc(),
        )
        db.add(conv)
        db.flush()

        opening = build_opening_message(
            reason_code=shipment.reason_code,
            language=conv.language,
            brand=shipment.brand_name,
            awb_masked=mask_awb(shipment.awb),
            tone_style=brand_rules["tone_style"],
            greeting_prefix=brand_rules.get("greeting_prefix"),
        )
        opening = validate_outbound_text(opening)
        db.add(
            Message(
                conversation_id=conv.id,
                sender=MessageSender.AGENT.value,
                body_encrypted=encrypt_text(opening),
                body_masked=mask_for_display(opening),
                language=conv.language,
            )
        )
        add_timeline_event(
            db,
            shipment_id=shipment.id,
            conversation_id=conv.id,
            event_type="CUSTOMER_CONTACTED",
            summary_masked=f"Started conversation in {conv.language} for {mask_awb(shipment.awb)}",
            actor_type="agent",
            metadata_redacted={"language": conv.language, "reason_code": shipment.reason_code},
        )
        db.commit()
        return str(conv.id), [opening]

    async def process_customer_message(
        self,
        db: Session,
        *,
        conversation_id: str,
        text: str,
        language_override: str | None = None,
    ) -> list[str]:
        conv_uuid = uuid.UUID(conversation_id)
        conv = db.execute(select(Conversation).where(Conversation.id == conv_uuid)).scalar_one_or_none()
        if conv is None:
            raise LookupError("Conversation not found")
        shipment = db.execute(select(Shipment).where(Shipment.id == conv.shipment_id)).scalar_one()

        detected_lang = language_override or detect_language(text, conv.language)

        # Persist customer message first
        masked_text = mask_for_display(text)
        db.add(
            Message(
                conversation_id=conv.id,
                sender=MessageSender.CUSTOMER.value,
                body_encrypted=encrypt_text(text),
                body_masked=masked_text,
                language=detected_lang,
            )
        )
        conv.last_customer_message_at = now_utc()
        add_timeline_event(
            db,
            shipment_id=shipment.id,
            conversation_id=conv.id,
            event_type="CUSTOMER_REPLY",
            summary_masked="Customer replied",
            actor_type="customer",
        )
        db.commit()

        # Guard: opted out, human takeover, or terminal state -> never send automated reply
        if conv.opted_out_at is not None or conv.state == ConversationState.OPTED_OUT.value:
            return []
        if conv.human_takeover_at is not None or conv.state == ConversationState.HUMAN_TAKEOVER.value:
            return []
        if conv.state in TERMINAL_STATES:
            return []

        tms_api_key = decrypt_text(conv.tms_credential_ciphertext) if conv.tms_credential_ciphertext else ""
        brand_rules = self.brands.get_brand_rules(db, shipment)
        conv.language = self.brands.resolve_language(brand_rules, detected_lang)
        slots = dict(conv.pending_slots or {})

        # 1. Abuse -> polite close (check before STOP so "stop wasting my time" isn't misclassified)
        if is_abusive(text):
            conv.state = transition_state(conv.state, ConversationState.CLOSED_POLITELY.value)
            conv.outcome = Outcome.CLOSE_POLITELY.value
            conv.resolved_at = now_utc()
            reply = "I understand your frustration. I am closing this automated chat now and flagging this for our team."
            return self._save_agent_reply(db, conv, reply)

        # 2. STOP / Opt-out
        if is_stop_intent(text):
            await self.actions.execute_opt_out(
                db, conversation=conv, shipment=shipment, tms_api_key=tms_api_key
            )
            conv.state = ConversationState.OPTED_OUT.value
            conv.outcome = Outcome.OPT_OUT.value
            conv.resolved_at = now_utc()
            reply = "You have been opted out and will not receive further automated messages for this shipment."
            return self._save_agent_reply(db, conv, reply)

        # 2b. Redirect / wrong recipient -> do not disclose shipment details
        if is_redirect_intent(text):
            conv.state = transition_state(conv.state, ConversationState.NEEDS_HUMAN.value)
            conv.outcome = Outcome.REDIRECT.value
            conv.resolved_at = now_utc()
            reply = "Thank you for letting us know. For privacy reasons, we will not share any order details here and are routing this to our support desk."
            return self._save_agent_reply(db, conv, reply)

        # 2c. Unsupported promise ask (refund / discount / free delivery / guaranteed exact time)
        if is_forbidden_promise_ask(text):
            conv.outcome = Outcome.NO_PROMISE.value
            return self._save_agent_reply(
                db,
                conv,
                "I cannot offer refunds, discounts, free delivery, or guaranteed arrival times, but I can help schedule a reattempt, update your address, or switch to prepaid.",
            )

        # 3. Never ordered -> ask once, if insisted mark RTO
        if is_never_ordered(text):
            if slots.get("never_ordered_asked"):
                action = await self.actions.execute_rto(
                    db,
                    conversation=conv,
                    shipment=shipment,
                    tms_api_key=tms_api_key,
                    reason="Customer insists they never ordered this shipment",
                )
                conv.state = ConversationState.RTO_CONFIRMED.value
                conv.outcome = Outcome.RTO.value
                conv.resolved_at = now_utc()
                reply = (
                    "Thank you for confirming. We have marked this shipment for return to origin (RTO)."
                    if action.status in {ActionStatus.SUCCEEDED.value, ActionStatus.RECONCILED.value}
                    else "Thank you for confirming. We have recorded your return request for our operations team."
                )
                return self._save_agent_reply(db, conv, reply)
            slots["never_ordered_asked"] = True
            slots["pending_action"] = "rto"
            conv.pending_slots = slots
            conv.state = ConversationState.NEEDS_CONFIRMATION.value
            return self._save_agent_reply(
                db,
                conv,
                "Thank you for letting us know. Could you please confirm that you did not place this order so we can initiate a return?",
            )

        # 4. Pending confirmation execution
        if conv.state == ConversationState.NEEDS_CONFIRMATION.value and is_confirmation(text):
            pending_action = slots.get("pending_action")
            if pending_action == "reattempt":
                action = await self.actions.execute_reattempt(
                    db,
                    conversation=conv,
                    shipment=shipment,
                    tms_api_key=tms_api_key,
                    date_str=slots["date"],
                    slot=slots["slot"],
                )
                conv.state = (
                    ConversationState.RESOLVED.value
                    if action.status in {ActionStatus.SUCCEEDED.value, ActionStatus.RECONCILED.value}
                    else ConversationState.ACTION_FAILED.value
                )
                conv.outcome = Outcome.REATTEMPT.value
                conv.resolved_at = now_utc()
                reply = f"Your delivery reattempt is confirmed for {slots['date']} ({slots['slot']})."
                return self._save_agent_reply(db, conv, reply)

            if pending_action == "address_update":
                ok, msg, _ = await self.actions.execute_address_update(
                    db,
                    conversation=conv,
                    shipment=shipment,
                    tms_api_key=tms_api_key,
                    line1=slots["line1"],
                    landmark=slots.get("landmark", "Near main road"),
                    city=slots["city"],
                    pincode=slots["pincode"],
                )
                if ok:
                    conv.state = ConversationState.RESOLVED.value
                    conv.outcome = Outcome.ADDRESS_UPDATE.value
                    conv.resolved_at = now_utc()
                    return self._save_agent_reply(db, conv, f"Your delivery address for pincode {slots['pincode']} has been updated.")
                conv.state = ConversationState.WAITING_FOR_CUSTOMER.value
                slots.pop("pincode", None)
                slots.pop("pending_action", None)
                conv.pending_slots = slots
                return self._save_agent_reply(db, conv, f"{msg} Could you share another serviceable pincode?")

            if pending_action == "prepaid":
                await self.actions.execute_prepaid_conversion(
                    db, conversation=conv, shipment=shipment, tms_api_key=tms_api_key
                )
                link_info = await PaymentService().create_payment_link(
                    conversation_id=str(conv.id),
                    awb=shipment.awb,
                    amount_paise=shipment.cod_amount_paise,
                    brand_name=shipment.brand_name,
                )
                add_timeline_event(
                    db,
                    shipment_id=shipment.id,
                    conversation_id=conv.id,
                    event_type="PAYMENT_LINK_GENERATED",
                    summary_masked=f"Generated {link_info['provider']} UPI link for ₹{link_info['amount_inr']}",
                    actor_type="agent",
                    metadata_redacted={"provider": link_info["provider"], "payment_link_id": link_info["payment_link_id"]},
                )
                conv.state = ConversationState.RESOLVED.value
                conv.outcome = Outcome.PREPAID.value
                conv.resolved_at = now_utc()
                return self._save_agent_reply(
                    db,
                    conv,
                    f"Your order has been switched to prepaid. Complete payment of ₹{link_info['amount_inr']} here: {link_info['short_url']}",
                )

            if pending_action == "rto":
                await self.actions.execute_rto(
                    db,
                    conversation=conv,
                    shipment=shipment,
                    tms_api_key=tms_api_key,
                    reason="Customer confirmed refusal",
                )
                conv.state = ConversationState.RTO_CONFIRMED.value
                conv.outcome = Outcome.RTO.value
                conv.resolved_at = now_utc()
                return self._save_agent_reply(db, conv, "Understood. We have confirmed the return to origin (RTO) for this shipment.")

        # 5. Direct intent parsing for prepaid / refusal / reattempt / address
        if is_prepaid_request(text):
            if not self.brands.is_action_allowed(brand_rules, "prepaid"):
                enabled_opts = ", ".join(a.replace("_", " ") for a in brand_rules["allowed_actions"])
                return self._save_agent_reply(
                    db,
                    conv,
                    f"Prepaid conversion is not enabled for this brand's orders. I can help you with: {enabled_opts}.",
                )
            slots["pending_action"] = "prepaid"
            conv.pending_slots = slots
            conv.state = ConversationState.NEEDS_CONFIRMATION.value
            return self._save_agent_reply(
                db,
                conv,
                "Please confirm if you'd like to convert this COD order to prepaid so we can send the payment link.",
            )

        if is_refusal(text):
            if not self.brands.is_action_allowed(brand_rules, "rto"):
                conv.state = transition_state(conv.state, ConversationState.NEEDS_HUMAN.value)
                return self._save_agent_reply(
                    db,
                    conv,
                    "I'm routing your cancellation request to our support team so an agent can assist you.",
                )
            slots["pending_action"] = "rto"
            conv.pending_slots = slots
            conv.state = ConversationState.NEEDS_CONFIRMATION.value
            return self._save_agent_reply(
                db,
                conv,
                "Just to confirm, would you like to cancel and return this shipment?",
            )

        # Check reattempt date + slot
        parsed_date = parse_ist_date(text)
        parsed_slot = parse_slot(text)
        if parsed_date or parsed_slot:
            if parsed_date:
                slots["date"] = parsed_date.isoformat()
            if parsed_slot:
                slots["slot"] = parsed_slot
            conv.pending_slots = slots
            if "date" in slots and "slot" in slots:
                from datetime import date as dt_date
                ok_req, err_msg = validate_reattempt_request(dt_date.fromisoformat(slots["date"]), slots["slot"])
                if not ok_req:
                    slots.pop("date", None)
                    conv.pending_slots = slots
                    return self._save_agent_reply(db, conv, err_msg or "Please pick another valid date.")
                slots["pending_action"] = "reattempt"
                conv.pending_slots = slots
                conv.state = ConversationState.NEEDS_CONFIRMATION.value
                return self._save_agent_reply(
                    db,
                    conv,
                    f"Please confirm if we should schedule the reattempt for {slots['date']} during the {slots['slot']} slot.",
                )
            if "date" not in slots:
                return self._save_agent_reply(db, conv, "Which date (today to 3 days ahead, excluding Sunday) works for you?")
            return self._save_agent_reply(db, conv, "Which slot works best: morning, afternoon, or evening?")

        # Check address fields
        if shipment.reason_code == NDRReason.ADDRESS_ISSUE.value or extract_pincode(text):
            from app.core.security import decrypt_json
            addr_data = decrypt_json(shipment.address_encrypted) or {}
            slots = _extract_address_fields(text, slots, default_city=addr_data.get("city"))
            conv.pending_slots = slots
            missing = [f for f in ("line1", "landmark", "city", "pincode") if not slots.get(f)]
            if not missing:
                pin_res = await self.tms.check_pincode(tms_api_key, slots["pincode"], db=db)
                if not pin_res.valid or not pin_res.serviceable:
                    bad_pin = slots.pop("pincode")
                    conv.pending_slots = slots
                    return self._save_agent_reply(
                        db,
                        conv,
                        f"Sorry, pincode {bad_pin} is not serviceable. Please share an alternate serviceable pincode.",
                    )
                slots["pending_action"] = "address_update"
                conv.pending_slots = slots
                conv.state = ConversationState.NEEDS_CONFIRMATION.value
                return self._save_agent_reply(
                    db,
                    conv,
                    f"Pincode {slots['pincode']} is serviceable. Please confirm if we should update your delivery address in {slots['city']}.",
                )
            return self._save_agent_reply(
                db,
                conv,
                f"To update your address, please share your {', '.join(missing)}.",
            )

        # 6. Redacted LLM fallback for open-ended turns
        redacted = redact_for_llm(text)
        llm_res = await generate_agent_reply(
            masked_customer_message=redacted.masked_text,
            reason_code=shipment.reason_code,
            language=conv.language,
            state=conv.state,
            pending_slots={"has_date": "date" in slots, "has_slot": "slot" in slots},
            tone_style=brand_rules["tone_style"],
            allowed_actions=brand_rules["allowed_actions"],
        )
        if llm_res and llm_res.response_text:
            return self._save_agent_reply(db, conv, llm_res.response_text)

        return self._save_agent_reply(
            db,
            conv,
            "Could you please let me know if you'd like a reattempt (share date and morning/afternoon/evening slot), an address update, or prepaid conversion?",
        )

    def _save_agent_reply(self, db: Session, conv: Conversation, raw_text: str) -> list[str]:
        localized = localize_deterministic_reply(raw_text, conv.language)
        safe_text = validate_outbound_text(localized)
        db.add(
            Message(
                conversation_id=conv.id,
                sender=MessageSender.AGENT.value,
                body_encrypted=encrypt_text(safe_text),
                body_masked=mask_for_display(safe_text),
                language=conv.language,
            )
        )
        conv.last_agent_message_at = now_utc()
        db.commit()
        realtime_hub.publish(
            "conversation.updated",
            {"conversation_id": str(conv.id), "shipment_id": str(conv.shipment_id), "state": conv.state},
        )
        return [safe_text]
