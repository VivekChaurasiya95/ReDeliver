import logging
import re

_BEARER_RE = re.compile(r"(Bearer\s+)[A-Za-z0-9._\-]+", re.IGNORECASE)
_PHONE_RE = re.compile(r"\b(?:\+?91[\-\s]?)?[6-9]\d{9}\b")
_PINCODE_RE = re.compile(r"\b[1-9]\d{5}\b")


def redact_log_text(text: str) -> str:
    """Scrub bearer tokens and phone numbers from log strings."""
    text = _BEARER_RE.sub(r"\1<REDACTED_KEY>", text)
    text = _PHONE_RE.sub("<REDACTED_PHONE>", text)
    return text


class PIIRedactionFilter(logging.Filter):
    """Logging filter that prevents raw credentials or phone numbers from reaching logs."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            record.msg = redact_log_text(record.msg)
        if record.args:
            if isinstance(record.args, tuple):
                record.args = tuple(
                    redact_log_text(a) if isinstance(a, str) else a for a in record.args
                )
            elif isinstance(record.args, dict):
                record.args = {
                    k: redact_log_text(v) if isinstance(v, str) else v
                    for k, v in record.args.items()
                }
        return True


def configure_logging(level: str = "INFO") -> None:
    root = logging.getLogger()
    root.setLevel(getattr(logging, level.upper(), logging.INFO))
    if not root.handlers:
        handler = logging.StreamHandler()
        formatter = logging.Formatter(
            "%(asctime)s %(levelname)s [%(name)s] %(message)s"
        )
        handler.setFormatter(formatter)
        root.addHandler(handler)
    for handler in root.handlers:
        handler.addFilter(PIIRedactionFilter())
