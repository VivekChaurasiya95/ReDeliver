from datetime import timedelta
import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.clock import now_utc
from app.core.config import get_settings
from app.core.security import encrypt_text
from app.db.models import Conversation, Message
from app.domain.enums import ConversationState, MessageSender, Outcome
from app.services.action_service import add_timeline_event
from app.services.privacy_service import mask_for_display

logger = logging.getLogger(__name__)


def process_reminders_and_no_reply(db: Session) -> dict[str, int]:
    """
    Enforce at most ONE reminder per conversation.
    If reminder_count == 1 and reminder window elapsed without customer reply,
    mark NO_REPLY (outcome='no_reply') and hand off to ops.
    """
    settings = get_settings()
    cutoff = now_utc() - timedelta(minutes=settings.reminder_delay_minutes)
    sent_reminders = 0
    marked_no_reply = 0

    candidates = db.execute(
        select(Conversation).where(
            Conversation.state.in_([ConversationState.CONTACTED.value, ConversationState.WAITING_FOR_CUSTOMER.value]),
            Conversation.opted_out_at.is_(None),
            Conversation.human_takeover_at.is_(None),
            Conversation.last_agent_message_at.is_not(None),
            Conversation.last_agent_message_at <= cutoff,
        )
    ).scalars().all()

    for conv in candidates:
        if conv.last_customer_message_at and conv.last_customer_message_at >= conv.last_agent_message_at:
            continue
        if conv.reminder_count == 0:
            reminder_text = "Quick reminder regarding your pending delivery. Please reply with your preference or reply STOP to opt out."
            db.add(
                Message(
                    conversation_id=conv.id,
                    sender=MessageSender.AGENT.value,
                    body_encrypted=encrypt_text(reminder_text),
                    body_masked=mask_for_display(reminder_text),
                    language=conv.language,
                )
            )
            conv.reminder_count = 1
            conv.last_agent_message_at = now_utc()
            conv.state = ConversationState.WAITING_FOR_CUSTOMER.value
            add_timeline_event(
                db,
                shipment_id=conv.shipment_id,
                conversation_id=conv.id,
                event_type="REMINDER_SENT",
                summary_masked="Sent single allowed reminder",
                actor_type="system",
            )
            sent_reminders += 1
        elif conv.reminder_count >= 1:
            conv.state = ConversationState.NO_REPLY.value
            conv.outcome = Outcome.NO_REPLY.value
            conv.resolved_at = now_utc()
            add_timeline_event(
                db,
                shipment_id=conv.shipment_id,
                conversation_id=conv.id,
                event_type="NO_REPLY_HANDOFF",
                summary_masked="No customer reply after 1 reminder; handed off to ops",
                actor_type="system",
            )
            marked_no_reply += 1

    db.commit()
    return {"reminders_sent": sent_reminders, "marked_no_reply": marked_no_reply}
