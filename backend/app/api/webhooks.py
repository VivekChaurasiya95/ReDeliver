from html import escape
import uuid

from fastapi import APIRouter, Depends, Form, Header, HTTPException, Request, Response
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.clock import now_utc
from app.core.config import get_settings
from app.core.security import decrypt_text, mask_awb
from app.db.models import Brand, Conversation, Shipment
from app.db.session import get_db
from app.domain.enums import ConversationState, Outcome
from app.integrations.llm.provider import build_opening_message
from app.integrations.tms.schemas import NDREvent
from app.integrations.whatsapp.client import WhatsAppClient
from app.services.action_service import ActionService, add_timeline_event
from app.services.brand_service import BrandService
from app.services.conversation_service import ConversationService
from app.services.ingestion_service import IngestionService
from app.services.payment_service import PaymentService
from app.services.realtime import realtime_hub
from app.services.voice_service import get_voice_locale

router = APIRouter(prefix="/api/webhooks", tags=["webhooks"])


class TMSWebhookPayload(BaseModel):
    event: str
    data: NDREvent


@router.post("/tms")
async def receive_tms_webhook(
    payload: TMSWebhookPayload,
    x_webhook_secret: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    settings = get_settings()
    brand_service = BrandService()
    brand = None
    if payload.data.brand:
        brand = db.execute(select(Brand).where(Brand.name == payload.data.brand.strip())).scalar_one_or_none()

    expected_secret = brand_service.get_brand_webhook_secret(brand) or settings.webhook_secret
    if expected_secret and x_webhook_secret != expected_secret:
        raise HTTPException(status_code=401, detail="Invalid webhook secret")

    service = IngestionService()
    shipment = service.upsert_ndr_event(db, payload.data)
    tms_key = brand_service.get_brand_tms_key(brand) or settings.tms_dev_api_key or None
    await service.initiate_outreach_if_needed(
        db,
        shipment,
        tms_api_key=tms_key,
    )
    return {"status": "accepted", "awb": shipment.awb}


@router.post("/payment")
async def receive_payment_webhook(
    request: Request,
    x_razorpay_signature: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    raw_body = await request.body()
    payment_svc = PaymentService()
    if not payment_svc.verify_razorpay_signature(raw_body, x_razorpay_signature):
        raise HTTPException(status_code=401, detail="Invalid payment webhook signature")

    payload = await request.json()
    entity = (
        payload.get("payload", {}).get("payment_link", {}).get("entity")
        or payload
    )
    conv_id = entity.get("reference_id") or entity.get("conversation_id")
    if not conv_id:
        raise HTTPException(status_code=400, detail="Missing conversation reference_id")

    conv = db.execute(select(Conversation).where(Conversation.id == uuid.UUID(str(conv_id)))).scalar_one_or_none()
    if conv is None:
        raise HTTPException(status_code=404, detail="Conversation not found")

    shipment = db.execute(select(Shipment).where(Shipment.id == conv.shipment_id)).scalar_one()
    tms_key = decrypt_text(conv.tms_credential_ciphertext) if conv.tms_credential_ciphertext else (get_settings().tms_dev_api_key or "")

    await ActionService().execute_prepaid_conversion(
        db, conversation=conv, shipment=shipment, tms_api_key=tms_key
    )
    conv.state = ConversationState.RESOLVED.value
    conv.outcome = Outcome.PREPAID.value
    conv.resolved_at = now_utc()
    add_timeline_event(
        db,
        shipment_id=shipment.id,
        conversation_id=conv.id,
        event_type="PAYMENT_CONFIRMED",
        summary_masked="Prepaid payment confirmed; TMS updated",
        actor_type="system",
    )
    db.commit()

    wa = WhatsAppClient()
    if wa.is_configured() and shipment.phone_encrypted and conv.opted_out_at is None:
        try:
            await wa.send_text_message(
                decrypt_text(shipment.phone_encrypted),
                "Payment received! Your order has been switched to prepaid and scheduled for delivery.",
            )
        except Exception:
            pass

    realtime_hub.publish(
        "payment.confirmed",
        {"conversation_id": str(conv.id), "shipment_id": str(shipment.id), "state": conv.state},
    )
    return {"status": "confirmed", "conversation_id": str(conv.id)}


@router.post("/voice/twiml/{conversation_id}")
def twilio_voice_twiml(conversation_id: str, db: Session = Depends(get_db)) -> Response:
    """Return TwiML XML for an outbound AI voice call in the customer's language."""
    conv = db.execute(select(Conversation).where(Conversation.id == uuid.UUID(conversation_id))).scalar_one_or_none()
    if conv is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
    shipment = db.execute(select(Shipment).where(Shipment.id == conv.shipment_id)).scalar_one()
    lang = conv.language or "en"
    locale = get_voice_locale(lang)
    opening = build_opening_message(
        reason_code=shipment.reason_code,
        language=lang,
        brand=shipment.brand_name,
        awb_masked=mask_awb(shipment.awb),
    )
    gather_url = f"{get_settings().app_base_url.rstrip('/')}/api/webhooks/voice/gather/{conv.id}"
    twiml = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        "<Response>"
        f'<Gather input="speech" language="{escape(locale)}" action="{escape(gather_url)}" method="POST" speechTimeout="auto">'
        f'<Say language="{escape(locale)}">{escape(opening)}</Say>'
        "</Gather>"
        "</Response>"
    )
    return Response(content=twiml, media_type="application/xml")


@router.post("/voice/gather/{conversation_id}")
async def twilio_voice_gather(
    conversation_id: str,
    SpeechResult: str = Form(default=""),
    db: Session = Depends(get_db),
) -> Response:
    """Process customer speech from a Twilio voice call and reply in the same language."""
    conv = db.execute(select(Conversation).where(Conversation.id == uuid.UUID(conversation_id))).scalar_one_or_none()
    if conv is None:
        raise HTTPException(status_code=404, detail="Conversation not found")

    spoken = SpeechResult.strip()
    if not spoken:
        locale = get_voice_locale(conv.language or "en")
        return Response(
            content=f'<?xml version="1.0" encoding="UTF-8"?><Response><Say language="{escape(locale)}">Thank you. Goodbye.</Say></Response>',
            media_type="application/xml",
        )

    replies = await ConversationService().process_customer_message(db, conversation_id=conversation_id, text=spoken)
    db.refresh(conv)
    locale = get_voice_locale(conv.language or "en")
    reply_text = " ".join(replies) if replies else "Thank you. Our team will follow up shortly."
    twiml = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        "<Response>"
        f'<Say language="{escape(locale)}">{escape(reply_text)}</Say>'
        "</Response>"
    )
    return Response(content=twiml, media_type="application/xml")
