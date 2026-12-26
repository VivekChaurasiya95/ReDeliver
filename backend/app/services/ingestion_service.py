import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.clock import now_utc
from app.core.security import encrypt_json, encrypt_text, hmac_fingerprint, mask_awb
from app.db.models import PollerCursor, Shipment
from app.integrations.tms.client import TMSClient
from app.integrations.tms.schemas import NDREvent
from app.integrations.whatsapp.client import normalize_phone_digits
from app.services.action_service import add_timeline_event

logger = logging.getLogger(__name__)


class IngestionService:
    def __init__(self, tms_client: TMSClient | None = None):
        self.tms = tms_client or TMSClient()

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
        shipment = Shipment(
            awb=event.awb,
            ndr_id=event.ndr_id,
            brand_name=event.brand,
            reason_code=event.reason_code,
            status=event.status or "NDR",
            payment_mode=event.payment_mode or "COD",
            cod_amount_paise=cod_paise,
            preferred_language=event.customer.preferred_language if event.customer else None,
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

    async def poll_open_ndrs(self, db: Session, api_key: str, per_page: int = 50) -> int:
        """Paginate through GET /v1/ndr?status=open until next_page is null."""
        page: int | None = 1
        ingested = 0
        while page is not None:
            resp = await self.tms.get_ndr_page(api_key, status="open", page=page, per_page=per_page, db=db)
            for ev in resp.data:
                self.upsert_ndr_event(db, ev)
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
