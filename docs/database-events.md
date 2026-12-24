# Event and Timeline Taxonomy

Timeline is append-only. Each event has `event_id`, `shipment_id`, optional `conversation_id`, `event_type`, `actor`, `occurred_at`, `summary_masked`, and redacted metadata.

| Event type | Meaning |
|---|---|
| `NDR_INGESTED` | NDR stored from poller or webhook |
| `CONVERSATION_CREATED` | Conversation initialized |
| `OUTBOUND_SENT` | Customer-facing message sent |
| `INBOUND_RECEIVED` | Customer turn received |
| `REMINDER_SENT` | Single reminder sent |
| `PINCОDE_CHECKED` | Serviceability lookup completed |
| `ACTION_PROPOSED` | Agent proposed an action |
| `ACTION_CONFIRMED` | Customer confirmed |
| `TMS_WRITE_STARTED` | Write attempt began |
| `TMS_WRITE_SUCCEEDED` | TMS confirmed write |
| `TMS_WRITE_FAILED` | Definitive failure |
| `TMS_WRITE_UNKNOWN` | Outcome ambiguous; reconciliation required |
| `TMS_RECONCILED` | Shipment read resolved ambiguous state |
| `HUMAN_TAKEOVER` | Human took control |
| `HUMAN_RELEASE` | Human returned control |
| `OPT_OUT_REQUESTED` | STOP received/local suppression set |
| `OPT_OUT_CONFIRMED` | TMS opt-out confirmed |
| `CONVERSATION_RESOLVED` | Conversation reached terminal outcome |
| `HANDOFF_REQUIRED` | Human follow-up required |

Do not include raw customer PII in `summary_masked` or metadata.
