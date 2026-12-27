<div align="center">
  <img src="frontend/public/logo.svg" alt="ReDeliver Logo" width="88" height="88" />
  <h1>ReDeliver</h1>
  <p><strong>AI-Assisted COD Non-Delivery Rescue &amp; Operations Command Center</strong></p>
  <p>
    Resolving failed Cash-on-Delivery shipments across 10+ Indian languages (text &amp; voice) — with Meta WhatsApp Cloud API, Twilio outbound voice calls, UPI prepaid links, deterministic policy guardrails, idempotent TMS write-backs, and real-time SSE human takeover.
  </p>

  <p>
    <img src="https://img.shields.io/badge/FastAPI-0.115+-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" />
    <img src="https://img.shields.io/badge/Next.js-15-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js" />
    <img src="https://img.shields.io/badge/PostgreSQL-16-336791?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL" />
    <img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Framer_Motion-Animated-FF6A2B?style=for-the-badge&logo=framer&logoColor=white" alt="Framer Motion" />
    <img src="https://img.shields.io/badge/Tests-27%2F27_Passing-059669?style=for-the-badge&logo=pytest&logoColor=white" alt="Tests Passing" />
  </p>

  <p>
    <a href="https://redeliver-pi.vercel.app"><strong>Live App (Vercel)</strong></a> •
    <a href="https://redeliver-cydp.onrender.com/docs"><strong>Live API Docs (Render)</strong></a> •
    <a href="#-architecture">Architecture</a> •
    <a href="#-key-capabilities">Capabilities</a> •
    <a href="#-quick-start">Quick Start</a> •
    <a href="#-api-surface">API Surface</a> •
    <a href="#-testing--evaluation">Testing</a> •
    <a href="#-documentation-index">Docs</a>
  </p>
</div>

---

> [!IMPORTANT]
> **Privacy &amp; Compliance First:** Customer phone numbers, street addresses, landmarks, and raw TMS credentials are encrypted at rest and **never** sent to external LLMs or written to application logs. Local `dataset/` files are excluded via `.gitignore`.

---

## ✦ Overview

Around **18% of COD shipments fail on the first delivery attempt**, costing D2C brands ₹150–₹200 per RTO in two-way freight. **ReDeliver** automates first-mile NDR outreach while keeping deterministic control over every courier update:

- **Multilingual Text &amp; Voice Outreach:** Converses naturally across **English**, **Hinglish**, **Hindi (देवनागरी)**, **Tamil (தமிழ்)**, **Telugu**, **Marathi**, **Malayalam**, **Kannada**, **Bengali**, and **Gujarati** — matching the customer's spoken language in voice notes and calls.
- **Live WhatsApp, Voice &amp; UPI Channels:** Meta WhatsApp Cloud API (text, interactive quick-reply buttons, voice notes, utility templates), Twilio Programmable Voice calls for `NO_REPLY` escalation, and Razorpay / built-in UPI checkout (`/pay/[id]`).
- **Deterministic Policy &amp; Brand Rules:** Enforces `Asia/Kolkata` (IST) date bounds (`today` to `+3` days, excluding Sundays), valid slots, pincode serviceability checks, per-brand tone/actions/languages, and explicit customer confirmation.
- **Idempotent TMS Sync &amp; Real-Time Ops Desk:** Enforces **30 RPM/key** rate limits, `Idempotency-Key` write-backs, high-value COD flagging (`≥ ₹2,500`), real-time SSE live stream (`/api/ops/events`), 1-click **Human Takeover**, **Performance Analytics**, and **Team &amp; Brand Management**.

---

## ◈ Architecture

```mermaid
flowchart LR
    TMS["Dellivery TMS Sandbox"] -->|"Paginated Poller + Webhooks"| ING["Ingestion Service"]
    ING --> DB[("PostgreSQL 16")]
    DB --> ORCH["Conversation Orchestrator"]
    ORCH --> PRIV["PII Privacy Gateway"]
    PRIV --> LLM["LLM Provider (Redacted)"]
    ORCH --> POL["Deterministic Policy Engine"]
    POL --> OUT["Action Outbox & Lock"]
    OUT -->|"30 RPM Limiter + Idempotency-Key"| TMS
    DB --> OPS["Next.js Ops Console (/ops)"]
    OPS -->|"Human Takeover / Retry"| ORCH
```

