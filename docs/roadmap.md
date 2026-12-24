# 5-Day FDE Build Roadmap

## Day 1 — Foundation and TMS
- Repo audit, environment and PostgreSQL.
- TMS client, dynamic key handling, rate limiter, retries, pagination.
- Seed and inspect actual TMS response fixtures.
- Basic NDR/shipment persistence.

## Day 2 — Evaluator and conversation
- Exact evaluator endpoints.
- Conversation persistence and state machine.
- Reason/language playbooks.
- Privacy gateway and structured agent output.

## Day 3 — Write-back and reliability
- Reattempt, address, prepaid, RTO, opt-out actions.
- Idempotency/outbox and ambiguous-write reconciliation.
- Pincode validation, STOP, no-reply reminder.

## Day 4 — Ops console
- Live case list, filters, conversation view, timeline.
- Human takeover.
- Metrics and API activity visibility.

## Day 5 — Evaluation and hardening
- Run all 300 labelled samples.
- Fix top error clusters by language/reason.
- Run safety, duplicate-write and TMS outage tests.
- Deploy, smoke test, prepare walkthrough.

Prioritize mandatory requirements over voice-call bonus or visual polish.
