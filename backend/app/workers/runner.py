"""
Unified background worker entrypoint:
    python -m app.workers.runner
Runs NDR poller, outbox retries, UNKNOWN action reconciliation, and 1-reminder/no_reply checks.
"""
import asyncio
import logging

from sqlalchemy import select

from app.core.config import get_settings
from app.core.logging import configure_logging
from app.db.models import Brand
from app.db.session import SessionLocal
from app.services.brand_service import BrandService
from app.services.ingestion_service import IngestionService
from app.workers.outbox import process_outbox
from app.workers.reconcile import reconcile_unknown_actions
from app.workers.reminders import process_reminders_and_dispatch_whatsapp
from app.workers.retention import anonymize_expired_pii

logger = logging.getLogger(__name__)


async def run_worker_cycle() -> None:
    settings = get_settings()
    db = SessionLocal()
    try:
        ingestion = IngestionService()
        brand_service = BrandService()
        polled_keys: set[str] = set()

        # Poll each configured multi-tenant brand TMS key
        brands = db.execute(select(Brand).where(Brand.tms_api_key_encrypted.is_not(None))).scalars().all()
        for brand in brands:
            key = brand_service.get_brand_tms_key(brand)
            if key and key not in polled_keys:
                polled_keys.add(key)
                await ingestion.poll_open_ndrs(db, api_key=key, per_page=settings.ndr_per_page)

        # Fallback / dev TMS key
        if settings.tms_dev_api_key and settings.tms_dev_api_key not in polled_keys:
            await ingestion.poll_open_ndrs(
                db, api_key=settings.tms_dev_api_key, per_page=settings.ndr_per_page
            )

        await reconcile_unknown_actions(db)
        await process_outbox(db)
        await process_reminders_and_dispatch_whatsapp(db)
        anonymize_expired_pii(db)
    except Exception as exc:
        logger.warning("Worker cycle error: %s", type(exc).__name__)
    finally:
        db.close()


async def main() -> None:
    settings = get_settings()
    configure_logging(settings.log_level)
    logger.info("Starting ReDeliver background worker")
    while True:
        await run_worker_cycle()
        await asyncio.sleep(settings.ndr_poll_interval_seconds)


if __name__ == "__main__":
    asyncio.run(main())
