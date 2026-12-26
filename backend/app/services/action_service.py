import logging
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.clock import now_utc
from app.core.security import encrypt_json, hmac_fingerprint, mask_awb
from app.db.models import Action, Conversation, OptOut, Shipment, TimelineEvent
from app.db.session import acquire_awb_lock
from app.domain.enums import ActionStatus, ActionType
from app.integrations.tms.client import TMSClient, TMSError

logger = logging.getLogger(__name__)


def build_idempotency_key(conversation_id: str, action_type: str, version: int = 1) -> str:
    return f"ndr-rescue:{conversation_id}:{action_type}:{version}"


def add_timeline_event(
    db: Session,
    *,
    shipment_id: Any,
    conversation_id: Any | None,
    event_type: str,
    summary_masked: str,
    actor_type: str = "system",
    metadata_redacted: dict[str, Any] | None = None,
) -> TimelineEvent:
    ev = TimelineEvent(
        shipment_id=shipment_id,
        conversation_id=conversation_id,
        event_type=event_type,
        summary_masked=summary_masked,
        actor_type=actor_type,
        metadata_redacted=metadata_redacted or {},
    )
    db.add(ev)
    return ev


class ActionService:
    def __init__(self, tms_client: TMSClient | None = None):
        self.tms = tms_client or TMSClient()

    def _get_or_create_action(
        self,
        db: Session,
        *,
        conversation: Conversation,
        shipment: Shipment,
        action_type: str,
        payload_for_storage: dict[str, Any],
    ) -> tuple[Action, bool]:
        """
        Persist action intent + stable idempotency key BEFORE external TMS call.
        Returns (action, already_completed).
        """
        acquire_awb_lock(db, shipment.awb)

        if action_type == ActionType.REATTEMPT.value:
            existing_reattempt = db.execute(
                select(Action).where(
                    Action.shipment_id == shipment.id,
                    Action.action_type == ActionType.REATTEMPT.value,
                    Action.status.in_([
                        ActionStatus.PROPOSED.value,
                        ActionStatus.CONFIRMED.value,
                        ActionStatus.PENDING.value,
                        ActionStatus.SUCCEEDED.value,
                        ActionStatus.UNKNOWN.value,
                        ActionStatus.RECONCILED.value,
                    ]),
                )
            ).scalar_one_or_none()
            if existing_reattempt is not None:
                already_done = existing_reattempt.status in {
                    ActionStatus.SUCCEEDED.value,
                    ActionStatus.RECONCILED.value,
                }
                return existing_reattempt, already_done

        idem_key = build_idempotency_key(str(conversation.id), action_type, 1)
        existing = db.execute(
            select(Action).where(Action.idempotency_key == idem_key)
        ).scalar_one_or_none()
        if existing is not None:
            already_done = existing.status in {
                ActionStatus.SUCCEEDED.value,
                ActionStatus.RECONCILED.value,
            }
            return existing, already_done

        action = Action(
            conversation_id=conversation.id,
            shipment_id=shipment.id,
            action_type=action_type,
            status=ActionStatus.PENDING.value,
            idempotency_key=idem_key,
            request_payload_encrypted=encrypt_json(payload_for_storage),
            attempt_count=0,
        )
        db.add(action)
        db.flush()
        return action, False

    async def execute_reattempt(
        self,
        db: Session,
        *,
        conversation: Conversation,
        shipment: Shipment,
        tms_api_key: str,
        date_str: str,
        slot: str,
        note: str = "Customer confirmed via NDR rescue",
    ) -> Action:
        action, already_done = self._get_or_create_action(
            db,
            conversation=conversation,
            shipment=shipment,
            action_type=ActionType.REATTEMPT.value,
            payload_for_storage={"date": date_str, "slot": slot, "note": note},
        )
        if already_done:
            return action

        action.attempt_count += 1
        add_timeline_event(
            db,
            shipment_id=shipment.id,
            conversation_id=conversation.id,
            event_type="TMS_ACTION_REQUESTED",
            summary_masked=f"Requested reattempt for {mask_awb(shipment.awb)} on {date_str} ({slot})",
            metadata_redacted={"action_type": "reattempt", "attempt": action.attempt_count},
        )
        db.commit()

        try:
            resp = await self.tms.schedule_reattempt(
                tms_api_key,
                shipment.awb,
                date_str=date_str,
                slot=slot,
                note=note,
                idempotency_key=action.idempotency_key,
                db=db,
            )
            action.status = ActionStatus.SUCCEEDED.value
            action.response_redacted = {"status": "ok"}
            action.completed_at = now_utc()
            add_timeline_event(
                db,
                shipment_id=shipment.id,
                conversation_id=conversation.id,
                event_type="TMS_ACTION_SUCCEEDED",
                summary_masked=f"Reattempt confirmed in TMS for {date_str} ({slot})",
                metadata_redacted={"action_type": "reattempt"},
            )
            db.commit()
            return action
        except TMSError as exc:
            await self._handle_write_error(db, action, shipment, conversation, tms_api_key, exc)
            return action

    async def execute_address_update(
        self,
        db: Session,
        *,
        conversation: Conversation,
        shipment: Shipment,
        tms_api_key: str,
        line1: str,
        landmark: str,
        city: str,
        pincode: str,
    ) -> tuple[bool, str, Action | None]:
        # Mandatory pincode serviceability check before address write
        pin_res = await self.tms.check_pincode(tms_api_key, pincode, db=db)
        add_timeline_event(
            db,
            shipment_id=shipment.id,
            conversation_id=conversation.id,
            event_type="PINCODE_CHECKED",
            summary_masked=f"Checked pincode {pincode}: valid={pin_res.valid}, serviceable={pin_res.serviceable}",
            metadata_redacted={"pincode": pincode, "serviceable": pin_res.serviceable},
        )
        db.commit()

        if not pin_res.valid or not pin_res.serviceable:
            return False, f"Pincode {pincode} is currently not serviceable for delivery.", None

        action, already_done = self._get_or_create_action(
            db,
            conversation=conversation,
            shipment=shipment,
            action_type=ActionType.ADDRESS_UPDATE.value,
            payload_for_storage={"line1": line1, "landmark": landmark, "city": city, "pincode": pincode},
        )
        if already_done:
            return True, "Address update already confirmed.", action

        action.attempt_count += 1
        db.commit()
        try:
            await self.tms.update_address(
                tms_api_key,
                shipment.awb,
                line1=line1,
                landmark=landmark,
                city=city,
                pincode=pincode,
                idempotency_key=action.idempotency_key,
                db=db,
            )
            action.status = ActionStatus.SUCCEEDED.value
            action.response_redacted = {"status": "ok"}
            action.completed_at = now_utc()
            add_timeline_event(
                db,
                shipment_id=shipment.id,
                conversation_id=conversation.id,
                event_type="TMS_ACTION_SUCCEEDED",
                summary_masked=f"Address updated for {mask_awb(shipment.awb)} (pincode {pincode})",
                metadata_redacted={"action_type": "address_update", "pincode": pincode},
            )
            db.commit()
            return True, "Address updated in TMS.", action
        except TMSError as exc:
            await self._handle_write_error(db, action, shipment, conversation, tms_api_key, exc)
            return action.status == ActionStatus.RECONCILED.value, str(exc), action

    async def execute_prepaid_conversion(
        self,
        db: Session,
        *,
        conversation: Conversation,
        shipment: Shipment,
        tms_api_key: str,
    ) -> Action:
        action, already_done = self._get_or_create_action(
            db,
            conversation=conversation,
            shipment=shipment,
            action_type=ActionType.PREPAID.value,
            payload_for_storage={"mode": "prepaid"},
        )
        if already_done:
            return action

        action.attempt_count += 1
        db.commit()
        try:
            await self.tms.convert_to_prepaid(
                tms_api_key,
                shipment.awb,
                idempotency_key=action.idempotency_key,
                db=db,
            )
            action.status = ActionStatus.SUCCEEDED.value
            action.response_redacted = {"status": "ok"}
            action.completed_at = now_utc()
            add_timeline_event(
                db,
                shipment_id=shipment.id,
                conversation_id=conversation.id,
                event_type="TMS_ACTION_SUCCEEDED",
                summary_masked=f"Prepaid conversion triggered for {mask_awb(shipment.awb)}",
                metadata_redacted={"action_type": "prepaid"},
            )
            db.commit()
            return action
        except TMSError as exc:
            await self._handle_write_error(db, action, shipment, conversation, tms_api_key, exc)
            return action

    async def execute_rto(
        self,
        db: Session,
        *,
        conversation: Conversation,
        shipment: Shipment,
        tms_api_key: str,
        reason: str,
    ) -> Action:
        action, already_done = self._get_or_create_action(
            db,
            conversation=conversation,
            shipment=shipment,
            action_type=ActionType.RTO.value,
            payload_for_storage={"reason": reason},
        )
        if already_done:
            return action

        action.attempt_count += 1
        db.commit()
        try:
            await self.tms.mark_rto(
                tms_api_key,
                shipment.awb,
                reason=reason,
                idempotency_key=action.idempotency_key,
                db=db,
            )
            action.status = ActionStatus.SUCCEEDED.value
            action.response_redacted = {"status": "ok"}
            action.completed_at = now_utc()
            add_timeline_event(
                db,
                shipment_id=shipment.id,
                conversation_id=conversation.id,
                event_type="TMS_ACTION_SUCCEEDED",
                summary_masked=f"RTO confirmed in TMS for {mask_awb(shipment.awb)}",
                metadata_redacted={"action_type": "rto"},
            )
            db.commit()
            return action
        except TMSError as exc:
            await self._handle_write_error(db, action, shipment, conversation, tms_api_key, exc)
            return action

    async def execute_opt_out(
        self,
        db: Session,
        *,
        conversation: Conversation,
        shipment: Shipment,
        tms_api_key: str,
        phone: str | None = None,
    ) -> Action:
        # Persist local suppression immediately BEFORE external TMS call
        now = now_utc()
        conversation.opted_out_at = conversation.opted_out_at or now
        existing_opt = db.execute(
            select(OptOut).where(OptOut.shipment_id == shipment.id, OptOut.scope == "shipment")
        ).scalar_one_or_none()
        if existing_opt is None:
            db.add(
                OptOut(
                    shipment_id=shipment.id,
                    phone_hash=hmac_fingerprint(phone) if phone else None,
                    scope="shipment",
                    source="customer_stop",
                )
            )
        db.commit()

        action, already_done = self._get_or_create_action(
            db,
            conversation=conversation,
            shipment=shipment,
            action_type=ActionType.OPT_OUT.value,
            payload_for_storage={},
        )
        if already_done:
            return action

        action.attempt_count += 1
        db.commit()
        try:
            await self.tms.opt_out(
                tms_api_key,
                shipment.awb,
                idempotency_key=action.idempotency_key,
                db=db,
            )
            action.status = ActionStatus.SUCCEEDED.value
            action.response_redacted = {"status": "ok"}
            action.completed_at = now_utc()
            add_timeline_event(
                db,
                shipment_id=shipment.id,
                conversation_id=conversation.id,
                event_type="OPT_OUT",
                summary_masked=f"Customer opted out for {mask_awb(shipment.awb)}",
                metadata_redacted={"action_type": "opt_out"},
            )
            db.commit()
            return action
        except TMSError as exc:
            await self._handle_write_error(db, action, shipment, conversation, tms_api_key, exc)
            return action

    async def _handle_write_error(
        self,
        db: Session,
        action: Action,
        shipment: Shipment,
        conversation: Conversation,
        tms_api_key: str,
        exc: TMSError,
    ) -> None:
        action.last_error_code = str(exc.status_code or "TIMEOUT")
        if exc.ambiguous:
            action.status = ActionStatus.UNKNOWN.value
            db.commit()
            # Reconcile against TMS shipment read before deciding on retry
            try:
                remote = await self.tms.get_shipment(tms_api_key, shipment.awb, db=db)
                if (action.action_type == ActionType.OPT_OUT.value and remote.opted_out) or (
                    action.action_type == ActionType.REATTEMPT.value and remote.next_attempt is not None
                ):
                    action.status = ActionStatus.RECONCILED.value
                    action.completed_at = now_utc()
                    add_timeline_event(
                        db,
                        shipment_id=shipment.id,
                        conversation_id=conversation.id,
                        event_type="SHIPMENT_RECONCILED",
                        summary_masked=f"Reconciled {action.action_type} via shipment read",
                        metadata_redacted={"action_type": action.action_type},
                    )
                    db.commit()
                    return
            except TMSError:
                pass
        else:
            action.status = ActionStatus.FAILED.value

        add_timeline_event(
            db,
            shipment_id=shipment.id,
            conversation_id=conversation.id,
            event_type="TMS_ACTION_FAILED" if action.status == ActionStatus.FAILED.value else "TMS_ACTION_UNKNOWN",
            summary_masked=f"TMS {action.action_type} ended in {action.status} ({action.last_error_code})",
            metadata_redacted={"action_type": action.action_type, "status": action.status},
        )
        db.commit()
