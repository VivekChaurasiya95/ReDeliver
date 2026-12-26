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
