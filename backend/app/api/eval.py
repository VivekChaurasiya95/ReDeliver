from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.integrations.tms.client import TMSError
from app.services.conversation_service import ConversationService

router = APIRouter(prefix="/api/eval", tags=["evaluator"])


class StartEvalConversationRequest(BaseModel):
    awb: str = Field(..., min_length=1)
    tms_api_key: str = Field(..., min_length=1)


class EvalMessageOut(BaseModel):
    text: str


class StartEvalConversationResponse(BaseModel):
    conversation_id: str
    messages: list[EvalMessageOut]


class SendEvalMessageRequest(BaseModel):
    text: str = Field(..., min_length=1)


class SendEvalMessageResponse(BaseModel):
    messages: list[EvalMessageOut]


@router.post("/conversations", response_model=StartEvalConversationResponse)
async def start_eval_conversation(
    payload: StartEvalConversationRequest,
    db: Session = Depends(get_db),
) -> StartEvalConversationResponse:
    service = ConversationService()
    try:
        conv_id, texts = await service.start_eval_conversation(
            db, awb=payload.awb, tms_api_key=payload.tms_api_key
        )
    except TMSError as exc:
        raise HTTPException(status_code=exc.status_code or 502, detail=str(exc)) from exc
    return StartEvalConversationResponse(
        conversation_id=conv_id,
        messages=[EvalMessageOut(text=t) for t in texts],
    )


@router.post("/conversations/{conversation_id}/messages", response_model=SendEvalMessageResponse)
async def send_eval_message(
    conversation_id: str,
    payload: SendEvalMessageRequest,
    db: Session = Depends(get_db),
) -> SendEvalMessageResponse:
    service = ConversationService()
    try:
        texts = await service.process_customer_message(
            db, conversation_id=conversation_id, text=payload.text
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail="Conversation not found") from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid conversation ID") from exc
    return SendEvalMessageResponse(messages=[EvalMessageOut(text=t) for t in texts])
