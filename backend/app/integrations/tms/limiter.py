import asyncio
import time
from datetime import datetime, timezone

from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.core.security import hmac_fingerprint
from app.db.models import TMSRateLimitBucket

MAX_RPM_PER_KEY = 30


class RateLimitExceededError(Exception):
    def __init__(self, retry_after_seconds: float):
        self.retry_after_seconds = retry_after_seconds
        super().__init__(f"Per-key 30 RPM rate limit reached; retry in {retry_after_seconds:.2f}s")


class PerKeyRateLimiter:
    """
    Enforces 30 requests/minute per TMS API key.
    Uses PostgreSQL `tms_rate_limit_buckets` when a DB session is provided so multiple
    workers share the same per-key budget, with an in-memory fallback for unit tests.
    """

    def __init__(self, max_rpm: int = MAX_RPM_PER_KEY):
        self.max_rpm = max_rpm
        self._memory_windows: dict[str, tuple[int, int]] = {}
        self._lock = asyncio.Lock()

    def _current_window(self) -> tuple[datetime, int, float]:
        now = time.time()
        window_epoch = int(now // 60) * 60
        window_dt = datetime.fromtimestamp(window_epoch, tz=timezone.utc)
        seconds_remaining = max(0.1, (window_epoch + 60) - now)
        return window_dt, window_epoch, seconds_remaining

    async def acquire(self, api_key: str, db: Session | None = None) -> None:
        fingerprint = hmac_fingerprint(api_key)
        while True:
            window_dt, window_epoch, wait_seconds = self._current_window()
            if db is not None and db.bind is not None and db.bind.dialect.name == "postgresql":
                stmt = (
                    pg_insert(TMSRateLimitBucket)
                    .values(
                        credential_fingerprint=fingerprint,
                        window_start=window_dt,
                        request_count=1,
                    )
                    .on_conflict_do_update(
                        index_elements=["credential_fingerprint", "window_start"],
                        set_={"request_count": TMSRateLimitBucket.request_count + 1},
                    )
                    .returning(TMSRateLimitBucket.request_count)
                )
                count = db.execute(stmt).scalar_one()
                db.commit()
                if count <= self.max_rpm:
                    return
            else:
                async with self._lock:
                    prev_epoch, prev_count = self._memory_windows.get(fingerprint, (window_epoch, 0))
                    if prev_epoch != window_epoch:
                        prev_count = 0
                    new_count = prev_count + 1
                    self._memory_windows[fingerprint] = (window_epoch, new_count)
                    if new_count <= self.max_rpm:
                        return
            await asyncio.sleep(min(wait_seconds, 2.0))
