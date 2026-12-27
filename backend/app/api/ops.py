import asyncio
from datetime import datetime
import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import OperatorPrincipal, hash_password, require_ops_access, require_ops_lead
from app.core.clock import now_utc
from app.core.config import get_settings
from app.core.security import decrypt_text, encrypt_text, mask_awb
from app.db.models import Action, Conversation, Message, OperatorUser, PollerCursor, Shipment, TimelineEvent
from app.db.session import get_db
from app.domain.enums import ConversationState, MessageSender
from app.integrations.tms.client import TMSClient, TMSError
from app.integrations.whatsapp.client import WhatsAppClient
from app.services.action_service import add_timeline_event
from app.services.brand_service import BrandService
from app.services.ingestion_service import IngestionService
from app.services.metrics_service import MetricsService
from app.services.privacy_service import mask_for_display
from app.services.realtime import realtime_hub
from app.services.voice_call_service import VoiceCallService
from app.workers.outbox import retry_single_action

router = APIRouter(prefix="/api/ops", tags=["ops"], dependencies=[Depends(require_ops_access)])


class HumanMessageRequest(BaseModel):
    text: str = Field(..., min_length=1)
    operator_name: str = "ops_agent"


class BrandUpsertRequest(BaseModel):
    name: str = Field(..., min_length=1)
    tone_config: dict[str, Any] | None = None
    allowed_languages: list[str] | None = None
    policy_config: dict[str, Any] | None = None
    tms_api_key: str | None = None
    webhook_secret: str | None = None


class OperatorCreateRequest(BaseModel):
    email: str = Field(..., min_length=5)
    name: str = Field(..., min_length=2)
    role: str = Field(default="desk_agent", pattern="^(desk_agent|ops_lead)$")
    password: str = Field(..., min_length=8)


class OperatorUpdateRequest(BaseModel):
    is_active: bool | None = None
    role: str | None = Field(default=None, pattern="^(desk_agent|ops_lead)$")
    password: str | None = Field(default=None, min_length=8)


class PollerTriggerRequest(BaseModel):
    tms_api_key: str | None = None


class WhatsAppTestRequest(BaseModel):
    to_phone: str = Field(..., min_length=8)
    message: str = Field(default="Hello from ReDeliver! Your WhatsApp Cloud API connection is live.", min_length=1)


