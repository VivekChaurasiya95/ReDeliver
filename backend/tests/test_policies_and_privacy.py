from app.domain.policies import (
    detect_language,
    is_abusive,
    is_never_ordered,
    is_stop_intent,
    validate_outbound_text,
)
from app.integrations.llm.provider import build_opening_message
from app.services.privacy_service import redact_for_llm


def test_stop_abuse_and_never_ordered_detection():
    assert is_stop_intent("STOP") is True
    assert is_stop_intent("Please mat bhejo message") is True
    assert is_stop_intent("Yes tomorrow morning") is False

    assert is_abusive("You are an idiot") is True
    assert is_abusive("Please deliver tomorrow") is False

    assert is_never_ordered("I never ordered this item") is True
    assert is_never_ordered("Maine order nahi kiya") is True


def test_outbound_promise_guardrail():
    bad = "We will give you a 50% discount and free delivery with guaranteed arrival."
    safe = validate_outbound_text(bad)
    assert "50% discount" not in safe
    assert "free delivery" not in safe.lower() or "cannot offer" in safe.lower()


def test_privacy_redaction_strips_phone_and_address():
    res = redact_for_llm(
        "My phone is 9876543210 and address is 108, Civil Lines near City Mall",
        known_address_line1="108, Civil Lines",
        known_landmark="City Mall",
        known_phone="9876543210",
    )
    assert "9876543210" not in res.masked_text
    assert "108, Civil Lines" not in res.masked_text
    assert "City Mall" not in res.masked_text
    assert "[PHONE_1]" in res.masked_text
    assert "[ADDRESS_1]" in res.masked_text
    assert "[LANDMARK_1]" in res.masked_text


def test_multilingual_detection_and_openings():
    assert detect_language("Kal subah bhejo") == "hinglish"
    assert detect_language("कल सुबह भेज दो") == "hi"
    assert detect_language("நாளை காலை அனுப்புங்கள்") == "ta"
    assert detect_language("Tomorrow morning please") == "en"

    for lang in ("en", "hinglish", "hi", "ta"):
        msg = build_opening_message("CUSTOMER_NOT_REACHABLE", lang, "Wakefit", "DLV***CDC5")
        assert len(msg) > 10
