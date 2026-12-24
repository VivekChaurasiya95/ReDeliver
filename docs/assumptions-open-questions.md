# Assumptions and Open Questions

## Explicitly documented
- TMS base URL and routes as captured in `tms-integration.md`.
- 30 requests/minute/key; 429 has `Retry-After`; 5xx can be retried.
- Feed is paginated; `next_page` null indicates end.
- Webhooks can drop events; poll regardless.
- Writes accept `Idempotency-Key`.
- Reattempt dates are today through 3 days ahead in IST, excluding Sunday.
- Pincode serviceability must be checked before address write.
- One reminder maximum.
- No refund/discount/free delivery promises.
- STOP must prevent further messages.

## Verify in sandbox
- Exact success and error response JSON for every endpoint.
- Whether NDR `?awb=` response is an object or collection.
- Whether opt-out is customer-, phone-, AWB- or shipment-scoped.
- Exact webhook payload and authentication/signature behavior.
- Whether idempotency keys are retained indefinitely or for a finite period.
- Exact semantics of `note` and `reason`.
- Whether address write requires additional fields beyond those listed.
- How to verify prepaid payment completion.
- Whether TMS key creation response contains tenant metadata required by app.

## Client decisions needed
- Reminder delay/window.
- Definition of rescued shipment and rescue-rate denominator.
- PII retention and deletion policy.
- Redirect workflow for wrong recipient.
- Human desk SLA and notification mechanism.
- Whether the customer chat simulator is demo-only or will connect to an approved messaging provider.
- Brand-specific language/tone/action restrictions.