@router.get("/shipments")
def list_ops_shipments(
    status: str | None = None,
    reason_code: str | None = None,
    brand: str | None = None,
    language: str | None = None,
    awb: str | None = None,
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    stmt = select(Shipment).order_by(Shipment.updated_at.desc())
    if status:
        stmt = stmt.where(Shipment.status == status)
    if reason_code:
        stmt = stmt.where(Shipment.reason_code == reason_code)
    if brand:
        stmt = stmt.where(Shipment.brand_name == brand)
    if awb:
        stmt = stmt.where(Shipment.awb.ilike(f"%{awb}%"))

    # Language lives on the latest conversation, so batch-load latest conversations
    # in one query instead of issuing N+1 queries per shipment.
    settings = get_settings()
    high_value_paise = settings.high_value_cod_threshold_inr * 100
    now = now_utc()
    if not language:
        stmt = stmt.limit(limit)
    shipments = db.execute(stmt).scalars().all()

    latest_conv_by_shipment: dict[uuid.UUID, Conversation] = {}
    if shipments:
        shipment_ids = [s.id for s in shipments]
        convs = db.execute(
            select(Conversation)
            .where(Conversation.shipment_id.in_(shipment_ids))
            .order_by(Conversation.shipment_id, Conversation.updated_at.desc())
        ).scalars().all()
        for conv in convs:
            if conv.shipment_id not in latest_conv_by_shipment:
                latest_conv_by_shipment[conv.shipment_id] = conv

    items = []
    for s in shipments:
        latest_conv = latest_conv_by_shipment.get(s.id)
        if language and (not latest_conv or latest_conv.language != language):
            continue
        ref_time = (latest_conv.created_at if latest_conv else s.created_at) or now
        sla_age_minutes = max(
            0,
            int((now.replace(tzinfo=None) - ref_time.replace(tzinfo=None)).total_seconds() // 60),
        )
        items.append({
            "shipment_id": str(s.id),
            "awb": s.awb,
            "awb_masked": mask_awb(s.awb),
            "brand": s.brand_name,
            "reason_code": s.reason_code,
            "status": s.status,
            "payment_mode": s.payment_mode,
            "cod_inr": round(s.cod_amount_paise / 100, 2),
            "high_value": bool(s.payment_mode == "COD" and s.cod_amount_paise >= high_value_paise),
            "sla_age_minutes": sla_age_minutes,
            "attempted_at": s.attempted_at.isoformat() if s.attempted_at else None,
            "conversation_id": str(latest_conv.id) if latest_conv else None,
            "conversation_state": latest_conv.state if latest_conv else "UNCONTACTED",
            "language": latest_conv.language if latest_conv else (s.preferred_language or "en"),
            "outcome": latest_conv.outcome if latest_conv else None,
            "human_takeover": bool(latest_conv and latest_conv.human_takeover_at),
            "opted_out": bool(latest_conv and latest_conv.opted_out_at),
            "reminder_count": latest_conv.reminder_count if latest_conv else 0,
        })
        if len(items) >= limit:
            break
    return {"items": items, "count": len(items)}


@router.get("/events")
async def stream_ops_events(request: Request) -> StreamingResponse:
    """Server-Sent Events (SSE) stream pushing real-time conversation & shipment updates."""

    async def event_generator():
        queue = realtime_hub.subscribe()
        try:
            yield "event: connected\ndata: {\"status\":\"connected\"}\n\n"
            while True:
                if await request.is_disconnected():
                    break
                try:
                    data = await asyncio.wait_for(queue.get(), timeout=15.0)
                    yield f"event: update\ndata: {data}\n\n"
                except asyncio.TimeoutError:
                    yield ": keepalive\n\n"
        finally:
            realtime_hub.unsubscribe(queue)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive"},
    )


@router.get("/conversations/{conversation_id}")
def get_ops_conversation(conversation_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    conv = db.execute(select(Conversation).where(Conversation.id == uuid.UUID(conversation_id))).scalar_one_or_none()
    if conv is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
    shipment = db.execute(select(Shipment).where(Shipment.id == conv.shipment_id)).scalar_one()
    messages = db.execute(
        select(Message).where(Message.conversation_id == conv.id).order_by(Message.created_at.asc())
    ).scalars().all()
    timeline = db.execute(
        select(TimelineEvent).where(TimelineEvent.shipment_id == shipment.id).order_by(TimelineEvent.created_at.asc())
    ).scalars().all()
    actions = db.execute(
        select(Action).where(Action.conversation_id == conv.id).order_by(Action.created_at.asc())
    ).scalars().all()

    return {
        "conversation_id": str(conv.id),
        "awb": shipment.awb,
        "awb_masked": mask_awb(shipment.awb),
        "brand": shipment.brand_name,
        "reason_code": shipment.reason_code,
        "state": conv.state,
        "language": conv.language,
        "outcome": conv.outcome,
        "reminder_count": conv.reminder_count,
        "human_takeover": conv.human_takeover_at is not None,
        "opted_out": conv.opted_out_at is not None,
        "created_at": conv.created_at.isoformat(),
        "last_activity_at": conv.updated_at.isoformat() if conv.updated_at else None,
        "shipment": {
            "status": shipment.status,
            "payment_mode": shipment.payment_mode,
            "cod_inr": round(shipment.cod_amount_paise / 100, 2),
            "attempted_at": shipment.attempted_at.isoformat() if shipment.attempted_at else None,
        },
        "messages": [
            {
                "id": str(m.id),
                "sender": m.sender,
                "text": m.body_masked,
                "language": m.language,
                "created_at": m.created_at.isoformat(),
            }
            for m in messages
        ],
        "actions": [
            {
                "id": str(a.id),
                "action_type": a.action_type,
                "status": a.status,
                "attempt_count": a.attempt_count,
                "last_error_code": a.last_error_code,
                "updated_at": a.updated_at.isoformat(),
            }
            for a in actions
        ],
        "timeline": [
            {
                "id": str(t.id),
                "event_type": t.event_type,
                "summary": t.summary_masked,
                "actor_type": t.actor_type,
                "created_at": t.created_at.isoformat(),
            }
            for t in timeline
        ],
    }


@router.post("/conversations/{conversation_id}/takeover")
def takeover_conversation(
    conversation_id: str,
    principal: OperatorPrincipal = Depends(require_ops_access),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    conv = db.execute(select(Conversation).where(Conversation.id == uuid.UUID(conversation_id))).scalar_one_or_none()
    if conv is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
    conv.human_takeover_at = now_utc()
    conv.state = ConversationState.HUMAN_TAKEOVER.value
    add_timeline_event(
        db,
        shipment_id=conv.shipment_id,
        conversation_id=conv.id,
        event_type="HUMAN_TAKEOVER",
        summary_masked=f"{principal.name} ({principal.role}) took over conversation; automation paused",
        actor_type="human",
        metadata_redacted={"operator_email": principal.email, "role": principal.role},
    )
    db.commit()
    return {"status": "taken_over", "state": conv.state}


@router.post("/conversations/{conversation_id}/release")
def release_conversation(
    conversation_id: str,
    principal: OperatorPrincipal = Depends(require_ops_access),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    conv = db.execute(select(Conversation).where(Conversation.id == uuid.UUID(conversation_id))).scalar_one_or_none()
    if conv is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
    if conv.opted_out_at is not None:
        raise HTTPException(status_code=409, detail="Cannot release opted-out conversation to automation")
    conv.human_takeover_at = None
    conv.state = ConversationState.WAITING_FOR_CUSTOMER.value
    add_timeline_event(
        db,
        shipment_id=conv.shipment_id,
        conversation_id=conv.id,
        event_type="HUMAN_RELEASED",
        summary_masked=f"{principal.name} ({principal.role}) released conversation back to automation",
        actor_type="human",
        metadata_redacted={"operator_email": principal.email, "role": principal.role},
    )
    db.commit()
    return {"status": "released", "state": conv.state}


@router.post("/conversations/{conversation_id}/messages")
async def send_human_message(
    conversation_id: str,
    payload: HumanMessageRequest,
    principal: OperatorPrincipal = Depends(require_ops_access),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    conv = db.execute(select(Conversation).where(Conversation.id == uuid.UUID(conversation_id))).scalar_one_or_none()
    if conv is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
    if conv.opted_out_at is not None:
        raise HTTPException(status_code=409, detail="Customer has opted out (STOP)")

    masked = mask_for_display(payload.text)
    db.add(
        Message(
            conversation_id=conv.id,
            sender=MessageSender.HUMAN.value,
            body_encrypted=encrypt_text(payload.text),
            body_masked=masked,
            language=conv.language,
            metadata_redacted={"operator_email": principal.email, "role": principal.role},
        )
    )
    add_timeline_event(
        db,
        shipment_id=conv.shipment_id,
        conversation_id=conv.id,
        event_type="HUMAN_MESSAGE",
        summary_masked=f"{principal.name} sent message",
        actor_type="human",
        metadata_redacted={"operator_email": principal.email, "role": principal.role},
    )
    db.commit()

    wa = WhatsAppClient()
    wa_status = "not_configured"
    if wa.is_configured():
        shipment = db.execute(select(Shipment).where(Shipment.id == conv.shipment_id)).scalar_one_or_none()
        if shipment and shipment.phone_encrypted:
            try:
                await wa.send_text_message(decrypt_text(shipment.phone_encrypted), payload.text)
                wa_status = "sent"
                add_timeline_event(
                    db,
                    shipment_id=conv.shipment_id,
                    conversation_id=conv.id,
                    event_type="WHATSAPP_MESSAGE_SENT",
                    summary_masked="Dispatched operator message to WhatsApp",
                    actor_type="human",
                )
            except Exception as exc:
                wa_status = "failed"
                add_timeline_event(
                    db,
                    shipment_id=conv.shipment_id,
                    conversation_id=conv.id,
                    event_type="WHATSAPP_MESSAGE_FAILED",
                    summary_masked=f"WhatsApp delivery failed ({type(exc).__name__})",
                    actor_type="system",
                )
            db.commit()

    return {"status": "sent", "text": masked, "whatsapp": wa_status}


@router.post("/shipments/{shipment_id}/contact")
async def contact_shipment(
    shipment_id: str,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        ship_uuid = uuid.UUID(shipment_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid shipment ID") from exc

    shipment = db.execute(select(Shipment).where(Shipment.id == ship_uuid)).scalar_one_or_none()
    if shipment is None:
        raise HTTPException(status_code=404, detail="Shipment not found")

    conv = await IngestionService().initiate_outreach_if_needed(
        db,
        shipment,
        tms_api_key=get_settings().tms_dev_api_key or None,
        send_whatsapp=True,
    )
    return {
        "status": "ok",
        "conversation_id": str(conv.id),
        "state": conv.state,
    }


@router.get("/channels/whatsapp/status")
def get_whatsapp_channel_status() -> dict[str, Any]:
    settings = get_settings()
    wa = WhatsAppClient()
    pid = settings.whatsapp_phone_number_id
    masked_pid = f"***{pid[-4:]}" if len(pid) >= 4 else ("***" if pid else None)
    return {
        "configured": wa.is_configured(),
        "access_token_configured": bool(settings.whatsapp_access_token),
        "phone_number_id_configured": bool(settings.whatsapp_phone_number_id),
        "app_secret_configured": bool(settings.whatsapp_app_secret),
        "webhook_verify_configured": bool(settings.whatsapp_verify_token),
        "api_version": settings.whatsapp_api_version,
        "phone_number_id_masked": masked_pid,
    }


@router.post("/channels/whatsapp/test")
async def test_whatsapp_channel(
    payload: WhatsAppTestRequest,
    principal: OperatorPrincipal = Depends(require_ops_access),
) -> dict[str, Any]:
    wa = WhatsAppClient()
    if not wa.is_configured():
        raise HTTPException(
            status_code=400,
            detail="WhatsApp Cloud API is not fully configured. Set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID in .env.",
        )
    try:
        resp = await wa.send_text_message(payload.to_phone, payload.message)
        return {"status": "sent", "provider_response": resp}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"WhatsApp API error: {type(exc).__name__}") from exc


@router.get("/metrics")
def get_ops_metrics(
    from_date: datetime | None = None,
    to_date: datetime | None = None,
    brand: str | None = None,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return MetricsService().compute_metrics(db, from_date=from_date, to_date=to_date, brand=brand)


@router.get("/brands")
def list_ops_brands(db: Session = Depends(get_db)) -> dict[str, Any]:
    brands = BrandService().list_brands(db)
    return {
        "items": [
            {
                "id": str(b.id),
                "name": b.name,
                "tone_config": b.tone_config,
                "allowed_languages": b.allowed_languages,
                "policy_config": b.policy_config,
                "has_tms_api_key": bool(b.tms_api_key_encrypted),
                "has_webhook_secret": bool(b.webhook_secret_encrypted),
            }
            for b in brands
        ]
    }


@router.post("/brands")
def upsert_ops_brand(
    payload: BrandUpsertRequest,
    principal: OperatorPrincipal = Depends(require_ops_lead),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    b = BrandService().upsert_brand(
        db,
        name=payload.name,
        tone_config=payload.tone_config,
        allowed_languages=payload.allowed_languages,
        policy_config=payload.policy_config,
        tms_api_key=payload.tms_api_key,
        webhook_secret=payload.webhook_secret,
    )
    return {
        "id": str(b.id),
        "name": b.name,
        "tone_config": b.tone_config,
        "allowed_languages": b.allowed_languages,
        "policy_config": b.policy_config,
        "has_tms_api_key": bool(b.tms_api_key_encrypted),
        "has_webhook_secret": bool(b.webhook_secret_encrypted),
    }


@router.get("/operators")
def list_operators(
    principal: OperatorPrincipal = Depends(require_ops_lead),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    users = db.execute(select(OperatorUser).order_by(OperatorUser.created_at.asc())).scalars().all()
    return {
        "items": [
            {
                "id": str(u.id),
                "email": u.email,
                "name": u.name,
                "role": u.role,
                "is_active": u.is_active,
                "created_at": u.created_at.isoformat(),
            }
            for u in users
        ]
    }


@router.post("/operators")
def create_operator(
    payload: OperatorCreateRequest,
    principal: OperatorPrincipal = Depends(require_ops_lead),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    email = payload.email.strip().lower()
    existing = db.execute(select(OperatorUser).where(OperatorUser.email == email)).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(status_code=409, detail="An operator with this email already exists")
    user = OperatorUser(
        email=email,
        name=payload.name.strip(),
        role=payload.role,
        password_hash=hash_password(payload.password),
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return {
        "id": str(user.id),
        "email": user.email,
        "name": user.name,
        "role": user.role,
        "is_active": user.is_active,
        "created_at": user.created_at.isoformat(),
    }


@router.patch("/operators/{operator_id}")
def update_operator(
    operator_id: str,
    payload: OperatorUpdateRequest,
    principal: OperatorPrincipal = Depends(require_ops_lead),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        op_uuid = uuid.UUID(operator_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid operator ID") from exc
    user = db.execute(select(OperatorUser).where(OperatorUser.id == op_uuid)).scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=404, detail="Operator not found")
    if payload.is_active is not None:
        if not payload.is_active and user.email == principal.email:
            raise HTTPException(status_code=400, detail="Cannot deactivate your own active session")
        user.is_active = payload.is_active
    if payload.role is not None:
        user.role = payload.role
    if payload.password is not None:
        user.password_hash = hash_password(payload.password)
    db.commit()
    db.refresh(user)
    return {
        "id": str(user.id),
        "email": user.email,
        "name": user.name,
        "role": user.role,
        "is_active": user.is_active,
        "created_at": user.created_at.isoformat(),
    }


@router.get("/poller/status")
def get_poller_status(db: Session = Depends(get_db)) -> dict[str, Any]:
    cursor = db.get(PollerCursor, "tms_ndr_open")
    return {
        "feed_name": "tms_ndr_open",
        "last_page_or_cursor": cursor.last_page_or_cursor if cursor else None,
        "last_success_at": cursor.last_success_at.isoformat() if cursor and cursor.last_success_at else None,
        "environment": get_settings().app_env,
    }


@router.post("/poller/trigger")
async def trigger_poller(
    payload: PollerTriggerRequest | None = None,
    principal: OperatorPrincipal = Depends(require_ops_lead),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    api_key = (payload.tms_api_key if payload else None) or get_settings().tms_dev_api_key
    if not api_key:
        raise HTTPException(status_code=400, detail="TMS API key required to trigger poller")
    count = await IngestionService().poll_open_ndrs(db, api_key=api_key, per_page=get_settings().ndr_per_page)
    return {"status": "ok", "ingested_count": count}


@router.post("/actions/{action_id}/retry")
async def retry_ops_action(action_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    try:
        action_uuid = uuid.UUID(action_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid action ID") from exc
    action = db.execute(select(Action).where(Action.id == action_uuid)).scalar_one_or_none()
    if action is None:
        raise HTTPException(status_code=404, detail="Action not found")
    updated = await retry_single_action(db, action)
    return {
        "id": str(updated.id),
        "action_type": updated.action_type,
        "status": updated.status,
        "attempt_count": updated.attempt_count,
        "last_error_code": updated.last_error_code,
    }


@router.post("/conversations/{conversation_id}/voice-call")
async def trigger_outbound_voice_call(
    conversation_id: str,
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
    shipment = db.execute(select(Shipment).where(Shipment.id == conv.shipment_id)).scalar_one()
    return await VoiceCallService().place_outbound_call(db, conv, shipment)


@router.get("/pincodes/{pincode}")
async def check_ops_pincode(
    pincode: str,
    tms_api_key: str | None = None,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    clean = pincode.strip()
    if len(clean) != 6 or not clean.isdigit():
        raise HTTPException(status_code=400, detail="Pincode must be a 6-digit number")
    api_key = tms_api_key or get_settings().tms_dev_api_key
    if not api_key:
        raise HTTPException(status_code=400, detail="TMS API key is required to check pincode serviceability")
    try:
        res = await TMSClient().check_pincode(api_key, clean, db=db)
        return res.model_dump()
    except TMSError as exc:
        raise HTTPException(status_code=exc.status_code or 502, detail=str(exc)) from exc
