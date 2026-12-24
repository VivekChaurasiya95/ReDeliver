# ADR-002: Durable idempotent TMS write actions

**Status:** Accepted

## Context
TMS is flaky. A retried reattempt without idempotency can double-book a shipment.

## Decision
Persist each logical action and its `Idempotency-Key` before sending. Reuse the key for every retry. Serialize actions per AWB and reconcile ambiguous outcomes with shipment reads.

## Consequences
- Prevents accidental duplicate action creation.
- Requires durable outbox/action state and explicit UNKNOWN status.
- Do not generate a new key after timeout for the same logical action.
