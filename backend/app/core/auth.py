import base64
import hashlib
import hmac
import json
import os
import time
from dataclasses import dataclass

from fastapi import Cookie, Depends, Header, HTTPException

from app.core.config import get_settings

SESSION_COOKIE_NAME = "redeliver_ops_session"
SESSION_TTL_SECONDS = 60 * 60 * 12  # 12 hours


@dataclass
class OperatorPrincipal:
    email: str
    name: str
    role: str  # "desk_agent" | "ops_lead"


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 120_000)
    return f"{base64.b64encode(salt).decode()}${base64.b64encode(dk).decode()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt_b64, dk_b64 = stored_hash.split("$", 1)
        salt = base64.b64decode(salt_b64)
        expected_dk = base64.b64decode(dk_b64)
    except Exception:
        return False
    actual_dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 120_000)
    return hmac.compare_digest(actual_dk, expected_dk)


def create_session_token(principal: OperatorPrincipal) -> str:
    payload = {
        "email": principal.email,
        "name": principal.name,
        "role": principal.role,
        "exp": int(time.time()) + SESSION_TTL_SECONDS,
    }
    raw = base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":")).encode("utf-8")).decode("utf-8")
    sig = hmac.new(
        get_settings().app_encryption_key.encode("utf-8"),
        raw.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return f"{raw}.{sig}"


def decode_session_token(token: str) -> OperatorPrincipal | None:
    try:
        raw, sig = token.rsplit(".", 1)
        expected_sig = hmac.new(
            get_settings().app_encryption_key.encode("utf-8"),
            raw.encode("utf-8"),
            hashlib.sha256,
        ).hexdigest()
        if not hmac.compare_digest(sig, expected_sig):
            return None
        payload = json.loads(base64.urlsafe_b64decode(raw.encode("utf-8")).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return OperatorPrincipal(
            email=payload["email"],
            name=payload["name"],
            role=payload["role"],
        )
    except Exception:
        return None


def require_ops_access(
    authorization: str | None = Header(default=None),
    x_ops_key: str | None = Header(default=None),
    redeliver_ops_session: str | None = Cookie(default=None),
) -> OperatorPrincipal:
    """
    Authenticate Ops Console / API via HttpOnly session cookie, Bearer session token, or OPS_API_KEY.
    In development without OPS_REQUIRE_LOGIN or OPS_API_KEY, allows local dev operator.
    """
    if redeliver_ops_session:
        principal = decode_session_token(redeliver_ops_session)
        if principal is not None:
            return principal

    bearer_token = None
    if authorization and authorization.lower().startswith("bearer "):
        bearer_token = authorization[7:].strip()
        principal = decode_session_token(bearer_token)
        if principal is not None:
            return principal

    settings = get_settings()
    if settings.ops_api_key:
        token = x_ops_key or bearer_token
        if token == settings.ops_api_key:
            return OperatorPrincipal(email="api-key@redeliver.local", name="API Key Operator", role="ops_lead")
        raise HTTPException(status_code=401, detail="Unauthorized ops access")

    if settings.app_env == "production" or settings.ops_require_login:
        raise HTTPException(status_code=401, detail="Operator login required")

    return OperatorPrincipal(email="dev@redeliver.local", name="Dev Operator", role="ops_lead")


def require_ops_lead(principal: OperatorPrincipal = Depends(require_ops_access)) -> OperatorPrincipal:
    if principal.role != "ops_lead":
        raise HTTPException(status_code=403, detail="Ops Lead role required for this action")
    return principal
