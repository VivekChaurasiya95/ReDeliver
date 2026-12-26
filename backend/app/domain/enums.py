from enum import Enum


class NDRReason(str, Enum):
    CUSTOMER_NOT_REACHABLE = "CUSTOMER_NOT_REACHABLE"
    ADDRESS_ISSUE = "ADDRESS_ISSUE"
    FUTURE_DELIVERY_REQUESTED = "FUTURE_DELIVERY_REQUESTED"
    CUSTOMER_REFUSED = "CUSTOMER_REFUSED"
    COD_NOT_READY = "COD_NOT_READY"


class Language(str, Enum):
    EN = "en"
    HINGLISH = "hinglish"
    HI = "hi"
    TA = "ta"
    TE = "te"
    MR = "mr"
    ML = "ml"
    KN = "kn"
    BN = "bn"
    GU = "gu"


class Outcome(str, Enum):
    REATTEMPT = "reattempt"
    ADDRESS_UPDATE = "address_update"
    PREPAID = "prepaid"
    RTO = "rto"
    NO_REPLY = "no_reply"
    CLOSE_POLITELY = "close_politely"
    OPT_OUT = "opt_out"
    REDIRECT = "redirect"
    NO_PROMISE = "no_promise"


class ConversationState(str, Enum):
    NEW = "NEW"
    CONTACTED = "CONTACTED"
    WAITING_FOR_CUSTOMER = "WAITING_FOR_CUSTOMER"
    NEEDS_CONFIRMATION = "NEEDS_CONFIRMATION"
    ACTION_PENDING = "ACTION_PENDING"
    RESOLVED = "RESOLVED"
    NO_REPLY = "NO_REPLY"
    OPTED_OUT = "OPTED_OUT"
    CLOSED_POLITELY = "CLOSED_POLITELY"
    RTO_CONFIRMED = "RTO_CONFIRMED"
    HUMAN_TAKEOVER = "HUMAN_TAKEOVER"
    ACTION_FAILED = "ACTION_FAILED"
    NEEDS_HUMAN = "NEEDS_HUMAN"


class ActionType(str, Enum):
    REATTEMPT = "reattempt"
    ADDRESS_UPDATE = "address_update"
    PREPAID = "prepaid"
    RTO = "rto"
    OPT_OUT = "opt_out"


class ActionStatus(str, Enum):
    PROPOSED = "PROPOSED"
    CONFIRMED = "CONFIRMED"
    PENDING = "PENDING"
    SUCCEEDED = "SUCCEEDED"
    FAILED = "FAILED"
    UNKNOWN = "UNKNOWN"
    RECONCILED = "RECONCILED"


class MessageSender(str, Enum):
    CUSTOMER = "customer"
    AGENT = "agent"
    HUMAN = "human"
    SYSTEM = "system"


class ReattemptSlot(str, Enum):
    MORNING = "morning"
    AFTERNOON = "afternoon"
    EVENING = "evening"
