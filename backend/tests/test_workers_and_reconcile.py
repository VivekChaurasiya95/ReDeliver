from datetime import timedelta

import httpx
import pytest
from sqlalchemy.orm import Session

from app.core.clock import now_utc
from app.core.security import encrypt_json, encrypt_text
from app.db.models import Action, Conversation, Shipment
from app.domain.enums import ActionStatus, ActionType, ConversationState, Outcome
from app.integrations.tms.client import TMSClient
from app.integrations.tms.limiter import PerKeyRateLimiter
from app.workers.outbox import process_outbox
from app.workers.reconcile import reconcile_unknown_actions
from app.workers.reminders import process_reminders_and_no_reply


def test_one_reminder_limit_and_no_reply_handoff(db_session: Session):
    ship = Shipment(awb="DLVREM1", reason_code="CUSTOMER_NOT_REACHABLE")
    db_session.add(ship)
    db_session.flush()

    conv = Conversation(
        shipment_id=ship.id,
        state=ConversationState.CONTACTED.value,
        language="en",
        reminder_count=0,
        last_agent_message_at=now_utc() - timedelta(minutes=45),
    )
    db_session.add(conv)
    db_session.commit()

    # First pass sends 1 reminder
    res1 = process_reminders_and_no_reply(db_session)
    assert res1["reminders_sent"] == 1
    assert res1["marked_no_reply"] == 0
    db_session.refresh(conv)
    assert conv.reminder_count == 1

    # Simulate window expiring again -> marks no_reply, never sends a 2nd reminder
    conv.last_agent_message_at = now_utc() - timedelta(minutes=45)
    db_session.commit()
    res2 = process_reminders_and_no_reply(db_session)
    assert res2["reminders_sent"] == 0
    assert res2["marked_no_reply"] == 1
    db_session.refresh(conv)
    assert conv.state == ConversationState.NO_REPLY.value
    assert conv.outcome == Outcome.NO_REPLY.value
    assert conv.reminder_count == 1


@pytest.mark.asyncio
async def test_reconcile_unknown_and_outbox_retry(db_session: Session):
    ship = Shipment(awb="DLVREC1", reason_code="FUTURE_DELIVERY_REQUESTED")
    db_session.add(ship)
    db_session.flush()

    conv = Conversation(
        shipment_id=ship.id,
        state=ConversationState.ACTION_PENDING.value,
        language="en",
        tms_credential_ciphertext=encrypt_text("k_worker"),
    )
    db_session.add(conv)
    db_session.flush()

    # Action 1: UNKNOWN -> reconciled via GET /v1/shipments/{awb}
    act_unknown = Action(
        conversation_id=conv.id,
        shipment_id=ship.id,
        action_type=ActionType.OPT_OUT.value,
        status=ActionStatus.UNKNOWN.value,
        idempotency_key="ndr-rescue:c1:opt_out:1",
        request_payload_encrypted=encrypt_json({}),
        attempt_count=1,
    )
    # Action 2: FAILED -> retried via outbox with exact same idempotency key
    act_failed = Action(
        conversation_id=conv.id,
        shipment_id=ship.id,
        action_type=ActionType.PREPAID.value,
        status=ActionStatus.FAILED.value,
        idempotency_key="ndr-rescue:c1:prepaid:1",
        request_payload_encrypted=encrypt_json({}),
        attempt_count=1,
    )
    db_session.add_all([act_unknown, act_failed])
    db_session.commit()

    seen_keys: list[str | None] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen_keys.append(request.headers.get("Idempotency-Key"))
        if request.url.path == "/v1/shipments/DLVREC1":
            return httpx.Response(200, json={
                "awb": "DLVREC1", "status": "NDR", "opted_out": True, "timeline": [],
            })
        if request.url.path == "/v1/shipments/DLVREC1/payment-mode":
            return httpx.Response(200, json={"ok": True})
        return httpx.Response(404)

    mock_tms = TMSClient(
        base_url="https://sandbox.example",
        limiter=PerKeyRateLimiter(max_rpm=30),
        transport=httpx.MockTransport(handler),
    )

    rec_res = await reconcile_unknown_actions(db_session, tms_client=mock_tms)
    assert rec_res["reconciled"] == 1
    db_session.refresh(act_unknown)
    assert act_unknown.status == ActionStatus.RECONCILED.value

    retried = await process_outbox(db_session, tms_client=mock_tms)
    assert retried == 1
    db_session.refresh(act_failed)
    assert act_failed.status == ActionStatus.SUCCEEDED.value
    assert "ndr-rescue:c1:prepaid:1" in seen_keys
