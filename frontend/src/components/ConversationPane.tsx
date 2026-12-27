"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Bot,
  ChevronRight,
  FlaskConical,
  MessageCircle,
  PanelRight,
  PhoneCall,
  RotateCcw,
  Send,
  ShieldAlert,
  User,
  UserCheck,
  UserCog,
} from "lucide-react";
import {
  Alert,
  Button,
  Dialog,
  EmptyState,
  IconButton,
  Skeleton,
  StateBadge,
  Textarea,
} from "@/components/ui";
import { formatDateIST, formatDateTimeIST, formatRelativeTime, formatTimeIST } from "@/lib/format";
import { canSendHumanMessage, canTakeOver, getReasonLabel, TERMINAL_STATES } from "@/lib/workflow";
import { SpeakMessageButton, VoiceRecorderButton } from "@/components/VoiceRecorderButton";
import type { ChatMessage, ConversationDetail } from "@/types/ops";

interface ConversationPaneProps {
  selected: ConversationDetail | null;
  loading: boolean;
  error: string | null;
  composerInput: string;
  sending: boolean;
  takingOver: boolean;
  onComposerInputChange: (value: string) => void;
  onSend: (event: React.FormEvent) => void;
  onSendVoice?: (payload: { blob: Blob | null; transcript: string; languageHint: string }) => Promise<void> | void;
  onVoiceCall?: () => Promise<void> | void;
  callingVoice?: boolean;
  onTakeover: (takeover: boolean) => void;
  onRetryLoad: () => void;
  onOpenInspector?: () => void;
}

function senderLabel(sender: string): string {
  if (sender === "customer") return "Customer";
  if (sender === "human") return "Operator";
  if (sender === "agent") return "ReDeliver AI";
  return "System";
}

