# System Architecture

## 1. Logical flow

```mermaid
flowchart LR
  TMS[Dellivery TMS] --> ING[Ingestion and Poller]
  TMS --> WH[Webhook Receiver]
  ING --> DB[(PostgreSQL)]
  WH --> DB
  DB --> ORCH[Conversation Orchestrator]
  ORCH --> PRIV[PII Privacy Gateway]
  PRIV --> LLM[LLM Provider]
  ORCH --> POLICY[Deterministic Policy Engine]
  POLICY --> OUT[Action Outbox]
  OUT --> TMSC[TMS Client]
  TMSC --> TMS
  ORCH --> CHAT[Customer Chat Simulator]
  DB --> OPS[Ops Console]
  OPS --> ORCH
```

## 2. Services / modules

- **API service:** evaluator routes, chat routes, ops routes, auth and validation.
- **NDR poller:** cursor/page polling with deduplication and reconciliation.
- **Webhook receiver:** validates and stores incoming events; does not replace polling.
- **Conversation orchestrator:** state machine, language, playbook and tool/action routing.
- **Policy engine:** deterministic validation of allowed action, dates, slots, STOP, refusal, and confirmation.
- **Privacy gateway:** redact PII before external AI; redact logs and telemetry.
- **TMS client:** auth per conversation, rate limiting, retry/backoff, idempotency, response parsing.
- **Action outbox/worker:** durable asynchronous work for ingestion and background tasks. Evaluator message route waits for the required turn and write-back.
- **Ops console:** live cases, transcript, timeline, takeover, metrics.
- **PostgreSQL:** source of app state, audit and idempotency coordination.

## 3. Deployment topology

Recommended pilot topology:
- Next.js web app.
- FastAPI backend.
- PostgreSQL managed service (Neon or Supabase).
- Background worker and scheduler.
- Hosted LLM API behind privacy gateway.
- TMS sandbox external dependency.

Do not use ephemeral local SQLite for deployed state.

## 4. Consistency and failure strategy

- TMS is authoritative for shipment state; local DB is authoritative for conversations, decisions, action attempts and audit.
- Persist an action intent and idempotency key before the TMS call.
- Retry transient failures using the same key.
- After ambiguous write timeout, query shipment state/timeline before creating a new logical action.
- Reconcile local state with TMS reads.
- Use per-AWB serialization/locking to prevent simultaneous conflicting actions.
- Webhook events are at-least-once in local handling; dedupe by event identity/AWB/state where available.
- Polling repairs missed webhooks.

## 5. Security boundaries

Raw customer PII is allowed only in the minimum trusted application/TMS boundary needed to fulfil delivery. External AI receives masked text or structured non-identifying intent. Logs and analytics contain masked values only. TMS credentials are secret data and never logged or returned to browser clients.
