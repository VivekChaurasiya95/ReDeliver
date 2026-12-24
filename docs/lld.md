# Low-Level Design

## Suggested backend package layout

```text
backend/
  app/
    main.py
    api/
      eval.py
      customer_chat.py
      ops.py
      webhooks.py
    core/
      config.py
      security.py
      logging.py
      clock.py
    domain/
      enums.py
      models.py
      policies.py
      state_machine.py
    services/
      conversation_service.py
      agent_service.py
      outcome_service.py
      ingestion_service.py
      metrics_service.py
      privacy_service.py
    integrations/
      tms/
        client.py
        schemas.py
        limiter.py
        retry.py
      llm/
        provider.py
        prompts.py
    workers/
      poller.py
      outbox.py
      reminders.py
      reconcile.py
    db/
      models.py
      session.py
      migrations/
```

## State machine

`NEW → CONTACTED → WAITING_FOR_CUSTOMER → NEEDS_CONFIRMATION → ACTION_PENDING → RESOLVED`

Alternative terminal/paused states:
- `NO_REPLY`
- `OPTED_OUT`
- `CLOSED_POLITELY`
- `RTO_CONFIRMED`
- `HUMAN_TAKEOVER`
- `ACTION_FAILED`
- `NEEDS_HUMAN`

Transitions must be explicit and validated. A closed or opted-out conversation cannot return to automated messaging.

## Action lifecycle
`PROPOSED → CONFIRMED → PENDING → SUCCEEDED | FAILED | UNKNOWN → RECONCILED`

`UNKNOWN` means the request may have reached TMS but the response was lost. Query shipment state/timeline before retrying or issuing another action.

## Idempotency key
Generate once per logical action, for example:
`ndr-rescue:{conversation_id}:{action_type}:{action_version}`

Persist it before the HTTP request. Reuse it for all retries of that action. Do not generate a new key on retry.

## Concurrency
- Acquire a transaction-scoped advisory lock or row lock for the shipment/AWB before creating a new delivery action.
- Add unique constraint on `(awb, action_type, active_action_key)` or equivalent.
- Reject a second active reattempt for the same shipment unless the first is conclusively cancelled/failed and policy allows a new one.
- Ensure worker and synchronous evaluator paths share the same action service.

## Date rules
Use `Asia/Kolkata` to compute today and date bounds. Allowed date = today through today+3 calendar days inclusive, and weekday must not be Sunday. Do not use server UTC date for customer-facing validation.

## LLM output
Require a typed object with:
- `intent`
- `language`
- `confidence`
- `slots` (date, slot, line1, landmark, city, pincode, etc. as masked/locally extracted tokens)
- `needs_clarification`
- `customer_confirmed`
- `proposed_outcome`
- `response_text`

The LLM cannot directly execute TMS calls. Policy and action services make that decision.
