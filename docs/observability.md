# Observability and Metrics

## Structured logs
Fields: timestamp, level, request_id, trace_id, internal shipment/conversation UUID, operation, TMS endpoint template, status code, duration_ms, retry_count, error_class. Never log request bodies containing PII or credentials.

## Metrics
- `ndr_ingested_total`
- `conversation_started_total`
- `customer_contacted_total`
- `conversation_resolved_total`
- `shipment_rescued_total`
- `rto_confirmed_total`
- `tms_requests_total{method,endpoint,status_class}`
- `tms_retry_total{reason}`
- `tms_rate_limit_wait_seconds`
- `tms_write_unknown_total`
- `duplicate_action_prevented_total`
- `opt_out_total`
- `opt_out_write_pending_total`
- `human_takeover_total`
- `agent_turn_duration_seconds`
- `time_to_resolution_seconds`
- `cost_per_rescue_inr`

Do not use phone, address, full AWB, customer name or free-text message as metric labels.

## Alerts
- Repeated TMS 5xx.
- Persistent 429 or limiter saturation.
- Outbox backlog age above threshold.
- Unknown write state not reconciled.
- Any duplicate reattempt detected.
- Opt-out write backlog.
- PII redaction test failure.
- Poller has not succeeded within configured interval.
