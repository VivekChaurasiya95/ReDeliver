# Product Discovery — Dellivery NDR Rescue

**Owner:** FDE build team  
**Client sponsor:** Ritu Malhotra, Head of Last-Mile Operations  
**Version:** 2.0

## Problem and users

Dellivery serves approximately 2,000 D2C brands. Around 18% of COD shipments fail on the first attempt. A 40-person NDR desk currently works from spreadsheets and calls customers manually; it reaches about 35%, often after a shipment has already been marked for return. Each RTO costs a brand approximately ₹150–₹200 in two-way freight.

**Primary users**
- **Customer/consignee:** wants a clear, convenient way to resolve a failed delivery in their preferred language.
- **NDR desk agent:** needs to see every case, understand what happened, and take over when automation cannot safely resolve it.
- **Ops lead:** needs live rescue performance, time-to-resolution and cost-per-rescue visibility.
- **TMS/courier operations:** needs accurate, non-duplicated reattempt/address/payment/RTO updates visible to the courier app.

## Current and target process

**Current:** courier records failed attempt → spreadsheet/manual queue → desk calls customer → limited reach → shipment may progress to RTO.

**Target:** TMS NDR feed/webhook → deduplicated case → customer chat in their language → reason-specific resolution → confirmed TMS write-back → shipment timeline and ops visibility. Unresolved, no-reply, abusive, opted-out or uncertain cases are handed to a human or safely closed.

## Pilot goals and success measures

| Metric | Current / target |
|---|---:|
| NDR customers reached | Current ~35%; pilot objective: initiate contact within 30 minutes of failed attempt |
| RTO rate | Baseline 31%; 4-week target below 24% |
| Reattempt success | 4-week target above 70% |
| Median resolution time | 4-week target under 2 hours |
| Cost per rescued shipment | Track; finance asks for explanation above ₹10 |
| Duplicate reattempt writes | Zero |
| STOP compliance | 100%; no messages after opt-out |
| PII exposure to external AI/logs | Zero |

## In scope

- Poll paginated TMS NDR feed; optionally receive webhook events but never rely on webhooks alone.
- Create a customer conversation for an NDR shipment and support English, Hinglish, Hindi and Tamil.
- Resolve new delivery slot, address correction, prepaid conversion, RTO/refusal and safe handoff.
- Pincode serviceability check before address update.
- TMS write-back with idempotency and retry controls.
- Shipment event timeline, ops list/filter, conversation view, human takeover.
- One reminder maximum; STOP opt-out; auditability and metrics.
- Evaluation against the supplied 300 labelled conversations.

## Out of scope for this pilot

- Refunds, discounts, free-delivery offers or compensation decisions.
- Replacing the TMS, courier app, or human NDR desk.
- Guaranteed delivery or guaranteed courier arrival times.
- Automated outbound voice calls unless the core flow is complete.
- New payment gateway integration; use the TMS prepaid conversion endpoint.
- Broad CRM/brand integrations not present in the supplied contract.

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| TMS is flaky and rate-limited | Per-key 30 RPM limiter, `Retry-After`, bounded 5xx retry, circuit breaker, durable outbox |
| Duplicate reattempt | Stable idempotency key, DB uniqueness/locking, verify shipment timeline |
| Webhooks drop events | Poll feed with pagination as source of eventual reconciliation |
| Wrong/unserviceable address | Collect house number, landmark, city, pincode; validate pincode before write |
| Customer PII leakage | Local masking/redaction; no raw phone/address/landmark in LLM prompt or logs |
| Language mismatch | Detect/confirm language; support en/hinglish/hi/ta; test native scripts |
| Customer anger/refusal | Respect refusal; polite close; RTO when they insist they did not order |
| Over-promising | Hard policy guardrails; approved response templates |

## Key assumptions / open questions

- The exact TMS response JSON schemas are not fully described in the supplied endpoint summary; inspect the sandbox and capture observed schemas before finalizing typed response models.
- The chat surface is a pilot-owned web/WhatsApp-style simulator unless a real messaging provider is separately configured.
- The 30-minute contact objective requires reliable event polling/ingestion and a scheduler; the evaluator's direct conversation endpoint remains the acceptance-critical path.
- Define the exact legal retention period with Dellivery before production launch.
