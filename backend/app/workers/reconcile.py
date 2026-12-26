import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.clock import now_utc
from app.core.security import decrypt_text, mask_awb
from app.db.models import Action, Conversation, Shipment
from app.domain.enums import ActionStatus, ActionType
from app.integrations.tms.client import TMSClient, TMSError
from app.services.action_service import add_timeline_event

logger = logging.getLogger(__name__)


async def reconcile_unknown_actions(db: Session, *, tms_client: TMSClient | None = None) -> dict[str, int]:
    """
    Query GET /v1/shipments/{awb} for actions in UNKNOWN state after an ambiguous timeout.
    Marks RECONCILED if TMS reflects the write; otherwise transitions to FAILED for safe outbox retry
    using the exact same Idempotency-Key.
    """
    client = tms_client or TMSClient()
    unknowns = db.execute(
        select(Action)
        .where(Action.status == ActionStatus.UNKNOWN.value)
        .order_by(Action.updated_at.asc())
        .limit(20)
    ).scalars().all()

    reconciled = 0
    moved_to_retry = 0

    for action in unknowns:
        conv = db.execute(select(Conversation).where(Conversation.id == action.conversation_id)).scalar_one()
        shipment = db.execute(select(Shipment).where(Shipment.id == action.shipment_id)).scalar_one()
        if not conv.tms_credential_ciphertext:
            continue

        api_key = decrypt_text(conv.tms_credential_ciphertext)
        try:
            remote = await client.get_shipment(api_key, shipment.awb, db=db)
        except TMSError:
            continue

        confirmed = False
        if action.action_type == ActionType.OPT_OUT.value and remote.opted_out:
            confirmed = True
        elif action.action_type == ActionType.REATTEMPT.value and remote.next_attempt is not None:
            confirmed = True
        elif action.action_type == ActionType.PREPAID.value and "PREPAID" in (remote.payment_mode or "").upper():
            confirmed = True
        elif action.action_type == ActionType.RTO.value and "RTO" in (remote.status or "").upper():
            confirmed = True

        if confirmed:
            action.status = ActionStatus.RECONCILED.value
            action.completed_at = now_utc()
            add_timeline_event(
                db,
                shipment_id=shipment.id,
                conversation_id=conv.id,
                event_type="SHIPMENT_RECONCILED",
                summary_masked=f"Reconciled {action.action_type} for {mask_awb(shipment.awb)} via TMS read",
                metadata_redacted={"action_type": action.action_type},
            )
            reconciled += 1
        else:
            action.status = ActionStatus.FAILED.value
            moved_to_retry += 1
        db.commit()

    return {"reconciled": reconciled, "moved_to_retry": moved_to_retry}
