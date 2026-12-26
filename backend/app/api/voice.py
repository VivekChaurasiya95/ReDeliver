import base64
import logging
import uuid
from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import OperatorPrincipal, require_ops_access
from app.core.security import decrypt_text, encrypt_text
from app.db.models import Conversation, Message, Shipment
from app.db.session import get_db
from app.domain.enums import MessageSender
from app.domain.policies import detect_language
from app.integrations.whatsapp.client import WhatsAppClient
from app.services.action_service import add_timeline_event
from app.services.conversation_service import ConversationService
from app.services.privacy_service import mask_for_display
from app.services.voice_service import (
    VoiceService,
    get_voice_language_name,
    get_voice_locale,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["voice"])


class TTSRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=2000)
    language: str = "en"


@router.post("/voice/tts")
def synthesize_tts(payload: TTSRequest) -> dict[str, Any]:
    voice = VoiceService()
    audio_bytes, mime_type = voice.synthesize_speech(payload.text, payload.language)
    return {
        "audio_base64": base64.b64encode(audio_bytes).decode("ascii") if audio_bytes else None,
        "mime_type": mime_type,
        "language": payload.language,
        "locale": get_voice_locale(payload.language),
    }


@router.post("/conversations/{conversation_id}/voice")
async def customer_voice_message(
    conversation_id: str,
    file: UploadFile | None = File(default=None),
    transcript: str | None = Form(default=None),
    language_hint: str | None = Form(default=None),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    voice = VoiceService()
    spoken_text = (transcript or "").strip()
    detected_lang = (language_hint or "").strip().lower() or None

    if file is not None:
        audio_bytes = await file.read()
        if audio_bytes:
            try:
                stt_text, stt_lang = await voice.transcribe_audio(
                    audio_bytes,
                    mime_type=file.content_type or "audio/webm",
                    language_hint=detected_lang,
                )
                if stt_text:
                    spoken_text = stt_text
                if stt_lang:
                    detected_lang = stt_lang
            except Exception as exc:
                if not spoken_text:
                    raise HTTPException(
                        status_code=422,
                        detail=f"Voice transcription unavailable ({type(exc).__name__}). Ensure LLM_API_KEY is set or use browser speech recognition.",
                    ) from exc

    if not spoken_text:
        raise HTTPException(status_code=400, detail="No speech audio or transcript provided.")

    conv_service = ConversationService()
    try:
        conv_uuid = uuid.UUID(conversation_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid conversation ID") from exc

    conv = db.execute(select(Conversation).where(Conversation.id == conv_uuid)).scalar_one_or_none()
    if conv is None:
        raise HTTPException(status_code=404, detail="Conversation not found")

    if not detected_lang:
        detected_lang = detect_language(spoken_text, conv.language)

    replies = await conv_service.process_customer_message(
        db,
        conversation_id=conversation_id,
        text=spoken_text,
        language_override=detected_lang,
    )

    # Reload updated conversation language
    db.refresh(conv)
    reply_lang = conv.language or detected_lang or "en"

    voice_replies: list[dict[str, Any]] = []
    for reply_text in replies:
        localized = await voice.localize_reply(reply_text, reply_lang)
        audio_bytes, mime_type = voice.synthesize_speech(localized, reply_lang)
        voice_replies.append({
            "text": localized,
            "audio_base64": base64.b64encode(audio_bytes).decode("ascii") if audio_bytes else None,
            "mime_type": mime_type,
        })

    return {
        "transcript": mask_for_display(spoken_text),
        "language": reply_lang,
        "language_name": get_voice_language_name(reply_lang),
        "locale": get_voice_locale(reply_lang),
        "replies": voice_replies,
    }


@router.post("/ops/conversations/{conversation_id}/voice")
async def operator_voice_message(
    conversation_id: str,
    file: UploadFile | None = File(default=None),
    transcript: str | None = Form(default=None),
    language_hint: str | None = Form(default=None),
    principal: OperatorPrincipal = Depends(require_ops_access),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        conv_uuid = uuid.UUID(conversation_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid conversation ID") from exc

    conv = db.execute(select(Conversation).where(Conversation.id == conv_uuid)).scalar_one_or_none()
    if conv is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
    if conv.opted_out_at is not None:
        raise HTTPException(status_code=409, detail="Customer has opted out (STOP)")

    voice = VoiceService()
    spoken_text = (transcript or "").strip()
    detected_lang = (language_hint or "").strip().lower() or conv.language
    audio_bytes = await file.read() if file is not None else b""

    if audio_bytes:
        try:
            stt_text, stt_lang = await voice.transcribe_audio(
                audio_bytes,
                mime_type=(file.content_type if file else None) or "audio/webm",
                language_hint=detected_lang,
            )
            if stt_text:
                spoken_text = stt_text
            if stt_lang:
                detected_lang = stt_lang
        except Exception:
            if not spoken_text:
                spoken_text = "[Operator voice message]"

    if not spoken_text:
        raise HTTPException(status_code=400, detail="No voice audio or transcript provided.")

    masked = mask_for_display(spoken_text)
    db.add(
        Message(
            conversation_id=conv.id,
            sender=MessageSender.HUMAN.value,
            body_encrypted=encrypt_text(spoken_text),
            body_masked=masked,
            language=detected_lang,
            metadata_redacted={"operator_email": principal.email, "role": principal.role, "channel": "voice"},
        )
    )
    add_timeline_event(
        db,
        shipment_id=conv.shipment_id,
        conversation_id=conv.id,
        event_type="HUMAN_VOICE_MESSAGE",
        summary_masked=f"{principal.name} sent voice message",
        actor_type="human",
        metadata_redacted={"operator_email": principal.email, "language": detected_lang},
    )
    db.commit()

    wa = WhatsAppClient()
    wa_status = "not_configured"
    if wa.is_configured():
        shipment = db.execute(select(Shipment).where(Shipment.id == conv.shipment_id)).scalar_one_or_none()
        if shipment and shipment.phone_encrypted:
            phone = decrypt_text(shipment.phone_encrypted)
            try:
                tts_bytes, tts_mime = voice.synthesize_speech(spoken_text, detected_lang)
                if tts_bytes:
                    media_id = await wa.upload_media(tts_bytes, mime_type=tts_mime, filename="operator-voice.mp3")
                    await wa.send_audio_message(phone, media_id)
                else:
                    await wa.send_text_message(phone, spoken_text)
                wa_status = "sent"
            except Exception as exc:
                wa_status = f"failed:{type(exc).__name__}"

    return {
        "status": "sent",
        "transcript": masked,
        "language": detected_lang,
        "whatsapp": wa_status,
    }
