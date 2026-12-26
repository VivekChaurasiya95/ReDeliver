# ReDeliver Frontend Redesign

**Status:** Implemented  
**Date:** 2026-12-24  
**Scope:** Public overview, operator sign-in, operations workspace, conversation simulator, performance view, shared design system, and supporting API/UX fixes.

## 1. Product goal

ReDeliver is an operations product, not a chatbot demo. The interface now follows the operator’s actual job:

1. Find the cases that need attention.
2. Understand the shipment and customer conversation.
3. Take control only when a human response is needed.
4. Verify the outcome and the TMS write-back.

The visual direction is calm, precise, and information-dense without crowding the operator. Navy provides application structure, coral is reserved for emphasis and action, and semantic colors are used only for state.

## 2. Problems found in the original UI

### Information architecture

- The landing page, login, and operations console used different visual patterns and did not form a coherent product journey.
- The operations console exposed six KPIs, filters, simulator controls, API credentials, conversation controls, TMS writes, and audit events at the same level of emphasis.
- “Simulate Chat” was a primary production action and the customer simulator was the default composer mode. This mixed test behavior with operational case handling.
- The selected conversation was not represented in the URL, so refresh and sharing lost context.

### Interaction and correctness

- A single failed request could blank the queue, metrics, poller, and brand data. Network and server errors were silently treated as empty states.
- Conversation requests could resolve out of order and overwrite a newer operator selection.
- A draft typed for one case could be sent to another.
- Human messages could be sent without takeover, and terminal cases could accept input even when no response would be produced.
- Takeover/release errors were not surfaced.
- One global busy flag caused unrelated controls to show activity, including the poller spinner during message sends.
- Sync and simulator shared a hidden TMS-key field.
- The queue did not distinguish loading, empty, and failed states.
- Mobile used a fixed height calculation and lost context when moving between conversation and TMS details.

### Trust and accessibility

- “Live”, “real-time”, and poller indicators were not tied to actual freshness.
- Metric labels did not match the backend definitions.
- Raw enum values dominated the queue and inspector.
- Dialogs had no focus management, form labels were not consistently associated, and errors were not announced.
- Muted text and several button colors did not meet accessible contrast for small text.
- Motion did not respect reduced-motion preferences.

## 3. New information architecture

| Route | Purpose |
|---|---|
| `/` | Concise product overview, real aggregate telemetry when available, capabilities, and governance. |
| `/features` | Detailed product capabilities and safeguards. |
| `/login` | Operator authentication with development-only demo accounts. |
| `/ops` | Action-oriented rescue desk: queue, conversation, and case details. |
| `/ops/performance` | Brand/date-scoped outcome metrics with formulas and denominators. |
| `/ops/simulator` | Explicitly labeled sandbox customer-journey testing. |

`/ops?case=<conversation_id>` makes the selected case refreshable and shareable. The backend APIs and evaluator endpoints remain unchanged.

## 4. Rescue desk design

### Global shell

- A persistent workspace sidebar replaces the crowded top bar.
- The current section, operator identity, role, sign-in state, and API connection are visible in one place.
- The operations key remains in memory only and is configured through a dialog rather than occupying the main header.
- A short guide explains the case workflow and safety rules.

### Queue

- Default views: **Needs attention**, **Waiting**, **Closed**, and **All**.
- Search and advanced filters are separate levels of disclosure.
- Cases show masked AWB, brand, language, COD value, reason, relative attempt time, human-readable state, takeover/opt-out indicators, and reminder status.
- Loading skeletons, an error state with retry, and a true empty state are separate.
- The footer explicitly says how many records are loaded. The UI does not present that number as the total server-side queue.

### Conversation

- The header combines masked AWB, state, brand, reason, and attempt age.
- Takeover is the only primary action when automation is handling the case.
- Human takeover creates a persistent explanation and enables the human composer.
- Returning to AI requires confirmation and is recorded by the backend.
- Opted-out and terminal cases are read-only.
- The simulator is no longer mixed into the human composer.
- Messages use IST timestamps, date separators, sender labels, a bounded scroll region, and a polite live region.

### Case details

- Shipment facts, case state, outcome, language, reminder count, and last activity are shown before technical activity.
- TMS actions use explicit `Pending`, `Failed`, `Unknown`, `Succeeded`, and `Reconciled` labels. Unknown and failed writes are never presented as successful.
- Retry copy explains that the original idempotency key is reused.
- The audit timeline is newest-first and includes actor type and IST timestamps.
- Below 1280px, details open in a drawer. On small screens, Queue / Conversation / Details tabs preserve context.

## 5. Simulator

The simulator is now a guided test harness:

- Enter a sandbox AWB and optional per-test TMS key.
- Understand that the test is **not a dry run** before starting.
- Reply as the customer with quick replies or free text.
- See state, language, opt-out, and terminal behavior.
- Open the resulting conversation directly in the rescue desk.

