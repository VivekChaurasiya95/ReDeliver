from datetime import timedelta
import hashlib
import hmac
import json

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.clock import today_ist
from app.core.security import encrypt_text, hmac_fingerprint
from app.db.models import Conversation, Shipment
from app.domain.enums import ConversationState
from app.integrations.whatsapp.client import normalize_phone_digits


def test_whatsapp_webhook_verification_and_inbound_routing(
    client: TestClient,
    db_session: Session,
    monkeypatch,
):
    monkeypatch.setattr("app.core.config.Settings.whatsapp_verify_token", "wa_verify_123", raising=False)
    monkeypatch.setattr("app.api.whatsapp.get_settings", lambda: type("S", (), {"whatsapp_verify_token": "wa_verify_123"})())

    # 1. Verification GET
    ok = client.get("/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wa_verify_123&hub.challenge=998877")
    assert ok.status_code == 200
    assert ok.text == "998877"

    bad = client.get("/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=998877")
    assert bad.status_code == 403

    # 2. Seed shipment + conversation with phone_hash
    phone = "9876543210"
    ship = Shipment(
        awb="DLVWA1",
        reason_code="CUSTOMER_NOT_REACHABLE",
        phone_encrypted=encrypt_text(phone),
        phone_hash=hmac_fingerprint(normalize_phone_digits(phone)),
    )
    db_session.add(ship)
    db_session.flush()
    conv = Conversation(
        shipment_id=ship.id,
        state=ConversationState.CONTACTED.value,
        language="en",
        tms_credential_ciphertext=encrypt_text("k_wa"),
    )
    db_session.add(conv)
    db_session.commit()

    sent_wa: list[tuple[str, str]] = []

    class FakeWAClient:
        def verify_signature(self, raw_body: bytes, sig: str | None) -> bool:
            secret = "wa_secret_xyz"
            expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
            return sig == f"sha256={expected}"

        def is_configured(self) -> bool:
            return True

        async def send_text_message(self, to_phone: str, text: str) -> dict:
            sent_wa.append((to_phone, text))
            return {"messages": [{"id": "wamid.test"}]}

    monkeypatch.setattr("app.api.whatsapp.WhatsAppClient", lambda: FakeWAClient())

    target_day = today_ist() + timedelta(days=1)
    if target_day.weekday() == 6:
        target_day += timedelta(days=1)

    wa_payload = {
        "entry": [{
            "changes": [{
                "value": {
                    "messages": [{
                        "from": "919876543210",
                        "type": "text",
                        "text": {"body": f"{target_day.isoformat()} morning"},
                    }]
                }
            }]
        }]
    }
    raw = json.dumps(wa_payload).encode("utf-8")
    sig = "sha256=" + hmac.new(b"wa_secret_xyz", raw, hashlib.sha256).hexdigest()

    # Invalid signature rejected
    unauth = client.post("/api/webhooks/whatsapp", content=raw, headers={"X-Hub-Signature-256": "sha256=bad"})
    assert unauth.status_code == 401

    # Valid signature processes message and dispatches reply
    res = client.post("/api/webhooks/whatsapp", content=raw, headers={"X-Hub-Signature-256": sig})
    assert res.status_code == 200
    assert res.json()["processed"] == 1
    assert res.json()["replies_sent"] == 1
    assert len(sent_wa) == 1
    assert "morning" in sent_wa[0][1].lower()

    # 3. Check ops channel status endpoint
    status_res = client.get("/api/ops/channels/whatsapp/status")
    assert status_res.status_code == 200
    assert "configured" in status_res.json()
