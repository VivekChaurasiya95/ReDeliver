from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.services.metrics_service import MetricsService

router = APIRouter(tags=["health"])


@router.get("/health/live")
def health_live() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/health/ready")
def health_ready(db: Session = Depends(get_db)) -> dict[str, str]:
    try:
        db.execute(text("SELECT 1"))
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Database unavailable") from exc
    return {"status": "ready"}


@router.get("/api/public/summary")
def public_platform_summary(db: Session = Depends(get_db)) -> dict[str, Any]:
    """Return aggregate non-PII operational metrics for the product landing page."""
    m = MetricsService().compute_metrics(db)
    return {
        "total_shipments": m["total_shipments"],
        "contacted": m["contacted"],
        "resolved": m["resolved"],
        "rescued": m["rescued"],
        "rescue_rate_pct": m["rescue_rate_pct"],
        "median_time_to_resolve_minutes": m["median_time_to_resolve_minutes"],
    }
