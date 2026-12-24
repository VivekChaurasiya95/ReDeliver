# Product Requirements Document

## 1. Product summary

Dellivery NDR Rescue is an AI-assisted NDR resolution workflow. It starts from an NDR event, contacts the customer in their language, resolves an eligible delivery issue, writes the result to the TMS, and exposes the full operational state to the NDR desk.

## 2. Personas and jobs

- Customer: understand why delivery failed and choose a workable next step.
- Desk agent: identify unresolved or risky cases and take control.
- Ops lead: reduce RTO, improve reattempt success and monitor unit economics.
- TMS: receive valid, idempotent updates without duplicate courier work.

## 3. Functional requirements

### FR-01 NDR ingestion
- Read open NDR records using `GET /v1/ndr` with pagination (`per_page=50`).
- Persist each NDR id/AWB uniquely.
- Poll continuously; webhooks are an acceleration path, not the only path.
- Allow lookup by AWB for evaluator conversation startup.

### FR-02 Conversation start
- Load shipment/NDR details from TMS using the supplied per-conversation key.
- Create persistent conversation and event timeline.
- Generate a reason-specific opening that does not expose unnecessary personal data.

### FR-03 Language
- Support English, Hinglish (Roman script), Hindi (Devanagari), Tamil (Tamil script).
- Match customer language and script where feasible; do not force English.
- If uncertain, ask a short language preference question.

### FR-04 Reason playbooks
- `CUSTOMER_NOT_REACHABLE`: explain failed attempt and offer valid next step.
- `ADDRESS_ISSUE`: collect missing/corrected house number, landmark, city and pincode; validate pincode.
- `FUTURE_DELIVERY_REQUESTED`: offer valid date and slot.
- `CUSTOMER_REFUSED`: clarify once if appropriate; if they maintain refusal, confirm RTO flow.
- `COD_NOT_READY`: offer prepaid conversion without discount/benefit promises.

### FR-05 Structured outcomes
Support at minimum: `reattempt`, `address_update`, `prepaid`, `rto`, `no_reply`, `close_politely`, `opt_out`, `redirect`, `no_promise`. Preserve these labels for evaluation.

### FR-06 TMS write-back
- Write only after customer confirmation.
- Use the exact endpoint and body in `docs/tms-integration.md`.
- Include a stable `Idempotency-Key` for every write.
- Persist action intent before attempting external write.
- Record confirmed, pending, failed and reconciled states.

### FR-07 Reminder and handoff
- Send at most one reminder.
- If there is no reply after the reminder window, mark `no_reply` and hand to ops.
- Allow a human to take over; pause automated messages while in human control.

### FR-08 Ops console
- Live shipment/case list with filters by status, reason, brand, language and date.
- Conversation transcript with PII masking.
- Event timeline showing customer turns, agent turns, TMS reads/writes, retries and outcomes.
- Human takeover and return-to-automation controls with audit trail.
- Metrics: contacted, resolved, rescued %, time to resolve, reattempt outcomes and cost/rescue.

### FR-09 Compliance
- STOP triggers TMS opt-out and blocks future outbound messages.
- No refunds, discounts, free delivery or unsupported delivery promises.
- No customer phone/address/landmark in external AI prompts or logs.

## 4. Non-functional requirements

- Reliability: tolerate transient TMS 5xx and dropped webhooks.
- Safety: deterministic policy checks around all writes and messages.
- Performance: evaluator message endpoint waits for agent completion and required write-back.
- Security: encrypt secrets at rest; redact PII; role-based ops access.
- Auditability: append-only event history for important state transitions.
- Maintainability: typed schemas, migrations, service boundaries and tests.

## 5. Acceptance criteria

See `acceptance-criteria.md` and `testing-evaluation.md`. A release candidate must pass all mandatory evaluator flows, safety tests and idempotency tests.
