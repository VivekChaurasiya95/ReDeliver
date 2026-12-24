# Operations Runbook

## TMS rate limit
Symptoms: 429 responses.  
Action: honour `Retry-After`, slow polling, inspect shared per-key limiter. Never retry in a tight loop.

## TMS 5xx / outage
Symptoms: repeated 5xx or network timeouts.  
Action: bounded retries; preserve outbox; mark writes pending/unknown; do not create new logical action; reconcile shipment before retrying ambiguous writes.

## Webhook delivery gaps
Action: poll NDR feed and reconcile. Webhook is not authoritative for completeness.

## Opt-out write pending
Action: local suppression remains active. Retry TMS opt-out with same idempotency key. Alert ops if unresolved. Do not message customer.

## Address pincode rejected
Action: do not retry unchanged address. Ask customer to correct pincode or hand off.

## Human takeover
Action: verify automation and reminder tasks are paused. All human actions must be audited.

## Suspected PII leak
Action: stop affected integration, preserve redacted incident metadata, notify security/legal, rotate exposed credentials if necessary, and add regression coverage.

## Demo reset
Use a dedicated sandbox tenant/key and synthetic NDRs. Do not reset shared or customer data.
