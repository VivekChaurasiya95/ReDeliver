# Dellivery NDR Rescue — Coding Agent Documentation Pack

**Version:** 2.0  
**Status:** Implementation baseline for the 5-day FDE build  
**Primary source pack:** Dellivery NDR rescue pilot pack v1.1  
**TMS contract:** Dellivery TMS sandbox API documentation supplied by the project owner

This repository specification describes an application that rescues failed cash-on-delivery (COD) deliveries by contacting customers in their language, resolving the delivery issue, writing the outcome to Dellivery's TMS, and giving the NDR operations desk a live view with human takeover.

## Read this first

1. `agent.md` — mandatory instructions for the coding agent.
2. `docs/discovery.md` — two-page product discovery brief.
3. `docs/prd.md` — product requirements and scope.
4. `docs/architecture.md` and `docs/tms-integration.md` — system boundaries and exact TMS contract.
5. `docs/agent-behavior.md` and `docs/safety-security.md` — conversation and privacy rules.
6. `docs/api-specification.md`, `docs/database.md`, `docs/testing-evaluation.md` — implementation contracts.

## Important source-of-truth rules

- The supplied Dellivery TMS API contract in `docs/tms-integration.md` is the only TMS contract to implement. Do not search for or substitute unrelated TMS APIs.
- The pilot pack contains 2,000 seeded NDR records and 300 labelled sample conversations. Use the former as sandbox shipment data and the latter as evaluation data only.
- The evaluation endpoints in `docs/api-specification.md` are mandatory and must remain compatible with the automated evaluator.
- The evaluator passes `tms_api_key` dynamically when starting a conversation. Persist and use that key for that conversation. Never silently substitute a server-wide key.
- The TMS is flaky and write operations are not safe to retry without the same `Idempotency-Key`.
- Never send phone numbers, street addresses, landmarks, or other direct customer identifiers to a third-party LLM or include them in application logs.
- If an API response shape is not specified in the supplied contract, inspect the live sandbox response and implement against the observed schema. Do not invent response fields.

## Pack contents

- Product: discovery, PRD, SRS, scope, roadmap, assumptions.
- Engineering: architecture, HLD, LLD, API specification, database, deployment.
- AI agent: behavior, prompts, structured outcomes, brand configuration.
- Integration: TMS client, retries, rate limits, polling, idempotency, webhook handling.
- Trust: privacy, safety, security, retention.
- Quality: test plan, evaluation harness, acceptance criteria.
- Operations: ops console, observability, runbook.
- Frontend: implemented UX architecture and redesign notes in `docs/ux-redesign.md`; current UI specification in `docs/ui-ux-design.md`.
- Decisions: ADRs.
- Project files: `.env.example`, `.gitignore`.

## Pilot data summary

The provided pilot pack describes:
- `ndr_events.jsonl`: 2,000 NDR seed records.
- `sample_conversations.jsonl`: 300 conversations with customer turns and gold outcomes.
- Languages represented in the sample set: English, Hinglish, Hindi, Tamil.
- NDR reasons: `CUSTOMER_NOT_REACHABLE`, `ADDRESS_ISSUE`, `FUTURE_DELIVERY_REQUESTED`, `CUSTOMER_REFUSED`, `COD_NOT_READY`.

The 300 labelled conversations are an evaluation corpus. Do not replay them as real customer interactions in production.

## Suggested implementation order

1. Backend skeleton, persistence, auth/config, health checks.
2. TMS client with per-key rate limiter, pagination, retries, idempotent writes.
3. NDR ingestion/polling and shipment state model.
4. Evaluation conversation endpoints and deterministic conversation state machine.
5. Agent language/reason playbooks, safety filters, outcome extraction.
6. TMS write-back and shipment timeline.
7. Ops console, human takeover, metrics.
8. Evaluation harness, deployment, demo seed/reset.

## Source interpretation

Requirements explicitly stated in the pilot brief/transcript or TMS contract are marked **Required**. Design decisions needed to make the system implementable are marked **Implementation decision**. Anything that needs confirmation from the sandbox is marked **Verify against sandbox**.
