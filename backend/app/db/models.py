import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.clock import now_utc
from app.db.session import Base

JSONVariant = JSON().with_variant(JSONB(), "postgresql")


class Brand(Base):
    __tablename__ = "brands"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(128), unique=True, nullable=False)
    tone_config: Mapped[dict[str, Any]] = mapped_column(JSONVariant, default=dict, nullable=False)
    allowed_languages: Mapped[list[str]] = mapped_column(JSONVariant, default=lambda: ["en", "hinglish", "hi", "ta"], nullable=False)
    policy_config: Mapped[dict[str, Any]] = mapped_column(JSONVariant, default=dict, nullable=False)
    tms_api_key_encrypted: Mapped[str | None] = mapped_column(Text, nullable=True)
    webhook_secret_encrypted: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc, onupdate=now_utc, nullable=False)


class Shipment(Base):
    __tablename__ = "shipments"
    __table_args__ = (
        Index("ix_shipments_brand_reason_status", "brand_id", "reason_code", "status"),
        Index("ix_shipments_attempted_at", "attempted_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    awb: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    ndr_id: Mapped[str | None] = mapped_column(String(64), unique=True, nullable=True)
    brand_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("brands.id"), nullable=True)
    brand_name: Mapped[str | None] = mapped_column(String(128), nullable=True)
    reason_code: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(String(64), default="NDR", nullable=False)
    payment_mode: Mapped[str] = mapped_column(String(32), default="COD", nullable=False)
    cod_amount_paise: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    preferred_language: Mapped[str | None] = mapped_column(String(16), nullable=True)
    customer_name_encrypted: Mapped[str | None] = mapped_column(Text, nullable=True)
    phone_encrypted: Mapped[str | None] = mapped_column(Text, nullable=True)
    phone_hash: Mapped[str | None] = mapped_column(String(128), index=True, nullable=True)
    address_encrypted: Mapped[dict[str, Any] | None] = mapped_column(JSONVariant, nullable=True)
    attempted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    raw_tms_snapshot_encrypted: Mapped[dict[str, Any] | None] = mapped_column(JSONVariant, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc, onupdate=now_utc, nullable=False)

    conversations: Mapped[list["Conversation"]] = relationship(back_populates="shipment")


class Conversation(Base):
    __tablename__ = "conversations"
    __table_args__ = (
        CheckConstraint("reminder_count >= 0 AND reminder_count <= 1", name="ck_conversations_reminder_count"),
        Index("ix_conversations_state_updated", "state", "updated_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    shipment_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("shipments.id"), nullable=False)
    state: Mapped[str] = mapped_column(String(32), default="NEW", nullable=False)
    language: Mapped[str] = mapped_column(String(16), default="en", nullable=False)
    outcome: Mapped[str | None] = mapped_column(String(32), nullable=True)
    tms_credential_ciphertext: Mapped[str | None] = mapped_column(Text, nullable=True)
    pending_slots: Mapped[dict[str, Any]] = mapped_column(JSONVariant, default=dict, nullable=False)
    reminder_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    last_customer_message_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_agent_message_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    opted_out_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    human_takeover_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc, onupdate=now_utc, nullable=False)

    shipment: Mapped["Shipment"] = relationship(back_populates="conversations")
    messages: Mapped[list["Message"]] = relationship(back_populates="conversation", order_by="Message.created_at")


class Message(Base):
    __tablename__ = "messages"
    __table_args__ = (
        Index("ix_messages_conversation_created", "conversation_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    conversation_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("conversations.id"), nullable=False)
    sender: Mapped[str] = mapped_column(String(16), nullable=False)
    body_encrypted: Mapped[str | None] = mapped_column(Text, nullable=True)
    body_masked: Mapped[str] = mapped_column(Text, nullable=False)
    language: Mapped[str | None] = mapped_column(String(16), nullable=True)
    metadata_redacted: Mapped[dict[str, Any]] = mapped_column(JSONVariant, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc, nullable=False)

    conversation: Mapped["Conversation"] = relationship(back_populates="messages")


class Action(Base):
    __tablename__ = "actions"
    __table_args__ = (
        Index(
            "uq_active_reattempt_per_shipment",
            "shipment_id",
            unique=True,
            postgresql_where=text("action_type = 'reattempt' AND status IN ('PROPOSED', 'CONFIRMED', 'PENDING', 'SUCCEEDED', 'UNKNOWN', 'RECONCILED')"),
            sqlite_where=text("action_type = 'reattempt' AND status IN ('PROPOSED', 'CONFIRMED', 'PENDING', 'SUCCEEDED', 'UNKNOWN', 'RECONCILED')"),
        ),
        Index("ix_actions_status_updated", "status", "updated_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    conversation_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("conversations.id"), nullable=False)
    shipment_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("shipments.id"), nullable=False)
    action_type: Mapped[str] = mapped_column(String(32), nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="PROPOSED", nullable=False)
    idempotency_key: Mapped[str] = mapped_column(String(128), unique=True, nullable=False)
    request_payload_encrypted: Mapped[dict[str, Any] | None] = mapped_column(JSONVariant, nullable=True)
    response_redacted: Mapped[dict[str, Any] | None] = mapped_column(JSONVariant, nullable=True)
    attempt_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    last_error_code: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc, onupdate=now_utc, nullable=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class TimelineEvent(Base):
    __tablename__ = "timeline_events"
    __table_args__ = (
        Index("ix_timeline_shipment_created", "shipment_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    shipment_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("shipments.id"), nullable=False)
    conversation_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("conversations.id"), nullable=True)
    event_type: Mapped[str] = mapped_column(String(64), nullable=False)
    summary_masked: Mapped[str] = mapped_column(Text, nullable=False)
    actor_type: Mapped[str] = mapped_column(String(32), default="system", nullable=False)
    metadata_redacted: Mapped[dict[str, Any]] = mapped_column(JSONVariant, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc, nullable=False)


class OptOut(Base):
    __tablename__ = "opt_outs"
    __table_args__ = (
        UniqueConstraint("shipment_id", "scope", name="uq_opt_outs_shipment_scope"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    shipment_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("shipments.id"), nullable=False)
    phone_hash: Mapped[str | None] = mapped_column(String(128), nullable=True)
    scope: Mapped[str] = mapped_column(String(32), default="shipment", nullable=False)
    source: Mapped[str] = mapped_column(String(32), default="customer_stop", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc, nullable=False)


class TMSRateLimitBucket(Base):
    __tablename__ = "tms_rate_limit_buckets"
    __table_args__ = (
        UniqueConstraint("credential_fingerprint", "window_start", name="uq_rate_limit_fingerprint_window"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    credential_fingerprint: Mapped[str] = mapped_column(String(128), nullable=False)
    window_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class PollerCursor(Base):
    __tablename__ = "poller_cursors"

    feed_name: Mapped[str] = mapped_column(String(64), primary_key=True)
    last_page_or_cursor: Mapped[str | None] = mapped_column(String(128), nullable=True)
    last_success_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc, onupdate=now_utc, nullable=False)


class OperatorUser(Base):
    __tablename__ = "operator_users"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    role: Mapped[str] = mapped_column(String(32), default="desk_agent", nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc, nullable=False)
