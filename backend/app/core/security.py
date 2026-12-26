import base64
import hashlib
import hmac
import json
from typing import Any

from cryptography.fernet import Fernet, InvalidToken

from app.core.config import get_settings


def _get_fernet() -> Fernet:
    raw_key = get_settings().app_encryption_key.encode("utf-8")
    digest = hashlib.sha256(raw_key).digest()
    fernet_key = base64.urlsafe_b64encode(digest)
    return Fernet(fernet_key)


def encrypt_text(plaintext: str) -> str:
    """Encrypt sensitive string (e.g. TMS API key, phone, address)."""
    return _get_fernet().encrypt(plaintext.encode("utf-8")).decode("utf-8")


def decrypt_text(ciphertext: str) -> str:
    """Decrypt sensitive string."""
    try:
        return _get_fernet().decrypt(ciphertext.encode("utf-8")).decode("utf-8")
    except InvalidToken as exc:
        raise ValueError("Unable to decrypt protected value.") from exc


def encrypt_json(payload: dict[str, Any]) -> dict[str, str]:
    """Encrypt a JSON-serializable dict into an envelope suitable for JSONB storage."""
    serialized = json.dumps(payload, separators=(",", ":"), sort_keys=True)
    return {"ciphertext": encrypt_text(serialized)}


def decrypt_json(envelope: dict[str, Any] | None) -> dict[str, Any] | None:
    """Decrypt a JSONB ciphertext envelope back into a dict."""
    if not envelope or "ciphertext" not in envelope:
        return None
    raw = decrypt_text(envelope["ciphertext"])
    return json.loads(raw)


def hmac_fingerprint(value: str) -> str:
    """Irreversible keyed HMAC-SHA256 hex digest for rate-limit buckets and opt-out hashes."""
    secret = get_settings().app_encryption_key.encode("utf-8")
    return hmac.new(secret, value.strip().encode("utf-8"), hashlib.sha256).hexdigest()


def mask_awb(awb: str) -> str:
    """Mask AWB for safe logging (keep prefix and last 4 chars)."""
    if len(awb) <= 6:
        return "***"
    return f"{awb[:3]}***{awb[-4:]}"


def mask_phone(phone: str) -> str:
    """Mask phone number for ops UI (keep last 2 digits only)."""
    digits = "".join(ch for ch in phone if ch.isdigit())
    if len(digits) < 4:
        return "****"
    return f"******{digits[-2:]}"
