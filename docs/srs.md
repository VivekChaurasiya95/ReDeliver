# Software Requirements Specification

## 1. System context
The application integrates with Dellivery's sandbox TMS and provides a customer chat workflow plus an internal operations console. TMS remains the system of record for shipment delivery actions.

## 2. External interfaces
- TMS REST API: bearer auth; 30 requests/minute/key; paginated NDR feed; shipment read; reattempt/address/payment/RTO/opt-out writes; pincode serviceability.
- Evaluator REST API: exact endpoints in `api-specification.md`.
- LLM provider: language understanding and response generation only, behind a privacy gateway that removes direct identifiers.
- Browser UI: customer simulator and authenticated ops console.

## 3. Core functional requirements
1. Ingest and deduplicate NDRs.
2. Start conversations from AWB and dynamic TMS key.
3. Keep persistent conversation state across turns.
4. Detect language and reason-specific intent.
5. Validate proposed action against deterministic business rules.
6. Require customer confirmation before TMS write.
7. Execute idempotent write and record timeline.
8. Handle STOP, refusal, abuse, no-reply and human takeover.
9. Present live cases and operational metrics.

## 4. Data requirements
Persist tenant/brand config, NDR, shipment snapshot, conversation, messages, outcome, action intents, TMS attempts, timeline events, opt-out state and human takeover audit.

## 5. Error handling
- TMS 429: wait according to `Retry-After`; do not hot-loop.
- TMS 5xx/network error: bounded exponential backoff with jitter; writes reuse same idempotency key.
- TMS validation 4xx: do not retry blindly; explain safely or hand off.
- Unserviceable pincode: do not call address write; ask for another pincode or hand off.
- LLM failure: use safe deterministic template or hand off; never perform an unvalidated write.
- Database failure: fail closed for outbound messages and TMS writes.

## 6. Constraints
- Reattempt today through three days ahead in IST, excluding Sunday.
- Slots are `morning`, `afternoon`, `evening`.
- At most one reminder.
- No refund/discount/free-delivery promises.
- STOP must block future messages.
- PII must not be sent to third-party AI or logs.
