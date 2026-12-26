import type { ShipmentItem } from "@/types/ops";

export const TERMINAL_STATES = new Set([
  "RESOLVED",
  "NO_REPLY",
  "OPTED_OUT",
  "CLOSED_POLITELY",
  "RTO_CONFIRMED",
]);

export const ATTENTION_STATES = new Set([
  "ACTION_FAILED",
  "NEEDS_HUMAN",
  "NEEDS_CONFIRMATION",
  "HUMAN_TAKEOVER",
]);

export type StatusTone = "neutral" | "info" | "success" | "warning" | "danger" | "violet";

export interface StatusMeta {
  label: string;
  tone: StatusTone;
  description: string;
}

const STATUS: Record<string, StatusMeta> = {
  UNCONTACTED: {
    label: "Not contacted",
    tone: "neutral",
    description: "This NDR has no customer conversation yet.",
  },
  NEW: { label: "New", tone: "info", description: "Conversation created; outreach is starting." },
  CONTACTED: { label: "Contacted", tone: "info", description: "The customer has been contacted." },
  WAITING_FOR_CUSTOMER: {
    label: "Awaiting customer",
    tone: "warning",
    description: "ReDeliver is waiting for the customer to reply.",
  },
  NEEDS_CONFIRMATION: {
    label: "Needs confirmation",
    tone: "violet",
    description: "The customer needs to confirm the proposed resolution.",
  },
  ACTION_PENDING: {
    label: "TMS update pending",
    tone: "warning",
    description: "A confirmed update is being written to the TMS.",
  },
  ACTION_FAILED: {
    label: "TMS update failed",
    tone: "danger",
    description: "The latest TMS write failed or could not be verified. Review and retry it.",
  },
  NEEDS_HUMAN: {
    label: "Needs human",
    tone: "danger",
    description: "Automation cannot safely resolve this case. An operator should review it.",
  },
  HUMAN_TAKEOVER: {
    label: "Human controlled",
    tone: "warning",
    description: "An operator is handling this conversation. Automation is paused.",
  },
  RESOLVED: { label: "Resolved", tone: "success", description: "The case reached a confirmed outcome." },
  NO_REPLY: { label: "No reply", tone: "neutral", description: "The customer did not reply after the reminder." },
  OPTED_OUT: { label: "Opted out", tone: "danger", description: "The customer opted out. Outbound messaging is blocked." },
  CLOSED_POLITELY: { label: "Closed", tone: "neutral", description: "The conversation was closed politely." },
  RTO_CONFIRMED: { label: "RTO confirmed", tone: "danger", description: "Return to origin has been confirmed." },
};

export function getStatusMeta(state: string | null | undefined): StatusMeta {
  if (!state) return STATUS.UNCONTACTED;
  return (
    STATUS[state] || {
      label: state
        .toLowerCase()
        .split("_")
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" "),
      tone: "neutral",
      description: "Current conversation state.",
    }
  );
}

const REASONS: Record<string, string> = {
  CUSTOMER_NOT_REACHABLE: "Customer not reachable",
  ADDRESS_ISSUE: "Address issue",
  FUTURE_DELIVERY_REQUESTED: "Future delivery requested",
  CUSTOMER_REFUSED: "Customer refused",
  COD_NOT_READY: "COD not ready",
};

const LANGUAGES: Record<string, string> = {
  en: "English",
  hinglish: "Hinglish",
  hi: "Hindi",
  ta: "Tamil",
  te: "Telugu",
  mr: "Marathi",
  ml: "Malayalam",
  kn: "Kannada",
  bn: "Bengali",
  gu: "Gujarati",
};

const LANGUAGE_LOCALES: Record<string, string> = {
  en: "en-IN",
  hinglish: "hi-IN",
  hi: "hi-IN",
  ta: "ta-IN",
  te: "te-IN",
  mr: "mr-IN",
  ml: "ml-IN",
  kn: "kn-IN",
  bn: "bn-IN",
  gu: "gu-IN",
};

export const VOICE_LANGUAGES = [
  { code: "en", label: "English" },
  { code: "hinglish", label: "Hinglish" },
  { code: "hi", label: "Hindi" },
  { code: "ta", label: "Tamil" },
  { code: "te", label: "Telugu" },
  { code: "mr", label: "Marathi" },
  { code: "ml", label: "Malayalam" },
  { code: "kn", label: "Kannada" },
  { code: "bn", label: "Bengali" },
  { code: "gu", label: "Gujarati" },
];

export function getReasonLabel(reason: string | null | undefined): string {
  if (!reason) return "Delivery issue";
  return REASONS[reason] || humanizeFallback(reason);
}

export function getLanguageLabel(language: string | null | undefined): string {
  if (!language) return "Not set";
  return LANGUAGES[language] || language.toUpperCase();
}

export function getLanguageLocale(language: string | null | undefined): string {
  if (!language) return "en-IN";
  return LANGUAGE_LOCALES[language] || "en-IN";
}

function humanizeFallback(value: string): string {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export type QueueView = "attention" | "waiting" | "resolved" | "all";

export function matchesQueueView(item: ShipmentItem, view: QueueView): boolean {
  const state = item.conversation_state;
  if (view === "all") return true;
  if (view === "resolved") return TERMINAL_STATES.has(state);
  if (view === "waiting") {
    return state === "WAITING_FOR_CUSTOMER" || state === "CONTACTED" || state === "ACTION_PENDING";
  }
  if (!item.conversation_id) return false;
  return ATTENTION_STATES.has(state) || state === "NEW";
}

export function canSendHumanMessage(state: string, humanTakeover: boolean, optedOut: boolean): boolean {
  return humanTakeover && !optedOut && !TERMINAL_STATES.has(state);
}

export function canTakeOver(state: string, optedOut: boolean): boolean {
  return !optedOut && !TERMINAL_STATES.has(state);
}
