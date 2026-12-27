from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.models import Brand
from app.db.session import get_db
from app.integrations.tms.schemas import NDREvent
from app.services.brand_service import BrandService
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
    brand_service = BrandService()
    brand = None
    if payload.data.brand:
        brand = db.execute(select(Brand).where(Brand.name == payload.data.brand.strip())).scalar_one_or_none()

    expected_secret = brand_service.get_brand_webhook_secret(brand) or settings.webhook_secret
    if expected_secret and x_webhook_secret != expected_secret:
        raise HTTPException(status_code=401, detail="Invalid webhook secret")

    service = IngestionService()
    shipment = service.upsert_ndr_event(db, payload.data)
    tms_key = brand_service.get_brand_tms_key(brand) or settings.tms_dev_api_key or None
    await service.initiate_outreach_if_needed(
        db,
        shipment,
        tms_api_key=tms_key,
    )
    return {"status": "accepted", "awb": shipment.awb}
