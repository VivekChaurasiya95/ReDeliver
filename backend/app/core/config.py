from functools import lru_cache
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "development"
    database_url: str = "postgresql+psycopg://user:password@localhost:5432/dellivery"

    @field_validator("database_url", mode="before")
    @classmethod
    def _normalize_database_url(cls, value: str) -> str:
        if isinstance(value, str):
            if value.startswith("postgres://"):
                return "postgresql+psycopg://" + value[len("postgres://") :]
            if value.startswith("postgresql://"):
                return "postgresql+psycopg://" + value[len("postgresql://") :]
        return value
    app_encryption_key: str = "dev-insecure-change-me-in-production"
    app_base_url: str = "http://localhost:8000"
    frontend_origin: str = "http://localhost:3000"

    llm_provider: str = "gemini"
    llm_api_key: str = ""
    llm_model: str = "gemini-2.5-flash"

    tms_base_url: str = "https://d2fx6o52qv8n2b.cloudfront.net"
    tms_dev_api_key: str = ""

    ndr_poll_interval_seconds: int = 60
    ndr_per_page: int = 50
    reminder_delay_minutes: int = 30

    ops_api_key: str = ""
    ops_require_login: bool = False
    webhook_secret: str = ""

    whatsapp_verify_token: str = ""
    whatsapp_access_token: str = ""
    whatsapp_phone_number_id: str = ""
    whatsapp_app_secret: str = ""
    whatsapp_api_version: str = "v21.0"
    whatsapp_ndr_template_name: str = ""
    whatsapp_template_lang_fallback: str = "en"

    pii_retention_days: int = 30
    high_value_cod_threshold_inr: int = 2500
    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""
    razorpay_webhook_secret: str = ""
    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    twilio_from_number: str = ""
    enable_no_reply_voice_call: bool = True
    sentry_dsn: str = ""
    log_level: str = "INFO"


@lru_cache
def get_settings() -> Settings:
    return Settings()
