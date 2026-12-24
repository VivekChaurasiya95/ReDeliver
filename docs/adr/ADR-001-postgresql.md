# ADR-001: Use PostgreSQL for durable application state

**Status:** Accepted

## Context
The system must preserve conversations, dynamic TMS credential references, action intents, idempotency keys, timelines, opt-outs and human takeover state across restarts and multiple workers.

## Decision
Use managed PostgreSQL with migrations. Do not use ephemeral SQLite in deployed environments.

## Consequences
- Strong uniqueness and transaction support for duplicate prevention.
- Shared state for API and workers.
- Requires migration and backup discipline.
