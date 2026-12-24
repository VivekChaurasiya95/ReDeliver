# Security Threat Model

## Assets
TMS API keys, customer phone/address, conversation transcripts, shipment state, payment link tokens, operator accounts and audit records.

## Threats and controls

| Threat | Control |
|---|---|
| TMS key exposed to browser | Backend-only credential storage; never serialize key |
| PII leaked to LLM | Redaction gateway and prompt fixture tests |
| PII leaked through logs | Structured allowlist logging; no raw bodies |
| Duplicate delivery action | Per-AWB lock, action uniqueness, TMS idempotency |
| Unauthorized ops takeover | Auth, role checks, audit events |
| STOP ignored by queued reminder | Transactional local suppression and queue cancellation |
| Malicious customer text / prompt injection | Treat customer text as data; fixed system policy; no arbitrary tool execution |
| Webhook spoofing | Verify signature/auth if sandbox provides it; otherwise restrict endpoint and document limitation |
| Replay webhook | Event dedupe and idempotent ingestion |
| Database compromise | Encryption, least privilege, secret rotation and backups |

## Residual risks
Webhook signing behavior and TMS opt-out scope are not specified in the supplied contract and must be verified.
