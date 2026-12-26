from datetime import date

from app.core.clock import eligible_reattempt_dates, validate_reattempt_date
from app.core.logging import redact_log_text
from app.core.security import decrypt_text, encrypt_text, hmac_fingerprint, mask_awb, mask_phone


def test_reattempt_date_bounds_and_sunday_rejection():
    # Thursday 2026-12-24
    ref = date(2026, 12, 24)
    # Today (Thu), +1 (Fri), +2 (Sat) are valid; +3 (Sun 2026-12-27) is Sunday -> rejected!
    assert validate_reattempt_date(date(2026, 12, 24), ref)[0] is True
    assert validate_reattempt_date(date(2026, 12, 25), ref)[0] is True
    assert validate_reattempt_date(date(2026, 12, 26), ref)[0] is True
    ok_sun, msg_sun = validate_reattempt_date(date(2026, 12, 27), ref)
    assert ok_sun is False
    assert "Sunday" in (msg_sun or "")

    # Past and +4 days rejected
    assert validate_reattempt_date(date(2026, 12, 23), ref)[0] is False
    assert validate_reattempt_date(date(2026, 12, 28), ref)[0] is False

    eligible = eligible_reattempt_dates(ref)
    assert eligible == [date(2026, 12, 24), date(2026, 12, 25), date(2026, 12, 26)]


def test_encryption_and_masking():
    secret = "tms_live_key_12345"
    ct = encrypt_text(secret)
    assert ct != secret
    assert decrypt_text(ct) == secret

    assert hmac_fingerprint("9876543210") == hmac_fingerprint("9876543210")
    assert mask_awb("DLVS92A3CDC5") == "DLV***CDC5"
    assert mask_phone("9876543210") == "******10"


def test_log_redaction():
    raw = "Authorization: Bearer sk_test_abc123 phone 9876543210"
    scrubbed = redact_log_text(raw)
    assert "sk_test_abc123" not in scrubbed
    assert "9876543210" not in scrubbed
    assert "<REDACTED_KEY>" in scrubbed
    assert "<REDACTED_PHONE>" in scrubbed
