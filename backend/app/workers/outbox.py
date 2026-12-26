import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.clock import now_utc
from app.core.security import decrypt_json, decrypt_text, mask_awb
from app.db.models import Action, Conversation, Shipment
from app.domain.enums import ActionStatus, ActionType
from app.integrations.tms.client import TMSClient, TMSError
from app.services.action_service import add_timeline_event

logger = logging.getLogger(__name__)
MAX_OUTBOX_ATTEMPTS = 5


async def retry_single_action(
    db: Session,
    action: Action,
    *,
    tms_client: TMSClient | None = None,
) -> Action:
    client = tms_client or TMSClient()
    conv = db.execute(select(Conversation).where(Conversation.id == action.conversation_id)).scalar_one()
    shipment = db.execute(select(Shipment).where(Shipment.id == action.shipment_id)).scalar_one()

    if not conv.tms_credential_ciphertext:
        action.last_error_code = "MISSING_CREDENTIAL"
        db.commit()
        return action

    api_key = decrypt_text(conv.tms_credential_ciphertext)
    payload = decrypt_json(action.request_payload_encrypted) or {}
    action.attempt_count += 1
    action.status = ActionStatus.PENDING.value
    db.commit()

    try:
        if action.action_type == ActionType.REATTEMPT.value:
            await client.schedule_reattempt(
                api_key,
                shipment.awb,
                date_str=payload["date"],
                slot=payload["slot"],
                note=payload.get("note", "Customer confirmed via NDR rescue"),
                idempotency_key=action.idempotency_key,
                db=db,
            )
        elif action.action_type == ActionType.ADDRESS_UPDATE.value:
            await client.update_address(
                api_key,
                shipment.awb,
                line1=payload["line1"],
                landmark=payload.get("landmark", ""),
                city=payload["city"],
                pincode=payload["pincode"],
                idempotency_key=action.idempotency_key,
                db=db,
            )
        elif action.action_type == ActionType.PREPAID.value:
            await client.convert_to_prepaid(
                api_key,
                shipment.awb,
                idempotency_key=action.idempotency_key,
                db=db,
            )
        elif action.action_type == ActionType.RTO.value:
            await client.mark_rto(
                api_key,
                shipment.awb,
                reason=payload.get("reason", "Customer confirmed refusal"),
                idempotency_key=action.idempotency_key,
                db=db,
            )
        elif action.action_type == ActionType.OPT_OUT.value:
            await client.opt_out(
                api_key,
                shipment.awb,
                idempotency_key=action.idempotency_key,
                db=db,
            )

        action.status = ActionStatus.SUCCEEDED.value
        action.response_redacted = {"status": "ok"}
        action.last_error_code = None
        action.completed_at = now_utc()
        add_timeline_event(
            db,
            shipment_id=shipment.id,
            conversation_id=conv.id,
            event_type="TMS_ACTION_SUCCEEDED",
            summary_masked=f"Outbox retry succeeded for {action.action_type} ({mask_awb(shipment.awb)})",
            metadata_redacted={"action_type": action.action_type, "attempt": action.attempt_count},
        )
        db.commit()
    except TMSError as exc:
        action.last_error_code = str(exc.status_code or "TIMEOUT")
        action.status = ActionStatus.UNKNOWN.value if exc.ambiguous else ActionStatus.FAILED.value
        db.commit()
    return action


async def process_outbox(db: Session, *, tms_client: TMSClient | None = None) -> int:
    failed_actions = db.execute(
        select(Action)
        .where(
            Action.status == ActionStatus.FAILED.value,
            Action.attempt_count < MAX_OUTBOX_ATTEMPTS,
        )
        .order_by(Action.updated_at.asc())
        .limit(20)
    ).scalars().all()

    retried = 0
    for action in failed_actions:
        await retry_single_action(db, action, tms_client=tms_client)
        retried += 1
    return retried
