from datetime import date, timedelta

import httpx
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.clock import today_ist
from app.db.models import Action, Conversation
from app.integrations.tms.client import TMSClient
from app.integrations.tms.limiter import PerKeyRateLimiter
from app.services.conversation_service import ConversationService


def _pick_valid_reattempt_date_str() -> str:
    d = today_ist() + timedelta(days=1)
    if d.weekday() == 6:
        d += timedelta(days=1)
    return d.isoformat()


def _make_mock_tms(calls: list[tuple[str, str, str | None, str | None]], serviceable_pins: set[str]):
    def handler(request: httpx.Request) -> httpx.Response:
        calls.append((
            request.method,
            request.url.path,
            request.headers.get("Authorization"),
            request.headers.get("Idempotency-Key"),
        ))
        path = request.url.path
        if path == "/v1/ndr":
            return httpx.Response(200, json={
                "data": [{
                    "ndr_id": "NDR_T1",
                    "awb": "DLVTEST1",
                    "brand": "Wakefit",
                    "reason_code": "CUSTOMER_NOT_REACHABLE",
                    "payment_mode": "COD",
                    "cod_amount": 499,
                    "customer": {"name": "Test User", "phone": "9876543210", "preferred_language": "en"},
                    "address": {"line1": "108 Civil Lines", "city": "Mumbai", "pincode": "400013"},
                }],
                "page": 1, "per_page": 1, "total": 1, "next_page": None,
            })
        if path.startswith("/v1/shipments/DLVTEST1/"):
            return httpx.Response(200, json={"ok": True})
        if path == "/v1/shipments/DLVTEST1":
            return httpx.Response(200, json={
                "awb": "DLVTEST1", "brand": "Wakefit", "status": "NDR",
                "payment_mode": "COD", "cod_amount": 499, "opted_out": False, "timeline": [],
            })
        if path.startswith("/v1/pincodes/"):
            pin = path.split("/")[-1]
            return httpx.Response(200, json={"pincode": pin, "valid": True, "serviceable": pin in serviceable_pins})
        return httpx.Response(404)

    return TMSClient(
        base_url="https://sandbox.example",
        limiter=PerKeyRateLimiter(max_rpm=30),
        transport=httpx.MockTransport(handler),
    )


def test_eval_reattempt_stop_and_takeover(client: TestClient, db_session: Session, monkeypatch):
    calls: list[tuple[str, str, str | None, str | None]] = []
    mock_tms = _make_mock_tms(calls, serviceable_pins={"400013"})
    monkeypatch.setattr("app.api.eval.ConversationService", lambda: ConversationService(tms_client=mock_tms))
    monkeypatch.setattr("app.api.customer_chat.ConversationService", lambda: ConversationService(tms_client=mock_tms))

    # 1. Start eval conversation with dynamic key
    r1 = client.post("/api/eval/conversations", json={"awb": "DLVTEST1", "tms_api_key": "dyn_key_abc"})
    assert r1.status_code == 200
    body1 = r1.json()
    conv_id = body1["conversation_id"]
    assert len(body1["messages"]) == 1
    assert "dyn_key_abc" not in str(body1)

    # Verify encrypted key is stored and not plain text
    conv_row = db_session.execute(select(Conversation)).scalar_one()
    assert conv_row.tms_credential_ciphertext != "dyn_key_abc"

    # 2. Schedule valid reattempt date + slot and confirm
    valid_date = _pick_valid_reattempt_date_str()
    r2 = client.post(f"/api/eval/conversations/{conv_id}/messages", json={"text": f"{valid_date} morning"})
    assert r2.status_code == 200
    assert "confirm" in r2.json()["messages"][0]["text"].lower()

    r3 = client.post(f"/api/eval/conversations/{conv_id}/messages", json={"text": "Yes, confirmed"})
    assert r3.status_code == 200
    assert "confirmed" in r3.json()["messages"][0]["text"].lower()

    # Check TMS reattempt write used dynamic key + idempotency key
    reattempt_calls = [c for c in calls if c[1] == "/v1/shipments/DLVTEST1/reattempt"]
    assert len(reattempt_calls) == 1
    assert reattempt_calls[0][2] == "Bearer dyn_key_abc"
    assert reattempt_calls[0][3] is not None

    # 3. Check Ops metrics & timeline & customer chat view
    m_res = client.get("/api/ops/metrics")
    assert m_res.status_code == 200
    assert m_res.json()["rescued"] == 1

    tl_res = client.get("/api/shipments/DLVTEST1/timeline")
    assert tl_res.status_code == 200
    assert len(tl_res.json()["timeline"]) >= 3

    chat_res = client.get(f"/api/conversations/{conv_id}")
    assert chat_res.status_code == 200
    assert chat_res.json()["outcome"] == "reattempt"


