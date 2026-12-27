from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.clock import now_utc
from app.core.security import encrypt_text
from app.db.models import Brand, Conversation, Message, Shipment, TimelineEvent
from app.domain.enums import ConversationState, MessageSender
from app.services.brand_service import BrandService
from app.services.ingestion_service import IngestionService
from app.workers.retention import anonymize_expired_pii


def test_brand_credentials_and_webhook_secret(client: TestClient, db_session: Session):
    brand_res = client.post(
        "/api/ops/brands",
        json={
            "name": "MamaEarth",
            "tms_api_key": "brand_tms_secret_1",
            "webhook_secret": "brand_wh_secret_1",
        },
    )
    assert brand_res.status_code == 200
    body = brand_res.json()
    assert body["has_tms_api_key"] is True
    assert body["has_webhook_secret"] is True
    assert "brand_tms_secret_1" not in str(body)

    # Wrong brand webhook secret is rejected
    bad = client.post(
        "/api/webhooks/tms",
        headers={"X-Webhook-Secret": "wrong"},
        json={
            "event": "ndr.created",
            "data": {
                "ndr_id": "NDR_BRAND_1",
                "awb": "DLVBRAND1",
                "brand": "MamaEarth",
                "reason_code": "CUSTOMER_NOT_REACHABLE",
                "status": "NDR",
                "payment_mode": "COD",
                "cod_amount": 500,
            },
        },
    )
    assert bad.status_code == 401

    # Valid brand webhook secret succeeds and uses brand's encrypted TMS key
    ok = client.post(
        "/api/webhooks/tms",
        headers={"X-Webhook-Secret": "brand_wh_secret_1"},
        json={
            "event": "ndr.created",
            "data": {
                "ndr_id": "NDR_BRAND_1",
                "awb": "DLVBRAND1",
                "brand": "MamaEarth",
                "reason_code": "CUSTOMER_NOT_REACHABLE",
                "status": "NDR",
                "payment_mode": "COD",
                "cod_amount": 500,
            },
        },
    )
    assert ok.status_code == 200
    assert ok.json()["awb"] == "DLVBRAND1"


def test_operator_management_lifecycle(client: TestClient):
    create_res = client.post(
        "/api/ops/operators",
        json={
            "email": "new.agent@redeliver.in",
            "name": "Asha Verma",
            "role": "desk_agent",
            "password": "StrongPassword123",
        },
    )
    assert create_res.status_code == 200
    op_id = create_res.json()["id"]
    assert create_res.json()["is_active"] is True

    list_res = client.get("/api/ops/operators")
    assert list_res.status_code == 200
    emails = [u["email"] for u in list_res.json()["items"]]
    assert "new.agent@redeliver.in" in emails

    patch_res = client.patch(f"/api/ops/operators/{op_id}", json={"is_active": False})
    assert patch_res.status_code == 200
    assert patch_res.json()["is_active"] is False


def test_pii_retention_anonymizes_expired_terminal_cases(db_session: Session):
    shipment = Shipment(
        awb="DLVRET1",
        brand_name="AcneCo",
        reason_code="CUSTOMER_NOT_REACHABLE",
        status="NDR",
        payment_mode="COD",
        cod_amount_paise=49900,
        customer_name_encrypted=encrypt_text("Rohan Sharma"),
        phone_encrypted=encrypt_text("+919876543210"),
        address_encrypted={"line1": "12 MG Road"},
    )
    db_session.add(shipment)
    db_session.flush()

    old_ts = now_utc() - timedelta(days=45)
    conv = Conversation(
        shipment_id=shipment.id,
        state=ConversationState.RESOLVED.value,
        language="en",
        updated_at=old_ts,
        created_at=old_ts,
    )
    db_session.add(conv)
    db_session.flush()
    db_session.add(
        Message(
            conversation_id=conv.id,
            sender=MessageSender.CUSTOMER.value,
            body_encrypted=encrypt_text("Call me at 9876543210"),
            body_masked="Call me at [MASKED]",
            language="en",
        )
    )
    db_session.commit()

    count = anonymize_expired_pii(db_session, retention_days=30)
    assert count == 1

    db_session.refresh(shipment)
    assert shipment.customer_name_encrypted is None
    assert shipment.phone_encrypted is None
    assert shipment.address_encrypted is None

    msg = db_session.execute(select(Message).where(Message.conversation_id == conv.id)).scalar_one()
    assert msg.body_encrypted == "[REDACTED_RETENTION]"

    ev = db_session.execute(
        select(TimelineEvent).where(
            TimelineEvent.shipment_id == shipment.id,
            TimelineEvent.event_type == "PII_RETENTION_ANONYMIZED",
        )
    ).scalar_one_or_none()
    assert ev is not None