---

## ⚡ Key Capabilities

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>5 NDR Reason Playbooks</h3>
      <ul>
        <li><b>Customer Unreachable:</b> Offers reattempt or address verification without blaming.</li>
        <li><b>Address Issue:</b> Collects house no., landmark, city &amp; pincode; validates serviceability first.</li>
        <li><b>Future Delivery:</b> Validates IST date window (no Sundays) &amp; delivery slot.</li>
        <li><b>Customer Refused:</b> Confirms refusal or persistent <i>"never ordered"</i> claims for RTO.</li>
        <li><b>COD Not Ready:</b> Offers prepaid conversion via TMS payment link with zero false promises.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>Trust, Safety &amp; Ops Controls</h3>
      <ul>
        <li><b>Instant STOP Opt-Out:</b> Transactionally suppresses future messages and syncs TMS opt-out.</li>
        <li><b>Single-Reminder Cap:</b> Maximum 1 reminder before marking <code>no_reply</code> for ops review.</li>
        <li><b>Zero Double-Booking:</b> Transaction-scoped advisory locks + partial unique index.</li>
        <li><b>Role-Based Ops Access:</b> HttpOnly signed session cookies (<code>ops_lead</code> / <code>desk_agent</code>).</li>
        <li><b>Graphite Black &amp; Light UI:</b> Smooth Framer Motion transitions across Landing, Desk, Analytics &amp; Simulator.</li>
      </ul>
    </td>
  </tr>
</table>

---

## 🚀 Quick Start

### 1. Environment Configuration
```powershell
cd d:\Projects\ReDeliver
Copy-Item .env.example .env
```
Configure `APP_ENCRYPTION_KEY` and optional `LLM_API_KEY`, `TMS_DEV_API_KEY`, `OPS_API_KEY`, and `WEBHOOK_SECRET` in `.env`.

### 2. Run Across 4 Terminals

<details open>
<summary><strong>Terminal 1 — PostgreSQL 16 (Docker)</strong></summary>

```powershell
cd d:\Projects\ReDeliver
docker compose up -d
```

</details>

<details open>
<summary><strong>Terminal 2 — FastAPI Backend (with <code>.venv</code>)</strong></summary>

```powershell
cd d:\Projects\ReDeliver\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r ..\requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```
- **API Docs:** `http://127.0.0.1:8000/docs`
- **Health Check:** `http://127.0.0.1:8000/health/ready`

</details>

<details>
<summary><strong>Terminal 3 — Background Worker (with <code>.venv</code>)</strong></summary>

```powershell
cd d:\Projects\ReDeliver\backend
.\.venv\Scripts\Activate.ps1
python -m app.workers.runner
```
*Runs continuous NDR polling, `UNKNOWN` write reconciliation, outbox retries, and 1-reminder/`no_reply` sweeps.*

</details>

<details open>
<summary><strong>Terminal 4 — Next.js Frontend</strong></summary>

```powershell
cd d:\Projects\ReDeliver\frontend
npm install
npm run dev
```
- **Landing Page:** `http://localhost:3000`
- **Ops Rescue Desk:** `http://localhost:3000/ops`
- **Performance Analytics:** `http://localhost:3000/ops/performance`
- **Conversation Simulator:** `http://localhost:3000/ops/simulator`
- **Operator Sign In:** `http://localhost:3000/login`

</details>

---

## 🔌 API Surface

| Group | Endpoints | Auth |
|---|---|---|
| **Evaluator** | `POST /api/eval/conversations`, `POST /api/eval/conversations/{id}/messages` | Per-conversation `tms_api_key` |
| **Customer &amp; Voice** | `POST /api/conversations/start`, `/messages`, `/voice`, `GET /api/conversations/{id}`, `POST /api/voice/tts`, `GET /api/shipments/{awb}/timeline` | Public / Shipment scoped |
| **Operator Auth** | `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/session`, `GET /api/auth/me` | HttpOnly session cookie |
| **Ops Console** | `GET /api/ops/events` (SSE), `/shipments`, `/conversations/{id}` (`/takeover`, `/release`, `/messages`, `/voice`, `/voice-call`), `GET /api/ops/pincodes/{pincode}`, `GET /api/ops/metrics`, `GET/POST /api/ops/brands`, `GET/POST/PATCH /api/ops/operators`, `POST /api/ops/actions/{id}/retry`, `GET/POST /api/ops/poller/*` | Cookie or `X-Ops-Key` (`ops_lead` / `desk_agent`) |
| **Webhooks &amp; Health** | `POST /api/webhooks/tms`, `GET/POST /api/webhooks/whatsapp`, `POST /api/webhooks/payment`, `POST /api/webhooks/voice/twiml/{id}`, `GET /health/live`, `GET /health/ready`, `GET /api/public/summary` | Signature / Secret / Public |

