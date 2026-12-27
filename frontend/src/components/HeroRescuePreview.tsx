"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, PauseCircle, Sparkles, UserCheck } from "lucide-react";
import { Badge, Card } from "@/components/ui";

interface PreviewCase {
  awb: string;
  state: string;
  tone: "danger" | "warning" | "success";
  subtitle: string;
  messages: { sender: "customer" | "agent"; text: string }[];
  actionLabel: string;
  actionStatus: string;
  toastTitle: string;
  toastSubtitle: string;
}

const PREVIEW_CASES: PreviewCase[] = [
  {
    awb: "DLV••••C5",
    state: "Needs human",
    tone: "danger",
    subtitle: "Address issue · Hinglish",
    messages: [
      { sender: "customer", text: "Mera address update karna hai." },
      { sender: "agent", text: "Please share your house number, landmark, and pincode." },
      { sender: "customer", text: "House 24, near City Mall, 560001." },
    ],
    actionLabel: "Address update",
    actionStatus: "TMS confirmed",
    toastTitle: "Customer confirmed",
    toastSubtitle: "Idempotent write verified",
  },
  {
    awb: "DLV••••A2",
    state: "Awaiting customer",
    tone: "warning",
    subtitle: "Not reachable · Hindi",
    messages: [
      { sender: "agent", text: "नमस्ते! क्या कल सुबह डिलीवरी शेड्यूल कर दें?" },
      { sender: "customer", text: "हाँ, कल सुबह भेज दीजिए।" },
      { sender: "agent", text: "Confirming reattempt for tomorrow morning?" },
    ],
    actionLabel: "Reattempt slot",
    actionStatus: "Pending reply",
    toastTitle: "Language matched",
    toastSubtitle: "Auto-detected Hindi (hi-IN)",
  },
  {
    awb: "DLV••••7F",
    state: "Resolved",
    tone: "success",
    subtitle: "COD not ready · English",
    messages: [
      { sender: "customer", text: "Can I switch this order to UPI prepaid?" },
      { sender: "agent", text: "Yes, please confirm switching to prepaid." },
      { sender: "customer", text: "Yes, confirmed!" },
    ],
    actionLabel: "Prepaid conversion",
    actionStatus: "TMS confirmed",
    toastTitle: "RTO prevented",
    toastSubtitle: "Saved ₹180 return cost",
  },
];