async def test_whatsapp_template_outreach_used_when_configured(db_session: Session, monkeypatch):
    monkeypatch.setenv("WHATSAPP_NDR_TEMPLATE_NAME", "redeliver_ndr_outreach")
    from app.core.config import get_settings

    get_settings.cache_clear()

    shipment = Shipment(
        awb="DLVTPL1",
        brand_name="boAt",
        reason_code="CUSTOMER_NOT_REACHABLE",
        status="NDR",
        payment_mode="COD",
        cod_amount_paise=99900,
        preferred_language="hi",
        phone_encrypted=encrypt_text("+919876511111"),
    )
    db_session.add(shipment)
    db_session.commit()

    sent_templates: list[tuple[str, str, str]] = []

    class FakeTemplateWA:
        def is_configured(self) -> bool:
            return True

        async def send_template_message(self, to_phone: str, template_name: str, *, language_code: str = "en", body_params=None):
            sent_templates.append((to_phone, template_name, language_code))
            return {"messages": [{"id": "wamid.tpl"}]}

    monkeypatch.setattr("app.services.ingestion_service.WhatsAppClient", lambda: FakeTemplateWA())

    await IngestionService().initiate_outreach_if_needed(db_session, shipment)
    assert len(sent_templates) == 1
    assert sent_templates[0] == ("+919876511111", "redeliver_ndr_outreach", "hi")


def test_brand_config_enforces_allowed_actions_and_languages(client: TestClient, db_session: Session, monkeypatch):
    import httpx
    from app.integrations.tms.client import TMSClient
    from app.services.conversation_service import ConversationService

    client.post(
        "/api/ops/brands",
        json={
            "name": "StrictBrand",
            "tone_config": {"style": "formal_enterprise", "greeting_prefix": "[StrictBrand]"},
            "allowed_languages": ["en"],
            "policy_config": {"allowed_actions": ["reattempt", "address_update"], "allow_prepaid": False},
        },
    )

    def tms_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/v1/ndr":
            return httpx.Response(200, json={
                "data": [{
                    "ndr_id": "NDR_STRICT_1",
                    "awb": "DLVSTRICT1",
                    "brand": "StrictBrand",
                    "reason_code": "COD_NOT_READY",
                    "status": "NDR",
                    "payment_mode": "COD",
                    "cod_amount": 600,
                    "customer": {"name": "Test", "phone": "+919800000001", "preferred_language": "ta"},
                }],
                "next_page": None,
            })
        if request.url.path.startswith("/v1/shipments/"):
            return httpx.Response(200, json={
                "awb": "DLVSTRICT1",
                "brand": "StrictBrand",
                "status": "NDR",
                "payment_mode": "COD",
                "cod_amount": 600,
            })
        return httpx.Response(200, json={"status": "ok"})

    mock_tms = TMSClient(base_url="https://sandbox.example", transport=httpx.MockTransport(tms_handler))
    monkeypatch.setattr("app.api.eval.ConversationService", lambda: ConversationService(tms_client=mock_tms))
    monkeypatch.setattr("app.api.customer_chat.ConversationService", lambda: ConversationService(tms_client=mock_tms))

    r1 = client.post("/api/eval/conversations", json={"awb": "DLVSTRICT1", "tms_api_key": "k1"})
    assert r1.status_code == 200
    opening_text = r1.json()["messages"][0]["text"]
    assert opening_text.startswith("[StrictBrand]")

    conv_id = r1.json()["conversation_id"]
    # Customer language 'ta' was constrained to 'en' by brand config; prepaid request is blocked
    r2 = client.post(f"/api/eval/conversations/{conv_id}/messages", json={"text": "Switch to prepaid"})
    assert r2.status_code == 200
    assert "not enabled" in r2.json()["messages"][0]["text"].lower()


