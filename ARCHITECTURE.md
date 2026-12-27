# ReDeliver — System Architecture & Technical Diagrams

## 1. High-Level System Architecture

```mermaid
flowchart LR
  TMS["Dellivery TMS"] -->|Webhook / Poller| API["FastAPI Backend"]
  API -->|Persist State| DB[("PostgreSQL 16")]
  API -->|PII-Redacted Context| PRIV["Privacy Gateway"]
  PRIV -->|Text NLU & Audio STT| LLM["Gemini LLM"]
  API -->|Text, Interactive Buttons, Voice Notes| WA["Meta WhatsApp Cloud API"]
  API -->|NO_REPLY Outbound Calls| TW["Twilio Programmable Voice"]
  API -->|COD to Prepaid Links| PAY["Razorpay / UPI Checkout"]
  API -->|SSE Live Stream| OPS["Next.js 15 Ops Console"]
  WRK["Background Worker"] -->|Poll, Retry, Reconcile, Reminders, Retention| DB
  WRK -->|Idempotent Write-Backs| TMS
```

---

## 2. Conversation State Machine

```mermaid
stateDiagram-v2
  [*] --> NEW
  NEW --> CONTACTED : "Opening WhatsApp / Template Sent"
  CONTACTED --> WAITING_FOR_CUSTOMER : "1st Reminder Sent"
  CONTACTED --> NEEDS_CONFIRMATION : "Valid Slot / Address / Prepaid / RTO"
  WAITING_FOR_CUSTOMER --> NEEDS_CONFIRMATION : "Customer Replies with Details"
  WAITING_FOR_CUSTOMER --> NO_REPLY : "No Reply After 1 Reminder (Triggers AI Voice Call)"
  NEEDS_CONFIRMATION --> ACTION_PENDING : "Customer Explicitly Confirms"
  ACTION_PENDING --> RESOLVED : "TMS Write Succeeded"
  ACTION_PENDING --> RTO_CONFIRMED : "TMS RTO Confirmed"
  ACTION_PENDING --> ACTION_FAILED : "TMS Error (Retryable via Idempotency Key)"
  CONTACTED --> HUMAN_TAKEOVER : "Operator Takes Over"
  WAITING_FOR_CUSTOMER --> HUMAN_TAKEOVER : "Operator Takes Over"
  NEEDS_CONFIRMATION --> HUMAN_TAKEOVER : "Operator Takes Over"
  HUMAN_TAKEOVER --> WAITING_FOR_CUSTOMER : "Operator Releases to AI"
  CONTACTED --> OPTED_OUT : "STOP Received (Permanent)"
  WAITING_FOR_CUSTOMER --> OPTED_OUT : "STOP Received (Permanent)"
  CONTACTED --> CLOSED_POLITELY : "Abusive Language"
  CONTACTED --> NEEDS_HUMAN : "Wrong Recipient / Disallowed Action"
```

---

## 3. End-to-End Rescue & Idempotent TMS Sequence

```mermaid
sequenceDiagram
  autonumber
  participant TMS as "Dellivery TMS"
  participant API as "FastAPI + Worker"
  participant PRIV as "Privacy & Policy Engine"
  participant CUST as "Customer (WhatsApp / Voice)"
  participant OPS as "Ops Console (/ops)"

  TMS->>API: "NDR Created (Webhook or Poller)"
  API->>CUST: "Localized Opening (Text / Template)"
  API-->>OPS: "SSE: shipment.ingested"
  CUST->>API: "Reply (Text, Button, or Voice Note)"
  API->>PRIV: "Redact PII & Check STOP / Abuse / Promises"
  PRIV->>TMS: "GET /v1/pincodes/{pincode} (if address)"
  API->>CUST: "Interactive Confirmation Prompt"
  CUST->>API: "Yes, confirm"
  API->>TMS: "POST /v1/shipments/{awb}/... (Idempotency-Key)"
  TMS-->>API: "200 OK (Confirmed)"
  API-->>OPS: "SSE: conversation.updated (RESOLVED)"
```

---

## 4. PostgreSQL Entity-Relationship Model

