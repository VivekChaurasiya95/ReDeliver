from fastapi import APIRouter, Cookie, Depends, Header, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import (
    SESSION_COOKIE_NAME,
    SESSION_TTL_SECONDS,
    OperatorPrincipal,
    create_session_token,
    decode_session_token,
    hash_password,
    verify_password,
)
from app.core.config import get_settings
from app.db.models import OperatorUser
from app.db.session import get_db

router = APIRouter(prefix="/api/auth", tags=["auth"])


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3)
    password: str = Field(..., min_length=1)
    expected_role: str | None = Field(default=None, pattern="^(ops_lead|desk_agent)$")


def seed_default_operators(db: Session) -> None:
    """Ensure default pilot operators exist in development."""
    if get_settings().app_env == "production":
        return
    defaults = [
        ("lead@redeliver.in", "Vivek Chaurasiya (Ops Lead)", "ops_lead", "redeliver123"),
        ("desk@redeliver.in", "Desk Agent", "desk_agent", "redeliver123"),
    ]
    created = False
    for email, name, role, pwd in defaults:
        existing = db.execute(select(OperatorUser).where(OperatorUser.email == email)).scalar_one_or_none()
        if existing is None:
            db.add(
                OperatorUser(
                    email=email,
                    name=name,
                    role=role,
                    password_hash=hash_password(pwd),
                    is_active=True,
                )
            )
            created = True
    if created:
        db.commit()


@router.post("/login")
def login_operator(payload: LoginRequest, response: Response, db: Session = Depends(get_db)) -> dict[str, str]:
    seed_default_operators(db)
    user = db.execute(select(OperatorUser).where(OperatorUser.email == payload.email.strip().lower())).scalar_one_or_none()
    if user is None or not user.is_active or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if payload.expected_role and user.role != payload.expected_role:
        raise HTTPException(
            status_code=403,
            detail=f"This account is registered as {user.role.replace('_', ' ')}, not {payload.expected_role.replace('_', ' ')}.",
        )

    principal = OperatorPrincipal(email=user.email, name=user.name, role=user.role)
    token = create_session_token(principal)
    is_prod = get_settings().app_env == "production"
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="none" if is_prod else "lax",
        secure=is_prod,
        max_age=SESSION_TTL_SECONDS,
        path="/",
    )
    return {"email": user.email, "name": user.name, "role": user.role, "token": token}


@router.post("/logout")
def logout_operator(response: Response) -> dict[str, str]:
    is_prod = get_settings().app_env == "production"
    response.delete_cookie(
        key=SESSION_COOKIE_NAME,
        path="/",
        samesite="none" if is_prod else "lax",
        secure=is_prod,
    )
    return {"status": "logged_out"}


def _extract_session_token(cookie_token: str | None, authorization: str | None) -> str | None:
    if cookie_token:
        return cookie_token
    if authorization and authorization.lower().startswith("bearer "):
        return authorization[7:].strip()
    return None


@router.get("/me")
def get_current_operator(
    redeliver_ops_session: str | None = Cookie(default=None),
    authorization: str | None = Header(default=None),
) -> dict[str, str]:
    token = _extract_session_token(redeliver_ops_session, authorization)
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    principal = decode_session_token(token)
    if principal is None:
        raise HTTPException(status_code=401, detail="Session expired or invalid")
    return {"email": principal.email, "name": principal.name, "role": principal.role}


@router.get("/session")
def get_session_status(
    redeliver_ops_session: str | None = Cookie(default=None),
    authorization: str | None = Header(default=None),
) -> dict[str, object]:
    """Non-erroring session probe for frontend initialization (avoids 401 console noise)."""
    token = _extract_session_token(redeliver_ops_session, authorization)
    if not token:
        return {"authenticated": False, "operator": None}
    principal = decode_session_token(token)
    if principal is None:
        return {"authenticated": False, "operator": None}
    return {
        "authenticated": True,
        "operator": {"email": principal.email, "name": principal.name, "role": principal.role},
    }
