# ReDeliver — Production Readiness & Real-User Implementation Plan

This document details every engineering, security, integration, and operational step required to transition **ReDeliver** from a sandbox/pilot build to a live production application serving real D2C shoppers and NDR operations teams.

---

## Part 1: WhatsApp Business Cloud API Adapter (Customer Messaging Channel)

### 1.1 Architecture
Real customers do not log into a web simulator; they reply on WhatsApp. The WhatsApp adapter bridges Meta's Cloud API (or BSPs like Gupshup/Interakt) to `ConversationService`:
1. **Outbound NDR Initiation:** When `IngestionService` ingests a new open NDR (`ndr.created` webhook or `poller.py`), it creates the conversation and sends an approved WhatsApp template message in the customer's preferred language (`en`, `hinglish`, `hi`, `ta`).
2. **Inbound Webhook Verification (`GET /api/webhooks/whatsapp`):** Validates `hub.mode=subscribe` and `hub.verify_token == WHATSAPP_VERIFY_TOKEN`, returning `hub.challenge`.
3. **Inbound Message Processing (`POST /api/webhooks/whatsapp`):**
   - Verifies `X-Hub-Signature-256` using HMAC-SHA256 (`WHATSAPP_APP_SECRET`) over the raw request body.
   - Extracts sender phone number and message text (`entry[].changes[].value.messages[]`).
   - Resolves the active `Shipment` / `Conversation` via keyed `phone_hash` (never logging raw phone numbers).
   - Executes `ConversationService.process_customer_message(db, conversation_id, text)`.
   - Dispatches each returned agent reply via `WhatsAppClient.send_text_message` (unless `opted_out_at` is set).
4. **Human Takeover Outbound:** When an operator sends a reply via `POST /api/ops/conversations/{id}/messages` during `HUMAN_TAKEOVER`, if WhatsApp is configured and the customer has not opted out, the backend also dispatches the human message to WhatsApp.
5. **Frontend Integration:** The Ops Console displays live WhatsApp channel readiness (`GET /api/ops/channels/whatsapp/status`) without ever exposing access tokens or app secrets.

### 1.2 Environment Variables
- `WHATSAPP_VERIFY_TOKEN`
- `WHATSAPP_ACCESS_TOKEN`
- `WHATSAPP_PHONE_NUMBER_ID`
- `WHATSAPP_APP_SECRET`
- `WHATSAPP_API_VERSION=v21.0`

---

## Part 2: Live LLM NLU Tuning & 300-Sample Gold Evaluation

1. **Configure `LLM_API_KEY` & `LLM_MODEL`:** Enable Gemini (or configured provider) behind `privacy_service.redact_for_llm`.
2. **Run Full 300-Sample Evaluation:**
   ```powershell
   python -m eval.run_eval --tms-api-key <SANDBOX_KEY>
   ```
3. **Iterate on Error Clusters:** Inspect per-language (`en`, `hinglish`, `hi`, `ta`) and per-reason accuracy; refine prompt examples and deterministic slot extractors until target accuracy and **0 safety violations / 0 PII leaks** are achieved.

---

## Part 3: Production Security, Operator Management & RBAC

1. **Strict Auth Enforcement:** Set `APP_ENV=production` and `OPS_REQUIRE_LOGIN=true` so all `/api/ops/*` routes require an authenticated `redeliver_ops_session` HttpOnly cookie or `OPS_API_KEY`.
2. **Operator Onboarding CLI / Admin Endpoint:** Replace seeded dev accounts (`lead@redeliver.in`, `agent@redeliver.in`) with real operator accounts, strong passwords, and `is_active` deactivation support.
3. **HTTPS & Cookie Hardening:** Serve behind TLS so `Secure=True`, `HttpOnly=True`, `SameSite=Lax` cookies and strict `FRONTEND_ORIGIN` CORS apply.
4. **Secret Management:** Store `APP_ENCRYPTION_KEY`, `DATABASE_URL`, `LLM_API_KEY`, and `WHATSAPP_ACCESS_TOKEN` in a managed secret store (never in git).

---

## Part 4: Live TMS Onboarding, Data Retention & Worker Reliability

1. **Production TMS Registration:** Register the live webhook URL via `POST /v1/webhooks` (`TMSClient.register_webhook`) and keep `python -m app.workers.runner` running continuously for polling, `UNKNOWN` reconciliation, outbox retries, and 1-reminder/`no_reply` sweeps.
2. **Client Policy Sign-Off:** Lock `REMINDER_DELAY_MINUTES`, opt-out scope (`shipment` vs `customer` vs `brand`), `redirect` workflow, and PII retention/anonymization schedule with legal/ops stakeholders.
3. **Scheduled Retention Job:** Implement a periodic anonymization task that scrubs `*_encrypted` PII columns after the approved retention window while preserving non-PII audit `timeline_events` and aggregate metrics.

---

## Part 5: Containerization, Deployment & Observability

1. **Separate Deployable Processes:**
   - **Frontend:** Next.js (`npm run build && npm run start`) on Vercel or container.
   - **Backend API:** FastAPI (`uvicorn app.main:app --workers 2`) on Render / Railway / Fly.io.
   - **Background Worker:** Dedicated process (`python -m app.workers.runner`).
   - **Database:** Managed PostgreSQL (Neon or Supabase) with `alembic upgrade head`.
2. **Error Tracking & Alerting:** Configure `SENTRY_DSN` with PII scrubbing (`before_send`), and alert on:
   - Repeated TMS `5xx` / `429` spikes
   - `actions` stuck in `UNKNOWN` or `FAILED` beyond retry budget
   - `opt_out` write failures
