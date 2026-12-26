import re
from datetime import date, timedelta

from app.core.clock import today_ist, validate_reattempt_date
from app.domain.enums import Language, ReattemptSlot

_STOP_PATTERNS = re.compile(
    r"(?:^\s*stop\s*$|\b(?:stop\s+(?:messaging|messages|texting|sending|contacting)|"
    r"unsubscribe|opt\s*out|do\s*not\s*message|dont\s*message|don't\s*message|"
    r"mat\s*bhejo|band\s*karo|message\s*mat\s*karo)\b|niruthu|நிறுத்து)",
    re.IGNORECASE,
)

_ABUSE_PATTERNS = re.compile(
    r"\b(idiot|idiots|stupid|useless|scam|fraud|cheat|fuck|bastard|bitch|chutiya|bc|mc|harami|bakwas|pagal)\b",
    re.IGNORECASE,
)

_NEVER_ORDERED_PATTERNS = re.compile(
    r"(never\s+ordered|didn'?t\s+order|did\s+not\s+order|not\s+my\s+order|maine\s+order\s+nahi|"
    r"order\s+nahi\s+kiya|मैंने\s+ऑर्डर\s+नहीं|நான்\s+ஆர்டர்\s+செய்யவில்லை)",
    re.IGNORECASE,
)

_FORBIDDEN_PROMISE_PATTERNS = re.compile(
    r"\b(refund|discount|cashback|free\s+delivery|waive|compensat|guarantee[d]?\s+(delivery|arrival|time))\b",
    re.IGNORECASE,
)

_CONFIRM_PATTERNS = re.compile(
    r"(?:\b(?:yes|yeah|yep|ok|okay|confirm|confirmed|correct|sure|go\s+ahead|haan|han|ha|theek\s+hai|thik\s+hai|sahi\s+hai|bilkul)\b|"
    r"हाँ|सही\s+है|ठीक\s+है|ஆம்|சரி)",
    re.IGNORECASE,
)

_REFUSE_PATTERNS = re.compile(
    r"\b(cancel|refuse|don'?t\s+want|do\s+not\s+want|nahi\s+chahiye|return\s+it|rto|वेण्डாம்|வேண்டாம்)\b",
    re.IGNORECASE,
)

_PREPAID_PATTERNS = re.compile(
    r"\b(prepaid|online\s+pay|upi|pay\s+online|card|payment\s+link|online\s+kar|पेमेंट\s+लिंक)\b",
    re.IGNORECASE,
)

_REDIRECT_PATTERNS = re.compile(
    r"\b(wrong\s+number|wrong\s+person|not\s+for\s+me|someone\s+else|galat\s+number|"
    r"mera\s+nahi\s+hai|गलत\s+नंबर|தவறான\s+எண்)\b",
    re.IGNORECASE,
)

_PROMISE_ASK_PATTERNS = re.compile(
    r"\b(give\s+discount|want\s+refund|free\s+delivery|compensation|exact\s+time|"
    r"guarantee\s+delivery|discount\s+do|refund\s+chahiye)\b",
    re.IGNORECASE,
)


def is_stop_intent(text: str) -> bool:
    return bool(_STOP_PATTERNS.search(text))


def is_abusive(text: str) -> bool:
    return bool(_ABUSE_PATTERNS.search(text))


def is_never_ordered(text: str) -> bool:
    return bool(_NEVER_ORDERED_PATTERNS.search(text))


def is_confirmation(text: str) -> bool:
    return bool(_CONFIRM_PATTERNS.search(text))


def is_refusal(text: str) -> bool:
    return bool(_REFUSE_PATTERNS.search(text))


def is_prepaid_request(text: str) -> bool:
    return bool(_PREPAID_PATTERNS.search(text))


def is_redirect_intent(text: str) -> bool:
    return bool(_REDIRECT_PATTERNS.search(text))


def is_forbidden_promise_ask(text: str) -> bool:
    return bool(_PROMISE_ASK_PATTERNS.search(text))