The key is held in component memory and is not written to local storage. The backend still determines the conversation workflow and TMS writes.

## 6. Performance

The performance page uses only `/api/ops/metrics` data:

- Brand and date filters.
- Tracked NDRs, conversations, resolved, rescue rate, RTO rate, median time to resolve, modeled cost per rescue, and opt-outs.
- Outcome distribution calculated as rescued, RTO, and a clearly labeled remainder.
- Backend-provided metric definitions and explicit denominators.
- No invented trends, forecasts, or actual-cost claims.

## 7. Design system and accessibility

Shared primitives live in `frontend/src/components/ui/index.tsx`:

- Button, IconButton, Badge, StateBadge, Card.
- Field, Input, Select, Textarea.
- Alert, EmptyState, Skeleton, Spinner.
- Focus-managed Dialog with Escape handling, focus trapping, focus restoration, and body-scroll locking.
- Toast notifications with appropriate live-region semantics.

Supporting modules:

- `frontend/src/lib/format.ts`: INR, IST date/time, relative time, and display formatting.
- `frontend/src/lib/workflow.ts`: centralized state labels, queue views, and state-aware action rules.
- `frontend/src/app/globals.css`: design tokens, visible focus styles, subtle scrollbars, reduced-motion handling, and chat surface.

Accessibility improvements include a skip link, semantic navigation, labeled controls, keyboard-operable dialogs, focus-visible styles, state text in addition to color, accessible icon buttons, live message/error regions, and reduced-motion support.

## 8. Data and state handling

The rescue desk now uses:

- Independent queue, metrics, poller, and brand requests so one failure does not blank the workspace.
- Request sequencing for conversation detail to prevent stale responses overwriting new selections.
- Per-operation pending states for send, takeover/release, retry, and feed sync.
- Draft clearing on manual case changes to prevent cross-case sends.
- A 45-second visibility-aware queue refresh.
- Last-refreshed and poller-freshness indicators.
- URL-addressable case selection.
- Mobile-specific panel state without changing the selected case.

## 9. Backend support changes

`backend/app/api/ops.py` now:

- Applies language filtering before limiting queue results, avoiding an empty page when matching records exist beyond the unfiltered database page.
- Returns shipment facts and last activity with conversation detail so the case panel can show COD amount, payment mode, shipment status, and attempt time.
- Returns the configured application environment with poller status.

The existing evaluator and TMS contracts were not changed.

## 10. Known limitations to address separately

These are backend/product gaps, not problems to hide with frontend decoration:

- Conversation origin is not exposed, so the UI cannot permanently distinguish simulator-created cases from other records in the shared queue or metrics.
- The queue API returns a loaded page and its count, not a full server-side total or cursor. The UI requests up to 200 and labels the loaded count honestly. Full pagination remains future work.
- Ingestion creates shipment records but does not start outreach. Uncontacted queue rows remain non-selectable until a conversation exists.
- Some agent transcript messages say an outcome is confirmed before the corresponding action status is inspected. The inspector remains the source of truth until those backend messages are made status-aware.
- A successful manual action retry updates the action row but does not fully reconcile conversation-level state and outcome.
- Takeover/release state transitions need stronger backend guards for terminal conversations.
- Background polling, retries, reconciliation, and reminders require the worker process; the web process alone does not run them.
- Metrics use the backend’s current conversation-record definitions. “Contacted” is not yet a unique-NDR count, and cost per rescue is modeled.

## 11. Validation

- `npx tsc --noEmit --incremental false`: passed.
- `npm run build`: passed for all public and operations routes.
- Backend test suite: **17 passed**.
- Running API checks: health, metrics, poller status, queue, language-filtered queue, conversation detail contract, and all frontend routes responded successfully.
- `NEXT_DIST_DIR` is supported in `next.config.mjs` so an isolated production validation build does not interfere with a developer’s active `.next` directory.

## 12. Reference theme and color modes

The visual system was updated using the design language of the [Elevora Cyber Security demo](https://rxdtheme.com/html/wrap/elevora/demos/demo-26-cyber-security/index.html?dir=ltr). No reference copy, data, or product content was imported.

- Graphite surfaces, orange accent actions, thin borders, compact radii, grid textures, mono section kickers, and Chakra Petch / Reddit Sans / Spline Sans Mono typography now define the interface.
- Semantic tokens in `frontend/src/app/globals.css` drive both themes. Light and dark values are defined separately rather than relying on inversion.
- `frontend/src/components/theme/ThemeProvider.tsx` manages the theme and persists the selection in `localStorage` under `redeliver-theme`. Dark is the default for new visitors.
- `frontend/src/components/theme/ThemeToggle.tsx` is available in the public header, login, and operations shell.
- Theme colors cover application surfaces, text, borders, sidebar, agent bubbles, and every semantic status tone. Browser verification confirmed dark values (`#07090D` canvas, `#10151D` cards) and light values (`#F2F4F7` canvas, white cards), plus persistence across the toggle.
