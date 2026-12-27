from datetime import timedelta
import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.clock import now_utc
from app.core.config import get_settings
from app.db.models import Conversation, Message, Shipment
from app.domain.state_machine import TERMINAL_STATES
from app.services.action_service import add_timeline_event

logger = logging.getLogger(__name__)


def anonymize_expired_pii(db: Session, *, retention_days: int | None = None) -> int:
    """
    Scrub encrypted PII columns for terminal conversations older than PII_RETENTION_DAYS
    while preserving non-PII timeline audit events, actions, and aggregate metrics.
    """
    days = retention_days if retention_days is not None else get_settings().pii_retention_days
    if days <= 0:
        return 0

    cutoff = now_utc() - timedelta(days=days)
    expired_convs = db.execute(
        select(Conversation).where(
            Conversation.state.in_(list(TERMINAL_STATES)),
            Conversation.updated_at <= cutoff,
        )
    ).scalars().all()

    anonymized = 0
    for conv in expired_convs:
        shipment = db.execute(select(Shipment).where(Shipment.id == conv.shipment_id)).scalar_one_or_none()
        if shipment is None:
            continue
        has_pii = any([
            shipment.customer_name_encrypted is not None,
            shipment.phone_encrypted is not None,
            shipment.address_encrypted is not None,
            shipment.raw_tms_snapshot_encrypted is not None,
        ])
        if not has_pii:
            continue

        shipment.customer_name_encrypted = None
        shipment.phone_encrypted = None
        shipment.address_encrypted = None
        shipment.raw_tms_snapshot_encrypted = None

        msgs = db.execute(select(Message).where(Message.conversation_id == conv.id)).scalars().all()
        for m in msgs:
            m.body_encrypted = "[REDACTED_RETENTION]"

        add_timeline_event(
            db,
            shipment_id=shipment.id,
            conversation_id=conv.id,
            event_type="PII_RETENTION_ANONYMIZED",
            summary_masked=f"Scrubbed encrypted PII after {days}-day retention window",
            actor_type="system",
        )
        anonymized += 1

    if anonymized > 0:
        db.commit()
    return anonymized
