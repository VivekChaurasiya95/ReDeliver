from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import decrypt_text, encrypt_text
from app.db.models import Brand, Shipment

DEFAULT_ALLOWED_ACTIONS = ["reattempt", "address_update", "prepaid", "rto"]
DEFAULT_ALLOWED_LANGUAGES = ["en", "hinglish", "hi", "ta", "te", "mr", "ml", "kn", "bn", "gu"]


class BrandService:
    def get_or_create_brand(self, db: Session, name: str | None) -> Brand | None:
        if not name or not name.strip():
            return None
        clean_name = name.strip()
        brand = db.execute(select(Brand).where(Brand.name == clean_name)).scalar_one_or_none()
        if brand is not None:
            return brand
        brand = Brand(
            name=clean_name,
            tone_config={"style": "concise_respectful"},
            allowed_languages=list(DEFAULT_ALLOWED_LANGUAGES),
            policy_config={"max_reminders": 1, "allow_prepaid": True, "allowed_actions": list(DEFAULT_ALLOWED_ACTIONS)},
        )
        db.add(brand)
        db.flush()
        return brand

    def get_brand_rules(self, db: Session, shipment: Shipment | None) -> dict[str, Any]:
        brand: Brand | None = None
        if shipment is not None:
            if shipment.brand_id is not None:
                brand = db.get(Brand, shipment.brand_id)
            if brand is None and shipment.brand_name:
                brand = db.execute(select(Brand).where(Brand.name == shipment.brand_name.strip())).scalar_one_or_none()

        policy = (brand.policy_config if brand else None) or {}
        tone = (brand.tone_config if brand else None) or {}
        allowed_langs = (brand.allowed_languages if brand else None) or list(DEFAULT_ALLOWED_LANGUAGES)

        allowed_actions = list(policy.get("allowed_actions") or DEFAULT_ALLOWED_ACTIONS)
        if policy.get("allow_prepaid") is False and "prepaid" in allowed_actions:
            allowed_actions = [a for a in allowed_actions if a != "prepaid"]

        return {
            "tone_style": tone.get("style", "concise_respectful"),
            "greeting_prefix": tone.get("greeting_prefix"),
            "allowed_languages": allowed_langs,
            "allowed_actions": allowed_actions,
        }

    @staticmethod
    def is_action_allowed(rules: dict[str, Any], action: str) -> bool:
        return action in rules.get("allowed_actions", DEFAULT_ALLOWED_ACTIONS)

    @staticmethod
    def resolve_language(rules: dict[str, Any], requested: str) -> str:
        allowed = rules.get("allowed_languages") or ["en"]
        if requested in allowed:
            return requested
        return allowed[0] if allowed else "en"

    def list_brands(self, db: Session) -> list[Brand]:
        return list(db.execute(select(Brand).order_by(Brand.name.asc())).scalars().all())

    def get_brand_tms_key(self, brand: Brand | None) -> str | None:
        if brand and brand.tms_api_key_encrypted:
            return decrypt_text(brand.tms_api_key_encrypted)
        return None

    def get_brand_webhook_secret(self, brand: Brand | None) -> str | None:
        if brand and brand.webhook_secret_encrypted:
            return decrypt_text(brand.webhook_secret_encrypted)
        return None

    def upsert_brand(
        self,
        db: Session,
        *,
        name: str,
        tone_config: dict[str, Any] | None = None,
        allowed_languages: list[str] | None = None,
        policy_config: dict[str, Any] | None = None,
        tms_api_key: str | None = None,
        webhook_secret: str | None = None,
    ) -> Brand:
        brand = db.execute(select(Brand).where(Brand.name == name.strip())).scalar_one_or_none()
        if brand is None:
            brand = Brand(
                name=name.strip(),
                tone_config=tone_config or {"style": "concise_respectful"},
                allowed_languages=allowed_languages or ["en", "hinglish", "hi", "ta"],
                policy_config=policy_config or {"max_reminders": 1, "allow_prepaid": True},
                tms_api_key_encrypted=encrypt_text(tms_api_key.strip()) if tms_api_key and tms_api_key.strip() else None,
                webhook_secret_encrypted=encrypt_text(webhook_secret.strip()) if webhook_secret and webhook_secret.strip() else None,
            )
            db.add(brand)
        else:
            if tone_config is not None:
                brand.tone_config = tone_config
            if allowed_languages is not None:
                brand.allowed_languages = allowed_languages
            if policy_config is not None:
                brand.policy_config = policy_config
            if tms_api_key is not None:
                brand.tms_api_key_encrypted = encrypt_text(tms_api_key.strip()) if tms_api_key.strip() else None
            if webhook_secret is not None:
                brand.webhook_secret_encrypted = encrypt_text(webhook_secret.strip()) if webhook_secret.strip() else None
        db.commit()
        db.refresh(brand)
        return brand
