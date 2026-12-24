# Safety, Privacy and Security Requirements

## 1. PII boundary

Client legal requirement: customer phone numbers and addresses must not appear in third-party AI logs. Kickoff additionally says not to send customer numbers to ChatGPT or similar systems.

Treat these as prohibited from external LLM prompts and general application logs:
- Phone numbers
- Full street addresses / address lines
- Landmarks when they identify a residence
- Email addresses and other direct identifiers
- Raw TMS API keys

Recommended design:
1. Keep raw shipment/customer data in the trusted backend only.
2. Redact PII before any external LLM call.
3. Use deterministic/local parsing for address fields where feasible.
4. If language understanding requires referencing an address, use placeholders such as `[ADDRESS_1]`, `[LANDMARK_1]`, `[PINCODE]`; do not send the raw value.
5. Rehydrate placeholders only inside the trusted backend after validating the mapping and before TMS write.
6. Redact provider request/response logging and tracing.
7. Never put secrets or PII in browser local storage, analytics, error reports or screenshots.

## 2. Policy guardrails

- No refunds.
- No discounts.
- No free delivery promises.
- No promise of exact delivery time or guaranteed courier behavior.
- No fabricated serviceability or payment status.
- Never mark an action successful without evidence.
- Never double-book a reattempt.
- Pincode check is mandatory before address write.
- One reminder maximum.
- STOP permanently suppresses automated outbound messages for the approved opt-out scope.
- Human takeover pauses agent automation.

## 3. Security controls

- Encrypt TMS keys at rest using managed encryption/key management.
- Never return TMS keys to frontend.
- Use role-based access control for ops console.
- Audit human takeover, release, and manual action.
- Use CSRF protection and secure cookies for browser sessions.
- Rate-limit public endpoints.
- Validate all inbound payloads.
- Keep dependencies patched and secrets out of source control.
- Restrict database access by least privilege.

## 4. Logging policy

Allowed:
- Internal UUIDs
- Masked AWB or irreversible keyed hash
- Reason code, status, duration, retry count
- Redacted error class and request ID

Disallowed:
- Raw phone/address/landmark
- Raw bearer token
- Full customer transcript if it contains PII
- Unredacted LLM prompt/completion
- Payment link tokens

## 5. STOP race handling

On STOP:
1. Set local `opted_out_at` transactionally before sending any other message.
2. Cancel queued reminder/outbound tasks.
3. Persist opt-out action and stable idempotency key.
4. Attempt TMS opt-out.
5. If TMS is down, retry safely in background; local suppression remains active.
6. Do not send another customer message while waiting for TMS.
7. Show pending/confirmed/failed status to ops.

## 6. Incident response

If PII is accidentally sent to an external model or exposed in logs:
- Stop the affected flow.
- Preserve minimal incident metadata without copying the PII.
- Notify designated security/legal contact.
- Revoke/rotate affected credentials if relevant.
- Remove or restrict exposed logs according to provider capability and legal process.
- Record remediation and add a regression test.
