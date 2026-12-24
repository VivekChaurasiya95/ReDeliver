# Evaluation Data Dictionary

## `ndr_events.jsonl`
The pilot README describes this as 2,000 TMS sandbox seed NDR events. Observed fields include:
- `ndr_id`
- `awb`
- `brand`
- `reason_code`
- `courier_remark`
- `attempt_no`
- `attempted_at`
- `payment_mode`
- `cod_amount`
- `customer` object: name, phone, preferred language
- `address` object: line1, city, pincode
- `items` array: SKU, name, quantity

Treat customer names, phone numbers and addresses as PII. Never copy them into docs, fixtures committed to public repo, logs or external LLM prompts.

## `sample_conversations.jsonl`
The pilot README describes 300 labelled sample conversations. Observed top-level fields include:
- `conversation_id`
- `reason_code`
- `language`
- `city`
- `brand`
- `customer_turns`
- `gold`

`customer_turns` are customer messages in order. Empty array means no customer reply. `gold` is the expected outcome label. Use for offline evaluation only; do not replay as live customer interactions.

## Handling
- Keep raw pilot files out of public source control unless explicitly authorized.
- Create synthetic, PII-free fixtures for unit/integration tests.
- Keep evaluation results aggregated and redacted.
