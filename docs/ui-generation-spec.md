# ReDeliver — Complete UI Design & API Integration Specification

Use this document as a self-contained prompt/specification for designing or generating the **ReDeliver (Dellivery NDR Rescue Desk)** frontend in any UI design tool or code generator (Figma, v0, Stitch, Lovable, Bolt, etc.).

---

## 1. Brand Identity & Design Tokens

- **Application Name:** `ReDeliver` (Subtitle: `Dellivery NDR Rescue Desk`)
- **Logo & Favicon:**
  - Vector SVG: `frontend/public/logo.svg` & `frontend/src/app/icon.svg`
  - Original Image: `frontend/public/logo.jpg`
- **Aesthetic Direction:**
  - Operational, trustworthy, high-clarity SaaS rescue desk (inspired by Linear / Stripe / Intercom Ops).
  - Calm, information-dense, crisp hairlines, **no flashy AI gradients or fake activity**.
  - Explicitly distinguish `SANDBOX` vs `LIVE` environment and honest TMS action states (`PENDING`, `RETRYING`, `UNKNOWN`, `FAILED`, `SUCCEEDED`, `RECONCILED`).

### Color Palette
| Token | Hex | Usage |
|---|---|---|
| `--brand-navy` | `#141539` | Top navigation bar, primary buttons, AI agent chat bubbles |
| `--brand-coral` | `#F53B0A` | Primary CTA (`Simulate Chat`, `Send`), active case indicator bar |
| `--surface-canvas` | `#F6F7FB` | App background canvas |
| `--surface-card` | `#FFFFFF` | Cards, panels, modals (`1px solid #E2E8F0` border) |
| `--chat-canvas` | `#F8F9FC` | Chat message stream background (with subtle `18px` dot grid) |
| `--text-primary` | `#0F172A` | Headings, AWB numbers, primary metrics |
| `--text-secondary` | `#475569` | Reason codes, brand labels, timestamps |
| `--status-success` | `#059669` (`#ECFDF5` bg) | `SUCCEEDED`, `RESOLVED`, `Rescued` |
| `--status-info` | `#2563EB` (`#EFF6FF` bg) | `RECONCILED`, `NEEDS_CONFIRMATION` |
| `--status-warning` | `#D97706` (`#FFFBEB` bg) | `PENDING`, `HUMAN_TAKEOVER`, human messages |
| `--status-danger` | `#E11D48` (`#FFF1F2` bg) | `FAILED`, `UNKNOWN`, `OPTED_OUT`, `RTO_CONFIRMED` |

### Typography
- **UI Sans:** `Plus Jakarta Sans`, `Inter`, system-ui sans-serif
- **Monospace / Numbers:** `JetBrains Mono`, monospace with `font-variant-numeric: tabular-nums` for AWBs, INR amounts, timestamps, and KPI counts.

---

## 2. Layout & Responsive Architecture

### Desktop (3-Pane Split Workspace + Top Header + KPI Strip)
1. **Top Bar (`56px` height, `#141539` background):**
   - Left: ReDeliver SVG logo (`34x34` rounded-full) + `ReDeliver` title + `SANDBOX` pill + live **Poller status** indicator (green pulse dot + last sync timestamp).
   - Right:
     - `Ops Key` password input (sends `X-Ops-Key` header when `OPS_API_KEY` is enabled)
     - `Poll NDRs` button (`POST /api/ops/poller/trigger`)
     - `+ Simulate Chat` primary coral button (opens Simulate NDR modal)
2. **KPI Strip (6 equal-width cards across full `max-w-[1600px]` width):**
   - `Contacted` (`contacted` of `total_shipments` NDRs)
   - `Resolved` (`resolved`)
   - `Rescue Rate` (`rescue_rate_pct%`, subtitle: `rescued` rescued)
   - `RTO Rate` (`rto_rate_pct%`, subtitle: `rto_count` confirmed)
   - `Median TTR` (`median_time_to_resolve_minutes` in minutes)
   - `Cost / Rescue` (`₹estimated_cost_per_rescue_inr`)
