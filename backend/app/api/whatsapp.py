import logging
from typing import Any

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hmac_fingerprint
from app.db.models import Conversation, Shipment
from app.db.session import get_db
from app.domain.enums import ConversationState
from app.integrations.whatsapp.client import WhatsAppClient, normalize_phone_digits
from app.services.action_service import add_timeline_event
from app.services.conversation_service import ConversationService
from app.services.realtime import realtime_hub
from app.services.voice_service import VoiceService

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/webhooks", tags=["whatsapp"])


@router.get("/whatsapp")
def verify_whatsapp_webhook(
    hub_mode: str | None = Query(default=None, alias="hub.mode"),
    hub_verify_token: str | None = Query(default=None, alias="hub.verify_token"),
    hub_challenge: str | None = Query(default=None, alias="hub.challenge"),
) -> Response:
    expected = get_settings().whatsapp_verify_token
    if not expected or hub_mode != "subscribe" or hub_verify_token != expected:
        raise HTTPException(status_code=403, detail="Webhook verification failed")
    return Response(content=hub_challenge or "", media_type="text/plain")


@router.post("/whatsapp")
async def receive_whatsapp_webhook(
    request: Request,
    x_hub_signature_256: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    raw_body = await request.body()
    wa_client = WhatsAppClient()
    if not wa_client.verify_signature(raw_body, x_hub_signature_256):
        raise HTTPException(status_code=401, detail="Invalid WhatsApp webhook signature")

    payload = await request.json()
    processed = 0
    replies_sent = 0
    conv_service = ConversationService()
    voice_service = VoiceService()

    for entry in payload.get("entry", []):
        for change in entry.get("changes", []):
            value = change.get("value", {})
            for msg in value.get("messages", []):
                msg_type = msg.get("type")
                if msg_type not in {"text", "audio", "interactive"}:
                    continue
                sender_phone = msg.get("from", "")
                if not sender_phone:
                    continue

                normalized = normalize_phone_digits(sender_phone)
                p_hash = hmac_fingerprint(normalized)

                # Find most recent conversation for this customer phone hash
                conv = db.execute(
                    select(Conversation)
                    .join(Shipment, Conversation.shipment_id == Shipment.id)
                    .where(Shipment.phone_hash == p_hash)
                    .order_by(Conversation.updated_at.desc())
                    .limit(1)
                ).scalar_one_or_none()

                if conv is None:
                    logger.info("No active shipment conversation matched inbound WhatsApp message")
                    continue

                is_voice = msg_type == "audio"
                detected_lang: str | None = None
                if is_voice:
                    media_id = (msg.get("audio") or {}).get("id")
                    if not media_id:
                        continue
                    try:
                        audio_bytes, mime_type = await wa_client.download_media(media_id)
                        text_body, detected_lang = await voice_service.transcribe_audio(
                            audio_bytes, mime_type=mime_type
                        )
                    except Exception as exc:
                        logger.warning("WhatsApp voice transcription failed: %s", type(exc).__name__)
                        add_timeline_event(
                            db,
                            shipment_id=conv.shipment_id,
                            conversation_id=conv.id,
                            event_type="WHATSAPP_VOICE_TRANSCRIPTION_FAILED",
                            summary_masked=f"Voice transcription error ({type(exc).__name__})",
                            actor_type="system",
                        )
                        db.commit()
                        continue
                elif msg_type == "interactive":
                    inter = msg.get("interactive") or {}
                    btn = inter.get("button_reply") or inter.get("list_reply") or {}
                    text_body = (btn.get("title") or btn.get("id") or "").strip()
                else:
                    text_body = (msg.get("text") or {}).get("body", "").strip()

                if not text_body:
                    continue

                replies = await conv_service.process_customer_message(
                    db,
                    conversation_id=str(conv.id),
                    text=text_body,
                    language_override=detected_lang,
                )
                db.refresh(conv)
                reply_lang = detected_lang or conv.language or "en"
                processed += 1
                realtime_hub.publish(
                    "whatsapp.inbound",
                    {"conversation_id": str(conv.id), "shipment_id": str(conv.shipment_id), "state": conv.state},
                )

                for reply_text in replies:
                    localized_reply = await voice_service.localize_reply(reply_text, reply_lang) if is_voice else reply_text
                    if wa_client.is_configured():
                        try:
                            if is_voice:
                                tts_bytes, tts_mime = voice_service.synthesize_speech(localized_reply, reply_lang)
                                if tts_bytes:
                                    out_media_id = await wa_client.upload_media(
                                        tts_bytes, mime_type=tts_mime, filename="redeliver-reply.mp3"
                                    )
                                    await wa_client.send_audio_message(sender_phone, out_media_id)
                            if (
                                not is_voice
                                and conv.state == ConversationState.NEEDS_CONFIRMATION.value
                                and hasattr(wa_client, "send_interactive_buttons")
                            ):
                                await wa_client.send_interactive_buttons(
                                    sender_phone,
                                    localized_reply,
                                    [("yes_confirm", "Yes, confirm"), ("no_cancel", "Cancel")],
                                )
                            else:
                                await wa_client.send_text_message(sender_phone, localized_reply)
                            replies_sent += 1
                        except Exception as exc:
                            logger.warning("WhatsApp reply failed: %s", type(exc).__name__)
                            add_timeline_event(
                                db,
                                shipment_id=conv.shipment_id,
                                conversation_id=conv.id,
                                event_type="WHATSAPP_REPLY_FAILED",
                                summary_masked=f"WhatsApp reply failed ({type(exc).__name__})",
                                actor_type="system",
                            )
                            db.commit()

    return {"status": "ok", "processed": processed, "replies_sent": replies_sent}
