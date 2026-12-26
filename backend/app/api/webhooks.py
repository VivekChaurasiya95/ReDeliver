from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.session import get_db
from app.integrations.tms.schemas import NDREvent
from app.services.ingestion_service import IngestionService

router = APIRouter(prefix="/api/webhooks", tags=["webhooks"])


class TMSWebhookPayload(BaseModel):
    event: str
    data: NDREvent


@router.post("/tms")
async def receive_tms_webhook(
    payload: TMSWebhookPayload,
    x_webhook_secret: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    settings = get_settings()
    expected_secret = settings.webhook_secret
    if expected_secret and x_webhook_secret != expected_secret:
        raise HTTPException(status_code=401, detail="Invalid webhook secret")
    service = IngestionService()
    shipment = service.upsert_ndr_event(db, payload.data)
    await service.initiate_outreach_if_needed(
        db,
        shipment,
        tms_api_key=settings.tms_dev_api_key or None,
    )
    return {"status": "accepted", "awb": shipment.awb}