---

## 🧪 Testing & Evaluation

```powershell
# Backend unit & integration tests (27/27 passing)
cd d:\Projects\ReDeliver\backend
.\.venv\Scripts\Activate.ps1
pytest tests -v

# Frontend TypeScript & production build
cd d:\Projects\ReDeliver\frontend
npx tsc --noEmit
npm run build

# 300-sample gold-label evaluation harness (offline benchmark or live TMS)
cd d:\Projects\ReDeliver\backend
.\.venv\Scripts\python.exe -m eval.run_eval --offline
```
- **Offline 300-Sample Benchmark:** `300` evaluated · `158` rescued · **₹2.85** est. cost per rescue · **₹27,650** est. RTO freight saved.

---

## 🚢 Production Deployment

- **Live Stack:** Frontend on **Vercel** (`https://redeliver-pi.vercel.app`), FastAPI backend on **Render** (`https://redeliver-cydp.onrender.com`), and PostgreSQL 16 on **Neon**.
- **Vercel (Frontend):** Set Root Directory to `frontend` and `NEXT_PUBLIC_API_BASE_URL=https://redeliver-cydp.onrender.com`.
- **Render (Backend):** Build Command `pip install -r requirements.txt`, Start Command `cd backend && alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT`, with `DATABASE_URL` (Neon), `APP_ENV=production`, `OPS_REQUIRE_LOGIN=true`, `APP_BASE_URL=https://redeliver-cydp.onrender.com`, and `FRONTEND_ORIGIN=https://redeliver-pi.vercel.app` (or use [`render.yaml`](render.yaml) for API + Background Worker).
- **Docker Compose (Self-Hosted Full Stack):** `docker compose -f docker-compose.prod.yml up -d --build` (runs PostgreSQL, FastAPI API, Background Worker, and Next.js).
- **Bootstrap Production Admin:**
  ```powershell
  python -m app.cli create-admin --email ops@redeliver.in --name "Vivek Chaurasiya" --role ops_lead --password "YourStrongPassword123!"
  ```

---

## 📁 Repository Structure

```text
ReDeliver/
├── backend/
│   ├── app/
│   │   ├── api/                 # auth, eval, customer_chat, ops, webhooks, health
│   │   ├── core/                # config, clock (IST/UTC), security, auth, logging
│   │   ├── db/                  # SQLAlchemy ORM models, session, Alembic migrations
│   │   ├── domain/              # enums, deterministic policies, state_machine
│   │   ├── integrations/        # tms client/limiter/retry/schemas, llm provider
│   │   ├── services/            # conversation, action, ingestion, privacy, brand, metrics
│   │   └── workers/             # poller, outbox, reconcile, reminders, runner
│   ├── eval/                    # Gold-label evaluation harness (run_eval.py)
│   └── tests/                   # Unit, state-machine, policy, worker, and E2E API tests
├── frontend/
│   └── src/
│       ├── app/                 # /, /about, /docs, /features, /login, /pay/[id], /ops, /ops/performance, /ops/simulator
│       ├── components/          # OpsShell, PublicNavbar, HeroRescuePreview, VoiceRecorderButton, KpiStrip, QueueRail, ConversationPane, InspectorPanel, Footer, ThemeToggle
│       ├── lib/                 # Typed API client & formatters
│       └── types/               # TypeScript interfaces
├── docs/                        # Architecture, PRD, TMS contract, API spec, safety, ADRs
├── docker-compose.yml           # Local PostgreSQL 16 service
├── requirements.txt             # Python dependencies
└── .env.example                 # Environment configuration template
```

---

## 🔐 Test Logins

### Live Production (`https://redeliver-pi.vercel.app/login`)

