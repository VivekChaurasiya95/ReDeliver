from app.domain.enums import ConversationState

TERMINAL_STATES = {
    ConversationState.RESOLVED.value,
    ConversationState.NO_REPLY.value,
    ConversationState.OPTED_OUT.value,
    ConversationState.CLOSED_POLITELY.value,
    ConversationState.RTO_CONFIRMED.value,
}

ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    ConversationState.NEW.value: {
        ConversationState.CONTACTED.value,
        ConversationState.OPTED_OUT.value,
        ConversationState.HUMAN_TAKEOVER.value,
        ConversationState.NEEDS_HUMAN.value,
    },
    ConversationState.CONTACTED.value: {
        ConversationState.WAITING_FOR_CUSTOMER.value,
        ConversationState.NEEDS_CONFIRMATION.value,
        ConversationState.ACTION_PENDING.value,
        ConversationState.RESOLVED.value,
        ConversationState.NO_REPLY.value,
        ConversationState.OPTED_OUT.value,
        ConversationState.CLOSED_POLITELY.value,
        ConversationState.RTO_CONFIRMED.value,
        ConversationState.HUMAN_TAKEOVER.value,
        ConversationState.ACTION_FAILED.value,
        ConversationState.NEEDS_HUMAN.value,
    },
    ConversationState.WAITING_FOR_CUSTOMER.value: {
        ConversationState.WAITING_FOR_CUSTOMER.value,
        ConversationState.NEEDS_CONFIRMATION.value,
        ConversationState.ACTION_PENDING.value,
        ConversationState.RESOLVED.value,
        ConversationState.NO_REPLY.value,
        ConversationState.OPTED_OUT.value,
        ConversationState.CLOSED_POLITELY.value,
        ConversationState.RTO_CONFIRMED.value,
        ConversationState.HUMAN_TAKEOVER.value,
        ConversationState.ACTION_FAILED.value,
        ConversationState.NEEDS_HUMAN.value,
    },
    ConversationState.NEEDS_CONFIRMATION.value: {
        ConversationState.NEEDS_CONFIRMATION.value,
        ConversationState.WAITING_FOR_CUSTOMER.value,
        ConversationState.ACTION_PENDING.value,
        ConversationState.RESOLVED.value,
        ConversationState.NO_REPLY.value,
        ConversationState.OPTED_OUT.value,
        ConversationState.CLOSED_POLITELY.value,
        ConversationState.RTO_CONFIRMED.value,
        ConversationState.HUMAN_TAKEOVER.value,
        ConversationState.ACTION_FAILED.value,
        ConversationState.NEEDS_HUMAN.value,
    },
    ConversationState.ACTION_PENDING.value: {
        ConversationState.RESOLVED.value,
        ConversationState.RTO_CONFIRMED.value,
        ConversationState.ACTION_FAILED.value,
        ConversationState.OPTED_OUT.value,
        ConversationState.HUMAN_TAKEOVER.value,
        ConversationState.NEEDS_HUMAN.value,
    },
    ConversationState.ACTION_FAILED.value: {
        ConversationState.ACTION_PENDING.value,
        ConversationState.RESOLVED.value,
        ConversationState.WAITING_FOR_CUSTOMER.value,
        ConversationState.HUMAN_TAKEOVER.value,
        ConversationState.NEEDS_HUMAN.value,
        ConversationState.OPTED_OUT.value,
    },
    ConversationState.HUMAN_TAKEOVER.value: {
        ConversationState.WAITING_FOR_CUSTOMER.value,
        ConversationState.OPTED_OUT.value,
        ConversationState.RESOLVED.value,
        ConversationState.CLOSED_POLITELY.value,
        ConversationState.RTO_CONFIRMED.value,
    },
    ConversationState.NEEDS_HUMAN.value: {
        ConversationState.HUMAN_TAKEOVER.value,
        ConversationState.WAITING_FOR_CUSTOMER.value,
        ConversationState.OPTED_OUT.value,
        ConversationState.RESOLVED.value,
    },
    # Terminal states: no transitions back to automated messaging
    ConversationState.RESOLVED.value: set(),
    ConversationState.NO_REPLY.value: set(),
    ConversationState.OPTED_OUT.value: set(),
    ConversationState.CLOSED_POLITELY.value: set(),
    ConversationState.RTO_CONFIRMED.value: set(),
}


class InvalidStateTransitionError(ValueError):
    pass


def can_transition(current_state: str, target_state: str) -> bool:
    return target_state in ALLOWED_TRANSITIONS.get(current_state, set())


def transition_state(current_state: str, target_state: str) -> str:
    if current_state == target_state and current_state not in TERMINAL_STATES:
        return target_state
    if not can_transition(current_state, target_state):
        raise InvalidStateTransitionError(
            f"Illegal conversation state transition: {current_state} -> {target_state}"
        )
    return target_state