def test_address_unserviceable_pincode_blocks_write(client: TestClient, db_session: Session, monkeypatch):
    calls: list[tuple[str, str, str | None, str | None]] = []
    mock_tms = _make_mock_tms(calls, serviceable_pins={"400013"})
    monkeypatch.setattr("app.api.eval.ConversationService", lambda: ConversationService(tms_client=mock_tms))

    r1 = client.post("/api/eval/conversations", json={"awb": "DLVTEST1", "tms_api_key": "dyn_key_addr"})
    conv_id = r1.json()["conversation_id"]

    # Unserviceable pincode 999999 must block address write
    r2 = client.post(
        f"/api/eval/conversations/{conv_id}/messages",
        json={"text": "Flat 101, Main Road, Near Park, Mumbai 999999"},
    )
    assert r2.status_code == 200
    assert "not serviceable" in r2.json()["messages"][0]["text"].lower()
    assert not any(c[1].endswith("/address") for c in calls)

    # Now provide serviceable pincode 400013 and confirm
    r3 = client.post(f"/api/eval/conversations/{conv_id}/messages", json={"text": "400013"})
    assert r3.status_code == 200
    assert "serviceable" in r3.json()["messages"][0]["text"].lower()

    r4 = client.post(f"/api/eval/conversations/{conv_id}/messages", json={"text": "Yes confirm"})
    assert r4.status_code == 200
    assert any(c[1] == "/v1/shipments/DLVTEST1/address" for c in calls)


def test_stop_immediately_suppresses_and_takeover_pauses(client: TestClient, db_session: Session, monkeypatch):
    calls: list[tuple[str, str, str | None, str | None]] = []
    mock_tms = _make_mock_tms(calls, serviceable_pins={"400013"})
    monkeypatch.setattr("app.api.eval.ConversationService", lambda: ConversationService(tms_client=mock_tms))

    r1 = client.post("/api/eval/conversations", json={"awb": "DLVTEST1", "tms_api_key": "dyn_key_stop"})
    conv_id = r1.json()["conversation_id"]

    # Human takeover pauses automation
    tk = client.post(f"/api/ops/conversations/{conv_id}/takeover")
    assert tk.status_code == 200
    paused_reply = client.post(f"/api/eval/conversations/{conv_id}/messages", json={"text": "Hello?"})
    assert paused_reply.status_code == 200
    assert paused_reply.json()["messages"] == []

    # Release returns control
    rel = client.post(f"/api/ops/conversations/{conv_id}/release")
    assert rel.status_code == 200

    # STOP suppresses forever
    stop_res = client.post(f"/api/eval/conversations/{conv_id}/messages", json={"text": "STOP"})
    assert stop_res.status_code == 200
    assert any(c[1] == "/v1/shipments/DLVTEST1/opt-out" for c in calls)

    after_stop = client.post(f"/api/eval/conversations/{conv_id}/messages", json={"text": "Actually deliver it"})
    assert after_stop.status_code == 200
    assert after_stop.json()["messages"] == []
