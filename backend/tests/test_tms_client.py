import httpx
import pytest

from app.integrations.tms.client import TMSClient, TMSError
from app.integrations.tms.limiter import PerKeyRateLimiter


@pytest.mark.asyncio
async def test_tms_client_429_and_5xx_retries_preserve_idempotency_key():
    calls: list[tuple[str, str, str | None, str | None]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append((
            request.method,
            request.url.path,
            request.headers.get("Authorization"),
            request.headers.get("Idempotency-Key"),
        ))
        if len(calls) == 1:
            return httpx.Response(429, headers={"Retry-After": "0.1"})
        if len(calls) == 2:
            return httpx.Response(503, json={"error": "flaky"})
        return httpx.Response(200, json={"ok": True, "awb": "DLV123"})

    client = TMSClient(
        base_url="https://sandbox.example",
        limiter=PerKeyRateLimiter(max_rpm=30),
        max_retries=3,
        transport=httpx.MockTransport(handler),
    )

    res = await client.schedule_reattempt(
        "dynamic_eval_key_99",
        "DLV123",
        date_str="2026-12-25",
        slot="morning",
        note="Customer confirmed",
        idempotency_key="ndr-rescue:conv1:reattempt:1",
    )
    assert res["ok"] is True
    assert len(calls) == 3
    for _, _, auth, idem in calls:
        assert auth == "Bearer dynamic_eval_key_99"
        assert idem == "ndr-rescue:conv1:reattempt:1"


@pytest.mark.asyncio
async def test_tms_client_timeout_marks_write_ambiguous():
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("timed out")

    client = TMSClient(
        base_url="https://sandbox.example",
        limiter=PerKeyRateLimiter(max_rpm=30),
        max_retries=1,
        transport=httpx.MockTransport(handler),
    )

    with pytest.raises(TMSError) as exc_info:
        await client.convert_to_prepaid(
            "dynamic_eval_key_99",
            "DLV123",
            idempotency_key="ndr-rescue:conv1:prepaid:1",
        )
    assert exc_info.value.ambiguous is True


@pytest.mark.asyncio
async def test_tms_client_get_ndr_by_awb_and_pincode():
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/v1/ndr":
            return httpx.Response(
                200,
                json={
                    "data": [
                        {
                            "ndr_id": "NDR1",
                            "awb": "DLV123",
                            "brand": "Wakefit",
                            "reason_code": "ADDRESS_ISSUE",
                            "payment_mode": "COD",
                            "cod_amount": 499,
                        }
                    ],
                    "page": 1,
                    "per_page": 1,
                    "total": 1,
                    "next_page": None,
                },
            )
        if request.url.path == "/v1/pincodes/400013":
            return httpx.Response(200, json={"pincode": "400013", "valid": True, "serviceable": True})
        return httpx.Response(404)

    client = TMSClient(
        base_url="https://sandbox.example",
        limiter=PerKeyRateLimiter(max_rpm=30),
        transport=httpx.MockTransport(handler),
    )
    ndr = await client.get_ndr_by_awb("k1", "DLV123")
    assert ndr is not None
    assert ndr.awb == "DLV123"
    assert ndr.reason_code == "ADDRESS_ISSUE"

    pin = await client.check_pincode("k1", "400013")
    assert pin.serviceable is True
