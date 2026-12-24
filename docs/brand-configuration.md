# Brand Configuration

Brand-specific behavior must be data-driven, not scattered across prompt text.

Suggested config:
```json
{
  "brand_key": "example",
  "display_name": "Example Brand",
  "tone": "polite, concise, helpful",
  "allowed_languages": ["en", "hinglish", "hi", "ta"],
  "allowed_actions": ["reattempt", "address_update", "prepaid", "rto"],
  "prohibited_promises": ["refund", "discount", "free_delivery"],
  "escalation_rules": {
    "abuse": "close_politely",
    "no_reply": "one_reminder_then_handoff"
  }
}
```

This is an application configuration example, not a claim that the pilot TMS exposes a brand configuration API. Client approval is required before brand-specific policy changes. Global safety rules cannot be overridden by brand config.
