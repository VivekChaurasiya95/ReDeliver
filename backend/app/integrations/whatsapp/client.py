import hashlib
import hmac
import logging
from typing import Any

import httpx

from app.core.config import get_settings

logger = logging.getLogger(__name__)


def normalize_phone_digits(phone: str) -> str:
    """Normalize phone to last 10 digits for consistent HMAC matching."""
    digits = "".join(ch for ch in phone if ch.isdigit())
    return digits[-10:] if len(digits) >= 10 else digits


class WhatsAppClient:
    """Meta WhatsApp Business Cloud API client."""

    def __init__(self, transport: httpx.AsyncBaseTransport | None = None):
        self.settings = get_settings()
        self._transport = transport

    def is_configured(self) -> bool:
        return bool(
            self.settings.whatsapp_access_token
            and self.settings.whatsapp_phone_number_id
        )

    def verify_signature(self, raw_body: bytes, signature_header: str | None) -> bool:
        """Validate X-Hub-Signature-256 when WHATSAPP_APP_SECRET is configured."""
        secret = self.settings.whatsapp_app_secret
        if not secret:
            return True
        if not signature_header or not signature_header.startswith("sha256="):
            return False
        provided = signature_header[7:].strip()
        expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
        return hmac.compare_digest(provided, expected)

    async def send_text_message(self, to_phone: str, text: str) -> dict[str, Any]:
        if not self.is_configured():
            return {"status": "skipped", "reason": "whatsapp_not_configured"}

        digits = "".join(ch for ch in to_phone if ch.isdigit())
        if len(digits) == 10:
            digits = f"91{digits}"

        url = (
            f"https://graph.facebook.com/{self.settings.whatsapp_api_version}/"
            f"{self.settings.whatsapp_phone_number_id}/messages"
        )
        headers = {
            "Authorization": f"Bearer {self.settings.whatsapp_access_token}",
            "Content-Type": "application/json",
        }
        payload = {
            "messaging_product": "whatsapp",
            "recipient_type": "individual",
            "to": digits,
            "type": "text",
            "text": {"preview_url": False, "body": text},
        }
        async with httpx.AsyncClient(timeout=15.0, transport=self._transport) as client:
            resp = await client.post(url, headers=headers, json=payload)
            resp.raise_for_status()
            return resp.json()

    async def send_template_message(
        self,
        to_phone: str,
        template_name: str,
        *,
        language_code: str = "en",
        body_params: list[str] | None = None,
    ) -> dict[str, Any]:
        """Send a Meta-approved WhatsApp Utility Template for business-initiated NDR outreach."""
        if not self.is_configured():
            return {"status": "skipped", "reason": "whatsapp_not_configured"}

        digits = "".join(ch for ch in to_phone if ch.isdigit())
        if len(digits) == 10:
            digits = f"91{digits}"

        meta_lang = "en" if language_code in {"en", "hinglish"} else language_code
        url = (
            f"https://graph.facebook.com/{self.settings.whatsapp_api_version}/"
            f"{self.settings.whatsapp_phone_number_id}/messages"
        )
        headers = {
            "Authorization": f"Bearer {self.settings.whatsapp_access_token}",
            "Content-Type": "application/json",
        }
        template_obj: dict[str, Any] = {
            "name": template_name,
            "language": {"code": meta_lang},
        }
        if body_params:
            template_obj["components"] = [
                {
                    "type": "body",
                    "parameters": [{"type": "text", "text": p} for p in body_params],
                }
            ]
        payload = {
            "messaging_product": "whatsapp",
            "recipient_type": "individual",
            "to": digits,
            "type": "template",
            "template": template_obj,
        }
        async with httpx.AsyncClient(timeout=15.0, transport=self._transport) as client:
            resp = await client.post(url, headers=headers, json=payload)
            resp.raise_for_status()
            return resp.json()

    async def download_media(self, media_id: str) -> tuple[bytes, str]:
        """Download inbound WhatsApp voice/audio media bytes by media ID."""
        if not self.is_configured():
            raise RuntimeError("WhatsApp Cloud API is not configured")
        meta_url = f"https://graph.facebook.com/{self.settings.whatsapp_api_version}/{media_id}"
        headers = {"Authorization": f"Bearer {self.settings.whatsapp_access_token}"}
        async with httpx.AsyncClient(timeout=20.0, transport=self._transport) as client:
            meta_resp = await client.get(meta_url, headers=headers)
            meta_resp.raise_for_status()
            meta = meta_resp.json()
            download_url = meta["url"]
            mime_type = meta.get("mime_type", "audio/ogg")
            media_resp = await client.get(download_url, headers=headers)
            media_resp.raise_for_status()
            return media_resp.content, mime_type

    async def upload_media(
        self,
        media_bytes: bytes,
        *,
        mime_type: str = "audio/mpeg",
        filename: str = "reply.mp3",
    ) -> str:
        """Upload synthesized voice audio to WhatsApp Cloud API and return media ID."""
        if not self.is_configured():
            raise RuntimeError("WhatsApp Cloud API is not configured")
        url = (
            f"https://graph.facebook.com/{self.settings.whatsapp_api_version}/"
            f"{self.settings.whatsapp_phone_number_id}/media"
        )
        headers = {"Authorization": f"Bearer {self.settings.whatsapp_access_token}"}
        files = {"file": (filename, media_bytes, mime_type)}
        data = {"messaging_product": "whatsapp", "type": mime_type}
        async with httpx.AsyncClient(timeout=25.0, transport=self._transport) as client:
            resp = await client.post(url, headers=headers, data=data, files=files)
            resp.raise_for_status()
            return str(resp.json()["id"])

    async def send_audio_message(self, to_phone: str, media_id: str) -> dict[str, Any]:
        """Send an uploaded audio/voice message to a WhatsApp user."""
        if not self.is_configured():
            return {"status": "skipped", "reason": "whatsapp_not_configured"}
        digits = "".join(ch for ch in to_phone if ch.isdigit())
        if len(digits) == 10:
            digits = f"91{digits}"
        url = (
            f"https://graph.facebook.com/{self.settings.whatsapp_api_version}/"
            f"{self.settings.whatsapp_phone_number_id}/messages"
        )
        headers = {
            "Authorization": f"Bearer {self.settings.whatsapp_access_token}",
            "Content-Type": "application/json",
        }
        payload = {
            "messaging_product": "whatsapp",
            "recipient_type": "individual",
            "to": digits,
            "type": "audio",
            "audio": {"id": media_id},
        }
        async with httpx.AsyncClient(timeout=15.0, transport=self._transport) as client:
            resp = await client.post(url, headers=headers, json=payload)
            resp.raise_for_status()
            return resp.json()

    async def send_interactive_buttons(
        self,
        to_phone: str,
        body_text: str,
        buttons: list[tuple[str, str]],
    ) -> dict[str, Any]:
        """Send WhatsApp interactive reply buttons (up to 3 buttons: [(id, title), ...])."""
        if not self.is_configured():
            return {"status": "skipped", "reason": "whatsapp_not_configured"}
        digits = "".join(ch for ch in to_phone if ch.isdigit())
        if len(digits) == 10:
            digits = f"91{digits}"
        url = (
            f"https://graph.facebook.com/{self.settings.whatsapp_api_version}/"
            f"{self.settings.whatsapp_phone_number_id}/messages"
        )
        headers = {
            "Authorization": f"Bearer {self.settings.whatsapp_access_token}",
            "Content-Type": "application/json",
        }
        action_buttons = [
            {"type": "reply", "reply": {"id": btn_id[:256], "title": title[:20]}}
            for btn_id, title in buttons[:3]
        ]
        payload = {
            "messaging_product": "whatsapp",
            "recipient_type": "individual",
            "to": digits,
            "type": "interactive",
            "interactive": {
                "type": "button",
                "body": {"text": body_text[:1024]},
                "action": {"buttons": action_buttons},
            },
        }
        async with httpx.AsyncClient(timeout=15.0, transport=self._transport) as client:
            resp = await client.post(url, headers=headers, json=payload)
            resp.raise_for_status()
            return resp.json()

    async def send_template_message(
        self,
        to_phone: str,
        template_name: str,
        *,
        language_code: str = "en",
        body_params: list[str] | None = None,
    ) -> dict[str, Any]:
        """Send a Meta-approved WhatsApp Utility Template for business-initiated NDR outreach."""
        if not self.is_configured():
            return {"status": "skipped", "reason": "whatsapp_not_configured"}

        digits = "".join(ch for ch in to_phone if ch.isdigit())
        if len(digits) == 10:
            digits = f"91{digits}"

        meta_lang = "en" if language_code in {"en", "hinglish"} else language_code
        url = (
            f"https://graph.facebook.com/{self.settings.whatsapp_api_version}/"
            f"{self.settings.whatsapp_phone_number_id}/messages"
        )
        headers = {
            "Authorization": f"Bearer {self.settings.whatsapp_access_token}",
            "Content-Type": "application/json",
        }
        template_obj: dict[str, Any] = {
            "name": template_name,
            "language": {"code": meta_lang},
        }
        if body_params:
            template_obj["components"] = [
                {
                    "type": "body",
                    "parameters": [{"type": "text", "text": p} for p in body_params],
                }
            ]
        payload = {
            "messaging_product": "whatsapp",
            "recipient_type": "individual",
            "to": digits,
            "type": "template",
            "template": template_obj,
        }
        async with httpx.AsyncClient(timeout=15.0, transport=self._transport) as client:
            resp = await client.post(url, headers=headers, json=payload)
            resp.raise_for_status()
            return resp.json()
