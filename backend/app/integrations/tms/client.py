import asyncio
import logging
from typing import Any

import httpx
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import mask_awb
from app.integrations.tms.limiter import PerKeyRateLimiter
from app.integrations.tms.retry import compute_backoff_seconds, parse_retry_after
from app.integrations.tms.schemas import NDREvent, NDRListResponse, PincodeResponse, ShipmentResponse

logger = logging.getLogger(__name__)


class TMSError(Exception):
    def __init__(self, message: str, status_code: int | None = None, ambiguous: bool = False):
        super().__init__(message)
        self.status_code = status_code
        self.ambiguous = ambiguous


class TMSClient:
    """
    Dellivery TMS HTTP client.
    - Uses per-conversation `api_key` explicitly on every request.
    - Enforces 30 RPM per key via PerKeyRateLimiter.
    - Honours Retry-After on 429 and retries transient 5xx with bounded jittered backoff.
    - Preserves identical Idempotency-Key across retries of a write operation.
    """

    def __init__(
        self,
        base_url: str | None = None,
        limiter: PerKeyRateLimiter | None = None,
        max_retries: int = 3,
        timeout_seconds: float = 15.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ):
        self.base_url = (base_url or get_settings().tms_base_url).rstrip("/")
        self.limiter = limiter or PerKeyRateLimiter()
        self.max_retries = max_retries
        self.timeout_seconds = timeout_seconds
        self._transport = transport

    async def _request(
        self,
        method: str,
        path: str,
        api_key: str,
        *,
        params: dict[str, Any] | None = None,
        json_body: dict[str, Any] | None = None,
        idempotency_key: str | None = None,
        db: Session | None = None,
    ) -> dict[str, Any]:
        if not api_key:
            raise TMSError("Missing TMS API key", status_code=401)

        headers = {
            "Authorization": f"Bearer {api_key}",
            "Accept": "application/json",
        }
        if json_body is not None:
            headers["Content-Type"] = "application/json"
        if idempotency_key is not None:
            headers["Idempotency-Key"] = idempotency_key

        is_write = method.upper() in {"POST", "PUT", "PATCH", "DELETE"}
        last_exc: Exception | None = None

        async with httpx.AsyncClient(
            base_url=self.base_url,
            timeout=self.timeout_seconds,
            transport=self._transport,
        ) as client:
            for attempt in range(self.max_retries + 1):
                await self.limiter.acquire(api_key, db=db)
                try:
                    resp = await client.request(
                        method,
                        path,
                        params=params,
                        json=json_body,
                        headers=headers,
                    )
                except (httpx.TimeoutException, httpx.TransportError) as exc:
                    last_exc = exc
                    if attempt < self.max_retries and (not is_write or idempotency_key is not None):
                        delay = compute_backoff_seconds(attempt)
                        logger.warning("TMS %s %s network/timeout retry=%s delay=%.2fs", method, path, attempt + 1, delay)
                        await asyncio.sleep(delay)
                        continue
                    raise TMSError(
                        f"TMS request timed out or failed: {type(exc).__name__}",
                        ambiguous=is_write,
                    ) from exc

                if resp.status_code == 429:
                    if attempt < self.max_retries:
                        delay = parse_retry_after(resp.headers.get("Retry-After"))
                        logger.warning("TMS 429 rate limited on %s %s; sleeping %.2fs", method, path, delay)
                        await asyncio.sleep(delay)
                        continue
                    raise TMSError("TMS rate limit exceeded", status_code=429)

                if 500 <= resp.status_code < 600:
                    if attempt < self.max_retries and (not is_write or idempotency_key is not None):
                        delay = compute_backoff_seconds(attempt)
                        logger.warning("TMS %s on %s %s; retry=%s delay=%.2fs", resp.status_code, method, path, attempt + 1, delay)
                        await asyncio.sleep(delay)
                        continue
                    raise TMSError(
                        f"TMS server error {resp.status_code}",
                        status_code=resp.status_code,
                        ambiguous=is_write,
                    )

                if 400 <= resp.status_code < 500:
                    raise TMSError(f"TMS client error {resp.status_code}", status_code=resp.status_code)

                if not resp.content:
                    return {}
                return resp.json()

        raise TMSError(f"TMS request failed after retries: {last_exc}", ambiguous=is_write)

    async def get_ndr_page(
        self,
        api_key: str,
        *,
        status: str = "open",
        page: int = 1,
        per_page: int = 50,
        db: Session | None = None,
    ) -> NDRListResponse:
        data = await self._request(
            "GET",
            "/v1/ndr",
            api_key,
            params={"status": status, "page": page, "per_page": per_page},
            db=db,
        )
        return NDRListResponse.model_validate(data)

    async def get_ndr_by_awb(self, api_key: str, awb: str, db: Session | None = None) -> NDREvent | None:
        data = await self._request("GET", "/v1/ndr", api_key, params={"awb": awb}, db=db)
        parsed = NDRListResponse.model_validate(data)
        return parsed.data[0] if parsed.data else None

    async def get_shipment(self, api_key: str, awb: str, db: Session | None = None) -> ShipmentResponse:
        logger.info("Fetching shipment %s", mask_awb(awb))
        data = await self._request("GET", f"/v1/shipments/{awb}", api_key, db=db)
        return ShipmentResponse.model_validate(data)

    async def check_pincode(self, api_key: str, pincode: str, db: Session | None = None) -> PincodeResponse:
        data = await self._request("GET", f"/v1/pincodes/{pincode}", api_key, db=db)
        return PincodeResponse.model_validate(data)

    async def schedule_reattempt(
        self,
        api_key: str,
        awb: str,
        *,
        date_str: str,
        slot: str,
        note: str,
        idempotency_key: str,
        db: Session | None = None,
    ) -> dict[str, Any]:
        return await self._request(
            "POST",
            f"/v1/shipments/{awb}/reattempt",
            api_key,
            json_body={"date": date_str, "slot": slot, "note": note},
            idempotency_key=idempotency_key,
            db=db,
        )

    async def update_address(
        self,
        api_key: str,
        awb: str,
        *,
        line1: str,
        landmark: str,
        city: str,
        pincode: str,
        idempotency_key: str,
        db: Session | None = None,
    ) -> dict[str, Any]:
        return await self._request(
            "POST",
            f"/v1/shipments/{awb}/address",
            api_key,
            json_body={"line1": line1, "landmark": landmark, "city": city, "pincode": pincode},
            idempotency_key=idempotency_key,
            db=db,
        )

    async def convert_to_prepaid(
        self,
        api_key: str,
        awb: str,
        *,
        idempotency_key: str,
        db: Session | None = None,
    ) -> dict[str, Any]:
        return await self._request(
            "POST",
            f"/v1/shipments/{awb}/payment-mode",
            api_key,
            json_body={"mode": "prepaid"},
            idempotency_key=idempotency_key,
            db=db,
        )

    async def mark_rto(
        self,
        api_key: str,
        awb: str,
        *,
        reason: str,
        idempotency_key: str,
        db: Session | None = None,
    ) -> dict[str, Any]:
        return await self._request(
            "POST",
            f"/v1/shipments/{awb}/rto",
            api_key,
            json_body={"reason": reason},
            idempotency_key=idempotency_key,
            db=db,
        )

    async def opt_out(
        self,
        api_key: str,
        awb: str,
        *,
        idempotency_key: str,
        db: Session | None = None,
    ) -> dict[str, Any]:
        return await self._request(
            "POST",
            f"/v1/shipments/{awb}/opt-out",
            api_key,
            json_body={},
            idempotency_key=idempotency_key,
            db=db,
        )

    async def register_webhook(
        self,
        api_key: str,
        url: str,
        *,
        db: Session | None = None,
    ) -> dict[str, Any]:
        return await self._request(
            "POST",
            "/v1/webhooks",
            api_key,
            json_body={"url": url},
            db=db,
        )
