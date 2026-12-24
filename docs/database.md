# Database Design

Use PostgreSQL. Persist all state needed to recover after process restarts and to avoid duplicate TMS actions.

## Tables

### `brands`
- `id` UUID PK
- `name` unique
- `tone_config` JSONB
- `allowed_languages` JSONB
- `policy_config` JSONB
- `created_at`, `updated_at`

### `shipments`
- `id` UUID PK
- `awb` unique
- `ndr_id` nullable unique
- `brand_id` FK
- `reason_code`
- `status`
- `payment_mode`
- `preferred_language`
- `customer_name_encrypted` nullable
- `phone_encrypted` nullable
- `address_encrypted` JSONB nullable
- `attempted_at`
- `raw_tms_snapshot_encrypted` JSONB nullable (only if strictly needed; restrict access)
- `created_at`, `updated_at`

### `conversations`
- `id` UUID PK
- `shipment_id` FK
- `state`
- `language`
- `outcome` nullable
- `tms_credential_ciphertext` (encrypted; never returned to client)
- `reminder_count` integer default 0, check 0..1
- `opted_out_at` nullable
- `human_takeover_at` nullable
- `resolved_at` nullable
- `created_at`, `updated_at`

### `messages`
- `id` UUID PK
- `conversation_id` FK
- `sender` enum: customer/agent/human/system
- `body_encrypted` or PII-safe content representation
- `body_masked`
- `language`
- `created_at`
- `metadata_redacted` JSONB

### `actions`
- `id` UUID PK
- `conversation_id` FK
- `shipment_id` FK
- `action_type`
- `status`
- `idempotency_key` unique
- `request_payload_encrypted` JSONB
- `response_redacted` JSONB
- `attempt_count`
- `last_error_code`
- `created_at`, `updated_at`, `completed_at`

### `timeline_events`
- `id` UUID PK
- `shipment_id` FK
- `conversation_id` nullable FK
- `event_type`
- `summary_masked`
- `actor_type`
- `metadata_redacted` JSONB
- `created_at`

### `opt_outs`
- `id` UUID PK
- `shipment_id` FK
- `phone_hash` (keyed HMAC; not plain phone)
- `scope` (shipment/customer/brand, based on approved policy)
- `source`
- `created_at`
- unique constraint appropriate to opt-out scope

### `tms_rate_limit_buckets`
- `credential_fingerprint` (HMAC; never raw key)
- `window_start`
- `request_count`
- unique `(credential_fingerprint, window_start)`

### `poller_cursors`
- `feed_name` PK
- `last_page_or_cursor`
- `last_success_at`
- `updated_at`

## Constraints and indexes

- Unique AWB and NDR identity.
- Unique `actions.idempotency_key`.
- One active reattempt action per shipment.
- Index conversations by state/updated_at.
- Index shipments by brand, reason, status and attempted_at.
- Index timeline by shipment_id, created_at.
- Never store raw phone in analytics dimensions.
- Use encrypted storage for any necessary direct identifiers; logs should use masked AWB or internal UUID.

## Retention

Retention period is not specified by the client brief. Make retention configurable and obtain client/legal approval before production. Support deletion/anonymization workflows without breaking required audit integrity.
