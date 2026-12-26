from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

IST = ZoneInfo("Asia/Kolkata")


def now_utc() -> datetime:
    """Return current timezone-aware UTC datetime."""
    return datetime.now(timezone.utc)


def now_ist() -> datetime:
    """Return current timezone-aware IST datetime."""
    return datetime.now(IST)


def today_ist() -> date:
    """Return today's calendar date in IST."""
    return now_ist().date()


def validate_reattempt_date(target_date: date, reference_ist_date: date | None = None) -> tuple[bool, str | None]:
    """
    Validate that target_date is between today and today+3 calendar days inclusive in IST,
    and does not fall on a Sunday (weekday() == 6).
    """
    ref = reference_ist_date or today_ist()
    max_date = ref + timedelta(days=3)
    if target_date < ref:
        return False, "Reattempt date cannot be in the past."
    if target_date > max_date:
        return False, "Reattempt date must be within 3 days from today."
    if target_date.weekday() == 6:
        return False, "Delivery reattempts are not scheduled on Sundays."
    return True, None


def eligible_reattempt_dates(reference_ist_date: date | None = None) -> list[date]:
    """Return all eligible reattempt dates (today..today+3 IST, excluding Sunday)."""
    ref = reference_ist_date or today_ist()
    dates = [ref + timedelta(days=offset) for offset in range(4)]
    return [d for d in dates if d.weekday() != 6]
