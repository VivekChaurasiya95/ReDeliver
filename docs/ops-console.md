# Ops Console UX and Functional Specification

## Layout concept

Desktop split view:
- **Left:** customer conversation, styled as a familiar chat interface.
- **Right:** Ops Command Center with live case queue, shipment state, timeline, API activity and KPIs.

Do not make the interface look like a generic chatbot demo. It is an operational rescue desk.

## Case list

Columns:
- AWB (masked where appropriate)
- Brand
- NDR reason
- Language
- Attempt time
- Conversation state
- Outcome
- Last activity
- Human takeover indicator

Filters:
- Open/resolved/needs-human/opted-out
- Reason code
- Brand
- Language
- Attempt date
- Search AWB

## Conversation detail

- Message bubbles with sender and timestamp.
- PII masked by default.
- Current language and reason.
- Proposed outcome and confirmation state.
- TMS action status with retry/reconciliation detail.
- Human takeover controls.
- Customer opt-out banner when applicable.

## Timeline

Append-only events:
- NDR ingested
- Conversation created
- Customer contacted
- Customer reply
- Reminder queued/sent
- Address pincode checked
- TMS action requested
- TMS action succeeded/failed/unknown
- Shipment reconciled
- Human takeover/release
- Opt-out
- Conversation resolved

## Human takeover

- Takeover must pause agent messages and reminders immediately.
- Human messages are labelled separately.
- Release requires an explicit action and audit event.
- Do not silently resume automation after a human takeover.

## Metrics

- Contacted: unique NDR cases with first outbound message.
- Resolved: cases with confirmed terminal outcome.
- Rescued: cases where shipment is saved from RTO through successful reattempt/address/prepaid action; define exact business formula with client.
- Rescue rate: rescued / eligible contacted NDRs (show denominator).
- Median time to resolve: from NDR attempt timestamp or first contact; display chosen definition.
- Cost per rescue: total attributable AI/provider/TMS messaging cost divided by rescued shipments.
- RTO rate: RTO / eligible NDR cohort.

Display metric definitions and date range. Do not mix simulated/demo data with live data without a visible environment label.
