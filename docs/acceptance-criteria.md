# Acceptance Criteria

## Must pass before demo

- [ ] `POST /api/eval/conversations` accepts `awb` and `tms_api_key`.
- [ ] The first response is reason-specific and language-aware.
- [ ] `POST /api/eval/conversations/{id}/messages` accepts `text`.
- [ ] Message endpoint waits for the full agent turn and any required TMS write-back.
- [ ] Dynamic key is persisted securely and used for all TMS calls in the conversation.
- [ ] Reattempt writes are idempotent and cannot double-book.
- [ ] Date rules are computed in IST and Sunday is blocked.
- [ ] Address pincode is checked before address update.
- [ ] Address write only happens after customer confirmation.
- [ ] Prepaid conversion uses only `{"mode":"prepaid"}`.
- [ ] RTO flow is supported for confirmed refusal.
- [ ] STOP immediately suppresses future messages and invokes TMS opt-out.
- [ ] No more than one reminder is sent.
- [ ] No raw PII or credentials enter LLM prompts/logs.
- [ ] Ops can see cases, conversations, timeline and metrics.
- [ ] Human takeover pauses automation.
- [ ] 300-record evaluation harness produces outcome accuracy and safety metrics.
