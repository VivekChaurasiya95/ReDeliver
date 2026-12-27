"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  ExternalLink,
  FlaskConical,
  KeyRound,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  User,
} from "lucide-react";
import { MessageBubble } from "@/components/ConversationPane";
import { VoiceRecorderButton, playVoiceReply } from "@/components/VoiceRecorderButton";
import { useOpsSession } from "@/components/ops/OpsSessionContext";
import { Alert, Button, Card, EmptyState, Field, Input, StateBadge } from "@/components/ui";
import { ApiError, opsApi } from "@/lib/api";
import { formatDateIST } from "@/lib/format";
import { getLanguageLabel, TERMINAL_STATES } from "@/lib/workflow";
import type { ChatMessage, ShipmentItem } from "@/types/ops";

interface SimulatorConversation {
  conversation_id: string;
  awb_masked: string;
  state: string;
  language: string;
  outcome: string | null;
  opted_out: boolean;
  messages: ChatMessage[];
}

const QUICK_REPLIES = [
  { label: "Tomorrow morning", text: "Tomorrow morning" },
  { label: "Yes, confirm", text: "Yes, confirm" },
  { label: "Address (Mumbai)", text: "Flat 302, Shanti Apartments, near City Mall, Mumbai 400013" },
  { label: "Hinglish slot", text: "Kal subah bhej dijiye" },
  { label: "Hindi slot", text: "परसों शाम में आ जाइए" },
  { label: "Prepaid", text: "Switch to prepaid" },
  { label: "STOP", text: "STOP" },
];

