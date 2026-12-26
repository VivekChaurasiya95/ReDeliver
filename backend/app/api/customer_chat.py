import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import mask_awb
from app.db.models import Conversation, Message, Shipment, TimelineEvent
from app.db.session import get_db
from app.integrations.tms.client import TMSError
from app.services.conversation_service import ConversationService

router = APIRouter(prefix="/api", tags=["customer_chat"])


class StartChatRequest(BaseModel):
    awb: str = Field(..., min_length=1)
    tms_api_key: str | None = None


class ChatMessageRequest(BaseModel):
    text: str = Field(..., min_length=1)


@router.post("/conversations/start")
async def start_customer_chat(payload: StartChatRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    api_key = payload.tms_api_key or get_settings().tms_dev_api_key
    if not api_key:
        raise HTTPException(status_code=400, detail="TMS API key is required")
    service = ConversationService()
    try:
        conv_id, texts = await service.start_eval_conversation(db, awb=payload.awb, tms_api_key=api_key)
    except TMSError as exc:
        raise HTTPException(status_code=exc.status_code or 502, detail=str(exc)) from exc
    return {"conversation_id": conv_id, "messages": [{"text": t} for t in texts]}


@router.post("/conversations/{conversation_id}/messages")
async def send_customer_chat_message(
    conversation_id: str,
    payload: ChatMessageRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    service = ConversationService()
    try:
        texts = await service.process_customer_message(db, conversation_id=conversation_id, text=payload.text)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail="Conversation not found") from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid conversation ID") from exc
    return {"messages": [{"text": t} for t in texts]}


@router.get("/conversations/{conversation_id}")
def get_customer_chat(conversation_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    try:
        conv_uuid = uuid.UUID(conversation_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid conversation ID") from exc
    conv = db.execute(select(Conversation).where(Conversation.id == conv_uuid)).scalar_one_or_none()
    if conv is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
    shipment = db.execute(select(Shipment).where(Shipment.id == conv.shipment_id)).scalar_one()
    messages = db.execute(
        select(Message).where(Message.conversation_id == conv.id).order_by(Message.created_at.asc())
    ).scalars().all()
    return {
        "conversation_id": str(conv.id),
        "awb_masked": mask_awb(shipment.awb),
        "state": conv.state,
        "language": conv.language,
        "outcome": conv.outcome,
        "opted_out": conv.opted_out_at is not None,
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
    }


@router.get("/shipments/{awb}/timeline")
def get_shipment_timeline(awb: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    shipment = db.execute(select(Shipment).where(Shipment.awb == awb)).scalar_one_or_none()
    if shipment is None:
        raise HTTPException(status_code=404, detail="Shipment not found")
    events = db.execute(
        select(TimelineEvent)
        .where(TimelineEvent.shipment_id == shipment.id)
        .order_by(TimelineEvent.created_at.asc())
    ).scalars().all()
    return {
        "awb_masked": mask_awb(shipment.awb),
        "brand": shipment.brand_name,
        "reason_code": shipment.reason_code,
        "status": shipment.status,
        "timeline": [
            {
                "id": str(e.id),
                "event_type": e.event_type,
                "summary": e.summary_masked,
                "actor_type": e.actor_type,
                "created_at": e.created_at.isoformat(),
            }
            for e in events
        ],
    }
