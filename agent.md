# Coding Agent Instructions — Dellivery NDR Rescue

You are implementing a production-minded FDE pilot. Follow these instructions before changing code.

## 1. Mandatory reading

Read, in order:
- `README.md`
- `docs/discovery.md`
- `docs/prd.md`
- `docs/architecture.md`
- `docs/tms-integration.md`
- `docs/api-specification.md`
- `docs/agent-behavior.md`
- `docs/safety-security.md`
- `docs/database.md`
- `docs/testing-evaluation.md`

## 2. Non-negotiable requirements

1. Preserve the exact evaluator routes and request/response shapes:
   - `POST /api/eval/conversations`
   - `POST /api/eval/conversations/{id}/messages`
2. Conversation creation accepts `{"awb":"...","tms_api_key":"..."}`. Store the supplied key securely for that conversation/session and use it for every TMS read/write in that flow. Never rely only on `.env`.
3. Conversation message accepts `{"text":"..."}` and must not return until the agent turn and any required TMS write-back have completed. Return `{"messages":[{"text":"..."}]}`.
4. TMS writes must include a stable `Idempotency-Key`. Retries for the same logical action must reuse the exact same key.
5. Enforce 30 requests/minute/key, honour `Retry-After`, and retry transient 5xx responses with bounded exponential backoff and jitter.
6. Poll the NDR feed even if webhooks are enabled. Webhooks can drop events.
7. Never double-book a reattempt. Use a DB uniqueness/lock strategy plus TMS idempotency.
8. Validate pincode serviceability before address write.
9. Reattempt date must be today through three days ahead in IST, excluding Sunday. Slots are exactly `morning`, `afternoon`, `evening`.
10. One reminder maximum. Then hand off to ops.
11. STOP means call the TMS opt-out endpoint and never send another message for that customer/shipment contact.
12. No refunds, discounts, free-delivery promises, or invented courier commitments.
13. Do not send phone numbers, addresses, landmarks, or direct identifiers to an external LLM. Do not log raw PII.
14. If the customer says they never ordered it and continues to insist, mark RTO; do not argue.
15. Abusive customer: politely close and stop the automated exchange.
16. Respect `CUSTOMER_REFUSED`, `ADDRESS_ISSUE`, `CUSTOMER_NOT_REACHABLE`, `FUTURE_DELIVERY_REQUESTED`, and `COD_NOT_READY` as exact reason codes.

## 3. Do not invent the TMS contract

Use only the paths, methods, request fields, auth and limits documented in `docs/tms-integration.md`. Response schemas not shown there must be discovered by calling the sandbox and documented from observed responses. Never assume a successful HTTP status alone means the state was updated: verify with a shipment read when appropriate.

## 4. Implementation principles

- Keep business rules deterministic and testable; use the LLM for language understanding/generation, not policy decisions.
- Use typed Pydantic request/response models.
- Persist conversation state and action intents before external side effects.
- Use an outbox/action table or equivalent so TMS writes can be retried safely.
- Separate customer-visible messages from internal audit events.
- Use UTC for stored timestamps and IST for user-facing dates and scheduling rules.
- Store money in integer paise or decimal INR; never use binary float for accounting.
- Use migrations; do not rely on an ephemeral local SQLite database.
- Make errors observable without exposing PII or credentials.
- Keep UI states honest: show queued, retrying, failed, confirmed, and human-taken-over distinctly.

## 5. Working style

- Inspect the existing repository before scaffolding or replacing files.
- Implement in small vertical slices; run tests after each slice.
- Do not delete existing working functionality without a reason.
- Add tests for every safety-critical rule and every TMS write.
- Keep `.env` secrets out of git. Never print API keys in terminal logs.
- Update relevant docs when implementation decisions change.
- Do not mark a feature complete unless the backend behavior, UI state, and tests agree.

## 6. Definition of done

The build is not done until:
- Evaluator routes work with dynamically supplied TMS keys.
- English, Hinglish, Hindi and Tamil sample conversations are evaluated.
- Each successful outcome is reflected in the TMS and shipment timeline.
- STOP, no-reply, refusal, unserviceable pincode, TMS timeout and duplicate-message cases are tested.
- Ops can inspect a shipment, view the conversation, take over, and see the metrics.
- No raw PII is sent to the LLM or written to logs.
