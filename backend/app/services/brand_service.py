from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Brand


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
            allowed_languages=["en", "hinglish", "hi", "ta"],
            policy_config={"max_reminders": 1, "allow_prepaid": True},
        )
        db.add(brand)
        db.flush()
        return brand

    def list_brands(self, db: Session) -> list[Brand]:
        return list(db.execute(select(Brand).order_by(Brand.name.asc())).scalars().all())

    def upsert_brand(
        self,
        db: Session,
        *,
        name: str,
        tone_config: dict[str, Any] | None = None,
        allowed_languages: list[str] | None = None,
        policy_config: dict[str, Any] | None = None,
    ) -> Brand:
        brand = db.execute(select(Brand).where(Brand.name == name.strip())).scalar_one_or_none()
        if brand is None:
            brand = Brand(
                name=name.strip(),
                tone_config=tone_config or {"style": "concise_respectful"},
                allowed_languages=allowed_languages or ["en", "hinglish", "hi", "ta"],
                policy_config=policy_config or {"max_reminders": 1, "allow_prepaid": True},
            )
            db.add(brand)
        else:
            if tone_config is not None:
                brand.tone_config = tone_config
            if allowed_languages is not None:
                brand.allowed_languages = allowed_languages
            if policy_config is not None:
                brand.policy_config = policy_config
        db.commit()
        db.refresh(brand)
        return brand
