# UI / UX Design Specification

## Product feel

Operational, trustworthy, calm, and information-dense. The product must feel like a premium case-management workspace, not a generic chatbot. Avoid flashy AI gradients, decorative activity, and unsupported “live” claims. Clearly distinguish the sandbox simulator from operational case handling and real TMS status from simulated state.

## Information architecture

- Public: overview (`/`), product details (`/features`), operator sign-in (`/login`).
- Operations workspace (`/ops`): Rescue desk, Performance, and Simulator.
- The rescue desk follows one flow: **find a case → understand it → act safely → verify the TMS result**.
- Selected cases are URL-addressable with `/ops?case=<conversation_id>`.

## Primary screen: Rescue desk

### Global shell
- Left navigation: Rescue desk, Performance, Simulator.
- Header: current section, guide, and API connection settings.
- Operator identity, role, sign-out, and in-memory operations-key configuration live in the shell.
- A concise guide explains case handling, takeover, opt-out, and TMS verification.

### Queue
- Views: Needs attention, Waiting, Closed, All.
- Search by AWB; progressively disclose reason, language, and brand filters.
- Show masked AWB, brand, language, COD amount, NDR reason, attempt age, human-readable state, takeover/opt-out indicators, and reminder state.
- Separate loading, error, and empty states. Never present a failed request as an empty queue.
- Label the number of loaded records honestly until server pagination is available.

### Conversation
- Header: masked AWB, state, brand, reason, attempt age, and state-aware takeover action.
- Opted-out and terminal conversations are read-only.
- Human takeover shows a persistent “You’re in control” banner and pauses AI replies/reminders.
- Returning to AI requires confirmation and an audit event.
- Human composer appears only while the operator controls an active conversation.
- Customer simulation lives in the dedicated Simulator route, not the operational composer.
- Message stream: masked content, sender labels, IST timestamps, date separators, bounded scrolling, and live-region announcements.

### Case details
- Shipment facts: COD amount, payment mode, shipment status, attempt time, and masked AWB.
- Case summary: state, outcome, language, reminder count, and last activity.
- TMS write-backs: action type, explicit status, attempt count, last update, error, and safe retry for `FAILED` or `UNKNOWN`.
- Retry copy must explain that the original idempotency key is reused.
- Audit timeline: newest first, actor type, masked summary, and IST timestamp.
- On medium screens, open details in a drawer. On mobile, use Queue / Conversation / Details tabs.

## Simulator

- Clearly label the route as a sandbox test harness.
- Warn that a test uses the real conversation workflow and can write to the configured TMS sandbox.
- Keep the per-test TMS key in memory only.
- Provide quick customer replies, state visibility, reset, and an “Open in rescue desk” link.
- Disable the composer after opt-out or a terminal state.

## Performance

- Brand and date filters.
- Show formulas, denominators, and the selected scope.
- Treat cost per rescue as a modeled estimate, not an invoice amount.
- Do not invent trends, forecasts, or metrics that are not returned by the API.

## Interaction rules

- Show loading, retry, empty, and error states explicitly.
- Preserve stale data with a visible error rather than replacing the whole workspace with a blank screen.
- Use independent pending states for send, takeover, retry, and sync operations.
- Ignore out-of-order conversation responses when an operator selects a newer case.
- Clear or isolate drafts per case.
- A TMS write in `PENDING` or `UNKNOWN` state must not appear successful.
- Disable outbound composers when `opted_out` is true.
- Confirm returning a conversation to automation.
- Make one-reminder count visible to ops.
- Derive environment and freshness indicators from backend data. Do not animate standby as live.
- Use IST for operational timestamps and label the timezone.

## Visual system

Visual reference: [Elevora Cyber Security demo](https://rxdtheme.com/html/wrap/elevora/demos/demo-26-cyber-security/index.html?dir=ltr). Only its design language is used; ReDeliver content and workflows remain unchanged.

- Dark theme: graphite canvas `#07090D`, raised surfaces `#10151D`, muted surfaces `#0B0F15`, hairline borders, and primary text `#F2F5F9`.
- Light theme: cool canvas `#F2F4F7`, white cards, `#12151B` primary text, and the same semantic status structure.
- Accent: `#FF6A2B` orange with dark foreground text for accessible primary actions.
- Typography: Chakra Petch for display/headings, Reddit Sans for body copy, and Spline Sans Mono for labels, AWBs, timestamps, and numeric data.
- Shape: 6px controls, 10px cards, and 14px large panels. Prefer thin borders and spacing over heavy shadows.
- Use mono `//` kickers for section labels and subtle grid textures for hero/dark feature surfaces.
- Use semantic badge tones for success, warning, danger, information, and neutral states.
- Use 12px minimum for secondary operational text and tabular numerals for AWBs, amounts, counts, and timestamps.
- Light/dark mode is available from a toggle in every public and operations header. The choice persists in `localStorage`; dark is the default.
- Use subtle motion only for state continuity and honor `prefers-reduced-motion`.

## Accessibility

- Provide a skip link, semantic navigation, associated form labels, and visible focus rings.
- Dialogs must trap focus, support Escape, restore focus, and expose an accessible name.
- Announce errors and new messages through appropriate live regions.
- Never communicate state through color alone.
- Give icon-only buttons accessible names.
- Maintain at least 4.5:1 contrast for small text.

## Responsive behavior

- Desktop at 1280px and above: three-pane queue, conversation, and case details.
- Medium desktop: queue and conversation, with case details in a drawer.
- Mobile: Queue / Conversation / Details tabs with bounded message scrolling and persistent state context.

See `docs/ux-redesign.md` for implementation details, findings, and known backend limitations.
