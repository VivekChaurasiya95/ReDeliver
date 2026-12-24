# High-Level Design

## Components
1. **Web UI:** customer-facing chat simulator and ops command center.
2. **FastAPI application:** evaluator API, chat API, ops API, auth.
3. **Domain layer:** NDR, conversation, outcome, action and policy models.
4. **Agent adapter:** provider-agnostic LLM interface, structured output validation.
5. **TMS adapter:** typed endpoint client and resilience middleware.
6. **Worker:** poller, reminder scheduler, outbox executor and reconciliation.
7. **PostgreSQL:** durable state, unique constraints, audit timeline.

## Main sequence: evaluator start
1. Evaluator submits AWB and `tms_api_key`.
2. Backend validates input and stores encrypted key reference scoped to conversation.
3. Backend fetches NDR/shipment from TMS.
4. Backend creates conversation and initial timeline event.
5. Agent creates reason-specific opening in detected/preferred language.
6. API returns conversation id and message list.

## Main sequence: customer message
1. Persist customer message.
2. Check opt-out, human takeover, closed state and abuse/refusal policy.
3. Redact PII and send safe context to agent.
4. Validate structured intent with deterministic policy.
5. Ask follow-up or confirmation if required.
6. If confirmed, persist action intent and idempotency key.
7. Execute TMS write; verify state if response is ambiguous.
8. Persist result and timeline.
9. Return agent message only after required action processing is complete.

## Main sequence: address correction
1. Collect house number/line1, landmark, city and pincode.
2. Validate required fields.
3. Call `GET /v1/pincodes/{pincode}`.
4. If serviceable, summarize masked/careful correction and ask customer to confirm.
5. On confirmation, call `POST /v1/shipments/{awb}/address`.
6. Record address update result; never send raw address to LLM/logs.

## Main sequence: reattempt
1. Collect desired date and slot.
2. Validate IST date window and Sunday exclusion.
3. Confirm date and slot with customer.
4. Create one logical action with stable idempotency key.
5. Call reattempt endpoint; never create a second logical booking after timeout without reconciliation.

## Main sequence: STOP
1. Detect STOP variants and explicit opt-out intent.
2. Persist local suppression immediately.
3. Call TMS opt-out endpoint using idempotency key.
4. Send at most one compliant acknowledgement if policy permits; never send any further messages.
5. Ops sees opted-out state and reason.
