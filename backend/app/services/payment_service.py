import hashlib
import hmac
import logging
from typing import Any

import httpx

from app.core.config import get_settings
from app.core.security import mask_awb

logger = logging.getLogger(__name__)


class PaymentService:
    """Generates UPI/Prepaid payment links via Razorpay (or sandbox fallback)."""

    def __init__(self, transport: httpx.AsyncBaseTransport | None = None):
        self.settings = get_settings()
        self._transport = transport

    def is_razorpay_configured(self) -> bool:
        return bool(self.settings.razorpay_key_id and self.settings.razorpay_key_secret)

    def verify_razorpay_signature(self, raw_body: bytes, signature: str | None) -> bool:
        secret = self.settings.razorpay_webhook_secret
        if not secret:
            return True
        if not signature:
            return False
        expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
        return hmac.compare_digest(signature.strip(), expected)

    async def create_payment_link(
        self,
        *,
        conversation_id: str,
        awb: str,
        amount_paise: int,
        brand_name: str | None = None,
    ) -> dict[str, Any]:
        """Create a Razorpay payment link when configured, otherwise return a sandbox UPI link."""
        safe_amount = max(100, amount_paise)
        if not self.is_razorpay_configured():
            frontend_base = self.settings.frontend_origin.split(",")[0].strip().rstrip("/")
            return {
                "provider": "sandbox",
                "payment_link_id": f"plink_sandbox_{conversation_id[:8]}",
                "short_url": f"{frontend_base}/pay/{conversation_id}",
                "amount_inr": round(safe_amount / 100, 2),
            }

        payload = {
            "amount": safe_amount,
            "currency": "INR",
            "description": f"Prepaid conversion for {brand_name or 'Dellivery'} order {mask_awb(awb)}",
            "reference_id": conversation_id,
            "notes": {"conversation_id": conversation_id, "awb_masked": mask_awb(awb)},
            "upi_link": True,
        }
        async with httpx.AsyncClient(
            timeout=15.0,
            auth=(self.settings.razorpay_key_id, self.settings.razorpay_key_secret),
            transport=self._transport,
        ) as client:
            resp = await client.post("https://api.razorpay.com/v1/payment_links", json=payload)
            resp.raise_for_status()
            data = resp.json()
            return {
                "provider": "razorpay",
                "payment_link_id": data.get("id"),
                "short_url": data.get("short_url"),
                "amount_inr": round(safe_amount / 100, 2),
            }