export function HeroRescuePreview() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [takenOver, setTakenOver] = useState(false);

  useEffect(() => {
    if (paused || takenOver) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % PREVIEW_CASES.length);
    }, 5200);
    return () => clearInterval(timer);
  }, [paused, takenOver]);

  const current = PREVIEW_CASES[activeIndex];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.5, delay: 0.1, ease: "easeOut" }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative"
    >
      <div className="absolute -inset-5 -z-10 rounded-[32px] bg-gradient-to-br from-subtle via-subtle to-accent-soft opacity-90 blur-xl" />

      <Card className="overflow-hidden rounded-[14px] border-line shadow-[0_24px_70px_rgba(22,26,48,0.12)] transition-shadow duration-300 hover:shadow-[0_28px_80px_rgba(245,59,10,0.14)]">
        {/* Window Chrome */}
        <div className="flex items-center justify-between border-b border-line bg-card px-4 py-3">
          <div className="flex items-center gap-2">
            <img src="/logo.svg" alt="" className="h-6 w-6 rounded-md" />
            <span className="text-xs font-semibold">Rescue desk</span>
            <Badge tone="neutral" className="gap-1">
              <Sparkles className="h-2.5 w-2.5 text-accent-strong" />
              Interactive preview
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden text-[10px] text-ink-muted sm:inline">
              {paused ? "Paused" : "Live cycle"}
            </span>
            <div className="flex gap-1.5">
              <span className="h-2 w-2 rounded-full bg-rose-400/70" />
              <span className="h-2 w-2 rounded-full bg-amber-400/70" />
              <span className="h-2 w-2 rounded-full bg-emerald-400/70" />
            </div>
          </div>
        </div>

        {/* 2-Pane Interactive Workspace */}
        <div className="grid grid-cols-[118px_1fr] bg-subtle sm:grid-cols-[156px_1fr]">
          {/* Left Case Queue */}
          <div className="border-r border-line bg-card p-3">
            <div className="mb-3 flex items-center justify-between text-[9px] font-semibold uppercase tracking-wider text-ink-muted">
              <span>Case queue</span>
              <span className="font-mono-tabular">{PREVIEW_CASES.length}</span>
            </div>
            <div className="space-y-2">
              {PREVIEW_CASES.map((item, index) => {
                const isSelected = index === activeIndex;
                return (
                  <motion.button
                    key={item.awb}
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={() => {
                      setActiveIndex(index);
                      setTakenOver(false);
                    }}
                    className={`relative w-full rounded-lg border p-2.5 text-left transition-colors ${
                      isSelected ? "border-accent/50 bg-hover" : "border-line bg-card hover:border-line-strong"
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="hero-queue-indicator"
                        transition={{ type: "spring", stiffness: 380, damping: 30 }}
                        className="absolute inset-y-2 left-0 w-0.5 rounded-r bg-accent"
                      />
                    )}
                    <div className="font-mono-tabular text-[9px] font-semibold text-ink-secondary">{item.awb}</div>
                    <div className="mt-2">
                      <Badge tone={item.tone} className="px-1.5 text-[8px]">
                        {item.state}
                      </Badge>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* Right Conversation Stream */}
          <div className="p-4">
            <div className="flex items-center justify-between gap-2">
              <AnimatePresence mode="wait">
                <motion.div
                  key={current.awb}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 6 }}
                  transition={{ duration: 0.18 }}
                >
                  <div className="font-mono-tabular text-[11px] font-semibold text-ink">{current.awb}</div>
                  <div className="mt-0.5 text-[9px] text-ink-muted">{current.subtitle}</div>
                </motion.div>
              </AnimatePresence>

              <motion.button
                type="button"
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setTakenOver((v) => !v)}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[9px] font-semibold transition-colors ${
                  takenOver
                    ? "border border-warning-border bg-warning-bg text-warning-text"
                    : "bg-accent text-accent-ink hover:bg-accent-hover"
                }`}
              >
                {takenOver ? (
                  <>
                    <PauseCircle className="h-2.5 w-2.5" />
                    Human active
                  </>
                ) : (
                  <>
                    <UserCheck className="h-2.5 w-2.5" />
                    Take over
                  </>
                )}
              </motion.button>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={current.awb}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="mt-4 space-y-2.5"
              >
                {current.messages.map((msg, idx) => (
                  <motion.div
                    key={`${current.awb}-${idx}`}
                    initial={{ opacity: 0, y: 10, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{
                      type: "spring",
                      stiffness: 340,
                      damping: 26,
                      delay: idx * 0.11,
                    }}
                    className={
                      msg.sender === "customer"
                        ? "max-w-[82%] rounded-[10px] rounded-tl-sm border border-line bg-card p-2.5 text-[9px] leading-4 text-ink-muted shadow-2xs"
                        : "ml-auto max-w-[84%] rounded-[10px] rounded-tr-sm bg-agent-bubble p-2.5 text-[9px] leading-4 text-white shadow-2xs"
                    }
                  >
                    {msg.text}
                  </motion.div>
                ))}

                {takenOver && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-lg border border-warning-border bg-warning-bg px-2.5 py-1.5 text-center text-[9px] font-medium text-warning-text"
                  >
                    AI paused · Operator has control of this conversation
                  </motion.div>
                )}

                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: 0.34 }}
                  className="mt-3 rounded-lg border border-success-border bg-success-bg p-2.5"
                >
                  <div className="flex items-center justify-between text-[9px]">
                    <span className="font-semibold text-success-text">{current.actionLabel}</span>
                    <span className="font-semibold text-success-text">{current.actionStatus}</span>
                  </div>
                </motion.div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </Card>

      {/* Floating Verification Pill */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: [0, -5, 0] }}
        transition={{
          opacity: { duration: 0.4, delay: 0.6 },
          y: { duration: 4, repeat: Infinity, ease: "easeInOut", delay: 0.8 },
        }}
        className="absolute -bottom-5 -left-3 hidden items-center gap-2 rounded-[10px] border border-line bg-card px-3.5 py-3 shadow-lg sm:flex"
      >
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-success-bg text-success-text">
          <CheckCircle2 className="h-4 w-4" />
        </div>
        <AnimatePresence mode="wait">
          <motion.div
            key={current.toastTitle}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
          >
            <div className="text-[10px] font-semibold text-ink-secondary">{current.toastTitle}</div>
            <div className="text-[9px] text-ink-muted">{current.toastSubtitle}</div>
          </motion.div>
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}
