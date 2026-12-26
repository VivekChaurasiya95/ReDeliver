import asyncio
import logging

from app.core.config import get_settings
from app.db.session import SessionLocal
from app.services.ingestion_service import IngestionService

logger = logging.getLogger(__name__)


async def run_poller_forever() -> None:
    settings = get_settings()
    service = IngestionService()
    while True:
        if settings.tms_dev_api_key:
            db = SessionLocal()
            try:
                count = await service.poll_open_ndrs(
                    db, api_key=settings.tms_dev_api_key, per_page=settings.ndr_per_page
                )
                logger.info("Polled %d open NDR records", count)
            except Exception as exc:
                logger.warning("Poller cycle error: %s", type(exc).__name__)
            finally:
                db.close()
        await asyncio.sleep(settings.ndr_poll_interval_seconds)
