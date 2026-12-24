# Dellivery TMS Integration Contract

**This document is the sole TMS integration reference for this project.** It reflects the API details supplied for the Dellivery sandbox. Do not substitute generic TMS documentation.

## Base URL and authentication

- Sandbox base URL: `https://d2fx6o52qv8n2b.cloudfront.net`
- API documentation is served at `/`.
- Header: `Authorization: Bearer <key>`
- Create a sandbox key: `POST /v1/sandbox/tenants` with JSON body `{"name":"<tenant name>"}`.
- Evaluator provides `tms_api_key` dynamically when starting a conversation. Use that key for all TMS calls in that conversation. A server default may be used only for local development, never to override a supplied evaluator key.

## Rate limits and resilience

- Limit: **30 requests per minute per key**.
- On `429`, response includes `Retry-After`; honour it.
- Service is flaky; retry transient `5xx` responses.
- Writes accept an `Idempotency-Key` header.
- Use bounded exponential backoff with jitter for 5xx/network errors.
- Do not retry non-transient 4xx responses blindly.
- Keep all retries within the same logical action and reuse the same idempotency key.
- Use a shared, DB-backed or distributed per-key limiter so API workers do not collectively exceed 30 RPM.

## Endpoints

| Method | Path | Request / query | Purpose |
|---|---|---|---|
| GET | `/v1/ndr?status=open\|closed&page=1&per_page=50` | `status`, `page`, `per_page`; `?awb=` for one | NDR feed; paginated; `next_page` is null at end |
| GET | `/v1/shipments/{awb}` | AWB path | Shipment status and timeline |
| POST | `/v1/shipments/{awb}/reattempt` | `{"date":"YYYY-MM-DD","slot":"morning\|afternoon\|evening","note":"..."}` | Schedule reattempt |
| POST | `/v1/shipments/{awb}/address` | `{"line1":"...","landmark":"...","city":"...","pincode":"..."}` | Update delivery address |
| POST | `/v1/shipments/{awb}/payment-mode` | `{"mode":"prepaid"}` | Switch COD to prepaid; TMS sends payment link |
| POST | `/v1/shipments/{awb}/rto` | `{"reason":"..."}` | Confirm RTO |
| POST | `/v1/shipments/{awb}/opt-out` | `{}` | Register opt-out |
| GET | `/v1/pincodes/{pincode}` | Pincode path | Check serviceability; must be used before address write |
| POST | `/v1/webhooks` | `{"url":"..."}` | Register webhook for `ndr.created` |
| POST | `/v1/sandbox/ndr` | `{"reason_code":"...","language":"...","customer_name":"..."}` | Create a fresh NDR for testing |

## NDR feed details

- Feed is paginated, 50 records per page by default/expected.
- Follow `next_page` until null.
- Poll even if webhook is registered because webhook delivery can be lost.
- Deduplicate ingested records by stable NDR identity and/or AWB according to observed data.
- `?awb=` is available for single-record lookup.

## Reattempt constraints

- Date range: today through 3 days ahead, inclusive, calculated in IST.
- Sunday is not allowed.
- Slots must be one of `morning`, `afternoon`, `evening`.
- Never double-book.
- A customer confirmation is required before creating a reattempt.
- On ambiguous timeout, read shipment status/timeline before deciding whether a new write is needed.

## Address correction

- Collect house number/address line, landmark, city and pincode.
- Call `GET /v1/pincodes/{pincode}` before address write.
- If not serviceable, do not call address write. Ask for a different pincode or hand off.
- Only after customer confirms the corrected details, call address write.

## Prepaid conversion

- Use `POST /v1/shipments/{awb}/payment-mode` with `{"mode":"prepaid"}`.
- TMS sends the payment link.
- Never claim payment succeeded until the system has evidence. Do not offer discounts or other incentives.

## STOP / opt-out

- Call `POST /v1/shipments/{awb}/opt-out` with `{}`.
- Immediately persist local suppression so no further automated reminder/message is sent, even if TMS is temporarily unavailable.
- Retry the opt-out write safely with a stable idempotency key.
- Do not resume messaging after a later non-STOP customer message unless a formally approved re-consent flow exists; none is in pilot scope.

## Response schemas and verification

The supplied contract names endpoints and request bodies but does not fully specify response JSON fields or all error bodies. **Verify actual response shapes against the sandbox** before defining strict response models. Capture redacted fixtures for success, 429, validation error, 5xx and timeout cases. Do not assume undocumented fields or status transitions.

## TMS client acceptance checklist

- [ ] Bearer auth is applied to every request.
- [ ] Per-conversation key takes precedence over any development key.
- [ ] Per-key rate limiter enforces 30 RPM across workers.
- [ ] `Retry-After` is honoured.
- [ ] 5xx/network retries are bounded.
- [ ] Every write includes a stable `Idempotency-Key`.
- [ ] Pagination follows `next_page`.
- [ ] Poller runs even with webhook enabled.
- [ ] Pincode check precedes address write.
- [ ] Shipment read/reconciliation handles ambiguous writes.
- [ ] Raw keys and PII are never logged.
