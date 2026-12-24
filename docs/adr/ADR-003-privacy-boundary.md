# ADR-003: Keep customer PII outside external AI and logs

**Status:** Accepted

## Context
Client legal constraint prohibits phone numbers and addresses in third-party AI logs; kickoff explicitly says not to send customer numbers to ChatGPT or similar services.

## Decision
Keep raw PII in the trusted backend/TMS boundary. Redact before external model calls and logs. Use local extraction/placeholder mapping for address details.

## Consequences
- Prompts and logs must be tested for PII leakage.
- Address understanding may need deterministic parsing or human handoff.
- No raw prompt/completion logging.
