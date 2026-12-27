import json
import logging
from typing import Any

import httpx
from pydantic import BaseModel, Field

from app.core.config import get_settings
from app.domain.enums import Language, NDRReason, Outcome

logger = logging.getLogger(__name__)


class AgentStructuredOutput(BaseModel):
    language: str = Language.EN.value
    intent: str = "clarify"
    confidence: float = 0.8
    proposed_outcome: str | None = None
    slots: dict[str, Any] = Field(default_factory=dict)
    needs_clarification: bool = True
    customer_confirmed: bool = False
    response_text: str


OPENING_TEMPLATES: dict[str, dict[str, str]] = {
    NDRReason.CUSTOMER_NOT_REACHABLE.value: {
        "en": "Hi! Our delivery partner could not reach you for your {brand} COD order ({awb_masked}). Would you like to schedule a reattempt or update your address?",
        "hinglish": "Namaste! Aapke {brand} COD order ({awb_masked}) ki delivery ke waqt aapse sampark nahi ho paaya. Kya aap reattempt schedule karna chahenge ya address update karna hai?",
        "hi": "नमस्ते! आपके {brand} COD ऑर्डर ({awb_masked}) की डिलीवरी के समय आपसे संपर्क नहीं हो पाया। क्या आप दोबारा डिलीवरी (reattempt) शेड्यूल करना चाहेंगे या पता अपडेट करना है?",
        "ta": "வணக்கம்! உங்கள் {brand} COD ஆர்டர் ({awb_masked}) டெலிவரியின் போது உங்களைத் தொடர்பு கொள்ள முடியவில்லை. மறு டெலிவரி (reattempt) செய்யலாமா அல்லது முகவரியை மாற்ற வேண்டுமா?",
    },
    NDRReason.ADDRESS_ISSUE.value: {
        "en": "Hi! Your {brand} COD order ({awb_masked}) could not be delivered due to an address issue. Could you share your house/flat number, landmark, city, and pincode?",
        "hinglish": "Namaste! Aapke {brand} COD order ({awb_masked}) mein address issue ki wajah se delivery nahi ho paayi. Kripya apna house number, landmark, city aur pincode batayein.",
        "hi": "नमस्ते! आपके {brand} COD ऑर्डर ({awb_masked}) में पते की समस्या के कारण डिलीवरी नहीं हो पाई। कृपया अपना मकान नंबर, लैंडमार्क, शहर और पिनकोड बताएं।",
        "ta": "வணக்கம்! உங்கள் {brand} COD ஆர்டர் ({awb_masked}) முகவரி சிக்கலால் டெலிவரி செய்ய முடியவில்லை. தயவுசெய்து வீட்டு எண், அடையாளம் (landmark), நகரம் மற்றும் பின்கோடை பகிரவும்.",
    },
    NDRReason.FUTURE_DELIVERY_REQUESTED.value: {
        "en": "Hi! You requested a future delivery for your {brand} COD order ({awb_masked}). Which date (today to 3 days ahead, excluding Sunday) and slot (morning/afternoon/evening) works for you?",
        "hinglish": "Namaste! Aapke {brand} COD order ({awb_masked}) ke liye aapne future delivery maangi thi. Aaj se agle 3 din mein (Sunday chhodkar) kaunsi date aur slot (morning/afternoon/evening) theek rahega?",
        "hi": "नमस्ते! आपके {brand} COD ऑर्डर ({awb_masked}) के लिए आपने बाद की डिलीवरी का अनुरोध किया था। आज से अगले 3 दिनों में (रविवार छोड़कर) कौन सी तारीख और समय (morning/afternoon/evening) सही रहेगा?",
        "ta": "வணக்கம்! உங்கள் {brand} COD ஆர்டர் ({awb_masked}) பிற்கால டெலிவரிக்காக கோரப்பட்டுள்ளது. இன்று முதல் 3 நாட்களுக்குள் (ஞாயிறு தவிர) எந்த தேதி மற்றும் நேரம் (morning/afternoon/evening) வசதியாக இருக்கும்?",
    },
    NDRReason.CUSTOMER_REFUSED.value: {
        "en": "Hi! Our partner noted that your {brand} COD order ({awb_masked}) was refused at delivery. Could you confirm if you'd like to cancel and return it, or schedule a reattempt?",
        "hinglish": "Namaste! Aapke {brand} COD order ({awb_masked}) ke liye delivery refuse mark hui hai. Kya aap confirm karenge ki aap order return karna chahte hain ya reattempt chahiye?",
        "hi": "नमस्ते! आपके {brand} COD ऑर्डर ({awb_masked}) की डिलीवरी अस्वीकार (refuse) दर्ज हुई है। कृपया बताएं कि क्या आप इसे रद्द कर वापस भेजना चाहते हैं या दोबारा डिलीवरी चाहते हैं?",
        "ta": "வணக்கம்! உங்கள் {brand} COD ஆர்டர் ({awb_masked}) டெலிவரி மறுக்கப்பட்டதாக பதிவாகியுள்ளது. ஆர்டரை ரத்து செய்ய வேண்டுமா அல்லது மறு டெலிவரி செய்யலாமா?",
    },
    NDRReason.COD_NOT_READY.value: {
        "en": "Hi! Your {brand} COD order ({awb_masked}) could not be delivered as cash wasn't ready. Would you like to switch it to prepaid (we'll send a payment link) or schedule a reattempt?",
        "hinglish": "Namaste! Aapke {brand} COD order ({awb_masked}) ke liye cash ready na hone se delivery nahi ho paayi. Kya aap ise prepaid mein badalna chahenge (payment link bheja jayega) ya reattempt schedule karein?",
        "hi": "नमस्ते! आपके {brand} COD ऑर्डर ({awb_masked}) के लिए कैश तैयार न होने से डिलीवरी नहीं हो सकी। क्या आप इसे प्रीपेड में बदलना चाहेंगे (पेमेंट लिंक भेजा जाएगा) या दोबारा डिलीवरी शेड्यूल करें?",
        "ta": "வணக்கம்! உங்கள் {brand} COD ஆர்டர் ({awb_masked}) பணம் தயாராக இல்லாததால் டெலிவரி செய்ய முடியவில்லை. இதை prepaid-ஆக மாற்றலாமா (payment link அனுப்பப்படும்) அல்லது மறு டெலிவரி செய்யலாமா?",
    },
}


