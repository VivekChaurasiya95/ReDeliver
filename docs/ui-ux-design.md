# UI / UX Design Specification

## Product feel
Operational, trustworthy, calm and information-dense. Avoid flashy AI gradients or fake activity. The UI must clearly distinguish real TMS status from simulated/demo state.

## Primary screen
- Header: Dellivery NDR Rescue, environment indicator, poller status, signed-in operator.
- Left rail: queue and filters.
- Center: WhatsApp-style customer conversation.
- Right panel: shipment facts, reason, structured outcome, TMS action state, event timeline and API activity.

## Interaction rules
- Show loading and retry states explicitly.
- A TMS write in `UNKNOWN` state must not appear as successful.
- Disable agent composer during opt-out/closed state unless a human-only workflow is explicitly supported.
- On takeover, show a persistent human-control banner.
- Mask customer identifiers by default; reveal only to authorized users when operationally necessary.
- Confirm destructive/manual operations.
- Make one-reminder count visible to ops, not necessarily to customer.

## Responsive behavior
On mobile, use tabs: Queue, Conversation, Shipment. Preserve critical status and takeover affordances.
