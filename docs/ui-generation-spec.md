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

### Themes and Color Palette

Visual reference: [Elevora Cyber Security demo](https://rxdtheme.com/html/wrap/elevora/demos/demo-26-cyber-security/index.html?dir=ltr). Use its graphite/orange design language with ReDeliver content only.

- **Theme modes:** Dark (default) and light, switchable from a persistent header toggle. Store the selection in `localStorage` under `redeliver-theme`; do not use inversion.
- **Shape:** 6px controls, 10px cards, 14px large panels, thin borders, minimal shadows.
- **Texture:** subtle 48px grid backgrounds and mono `//` section kickers.

| Token | Dark | Light | Usage |
|---|---|---|---|
| `--accent` | `#FF6A2B` | `#FF6A2B` | Primary CTA and active indicators, with dark foreground text |
| `--surface-canvas` | `#07090D` | `#F2F4F7` | App background canvas |
| `--surface-card` | `#10151D` | `#FFFFFF` | Cards, panels, dialogs |
| `--surface-subtle` | `#0B0F15` | `#F7F8FA` | Secondary surfaces and chat canvas |
| `--surface-hover` | `#161D28` | `#ECEEF3` | Hover states |
| `--border-subtle` | `rgba(255,255,255,.09)` | `#DDE1E7` | Hairline borders |
| `--text-primary` | `#F2F5F9` | `#12151B` | Headings, AWB numbers, primary metrics |
| `--text-secondary` | `#C3CCD8` | `#48515F` | Reason codes, brand labels |
| `--text-muted` | `#8E9AAB` | `#697386` | Timestamps and supporting text |
| `--status-success` | `#67DDB0` | `#08765B` | `SUCCEEDED`, `RESOLVED`, `Rescued` |
| `--status-info` | `#8FC3FF` | `#2459A6` | `RECONCILED`, `NEEDS_CONFIRMATION` |
| `--status-warning` | `#F2CC5B` | `#8A5A00` | `PENDING`, `HUMAN_TAKEOVER`, human messages |
| `--status-danger` | `#FF939E` | `#A5281C` | `FAILED`, `UNKNOWN`, `OPTED_OUT`, `RTO_CONFIRMED` |

Each status color has matching background and border tokens for both themes. UNKNOWN is never styled as success.

### Typography
- **Display / Headings:** `Chakra Petch`, with 600–700 weight and tight tracking.
- **UI / Body:** `Reddit Sans`, system-ui sans-serif.
- **Monospace / Numbers:** `Spline Sans Mono`, monospace with `font-variant-numeric: tabular-nums` for AWBs, INR amounts, timestamps, labels, and KPI counts.

---

## 2. Layout & Responsive Architecture

### Desktop (3-Pane Split Workspace + Top Header + KPI Strip)
1. **Application Shell (64px header, theme-aware surface):**
   - Persistent left workspace navigation for Rescue desk, Performance, and Simulator.
   - Header actions include the light/dark theme toggle, guide, and API connection dialog.
   - Show environment and poller freshness from real backend data; never animate an unsynced feed as live.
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
       - `agent` (AI) bubbles: right-aligned, theme-aware dark agent surface with light text
       - `human` (Ops) bubbles: right-aligned, theme-aware warning surface with amber border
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