def build_opening_message(
    reason_code: str,
    language: str,
    brand: str | None,
    awb_masked: str,
    *,
    tone_style: str = "concise_respectful",
    greeting_prefix: str | None = None,
) -> str:
    lang = language if language in {"en", "hinglish", "hi", "ta"} else "en"
    reason_map = OPENING_TEMPLATES.get(reason_code, OPENING_TEMPLATES[NDRReason.CUSTOMER_NOT_REACHABLE.value])
    template = reason_map.get(lang, reason_map["en"])
    text = template.format(brand=brand or "Dellivery", awb_masked=awb_masked)
    if greeting_prefix and greeting_prefix.strip():
        text = f"{greeting_prefix.strip()} {text}"
    elif tone_style == "formal_enterprise" and lang == "en":
        text = text.replace("Hi!", "Hello,")
    return text


async def generate_agent_reply(
    *,
    masked_customer_message: str,
    reason_code: str,
    language: str,
    state: str,
    pending_slots: dict[str, Any],
    tone_style: str = "concise_respectful",
    allowed_actions: list[str] | None = None,
) -> AgentStructuredOutput | None:
    """
    Call external LLM with PII-redacted context only when LLM_API_KEY is configured.
    Returns None if unconfigured or on provider failure so deterministic fallback takes over.
    """
    settings = get_settings()
    if not settings.llm_api_key or settings.llm_provider != "gemini":
        return None

    actions_str = ", ".join(allowed_actions or ["reattempt", "address_update", "prepaid", "rto"])
    system_prompt = (
        f"You are Dellivery's NDR rescue assistant. Tone style: {tone_style}. "
        f"Allowed actions for this brand: {actions_str}. "
        "ALWAYS reply in the exact same language as the customer "
        "(supported codes: en, hinglish, hi, ta, te, mr, ml, kn, bn, gu). "
        "Ask one question at a time. Never promise refunds, discounts, free delivery, or exact arrival times. "
        "Never invent serviceability or payment status. "
        "Return ONLY valid JSON matching: "
        '{"language":"en|hinglish|hi|ta|te|mr|ml|kn|bn|gu","intent":"string","confidence":0.0,'
        '"proposed_outcome":"reattempt|address_update|prepaid|rto|no_reply|close_politely|opt_out|redirect|no_promise|null",'
        '"slots":{},"needs_clarification":true,"customer_confirmed":false,"response_text":"string"}'
    )
    user_payload = json.dumps({
        "reason_code": reason_code,
        "language": language,
        "state": state,
        "tone_style": tone_style,
        "allowed_actions": allowed_actions or ["reattempt", "address_update", "prepaid", "rto"],
        "pending_slots": pending_slots,
        "customer_message_redacted": masked_customer_message,
    })

    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{settings.llm_model}:generateContent?key={settings.llm_api_key}"
    )
    body = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"role": "user", "parts": [{"text": user_payload}]}],
        "generationConfig": {"responseMimeType": "application/json", "temperature": 0.2},
    }
    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.post(url, json=body)
            resp.raise_for_status()
            data = resp.json()
        raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
        parsed = json.loads(raw_text)
        return AgentStructuredOutput.model_validate(parsed)
    except Exception as exc:
        logger.warning("LLM provider fallback triggered: %s", type(exc).__name__)
        return None
