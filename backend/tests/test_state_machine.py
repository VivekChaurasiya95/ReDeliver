import pytest

from app.domain.enums import ConversationState
from app.domain.state_machine import InvalidStateTransitionError, can_transition, transition_state


def test_valid_and_terminal_state_transitions():
    assert transition_state(ConversationState.NEW.value, ConversationState.CONTACTED.value) == ConversationState.CONTACTED.value
    assert transition_state(ConversationState.CONTACTED.value, ConversationState.NEEDS_CONFIRMATION.value) == ConversationState.NEEDS_CONFIRMATION.value
    assert transition_state(ConversationState.NEEDS_CONFIRMATION.value, ConversationState.RESOLVED.value) == ConversationState.RESOLVED.value

    # Terminal states cannot transition back to automated states
    for terminal in (
        ConversationState.RESOLVED.value,
        ConversationState.OPTED_OUT.value,
        ConversationState.RTO_CONFIRMED.value,
        ConversationState.CLOSED_POLITELY.value,
        ConversationState.NO_REPLY.value,
    ):
        assert can_transition(terminal, ConversationState.WAITING_FOR_CUSTOMER.value) is False
        with pytest.raises(InvalidStateTransitionError):
            transition_state(terminal, ConversationState.WAITING_FOR_CUSTOMER.value)
