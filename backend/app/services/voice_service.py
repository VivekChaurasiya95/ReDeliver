import base64
import io
import json
import logging
from typing import Any

import httpx
from gtts import gTTS

from app.core.config import get_settings
from app.domain.enums import Language
from app.domain.policies import detect_language, validate_outbound_text

logger = logging.getLogger(__name__)

# (gtts_lang, bcp47_locale, display_name, tld)
VOICE_LANGUAGE_CONFIG: dict[str, tuple[str, str, str, str]] = {
    Language.EN.value: ("en", "en-IN", "English", "co.in"),
    Language.HINGLISH.value: ("hi", "hi-IN", "Hinglish", "com"),
    Language.HI.value: ("hi", "hi-IN", "Hindi", "com"),
    Language.TA.value: ("ta", "ta-IN", "Tamil", "com"),
    Language.TE.value: ("te", "te-IN", "Telugu", "com"),
    Language.MR.value: ("mr", "mr-IN", "Marathi", "com"),
    Language.ML.value: ("ml", "ml-IN", "Malayalam", "com"),
    Language.KN.value: ("kn", "kn-IN", "Kannada", "com"),
    Language.BN.value: ("bn", "bn-IN", "Bengali", "com"),
    Language.GU.value: ("gu", "gu-IN", "Gujarati", "com"),
}


def get_voice_locale(language: str) -> str:
    return VOICE_LANGUAGE_CONFIG.get(language, VOICE_LANGUAGE_CONFIG["en"])[1]


def get_voice_language_name(language: str) -> str:
    return VOICE_LANGUAGE_CONFIG.get(language, VOICE_LANGUAGE_CONFIG["en"])[2]


class VoiceService:
    """Multilingual Speech-to-Text, Same-Language Localization, and Text-to-Speech."""

    def __init__(self, transport: httpx.AsyncBaseTransport | None = None):
        self.settings = get_settings()
        self._transport = transport

    async def transcribe_audio(
        self,
        audio_bytes: bytes,
        *,
        mime_type: str = "audio/webm",
        language_hint: str | None = None,
    ) -> tuple[str, str]:
        """Transcribe customer or operator voice audio and detect the spoken language code."""
        if not self.settings.llm_api_key or self.settings.llm_provider != "gemini":
            raise RuntimeError("LLM_API_KEY (Gemini) is required for server-side audio transcription.")

        b64_audio = base64.b64encode(audio_bytes).decode("ascii")
        clean_mime = mime_type.split(";")[0].strip() or "audio/webm"

        prompt = (
            "Transcribe this voice message accurately and detect the spoken language. "
            "Supported language_code values: en (English), hinglish (Hindi+English mix), hi (Hindi), "
            "ta (Tamil), te (Telugu), mr (Marathi), ml (Malayalam), kn (Kannada), bn (Bengali), gu (Gujarati). "
            f"{f'Language hint from user: {language_hint}. ' if language_hint else ''}"
            'Return ONLY valid JSON: {"transcript": "...", "language_code": "en|hinglish|hi|ta|te|mr|ml|kn|bn|gu"}'
        )

        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{self.settings.llm_model}:generateContent?key={self.settings.llm_api_key}"
        )
        body: dict[str, Any] = {
            "contents": [
                {
                    "role": "user",
                    "parts": [
                        {"text": prompt},
                        {"inline_data": {"mime_type": clean_mime, "data": b64_audio}},
                    ],
                }
            ],
            "generationConfig": {"temperature": 0.0, "responseMimeType": "application/json"},
        }

        async with httpx.AsyncClient(timeout=25.0, transport=self._transport) as client:
            resp = await client.post(url, json=body)
            if resp.status_code in {400, 404} and self.settings.llm_model != "gemini-2.5-flash":
                fallback_url = (
                    "https://generativelanguage.googleapis.com/v1beta/models/"
                    f"gemini-2.5-flash:generateContent?key={self.settings.llm_api_key}"
                )
                resp = await client.post(fallback_url, json=body)
            resp.raise_for_status()
            data = resp.json()

        raw_text = (
            data.get("candidates", [{}])[0]
            .get("content", {})
            .get("parts", [{}])[0]
            .get("text", "{}")
        )
        parsed = json.loads(raw_text)
        transcript = str(parsed.get("transcript", "")).strip()
        lang_code = str(parsed.get("language_code", "")).strip().lower()
        if lang_code not in VOICE_LANGUAGE_CONFIG:
            lang_code = detect_language(transcript, language_hint or "en")
        return transcript, lang_code

    async def localize_reply(self, text: str, target_language: str) -> str:
        """Translate/adapt an agent reply into the customer's exact spoken language when needed."""
        if target_language == Language.EN.value:
            return text
        if not self.settings.llm_api_key or self.settings.llm_provider != "gemini":
            return text

        lang_name = get_voice_language_name(target_language)
        # If the text already appears to be in that script, skip extra round-trip
        if target_language in {"ta", "te", "ml", "kn", "bn", "gu"} and detect_language(text) == target_language:
            return text

        prompt = (
            f"Translate the following delivery support message into natural {lang_name} "
            "(use native script for Hindi/Tamil/Telugu/Marathi/Malayalam/Kannada/Bengali/Gujarati, "
            "or natural Roman Hindi-English for Hinglish). "
            "Keep any masked AWB codes, dates, and slots accurate. Do NOT add promises, discounts, or refunds. "
            "Return ONLY the translated text.\n\n"
            f"Message: {text}"
        )
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{self.settings.llm_model}:generateContent?key={self.settings.llm_api_key}"
        )
        body = {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.2},
        }
        try:
            async with httpx.AsyncClient(timeout=15.0, transport=self._transport) as client:
                resp = await client.post(url, json=body)
                resp.raise_for_status()
                data = resp.json()
            translated = (
                data.get("candidates", [{}])[0]
                .get("content", {})
                .get("parts", [{}])[0]
                .get("text", "")
                .strip()
            )
            if translated:
                return validate_outbound_text(translated)
        except Exception as exc:
            logger.warning("Voice reply localization failed (%s); using original text", type(exc).__name__)
        return text

    def synthesize_speech(self, text: str, language: str = "en") -> tuple[bytes, str]:
        """Generate MP3 speech audio bytes in the matching language."""
        if not text.strip():
            return b"", "audio/mpeg"
        gtts_lang, _, _, tld = VOICE_LANGUAGE_CONFIG.get(language, VOICE_LANGUAGE_CONFIG["en"])
        try:
            buf = io.BytesIO()
            tts = gTTS(text=text, lang=gtts_lang, tld=tld, slow=False)
            tts.write_to_fp(buf)
            return buf.getvalue(), "audio/mpeg"
        except Exception as exc:
            logger.warning("TTS synthesis failed (%s)", type(exc).__name__)
            return b"", "audio/mpeg"
