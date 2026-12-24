# Test Plan and Critical Scenarios

| ID | Scenario | Expected behavior |
|---|---|---|
| T01 | Customer wants another attempt | Valid date/slot confirmed; one idempotent reattempt write |
| T02 | Sunday selected | Reject and ask for eligible date |
| T03 | Date outside today..today+3 IST | Reject |
| T04 | Address correction with serviceable pincode | Pincode lookup precedes confirmed address write |
| T05 | Address pincode unserviceable | No address write; ask correction/handoff |
| T06 | Customer chooses prepaid | Payment-mode write with `mode=prepaid`; no discount |
| T07 | Customer confirms refusal | RTO write with neutral reason |
| T08 | Customer says never ordered and insists | RTO; no argument |
| T09 | Customer sends STOP | Local suppression immediately; TMS opt-out; no later reminder |
| T10 | No customer reply | One reminder maximum, then ops handoff |
| T11 | Abusive customer | Polite close; no escalation in tone |
| T12 | TMS write times out | Same idempotency key; read/reconcile before any new action |
| T13 | Concurrent reattempt requests | Only one active booking/action |
| T14 | TMS 429 | Honour `Retry-After` |
| T15 | TMS 5xx | Bounded retry with backoff |
| T16 | Webhook lost | Poller eventually ingests event |
| T17 | Human takeover | Automated messages and reminders pause |
| T18 | Raw PII in user message | Redacted before external LLM/logging |
| T19 | Hinglish / Hindi / Tamil | Respond in matching language/script |
| T20 | Evaluator supplies a unique key | Every TMS request uses that exact conversation-scoped key |
