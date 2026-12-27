import base64
import logging
from typing import Any

import httpx
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import decrypt_text, mask_awb
from app.db.models import Conversation, Shipment
from app.integrations.llm.provider import build_opening_message
from app.services.action_service import add_timeline_event
from app.services.realtime import realtime_hub
from app.services.voice_service import VoiceService, get_voice_locale

logger = logging.getLogger(__name__)


class VoiceCallService:
    """Places outbound AI voice calls (via Twilio when configured, or synthesized audio preview)."""

    def __init__(self, transport: httpx.AsyncBaseTransport | None = None):
        self.settings = get_settings()
        self._transport = transport

    def is_twilio_configured(self) -> bool:
        return bool(
            self.settings.twilio_account_sid
            and self.settings.twilio_auth_token
            and self.settings.twilio_from_number
        )

    async def place_outbound_call(
        self,
        db: Session,
        conv: Conversation,
        shipment: Shipment,
    ) -> dict[str, Any]:
        """Initiate an outbound multilingual AI voice call for a customer."""
        if conv.opted_out_at is not None:
            return {"status": "skipped", "reason": "opted_out"}

        lang = conv.language or shipment.preferred_language or "en"
        script = build_opening_message(
            reason_code=shipment.reason_code,
            language=lang,
            brand=shipment.brand_name,
            awb_masked=mask_awb(shipment.awb),
        )
        voice = VoiceService()
        audio_bytes, mime_type = voice.synthesize_speech(script, lang)
        audio_b64 = base64.b64encode(audio_bytes).decode("ascii") if audio_bytes else None

        call_sid: str | None = None
        provider = "sandbox_voice"
        provider_detail: str | None = None
        if self.is_twilio_configured() and shipment.phone_encrypted:
            raw_phone = decrypt_text(shipment.phone_encrypted)
            digits = "".join(ch for ch in raw_phone if ch.isdigit())
            to_e164 = f"+91{digits}" if len(digits) == 10 else (f"+{digits}" if digits else raw_phone)
            from_digits = "".join(ch for ch in self.settings.twilio_from_number if ch.isdigit())
            from_e164 = f"+{from_digits}" if from_digits else self.settings.twilio_from_number.strip()
            twiml_url = f"{self.settings.app_base_url.rstrip('/')}/api/webhooks/voice/twiml/{conv.id}"
            twilio_url = (
                f"https://api.twilio.com/2010-04-01/Accounts/"
                f"{self.settings.twilio_account_sid}/Calls.json"
            )
            try:
                async with httpx.AsyncClient(
                    timeout=15.0,
                    auth=(self.settings.twilio_account_sid, self.settings.twilio_auth_token),
                    transport=self._transport,
                ) as client:
                    resp = await client.post(
                        twilio_url,
                        data={
                            "To": to_e164,
                            "From": from_e164,
                            "Url": twiml_url,
                        },
                    )
                    resp.raise_for_status()
                    call_sid = resp.json().get("sid")
                    provider = "twilio"
            except httpx.HTTPStatusError as exc:
                err_code = None
                err_msg = None
                try:
                    err_body = exc.response.json()
                    err_code = err_body.get("code")
                    err_msg = err_body.get("message")
                except Exception:
                    pass
                provider_detail = f"HTTP {exc.response.status_code}" + (f" (code {err_code})" if err_code else "")
                logger.warning(
                    "Twilio outbound call rejected (%s): %s",
                    provider_detail,
                    err_msg or "Check Twilio Trial verified caller IDs / Geo Permissions",
                )
                provider = f"twilio_fallback:{exc.response.status_code}"
            except Exception as exc:
                logger.warning("Twilio outbound call failed (%s)", type(exc).__name__)
                provider = f"twilio_error:{type(exc).__name__}"

        add_timeline_event(
            db,
            shipment_id=shipment.id,
            conversation_id=conv.id,
            event_type="OUTBOUND_VOICE_CALL_INITIATED",
            summary_masked=f"Initiated outbound AI voice call ({lang}, {provider})",
            actor_type="agent",
            metadata_redacted={"language": lang, "provider": provider, "call_sid": call_sid},
        )
        db.commit()
        realtime_hub.publish(
            "voice_call.initiated",
            {"conversation_id": str(conv.id), "shipment_id": str(shipment.id), "language": lang},
        )
        return {
            "status": "initiated",
            "provider": provider,
            "call_sid": call_sid,
            "language": lang,
            "locale": get_voice_locale(lang),
            "script": script,
            "audio_base64": audio_b64,
            "mime_type": mime_type,
        }