| Role | Email | Password | Capabilities |
| :--- | :--- | :--- | :--- |
| **Ops Lead** (`ops_lead`) | `ops@redeliver.in` | `YourStrongPassword123!` | Full Rescue Desk, Sync NDRs, Brand Config, Team Management |
| **Desk Agent** (`desk_agent`) | `agent@redeliver.in` | `YourAgentPassword123!` | Rescue Desk queue, Human Takeover, Text/Voice Replies, TMS Retry |

### Local Development (`APP_ENV=development`)

In development, ReDeliver seeds two pilot operator accounts on first login (and exposes one-click fill buttons on `/login`):

| Role | Email | Password | Capabilities |
| :--- | :--- | :--- | :--- |
| **Ops Lead** (`ops_lead`) | `lead@redeliver.in` | `redeliver123` | Full Rescue Desk, Sync NDRs, Brand Config, Team Management |
| **Desk Agent** (`desk_agent`) | `agent@redeliver.in` | `redeliver123` | Rescue Desk queue, Human Takeover, Text/Voice Replies, TMS Retry |

---

## 📊 Feature Status

| Requirement | Status | Implementation |
| :--- | :--- | :--- |
| **M1: Discovery Note** | Complete | `docs/discovery.md` |
| **M2: TMS Integration** | Complete | Rate-limited (30 RPM), backoff, pagination, idempotent write-backs |
| **M3: Conversation Agent** | Complete | 5 NDR flows, 10+ languages, pincode check, 1-reminder cap, polite close |
| **M4: Write-Back & Timeline** | Complete | `actions` ledger + per-shipment `timeline_events` |
| **M5: Ops Console** | Complete | `/ops` 3-pane Rescue Desk, SSE live stream, takeover, `/ops/performance` |
| **M6: Safety & Privacy** | Complete | Fernet PII encryption, LLM/log masking, no-promise filter, `STOP` opt-out |
| **G1: 300-Sample Eval & ₹ Cost** | Complete | `backend/eval/run_eval.py` (300 samples, ₹2.85 est. cost/rescue, ₹27,650 saved) |
| **G2: Config per Brand** | Complete | Runtime enforcement + `/ops` **Brands** modal (tone, actions, languages) |
| **Real-User Channels** | Complete | Meta WhatsApp Cloud API (text, interactive buttons, voice notes), Twilio Voice (`NO_REPLY`), UPI Checkout (`/pay/[id]`) |

---

## 🤖 AI Usage Log

| Area | How AI / LLMs Were Used |
| :--- | :--- |
| **Runtime Agent NLU & Voice** | Gemini (`gemini-2.5-flash`) is used behind `privacy_service.redact_for_llm` for open-ended multilingual intent parsing, multimodal voice transcription (STT), and same-language reply localization across 10+ Indian languages. |
| **Deterministic Safety Boundary** | All critical rules (`STOP` opt-out, 1-reminder cap, IST Sunday validation, pincode serviceability, confirmation gates, and no-promise checks) are enforced deterministically in Python—never delegated solely to LLM prompts. |
| **Development Assistance** | AI coding assistance was used for scaffolding, test generation, UI refactoring, and documentation; all backend invariants (27/27 pytest tests), 300-sample eval runs, and Next.js production builds were verified directly against the codebase. |

---

## 📚 Documentation Index

- [ARCHITECTURE.md](ARCHITECTURE.md) — System architecture diagram, PostgreSQL data model, and trade-offs
- [agent.md](agent.md) — Mandatory engineering & safety rules
- [docs/discovery.md](docs/discovery.md) & [docs/prd.md](docs/prd.md) — Product discovery and requirements
- [docs/architecture.md](docs/architecture.md) & [docs/database.md](docs/database.md) — System architecture and PostgreSQL schema
- [docs/tms-integration.md](docs/tms-integration.md) & [docs/api-specification.md](docs/api-specification.md) — TMS & application API contracts
- [docs/safety-security.md](docs/safety-security.md) & [docs/agent-behavior.md](docs/agent-behavior.md) — Privacy boundary and conversation playbooks
- [docs/testing-evaluation.md](docs/testing-evaluation.md) & [docs/deployment.md](docs/deployment.md) — Evaluation plan and deployment guide