export default function SimulatorPage() {
  const { opsKey } = useOpsSession();
  const [awb, setAwb] = useState("");
  const [tmsKey, setTmsKey] = useState("");
  const [availableShipments, setAvailableShipments] = useState<ShipmentItem[]>([]);
  const [conversation, setConversation] = useState<SimulatorConversation | null>(null);
  const [draft, setDraft] = useState("");
  const [voiceLangHint, setVoiceLangHint] = useState("");
  const [starting, setStarting] = useState(false);
  const [sending, setSending] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const streamRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    opsApi
      .listShipments({ limit: 8 }, opsKey)
      .then((res) => setAvailableShipments(res.items || []))
      .catch(() => setAvailableShipments([]));
  }, [opsKey]);

  useEffect(() => {
    const stream = streamRef.current;
    if (stream) stream.scrollTo({ top: stream.scrollHeight, behavior: "smooth" });
  }, [conversation?.messages.length, conversation?.messages.at(-1)?.id]);

  async function startConversation(event: React.FormEvent) {
    event.preventDefault();
    const cleanedAwb = awb.trim();
    if (!cleanedAwb || starting) return;
    if (cleanedAwb.includes("*")) {
      setError("Enter the full unmasked AWB number (masked AWBs like DLV***1999 cannot be looked up in the TMS).");
      return;
    }
    setStarting(true);
    setError(null);
    try {
      const result = await opsApi.startCustomerChat(cleanedAwb, tmsKey);
      const detail = await opsApi.getPublicConversation(result.conversation_id);
      setConversation(detail);
      setDraft("");
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setError("Shipment not found in the TMS. Verify the full unmasked AWB number and your TMS API key.");
      } else {
        setError(err instanceof Error ? err.message : "Unable to start the test conversation.");
      }
    } finally {
      setStarting(false);
    }
  }

  async function sendMessage(event: React.FormEvent) {
    event.preventDefault();
    if (!conversation || !draft.trim() || sending) return;
    const text = draft.trim();
    setSending(true);
    setError(null);
    try {
      await opsApi.sendCustomerMessage(conversation.conversation_id, text);
      const detail = await opsApi.getPublicConversation(conversation.conversation_id);
      setConversation(detail);
      setDraft("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The customer message could not be sent.");
    } finally {
      setSending(false);
    }
  }

  function reset() {
    setConversation(null);
    setDraft("");
    setError(null);
  }

  async function handleVoiceMessage(payload: { blob: Blob | null; transcript: string; languageHint: string }) {
    if (!conversation || voiceBusy) return;
    if (!payload.blob && !payload.transcript) return;
    setVoiceBusy(true);
    setError(null);
    try {
      const res = await opsApi.sendCustomerVoice(conversation.conversation_id, payload);
      const detail = await opsApi.getPublicConversation(conversation.conversation_id);
      setConversation(detail);
      for (const reply of res.replies) {
        await playVoiceReply({
          audio_base64: reply.audio_base64,
          mime_type: reply.mime_type,
          text: reply.text,
          language: res.language,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Voice message could not be processed.");
    } finally {
      setVoiceBusy(false);
    }
  }

  const terminal = conversation ? TERMINAL_STATES.has(conversation.state) : false;
  const composerDisabled = !conversation || conversation.opted_out || terminal;

  return (
    <div className="mx-auto max-w-[1480px] p-4 sm:p-5">
      {/* Compact Top Bar */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-border bg-violet-bg px-2.5 py-1 text-[11px] font-semibold text-violet-text">
            <FlaskConical className="h-3 w-3" />
            Sandbox Simulator
          </span>
          <span className="text-xs text-ink-muted">
            Exercises real policy guardrails &amp; TMS write-backs
          </span>
        </div>

        {conversation && (
          <Link
            href={`/ops?case=${encodeURIComponent(conversation.conversation_id)}`}
            className="focus-ring inline-flex items-center gap-1.5 rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-semibold text-ink-secondary transition hover:border-line-strong hover:bg-hover"
          >
            Open in rescue desk
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
        {/* Left: Setup & Checklist */}
        <motion.div
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.25 }}
          className="space-y-3.5"
        >
          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-bg text-violet-text">
                  <FlaskConical className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-ink">Test setup</h3>
                  <p className="text-[11px] text-ink-muted">Connect a sandbox shipment</p>
                </div>
              </div>
              {conversation && (
                <Button type="button" size="sm" variant="ghost" onClick={reset} icon={<RotateCcw className="h-3.5 w-3.5" />}>
                  Reset
                </Button>
              )}
            </div>

            <form onSubmit={startConversation} className="mt-4 space-y-3.5">
              {error && <Alert tone="danger" title="Simulator error">{error}</Alert>}
              <div className="rounded-lg border border-warning-border bg-warning-bg px-3 py-2 text-[11px] leading-4 text-warning-text">
                Live sandbox mode: confirmed actions write to the configured TMS tenant.
              </div>
              <Field label="AWB number" htmlFor="simulator-awb" required>
                <Input
                  id="simulator-awb"
                  required
                  value={awb}
                  onChange={(event) => setAwb(event.target.value)}
                  placeholder="Enter full AWB or pick below"
                  className="font-mono-tabular"
                  autoComplete="off"
                />
                {availableShipments.length > 0 && (
                  <div className="mt-2">
                    <div className="mb-1 text-[10px] font-medium text-ink-muted">Loaded NDR AWBs</div>
                    <div className="flex flex-wrap gap-1.5">
                      {availableShipments.slice(0, 6).map((item) => (
                        <button
                          key={item.shipment_id}
                          type="button"
                          title={`${item.brand || "Dellivery"} · ${item.reason_code}`}
                          onClick={() => {
                            setAwb(item.awb);
                            setError(null);
                          }}
                          className={`rounded-md border px-2 py-1 font-mono-tabular text-[10px] font-medium transition ${
                            awb === item.awb
                              ? "border-accent bg-accent-soft text-accent-strong"
                              : "border-line bg-subtle text-ink-secondary hover:border-line-strong"
                          }`}
                        >
                          {item.awb}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </Field>
              <Field label="TMS API key" htmlFor="simulator-tms-key" hint="Optional if server default set">
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" />
                  <Input
                    id="simulator-tms-key"
                    type="password"
                    value={tmsKey}
                    onChange={(event) => setTmsKey(event.target.value)}
                    placeholder="Bearer token (kept in memory)"
                    className="pl-9"
                    autoComplete="off"
                  />
                </div>
              </Field>
              <Button type="submit" variant="primary" loading={starting} disabled={!awb.trim()} className="w-full">
                {conversation ? "Start new test" : "Start test"}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
          </Card>

          <Card className="p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
              <Sparkles className="h-3.5 w-3.5 text-accent-strong" />
              <span>Test checklist</span>
            </div>
            <ol className="mt-3 space-y-2.5 text-[11px] text-ink-muted">
              {[
                "Pick a loaded AWB to launch a reason-specific opening.",
                "Test text or voice in 10+ languages, pincode checks, UPI links, or STOP.",
                "Watch live SSE updates and TMS write-backs in the Rescue Desk.",
              ].map((step, idx) => (
                <li key={step} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success-text" />
                  <span>{idx + 1}. {step}</span>
                </li>
              ))}
            </ol>
          </Card>
        </motion.div>

        {/* Right: Chat Simulator Stream */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.06 }}
        >
          <Card className="flex min-h-[600px] flex-col overflow-hidden lg:h-[calc(100dvh-132px)]">
            {!conversation ? (
              <EmptyState
                icon={<FlaskConical className="h-6 w-6" />}
                title="Ready to simulate a customer rescue"
                description="Pick a loaded AWB on the left—or launch one below—to test live multilingual text, voice, pincode validation, and TMS write-backs."
                action={
                  availableShipments.length > 0 ? (
                    <div className="flex flex-wrap justify-center gap-2">
                      {availableShipments.slice(0, 3).map((item) => (
                        <Button
                          key={item.shipment_id}
                          type="button"
                          size="sm"
                          variant="secondary"
                          loading={starting && awb === item.awb}
                          onClick={async () => {
                            setAwb(item.awb);
                            setStarting(true);
                            setError(null);
                            try {
                              const result = await opsApi.startCustomerChat(item.awb, tmsKey);
                              const detail = await opsApi.getPublicConversation(result.conversation_id);
                              setConversation(detail);
                              setDraft("");
                            } catch (err) {
                              setError(err instanceof Error ? err.message : "Unable to start test.");
                            } finally {
                              setStarting(false);
                            }
                          }}
                        >
                          Launch {item.awb}
                        </Button>
                      ))}
                    </div>
                  ) : undefined
                }
                className="flex-1"
              />
            ) : (
              <>
                <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-mono-tabular text-sm font-semibold text-ink">
                        {conversation.awb_masked}
                      </h3>
                      <StateBadge state={conversation.state} />
                      {conversation.outcome && (
                        <span className="rounded-md border border-success-border bg-success-bg px-2 py-0.5 text-[10px] font-semibold uppercase text-success-text">
                          {conversation.outcome}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-ink-muted">
                      {getLanguageLabel(conversation.language)} · Simulated customer session
                    </p>
                  </div>
                  <span className="rounded-md bg-violet-bg px-2.5 py-1 text-[10px] font-semibold text-violet-text">
                    Test session
                  </span>
                </header>

                {conversation.opted_out && (
                  <div className="border-b border-danger-border bg-danger-bg px-5 py-2.5 text-xs text-danger-text">
                    <div className="flex items-center gap-2">
                      <ShieldAlert className="h-4 w-4" />
                      <span className="font-semibold">STOP received.</span> Outbound messaging is permanently disabled for this conversation.
                    </div>
                  </div>
                )}

                <div
                  ref={streamRef}
                  role="log"
                  aria-live="polite"
                  aria-relevant="additions"
                  aria-label="Simulated conversation"
                  className="chat-surface min-h-0 flex-1 space-y-3.5 overflow-y-auto p-4 sm:p-5"
                >
                  {conversation.messages.map((message, index) => {
                    const previous = conversation.messages[index - 1];
                    const showDate =
                      !previous || formatDateIST(previous.created_at) !== formatDateIST(message.created_at);
                    return (
                      <motion.div
                        key={message.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.16 }}
                      >
                        {showDate && (
                          <div className="mb-3 flex items-center gap-3">
                            <span className="h-px flex-1 bg-hover" />
                            <span className="rounded-full border border-line bg-card/90 px-2.5 py-0.5 text-[10px] font-medium text-ink-muted">
                              {formatDateIST(message.created_at)}
                            </span>
                            <span className="h-px flex-1 bg-hover" />
                          </div>
                        )}
                        <MessageBubble message={message} />
                      </motion.div>
                    );
                  })}
                </div>

                <footer className="border-t border-line bg-card p-3 sm:p-4">
                  {composerDisabled ? (
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-subtle px-3.5 py-2.5 text-xs text-ink-muted">
                      <span>
                        {conversation.opted_out
                          ? "The customer opted out. This test conversation is read-only."
                          : "This test reached a terminal state. Start a new test to try another journey."}
                      </span>
                      <Button type="button" size="sm" variant="secondary" onClick={reset}>
                        New test
                      </Button>
                    </div>
                  ) : (
                    <form ref={formRef} onSubmit={sendMessage}>
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-violet-text">
                          <User className="h-3.5 w-3.5" />
                          Replying as customer
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {QUICK_REPLIES.map((item) => (
                            <button
                              key={item.label}
                              type="button"
                              onClick={() => setDraft(item.text)}
                              className="focus-ring rounded-md border border-line bg-subtle px-2 py-0.5 text-[10px] font-medium text-ink-secondary transition hover:border-line-strong hover:bg-hover cursor-pointer"
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-end gap-2">
                        <textarea
                          value={draft}
                          onChange={(event) => setDraft(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" && !event.shiftKey) {
                              event.preventDefault();
                              formRef.current?.requestSubmit();
                            }
                          }}
                          rows={2}
                          aria-label="Customer test message"
                          placeholder="Type or speak in English, Hinglish, Hindi, Tamil, Telugu, Marathi, Malayalam…"
                          disabled={sending || voiceBusy}
                          className="focus-ring min-h-[44px] min-w-[200px] flex-1 resize-none rounded-xl border border-line bg-subtle px-3.5 py-2.5 text-[13px] leading-5 text-ink placeholder:text-ink-muted"
                        />
                        <VoiceRecorderButton
                          disabled={sending}
                          busy={voiceBusy}
                          languageHint={voiceLangHint}
                          onLanguageHintChange={setVoiceLangHint}
                          onRecorded={handleVoiceMessage}
                        />
                        <Button
                          type="submit"
                          variant="primary"
                          loading={sending}
                          disabled={!draft.trim() || voiceBusy}
                          icon={<Send className="h-4 w-4" />}
                          className="h-11"
                        >
                          Send
                        </Button>
                      </div>
                    </form>
                  )}
                </footer>
              </>
            )}
          </Card>
        </motion.div>
      </div>

      <div className="mt-3 flex items-center gap-2 text-[11px] text-ink-muted">
        <Bot className="h-3.5 w-3.5 shrink-0" />
        <span>
          Customer identifiers are masked in the interface and never sent to external AI prompts or logs.
        </span>
      </div>
    </div>
  );
}
