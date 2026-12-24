# Application API Specification

## 1. Evaluator API — mandatory compatibility contract

These routes are consumed by automated tests. Preserve paths, field names and response shapes.

### Start conversation

`POST /api/eval/conversations`

Request:
```json
{
  "awb": "string",
  "tms_api_key": "string"
}
```

Behavior:
1. Use the supplied `tms_api_key` as bearer auth to fetch the NDR/shipment for the AWB.
2. Create or resume a conversation according to a documented idempotent policy.
3. Generate an opening message based on NDR reason and preferred language.
4. Persist the conversation and dynamic TMS key securely.
5. Return only after the initial response is ready.

Response:
```json
{
  "conversation_id": "string",
  "messages": [
    {"text": "string"}
  ]
}
```

### Send customer message

`POST /api/eval/conversations/{id}/messages`

Request:
```json
{"text":"string"}
```

Behavior:
1. Persist customer turn.
2. Run the complete agent turn.
3. If a TMS write is needed, wait for write completion or a definitive safe state before responding.
4. Do not return while a required write-back is still pending.
5. Respect STOP, one-reminder, no-promise, and human safety rules.

Response:
```json
{
  "messages": [
    {"text": "string"}
  ]
}
```

The `messages` array may contain one or more newly generated agent messages. Do not return the entire conversation history unless the evaluator contract is changed.

## 2. Suggested customer chat API

These are application-owned routes; exact path choices may be adapted to the existing codebase.

- `POST /api/conversations/{id}/messages` — customer chat turn.
- `GET /api/conversations/{id}` — conversation state and masked transcript.
- `GET /api/shipments/{awb}/timeline` — masked shipment timeline.

## 3. Suggested ops API

- `GET /api/ops/shipments` — filters: status, reason_code, brand, language, date range, search by AWB.
- `GET /api/ops/conversations/{id}` — conversation, outcome and timeline.
- `POST /api/ops/conversations/{id}/takeover` — human takeover; pause automation.
- `POST /api/ops/conversations/{id}/release` — return control to automation after explicit agent action.
- `POST /api/ops/conversations/{id}/messages` — send human-authored message.
- `GET /api/ops/metrics` — KPI aggregates.

## 4. Suggested health endpoints

- `GET /health/live`
- `GET /health/ready`

## 5. API error handling

Use standard HTTP status codes and a stable application error envelope, for example:
```json
{"error":{"code":"VALIDATION_ERROR","message":"Request could not be processed","request_id":"..."}}
```
Do not expose stack traces, secrets, raw PII, provider prompts or TMS credentials. The exact error envelope is an application implementation decision, not part of the evaluator contract.