3. **3-Pane Workspace (`grid-cols-[320px_1fr_360px]`):**
   - **Left Rail (`320px`) — NDR Queue:**
     - Header with case count badge + `Refresh` button
     - Search input (`Search AWB...`)
     - Filters: `Reason Code`, `Language` (`en`, `hinglish`, `hi`, `ta`), `Brand`
     - Scrollable list of case cards showing: `awb_masked`, `language` badge, `brand`, `₹cod_inr`, `reason_code`, `conversation_state` pill, and icons for `human_takeover` / `opted_out`.
     - **Important UX rule:** Auto-select the first case with a `conversation_id` on initial load.
   - **Center Pane (`1fr`) — Conversation Workspace:**
     - Header: `awb_masked`, `brand`, `reason_code`, and **Human Takeover / Release to AI** toggle button.
     - Safety Banners (pinned below header when active):
       - `OPTED_OUT`: Rose banner — *"Customer opted out (STOP). All automated and human outbound messaging is disabled."*
       - `HUMAN_TAKEOVER`: Amber banner — *"Human takeover active. Automated AI replies and reminders are paused."*
     - Message Stream:
       - `customer` bubbles: left-aligned, white card (`#FFFFFF`) with subtle border
       - `agent` (AI) bubbles: right-aligned, midnight navy (`#141539`) with white text
       - `human` (Ops) bubbles: right-aligned, warm amber (`#FFFBEB`) with amber border
     - Composer Footer:
       - Segmented mode toggle: `Customer Simulator` vs `Human Operator`
       - Quick-reply test chips in Simulator mode: `Tomorrow morning`, `Yes, confirm`, `Switch to prepaid`, `STOP`
       - Text input + `Send` button (disabled when `opted_out === true`)
   - **Right Panel (`360px`) — TMS Actions & Audit Inspector:**
     - Summary 2x2 grid: `State`, `Outcome`, `Language`, `Reminders (X / 1)`
     - **TMS Write-Backs** list: each action card shows `action_type`, honest status badge (`SUCCEEDED`, `RECONCILED`, `PENDING`, `UNKNOWN`, `FAILED`), `attempt_count`, `last_error_code`, and a **Retry TMS Write** button on `FAILED` or `UNKNOWN` actions.
     - **Audit Timeline:** vertical timeline rail showing `event_type`, masked `summary`, and `created_at`.

### Mobile (`< 1024px`)
- Show a 3-tab switcher (`Queue` | `Chat` | `Shipment`) above the workspace to toggle between the 3 panes cleanly.

---

## 3. Backend API Contract (`http://localhost:8000`)

All `/api/ops/*` endpoints accept an optional `X-Ops-Key` header (required in production when `OPS_API_KEY` is configured).

| Feature | Method & Path | Request / Query | Response Shape |
|---|---|---|---|
| **List Queue** | `GET /api/ops/shipments` | `?awb=&reason_code=&language=&brand=&status=&limit=50` | `{"items": ShipmentItem[], "count": number}` |
| **KPI Metrics** | `GET /api/ops/metrics` | `?brand=&from_date=&to_date=` | `{total_shipments, contacted, resolved, rescued, rescue_rate_pct, rto_count, rto_rate_pct, opted_out, median_time_to_resolve_minutes, estimated_cost_per_rescue_inr}` |
| **Case Detail** | `GET /api/ops/conversations/{id}` | — | `{conversation_id, awb_masked, brand, reason_code, state, language, outcome, reminder_count, human_takeover, opted_out, messages[], actions[], timeline[]}` |
| **Takeover** | `POST /api/ops/conversations/{id}/takeover` | — | `{"status": "taken_over", "state": "HUMAN_TAKEOVER"}` |
| **Release** | `POST /api/ops/conversations/{id}/release` | — | `{"status": "released", "state": "WAITING_FOR_CUSTOMER"}` |
| **Human Reply** | `POST /api/ops/conversations/{id}/messages` | `{"text": "string"}` | `{"status": "sent", "text": "string"}` |
| **Retry Action** | `POST /api/ops/actions/{action_id}/retry` | — | `{"id", "action_type", "status", "attempt_count", "last_error_code"}` |
| **Poller Status** | `GET /api/ops/poller/status` | — | `{"feed_name", "last_page_or_cursor", "last_success_at"}` |
| **Trigger Poller** | `POST /api/ops/poller/trigger` | `{"tms_api_key": "string\|null"}` | `{"status": "ok", "ingested_count": number}` |
| **List Brands** | `GET /api/ops/brands` | — | `{"items": [{"id", "name", "tone_config", "allowed_languages", "policy_config"}]}` |
| **Start Sim Chat** | `POST /api/conversations/start` | `{"awb": "string", "tms_api_key": "string\|null"}` | `{"conversation_id": "string", "messages": [{"text": "string"}]}` |
| **Send Sim Turn** | `POST /api/conversations/{id}/messages` | `{"text": "string"}` | `{"messages": [{"text": "string"}]}` |

---

## 4. Non-Negotiable UI Safety & Privacy Rules

1. **Never display or store raw `tms_api_key` in `localStorage`** — keep keys in memory only.
2. **Never display unmasked customer PII** (phone numbers, full street addresses) in the default queue or transcript; use `awb_masked` and `body_masked` from the backend.
3. **Never show `UNKNOWN` or `FAILED` TMS actions as successful** — surface explicit status badges and retry controls.
4. **Disable outbound composers when `opted_out === true` (`STOP`)**.
5. **Show `reminder_count / 1`** visibly to ops so operators know when the 1-reminder cap is reached.
