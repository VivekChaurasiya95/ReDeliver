import re
from dataclasses import dataclass, field

_PHONE_RE = re.compile(r"(?:\+?91[\-\s]?)?[6-9]\d{9}\b")
_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_PINCODE_RE = re.compile(r"\b([1-9]\d{5})\b")


@dataclass
class RedactionResult:
    masked_text: str
    placeholders: dict[str, str] = field(default_factory=dict)


def redact_for_llm(
    text: str,
    *,
    known_address_line1: str | None = None,
    known_landmark: str | None = None,
    known_phone: str | None = None,
) -> RedactionResult:
    """
    Remove raw PII (phones, emails, street lines, landmarks) before any external LLM call
    or general log entry.
    """
    placeholders: dict[str, str] = {}
    masked = text

    if known_phone and known_phone in masked:
        placeholders["[PHONE_1]"] = known_phone
        masked = masked.replace(known_phone, "[PHONE_1]")

    def _sub_phone(match: re.Match[str]) -> str:
        val = match.group(0)
        key = "[PHONE_1]"
        placeholders.setdefault(key, val)
        return key

    masked = _PHONE_RE.sub(_sub_phone, masked)
    masked = _EMAIL_RE.sub("[EMAIL_1]", masked)

    if known_address_line1 and len(known_address_line1.strip()) >= 4:
        if known_address_line1.strip().lower() in masked.lower():
            pattern = re.compile(re.escape(known_address_line1.strip()), re.IGNORECASE)
            placeholders["[ADDRESS_1]"] = known_address_line1.strip()
            masked = pattern.sub("[ADDRESS_1]", masked)

    if known_landmark and len(known_landmark.strip()) >= 4:
        if known_landmark.strip().lower() in masked.lower():
            pattern = re.compile(re.escape(known_landmark.strip()), re.IGNORECASE)
            placeholders["[LANDMARK_1]"] = known_landmark.strip()
            masked = pattern.sub("[LANDMARK_1]", masked)

    return RedactionResult(masked_text=masked, placeholders=placeholders)


def mask_for_display(text: str) -> str:
    """Mask phone numbers and emails for ops/log display."""
    masked = _PHONE_RE.sub("<REDACTED_PHONE>", text)
    masked = _EMAIL_RE.sub("<REDACTED_EMAIL>", masked)
    return masked


def extract_pincode(text: str) -> str | None:
    m = _PINCODE_RE.search(text)
    return m.group(1) if m else None
