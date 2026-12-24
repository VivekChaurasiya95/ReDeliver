# Agent Prompt and Tool Contract

## Principle
The model is not the authority for policy or side effects. It interprets customer intent and drafts language. Backend code validates and executes actions.

## Model input
Allowed context:
- Reason code
- Brand display name and approved tone
- Preferred language
- Masked shipment status
- Allowed action list
- Redacted conversation history
- Allowed date window and slots
- Non-identifying operational facts

Disallowed:
- Raw phone number
- Raw street address or landmark
- Raw API key
- Payment URL/token
- Any unrelated customer record

## Model output
Require schema-constrained output:
- `language`
- `intent`
- `confidence`
- `slots`
- `outcome`
- `needs_clarification`
- `customer_confirmed`
- `response_text`

## Backend tools (not exposed as arbitrary model tools)
- `check_pincode(pincode_token)` — resolves trusted placeholder locally and calls TMS.
- `schedule_reattempt(date, slot, note)` — policy validates date/slot and customer confirmation.
- `update_address(address_token)` — validates pincode and confirmation.
- `switch_to_prepaid()` — requires explicit customer choice.
- `confirm_rto(reason)` — requires refusal/insistence policy.
- `register_opt_out()` — triggered by STOP; immediate local suppression.

Every tool call is created by deterministic backend policy, not directly by free-form model output.
