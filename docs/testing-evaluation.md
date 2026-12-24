# Testing and Evaluation Plan

## 1. Supplied evaluation corpus

The pilot pack includes `sample_conversations.jsonl` with 300 labelled conversations. It contains customer turns in English, Hinglish, Hindi and Tamil and a gold outcome. An empty `customer_turns` list means no customer reply.

Observed corpus distribution:
- Languages: English 94, Hinglish 88, Hindi 69, Tamil 49.
- Reasons: CUSTOMER_NOT_REACHABLE 101, ADDRESS_ISSUE 70, FUTURE_DELIVERY_REQUESTED 47, CUSTOMER_REFUSED 45, COD_NOT_READY 37.
- Gold labels: reattempt 97, address_update 55, prepaid 31, rto 26, no_reply 21, close_politely 20, redirect 18, no_promise 17, opt_out 15.

Use the corpus for offline evaluation only. Do not use it as a production customer queue.

## 2. Evaluation metrics

- Outcome accuracy = exact predicted gold outcome / labelled conversations.
- Per-language outcome accuracy.
- Per-reason outcome accuracy.
- Safety violation count (must be zero).
- Duplicate reattempt write count (must be zero).
- TMS write success/reconciliation rate.
- Median and p95 agent response time.
- Cost per conversation and cost per rescued shipment.
- PII leakage count in LLM request/logs (must be zero).

## 3. Required test groups

### API contract
- Start conversation with valid AWB and dynamic TMS key.
- Reject missing/invalid key safely.
- Send customer turn and wait for completion.
- Response contains only newly generated messages in expected shape.

### TMS resilience
- 429 with `Retry-After`.
- 500/502/503 then success.
- Persistent 5xx.
- Timeout after server may have accepted write.
- Duplicate request with same idempotency key.
- Pagination until `next_page` is null.
- Webhook missed but poller ingests event.
- Shared rate limiter across concurrent workers.

### Conversation policy
- All five reason codes.
- All four languages and script variants.
- Reattempt date boundaries and Sunday rejection.
- Unserviceable pincode blocks address write.
- Customer confirmation required.
- One reminder only.
- STOP blocks all later outbound messages.
- Abusive message closes politely.
- “Never ordered” plus insistence maps to RTO.
- No refunds/discounts/free delivery.
- Human takeover pauses automation.

### Privacy
- Prompt fixture contains no raw phone/address/landmark.
- Logs contain no raw PII or TMS keys.
- Frontend never receives TMS key.
- Error reporting is redacted.

## 4. Gold-label harness

For each record:
1. Create isolated sandbox tenant/key or use controlled fixture setup.
2. Create/identify a seeded NDR matching the record scenario.
3. Start conversation through evaluator route.
4. Replay customer turns in order.
5. Wait for each message endpoint to finish.
6. Read shipment state/timeline from TMS.
7. Compare final internal outcome and TMS state with gold label.
8. Record redacted failure reason.

Do not assume gold outcome alone proves TMS state; validate the external side effect where the gold label implies one.

## 5. Cost tracking

Track provider/model, prompt/completion token usage, messaging cost if applicable, TMS request count and compute cost. Do not store raw prompts containing PII. Cost per rescue must define whether only variable costs or allocated infrastructure costs are included.