export function MessageBubble({ message }: { message: ChatMessage }) {
  if (message.sender === "system") {
    return (
      <div className="flex justify-center py-1">
        <div className="max-w-[85%] rounded-lg border border-line bg-card/90 px-3 py-2 text-center text-[11px] leading-5 text-ink-muted">
          {message.text}
          <span className="ml-2 text-[10px] text-ink-muted">{formatTimeIST(message.created_at)}</span>
        </div>
      </div>
    );
  }

  const customer = message.sender === "customer";
  const human = message.sender === "human";
  const Icon = customer ? User : human ? UserCheck : Bot;
  return (
    <div className={`flex flex-col ${customer ? "items-start" : "items-end"}`}>
      <div
        className={`max-w-[min(78%,620px)] rounded-[14px] px-4 py-3 text-[13px] leading-6 shadow-[0_1px_2px_rgba(16,24,40,0.035)] ${
          customer
            ? "rounded-tl-md border border-line bg-card text-ink-secondary"
            : human
            ? "rounded-tr-md border border-warning-border bg-warning-bg text-warning-text"
            : "rounded-tr-md bg-agent-bubble text-white"
        }`}
      >
        <div
          className={`mb-1 flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-[0.06em] ${
            customer ? "text-ink-muted" : human ? "text-warning-text" : "text-ink-muted"
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Icon className="h-3 w-3" />
            {senderLabel(message.sender)}
          </span>
          <SpeakMessageButton text={message.text} language={message.language} />
        </div>
        <p className="whitespace-pre-wrap break-words">{message.text}</p>
      </div>
      <time className="mt-1 px-1 text-[10px] text-ink-muted" dateTime={message.created_at}>
        {formatTimeIST(message.created_at)} IST
      </time>
    </div>
  );
}

export function ConversationPane({
  selected,
  loading,
  error,
  composerInput,
  sending,
  takingOver,
  onComposerInputChange,
  onSend,
  onSendVoice,
  onVoiceCall,
  callingVoice = false,
  onTakeover,
  onRetryLoad,
  onOpenInspector,
}: ConversationPaneProps) {
  const streamRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [releaseDialogOpen, setReleaseDialogOpen] = useState(false);

  useEffect(() => {
    const stream = streamRef.current;
    if (!stream) return;
    stream.scrollTo({ top: stream.scrollHeight, behavior: "smooth" });
  }, [selected?.conversation_id, selected?.messages.length, selected?.messages.at(-1)?.id]);

  if (loading && !selected) {
    return (
      <section className="surface flex h-full min-h-0 flex-col overflow-hidden rounded-[10px]" aria-label="Loading conversation">
        <div className="border-b border-line p-4">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="mt-2 h-3 w-56" />
        </div>
        <div className="flex-1 space-y-5 p-5">
          <Skeleton className="h-20 w-2/3" />
          <Skeleton className="ml-auto h-24 w-3/5" />
          <Skeleton className="h-16 w-1/2" />
        </div>
      </section>
    );
  }

  if (error && !selected) {
    return (
      <section className="surface flex h-full min-h-0 items-center justify-center rounded-[10px]">
        <EmptyState
          icon={<AlertTriangle className="h-5 w-5 text-danger-text" />}
          title="Conversation unavailable"
          description={error}
          action={<Button variant="secondary" size="sm" onClick={onRetryLoad}>Try again</Button>}
        />
      </section>
    );
  }

  if (!selected) {
    return (
      <section className="surface flex h-full min-h-0 items-center justify-center rounded-[10px]">
        <div className="w-full max-w-xl px-6 py-10 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[14px] bg-subtle text-ink-secondary">
            <MessageCircle className="h-6 w-6" />
          </div>
          <h2 className="mt-5 text-lg font-semibold tracking-[-0.02em] text-ink-secondary">Choose a case to begin</h2>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-6 text-ink-muted">
            Select a conversation from the queue. You’ll see the customer context, automation state, and every TMS update in one place.
          </p>
          <div className="mt-7 grid gap-3 text-left sm:grid-cols-3">
            {[
              ["1", "Review", "Understand the NDR and conversation."],
              ["2", "Act", "Take over only if a human reply is needed."],
              ["3", "Verify", "Confirm the outcome and TMS write-back."],
            ].map(([step, title, text]) => (
              <div key={step} className="rounded-[10px] border border-line bg-card p-3.5">
                <span className="font-mono-tabular text-[11px] font-bold text-accent-strong">0{step}</span>
                <div className="mt-2 text-xs font-semibold text-ink-secondary">{title}</div>
                <p className="mt-1 text-[11px] leading-5 text-ink-muted">{text}</p>
              </div>
            ))}
          </div>
          <Link
            href="/ops/simulator"
            className="focus-ring mt-6 inline-flex items-center gap-2 rounded-lg border border-line bg-card px-4 py-2 text-xs font-semibold text-ink-secondary hover:bg-card"
          >
            <FlaskConical className="h-4 w-4" />
            Test a customer journey
          </Link>
        </div>
      </section>
    );
  }

  const terminal = TERMINAL_STATES.has(selected.state);
  const humanCanSend = canSendHumanMessage(selected.state, selected.human_takeover, selected.opted_out);
  const takeoverAllowed = canTakeOver(selected.state, selected.opted_out);
  const lastMessage = selected.messages.at(-1);

  return (
    <section className="surface flex h-full min-h-0 flex-col overflow-hidden rounded-[10px]" aria-label="Case conversation">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-card px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-mono-tabular text-sm font-semibold text-ink-secondary">{selected.awb_masked}</h2>
            <StateBadge state={selected.state} />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-ink-muted">
            <span className="font-medium text-ink-secondary">{selected.brand || "Dellivery"}</span>
            <span aria-hidden="true">·</span>
            <span>{getReasonLabel(selected.reason_code)}</span>
            {selected.shipment?.attempted_at && (
              <>
                <span aria-hidden="true">·</span>
                <span title={formatDateTimeIST(selected.shipment.attempted_at)}>
                  Attempted {formatRelativeTime(selected.shipment.attempted_at)}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onVoiceCall && !selected.opted_out && (
            <Button
              variant="secondary"
              size="sm"
              icon={<PhoneCall className="h-4 w-4" />}
              loading={callingVoice}
              onClick={onVoiceCall}
              title="Trigger outbound AI voice call in customer's language"
            >
              <span className="hidden sm:inline">AI Call</span>
            </Button>
          )}
          {onOpenInspector && (
            <Button variant="secondary" size="sm" icon={<PanelRight className="h-4 w-4" />} onClick={onOpenInspector} className="xl:hidden">
              Details
            </Button>
          )}
          {selected.human_takeover ? (
            <Button
              variant="secondary"
              size="sm"
              icon={<RotateCcw className="h-4 w-4" />}
              loading={takingOver}
              disabled={selected.opted_out}
              onClick={() => setReleaseDialogOpen(true)}
              title={selected.opted_out ? "An opted-out conversation cannot return to automation" : "Return this conversation to automation"}
            >
              Return to AI
            </Button>
          ) : (
            takeoverAllowed && (
              <Button
                variant="primary"
                size="sm"
                icon={<UserCog className="h-4 w-4" />}
                loading={takingOver}
                onClick={() => onTakeover(true)}
              >
                Take over
              </Button>
            )
          )}
        </div>
      </header>

      {selected.opted_out && (
        <div className="border-b border-danger-border bg-danger-bg px-4 py-3 text-danger-text sm:px-5">
          <div className="flex items-start gap-2.5 text-xs leading-5">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <span className="font-semibold">Customer opted out.</span> All automated and human outbound messaging is disabled.
            </div>
          </div>
        </div>
      )}
      {selected.human_takeover && !selected.opted_out && (
        <div className="border-b border-warning-border bg-warning-bg px-4 py-3 text-warning-text sm:px-5">
          <div className="flex items-start gap-2.5 text-xs leading-5">
            <UserCog className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <span className="font-semibold">You’re in control.</span> AI replies and reminders are paused. Return the case to AI when you’re done.
            </div>
          </div>
        </div>
      )}
      {!selected.human_takeover && selected.state === "ACTION_FAILED" && (
        <div className="border-b border-danger-border bg-danger-bg px-4 py-3 text-danger-text sm:px-5">
          <div className="flex items-start gap-2.5 text-xs leading-5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <span className="font-semibold">TMS update needs review.</span> Open case details to inspect the failed write and retry it safely.
            </div>
          </div>
        </div>
      )}

      <div
        ref={streamRef}
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        aria-label="Conversation messages"
        className="chat-surface min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5"
      >
        {selected.messages.length === 0 ? (
          <EmptyState
            icon={<MessageCircle className="h-5 w-5" />}
            title="No messages yet"
            description="Messages will appear here as soon as the customer or ReDeliver starts the conversation."
            className="h-full"
          />
        ) : (
          selected.messages.map((message, index) => {
            const previous = selected.messages[index - 1];
            const showDate = !previous || formatDateIST(previous.created_at) !== formatDateIST(message.created_at);
            return (
              <div key={message.id}>
                {showDate && (
                  <div className="mb-4 flex items-center gap-3" aria-label={formatDateIST(message.created_at)}>
                    <span className="h-px flex-1 bg-hover" />
                    <span className="rounded-full border border-line bg-card/90 px-2.5 py-0.5 text-[10px] font-medium text-ink-muted">
                      {formatDateIST(message.created_at)}
                    </span>
                    <span className="h-px flex-1 bg-hover" />
                  </div>
                )}
                <MessageBubble message={message} />
              </div>
            );
          })
        )}
      </div>

      <footer className="border-t border-line bg-card p-3 sm:p-4">
        {selected.opted_out ? (
          <div className="flex items-center gap-2 rounded-lg bg-subtle px-3 py-3 text-xs text-ink-muted">
            <ShieldAlert className="h-4 w-4" />
            Messaging is permanently disabled for this conversation.
          </div>
        ) : terminal ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-subtle px-3 py-3 text-xs text-ink-muted">
            <span>This conversation is closed. The transcript and audit history remain available.</span>
            <StateBadge state={selected.state} />
          </div>
        ) : humanCanSend ? (
          <form ref={formRef} onSubmit={onSend}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-warning-text">
                <UserCheck className="h-3.5 w-3.5" />
                Human reply · automation paused
              </div>
              <span className="text-[10px] text-ink-muted">Enter to send · Shift + Enter for a new line</span>
            </div>
            <div className="flex items-end gap-2">
              <Textarea
                value={composerInput}
                onChange={(event) => onComposerInputChange(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    formRef.current?.requestSubmit();
                  }
                }}
                rows={2}
                placeholder="Write a customer-visible reply…"
                aria-label="Human reply"
                disabled={sending}
                className="min-h-[44px] flex-1 py-2.5 text-[13px] leading-5"
              />
              {onSendVoice && (
                <VoiceRecorderButton
                  disabled={sending}
                  busy={sending}
                  showLanguageSelect={false}
                  languageHint={selected.language}
                  onRecorded={onSendVoice}
                />
              )}
              <Button
                type="submit"
                variant="primary"
                loading={sending}
                disabled={!composerInput.trim()}
                icon={<Send className="h-4 w-4" />}
                className="h-11"
              >
                Send
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex flex-col gap-3 rounded-[10px] border border-line bg-card p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <Bot className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
              <div>
                <div className="text-xs font-semibold text-ink-secondary">ReDeliver is handling this conversation</div>
                <p className="mt-0.5 text-[11px] leading-5 text-ink-muted">
                  Review the transcript, or take over if this case needs a human response.
                  {lastMessage && ` Last activity ${formatRelativeTime(lastMessage.created_at)}.`}
                </p>
              </div>
            </div>
            {takeoverAllowed && (
              <Button variant="secondary" size="sm" icon={<UserCog className="h-4 w-4" />} loading={takingOver} onClick={() => onTakeover(true)}>
                Take over to reply
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        )}
      </footer>

      <Dialog
        open={releaseDialogOpen}
        onClose={() => setReleaseDialogOpen(false)}
        title="Return this case to automation?"
        description="ReDeliver will resume handling future customer replies. This action is recorded in the audit timeline."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setReleaseDialogOpen(false)}>Keep human control</Button>
            <Button
              variant="primary"
              loading={takingOver}
              onClick={() => {
                onTakeover(false);
                setReleaseDialogOpen(false);
              }}
            >
              Return to AI
            </Button>
          </>
        }
      >
        <div className="rounded-lg border border-warning-border bg-warning-bg p-3.5 text-xs leading-5 text-warning-text">
          Make sure your last human reply is complete. Only return the case when the customer can safely continue with automation.
        </div>
      </Dialog>
    </section>
  );
}