```mermaid
erDiagram
  BRANDS ||--o{ SHIPMENTS : "owns"
  SHIPMENTS ||--o{ CONVERSATIONS : "has"
  SHIPMENTS ||--o{ TIMELINE_EVENTS : "audits"
  SHIPMENTS ||--o{ OPT_OUTS : "tracks"
  CONVERSATIONS ||--o{ MESSAGES : "contains"
  CONVERSATIONS ||--o{ ACTIONS : "executes"
  CONVERSATIONS ||--o{ TIMELINE_EVENTS : "logs"

  BRANDS {
    uuid id PK
    string name UK
    json tone_config
    json allowed_languages
    json policy_config
    text tms_api_key_encrypted
    text webhook_secret_encrypted
  }
  SHIPMENTS {
    uuid id PK
    string awb UK
    string ndr_id UK
    uuid brand_id FK
    string reason_code
    string status
    string payment_mode
    int cod_amount_paise
    text customer_name_encrypted
    text phone_encrypted
    string phone_hash
    json address_encrypted
  }
  CONVERSATIONS {
    uuid id PK
    uuid shipment_id FK
    string state
    string language
    string outcome
    int reminder_count
    datetime opted_out_at
    datetime human_takeover_at
    datetime resolved_at
  }
  MESSAGES {
    uuid id PK
    uuid conversation_id FK
    string sender
    text body_encrypted
    text body_masked
    string language
  }
  ACTIONS {
    uuid id PK
    uuid conversation_id FK
    string action_type
    string idempotency_key UK
    string status
    int attempt_count
  }
  TIMELINE_EVENTS {
    uuid id PK
    uuid shipment_id FK
    string event_type
    text summary_masked
    string actor_type
  }
  OPERATOR_USERS {
    uuid id PK
    string email UK
    string name
    string role
    string password_hash
    boolean is_active
  }
```

---

## 5. Privacy & Security Boundary

```mermaid
flowchart TD
  RAW["Raw Customer PII (Name, Phone, Address)"] -->|Fernet Encrypt| DB[("PostgreSQL *_encrypted")]
  RAW -->|Authorized Fulfillment Only| TMS["Dellivery TMS"]
  RAW -->|HMAC-SHA256| HASH["Keyed phone_hash (Webhook Routing)"]
  RAW -->|privacy_service.redact_for_llm| MASKED["Masked Text ([PHONE], [PINCODE], DLV***)"]
  MASKED --> LLM["Gemini LLM"]
  MASKED --> LOGS["Structured Logs & Sentry (Headers Scrubbed)"]
  MASKED --> UI["Ops Console UI"]
```

---

## 6. Key Architectural Trade-offs

1. **Hybrid Deterministic Guardrails + LLM Fallback (vs. Pure LLM Agent):**
   - *Trade-off:* Pure LLM agents risk hallucinating discounts, leaking PII, or double-writing to the TMS.
   - *Decision:* All high-stakes rules (`STOP` opt-out, 1-reminder cap, IST Sunday exclusion, pincode serviceability check, explicit confirmation gate, and no-promise validation) are enforced deterministically in Python (`policies.py`, `state_machine.py`), while Gemini handles open-ended NLU and multimodal voice transcription behind PII redaction.
2. **PostgreSQL-Backed Rate Limiter & Idempotency Ledger (vs. Redis):**
   - *Trade-off:* Redis is faster for ephemeral counters, but adds another stateful dependency to operate.
   - *Decision:* Using PostgreSQL (`tms_rate_limit_buckets`, `actions.idempotency_key`) keeps transactional consistency between conversation state, action intent, and TMS rate limits with zero extra infrastructure.
3. **Server-Sent Events (SSE) + Polling Fallback (vs. Full WebSocket Broker):**
   - *Trade-off:* WebSockets support bidirectional framing, but require sticky sessions or a Redis pub/sub layer across workers.
   - *Decision:* Unidirectional SSE (`GET /api/ops/events`) over standard HTTP works cleanly behind cloud proxies/tunnels for pushing live WhatsApp & TMS updates to `/ops`, paired with a 45s background refresh fallback.
4. **Fernet Field-Level Encryption + Keyed HMAC Hashes (vs. Plaintext DB Columns):**
   - *Trade-off:* Encrypting names, phones, and addresses prevents SQL `LIKE` queries on PII.
   - *Decision:* Storing `phone_hash` (HMAC-SHA256) enables O(1) inbound WhatsApp webhook matching without ever exposing raw phone numbers in logs, prompts, or the Ops UI.