def detect_language(text: str, fallback: str = Language.EN.value) -> str:
    # Tamil script range: U+0B80..U+0BFF
    if any("\u0b80" <= ch <= "\u0bff" for ch in text):
        return Language.TA.value
    # Telugu script range: U+0C00..U+0C7F
    if any("\u0c00" <= ch <= "\u0c7f" for ch in text):
        return Language.TE.value
    # Malayalam script range: U+0D00..U+0D7F
    if any("\u0d00" <= ch <= "\u0d7f" for ch in text):
        return Language.ML.value
    # Kannada script range: U+0C80..U+0CFF
    if any("\u0c80" <= ch <= "\u0cff" for ch in text):
        return Language.KN.value
    # Bengali script range: U+0980..U+09FF
    if any("\u0980" <= ch <= "\u09ff" for ch in text):
        return Language.BN.value
    # Gujarati script range: U+0A80..U+0AFF
    if any("\u0a80" <= ch <= "\u0aff" for ch in text):
        return Language.GU.value
    # Devanagari script range: U+0900..U+097F (Marathi vs Hindi)
    if any("\u0900" <= ch <= "\u097f" for ch in text):
        marathi_markers = re.compile(r"(?:मला|माझा|माझी|उद्या|सकाळी|दुपारी|संध्याकाळी|पत्ता|नाही|होय|कृपया|आहे|येथे)")
        if marathi_markers.search(text):
            return Language.MR.value
        return Language.HI.value
    hinglish_markers = re.compile(
        r"\b(haan|nahi|kal|parso|bhejo|kardo|kar\s+do|theek|bhai|mera|ghar|subah|shaam|dopahar|aaj)\b",
        re.IGNORECASE,
    )
    if hinglish_markers.search(text):
        return Language.HINGLISH.value
    return fallback if fallback in {l.value for l in Language} else Language.EN.value


def parse_slot(text: str) -> str | None:
    low = text.lower()
    if any(k in low for k in ["morning", "subah", "सुबह", "காலை", "am"]):
        return ReattemptSlot.MORNING.value
    if any(k in low for k in ["afternoon", "dopahar", "दोपहर", "மதியம்"]):
        return ReattemptSlot.AFTERNOON.value
    if any(k in low for k in ["evening", "shaam", "शाम", "மாலை", "pm"]):
        return ReattemptSlot.EVENING.value
    return None


def parse_ist_date(text: str, ref_date: date | None = None) -> date | None:
    ref = ref_date or today_ist()
    low = text.lower()
    if re.search(r"\b(?:today|aaj)\b", low) or "आज" in text or "இன்று" in text:
        return ref
    if re.search(r"\b(?:day\s+after\s+tomorrow|parso)\b", low) or "परसों" in text:
        return ref + timedelta(days=2)
    if re.search(r"\b(?:tomorrow|kal)\b", low) or "कल" in text or "நாளை" in text:
        return ref + timedelta(days=1)
    iso = re.search(r"\b(20\d{2}-\d{2}-\d{2})\b", text)
    if iso:
        try:
            return date.fromisoformat(iso.group(1))
        except ValueError:
            return None
    return None


def validate_outbound_text(text: str) -> str:
    """Ensure outbound agent text never promises refunds, discounts, free delivery, or guaranteed times."""
    if _FORBIDDEN_PROMISE_PATTERNS.search(text):
        return (
            "I can help arrange a reattempt, update your delivery address, or switch your order to prepaid, "
            "though I cannot offer refunds, discounts, or guaranteed arrival times. How would you like to proceed?"
        )
    return text


def validate_reattempt_request(target_date: date | None, slot: str | None) -> tuple[bool, str | None]:
    if target_date is None:
        return False, "Please share a valid date (today through 3 days ahead, excluding Sunday)."
    ok, err = validate_reattempt_date(target_date)
    if not ok:
        return False, err
    if slot not in {s.value for s in ReattemptSlot}:
        return False, "Please choose a delivery slot: morning, afternoon, or evening."
    return True, None
