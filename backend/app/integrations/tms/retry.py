import random


def compute_backoff_seconds(attempt: int, base: float = 0.5, cap: float = 8.0) -> float:
    """Bounded exponential backoff with full jitter."""
    exp = min(cap, base * (2 ** max(0, attempt)))
    return random.uniform(0.1 * exp, exp)


def parse_retry_after(header_value: str | None, default: float = 2.0) -> float:
    """Parse Retry-After header (seconds)."""
    if not header_value:
        return default
    try:
        return max(0.1, min(60.0, float(header_value.strip())))
    except ValueError:
        return default