def test_whatsapp_interactive_buttons_payment_webhook_and_high_value_flag(
    client: TestClient, db_session: Session, monkeypatch
):
    import json
    from app.core.security import hmac_fingerprint
    from app.services.realtime import realtime_hub

    q = realtime_hub.subscribe()
    try:
        # 1. High-value COD shipment (>= ₹2500) ingested via webhook
        res_wh = client.post(
            "/api/webhooks/tms",
            json={
                "event": "ndr.created",
                "data": {
                    "ndr_id": "NDR_HV_1",
                    "awb": "DLVHV1",
                    "brand": "boAt",
                    "reason_code": "COD_NOT_READY",
                    "status": "NDR",
                    "payment_mode": "COD",
                    "cod_amount": 3200,
                    "customer": {"name": "Aarav", "phone": "+919876599999", "preferred_language": "en"},
                },
            },
        )
        assert res_wh.status_code == 200

        # Check ops queue flags high_value=True
        ops_list = client.get("/api/ops/shipments?awb=DLVHV1").json()["items"]
        assert len(ops_list) == 1
        assert ops_list[0]["high_value"] is True
        conv_id = ops_list[0]["conversation_id"]

        # 2. Simulate WhatsApp interactive button reply ("Yes, confirm" after prepaid prompt)
        sent_buttons: list[list[tuple[str, str]]] = []

        class FakeInteractiveWA:
            def verify_signature(self, raw_body: bytes, sig: str | None) -> bool:
                return True

            def is_configured(self) -> bool:
                return True

            async def send_text_message(self, to_phone: str, text: str) -> dict:
                return {"messages": [{"id": "wamid.txt"}]}

            async def send_interactive_buttons(self, to_phone: str, body_text: str, buttons: list[tuple[str, str]]) -> dict:
                sent_buttons.append(buttons)
                return {"messages": [{"id": "wamid.btn"}]}

        monkeypatch.setattr("app.api.whatsapp.WhatsAppClient", lambda: FakeInteractiveWA())

        wa_payload = {
            "entry": [{
                "changes": [{
                    "value": {
                        "messages": [{
                            "from": "919876599999",
                            "type": "interactive",
                            "interactive": {
                                "type": "button_reply",
                                "button_reply": {"id": "btn_prepaid", "title": "Switch to prepaid"},
                            },
                        }]
                    }
                }]
            }]
        }
        r_wa = client.post("/api/webhooks/whatsapp", content=json.dumps(wa_payload).encode("utf-8"))
        assert r_wa.status_code == 200
        assert r_wa.json()["processed"] == 1
        assert len(sent_buttons) == 1
        assert sent_buttons[0][0][1] == "Yes, confirm"

        # 3. Payment confirmation webhook resolves conversation
        r_pay = client.post(
            "/api/webhooks/payment",
            json={"reference_id": conv_id, "status": "paid"},
        )
        assert r_pay.status_code == 200
        assert r_pay.json()["status"] == "confirmed"

        # Verify SSE hub received events
        assert not q.empty()
    finally:
        realtime_hub.unsubscribe(q)


def test_outbound_voice_call_twiml_pincode_and_native_hindi_tamil_replies(
    client: TestClient, db_session: Session, monkeypatch
):
    import httpx
    from app.integrations.tms.client import TMSClient
    from app.services.voice_service import VoiceService

    monkeypatch.setattr(VoiceService, "synthesize_speech", lambda self, text, language="en": (b"MP3DATA", "audio/mpeg"))

    # 1. Seed shipment with Hindi customer
    ship = Shipment(
        awb="DLVCALL1",
        brand_name="AcneCo",
        reason_code="CUSTOMER_NOT_REACHABLE",
        status="NDR",
        payment_mode="COD",
        cod_amount_paise=89900,
        preferred_language="hi",
        phone_encrypted=encrypt_text("+919876544444"),
    )
    db_session.add(ship)
    db_session.flush()
    conv = Conversation(
        shipment_id=ship.id,
        state=ConversationState.NO_REPLY.value,
        language="hi",
        pending_slots={},
    )
    db_session.add(conv)
    db_session.commit()

    # 2. Trigger outbound voice call from Ops API
    call_res = client.post(f"/api/ops/conversations/{conv.id}/voice-call")
    assert call_res.status_code == 200
    call_body = call_res.json()
    assert call_body["status"] == "initiated"
    assert call_body["language"] == "hi"
    assert call_body["locale"] == "hi-IN"
    assert call_body["audio_base64"] is not None

    # 3. Verify Twilio TwiML XML endpoint returns hi-IN speech prompt
    twiml_res = client.post(f"/api/webhooks/voice/twiml/{conv.id}")
    assert twiml_res.status_code == 200
    assert 'language="hi-IN"' in twiml_res.text

    # 4. Verify Tamil script deterministic reply (even without LLM_API_KEY)
    conv.language = "ta"
    conv.state = ConversationState.CONTACTED.value
    db_session.commit()
    ta_res = client.post(f"/api/conversations/{conv.id}/messages", json={"text": "வேண்டாம் cancel"})
    assert ta_res.status_code == 200
    assert any("\u0b80" <= ch <= "\u0bff" for ch in ta_res.json()["messages"][0]["text"])

    # 5. Verify Ops pincode serviceability endpoint
    mock_tms = TMSClient(
        base_url="https://sandbox.example",
        transport=httpx.MockTransport(
            lambda req: httpx.Response(200, json={"pincode": "560001", "valid": True, "serviceable": True, "city": "Bengaluru"})
        ),
    )
    monkeypatch.setattr("app.api.ops.TMSClient", lambda: mock_tms)
    pin_res = client.get("/api/ops/pincodes/560001?tms_api_key=k_pin")
    assert pin_res.status_code == 200
    assert pin_res.json()["serviceable"] is True



