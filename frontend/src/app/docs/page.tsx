"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  Check,
  Code2,
  Copy,
  Cpu,
  Globe2,
  Lock,
  Radio,
  Server,
  ShieldAlert,
  Terminal,
} from "lucide-react";
import { PublicNavbar } from "@/components/PublicNavbar";
import { Badge, Card } from "@/components/ui";

type SectionId = "overview" | "api" | "guardrails" | "multilingual" | "deployment";

const SECTIONS: { id: SectionId; label: string; icon: typeof Cpu }[] = [
  { id: "overview", label: "System Architecture", icon: Cpu },
  { id: "api", label: "API Reference", icon: Code2 },
  { id: "guardrails", label: "Policy & State Machine", icon: ShieldAlert },
  { id: "multilingual", label: "Voice & Languages", icon: Globe2 },
  { id: "deployment", label: "Deployment & CLI", icon: Terminal },
];

const API_GROUPS = [
  {
    group: "Webhooks & Channels",
    endpoints: [
      { method: "POST", path: "/api/webhooks/tms", desc: "Ingest NDR events (verified via X-Webhook-Secret) & initiate outreach." },
      { method: "GET / POST", path: "/api/webhooks/whatsapp", desc: "Meta Cloud API verification, text, voice notes & interactive buttons." },
      { method: "POST", path: "/api/webhooks/payment", desc: "UPI / Razorpay webhook confirming COD-to-Prepaid conversion." },
      { method: "POST", path: "/api/webhooks/voice/twiml/{id}", desc: "Twilio TwiML & speech gather webhook for NO_REPLY voice calls." },
    ],
  },
  {
    group: "Operations & Real-Time",
    endpoints: [
      { method: "GET", path: "/api/ops/events", desc: "SSE stream pushing live customer replies, voice calls & TMS updates." },
      { method: "GET", path: "/api/ops/shipments", desc: "Filterable NDR queue with high-value COD flags & SLA age." },
      { method: "POST", path: "/api/ops/conversations/{id}/takeover", desc: "Pause AI automation and hand control to a human operator." },
      { method: "POST", path: "/api/ops/conversations/{id}/voice-call", desc: "Trigger outbound multilingual AI voice call." },
      { method: "GET", path: "/api/ops/pincodes/{pincode}", desc: "Live 6-digit pincode serviceability check against TMS." },
    ],
  },
];

const STATE_TRANSITIONS = [
  { state: "NEW → CONTACTED", desc: "Initial localized WhatsApp message or utility template dispatched." },
  { state: "CONTACTED → NEEDS_CONFIRMATION", desc: "Valid slot, serviceable address, prepaid, or RTO intent extracted; awaiting explicit confirmation." },
  { state: "NEEDS_CONFIRMATION → RESOLVED", desc: "Customer confirmed; idempotent TMS write succeeded." },
  { state: "WAITING_FOR_CUSTOMER → NO_REPLY", desc: "1 reminder sent; after timeout, triggers outbound AI voice call and hands off to ops." },
  { state: "ANY → OPTED_OUT", desc: "Customer replied STOP; permanent outbound lock applied immediately." },
  { state: "ANY → HUMAN_TAKEOVER", desc: "Operator took over; AI replies and reminders pause until explicitly released." },
];

function CopyCodeBlock({ title, code }: { title: string; code: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    await navigator.clipboard.writeText(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-brand-deep text-white">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2 text-[11px] text-white/60">
        <span className="font-mono-tabular">{title}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-white/80 transition hover:bg-white/10 hover:text-white"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono-tabular text-xs leading-6 text-white/90">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export default function DocsPage() {
  const [activeSection, setActiveSection] = useState<SectionId>("overview");
  const [activeStateIdx, setActiveStateIdx] = useState(0);

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink lg:h-screen lg:overflow-hidden">
      <PublicNavbar />

      <div className="mx-auto grid min-h-0 w-full max-w-7xl flex-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:py-8">
        {/* Left Navigation Sidebar */}
        <aside className="flex flex-col justify-between gap-4">
          <div>
            <div className="mb-2.5 flex items-center gap-2 font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
              <BookOpen className="h-3.5 w-3.5 text-accent-strong" />
              Documentation
            </div>
            <nav className="flex gap-1.5 overflow-x-auto pb-2 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0">
              {SECTIONS.map((sec) => {
                const Icon = sec.icon;
                const active = activeSection === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setActiveSection(sec.id)}
                    className={`relative flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition ${
                      active
                        ? "bg-card font-semibold text-ink shadow-2xs ring-1 ring-line"
                        : "text-ink-muted hover:bg-card/60 hover:text-ink"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="docs-nav-indicator"
                        className="absolute inset-y-1.5 left-0 hidden w-0.5 rounded-r bg-accent lg:block"
                      />
                    )}
                    <Icon className={`h-3.5 w-3.5 ${active ? "text-accent-strong" : "text-ink-muted"}`} />
                    <span>{sec.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <Card className="hidden p-4 lg:block">
            <div className="text-xs font-semibold text-ink">Interactive Sandbox</div>
            <p className="mt-1.5 text-[11px] leading-5 text-ink-muted">
              Test live multilingual text, voice, and TMS write-backs without leaving the browser.
            </p>
            <Link
              href="/ops/simulator"
              className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-accent-strong hover:underline"
            >
              Open simulator <ArrowRight className="h-3 w-3" />
            </Link>
          </Card>
        </aside>

        {/* Single-Viewport Tabbed Documentation Panel */}
        <main className="min-h-0 min-w-0 overflow-y-auto pr-1">
          <AnimatePresence mode="wait">
            {activeSection === "overview" && (
              <motion.section
                key="overview"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                <div>
                  <Badge tone="info" className="mb-3">Architecture</Badge>
                  <h1 className="text-2xl font-semibold tracking-[-0.03em] text-ink sm:text-3xl">
                    ReDeliver Developer &amp; Operations Guide
                  </h1>
                  <p className="mt-2.5 max-w-2xl text-sm leading-6 text-ink-muted">
                    ReDeliver is a modular FastAPI + PostgreSQL + Next.js platform engineered for reliable, auditable NDR rescue across WhatsApp, voice, and Transport Management Systems.
                  </p>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  {[
                    { icon: Server, title: "FastAPI Backend", desc: "Async REST, Webhooks, SSE stream, and Pydantic v2 validation." },
                    { icon: Radio, title: "Background Worker", desc: "Polling, outbox retries, UNKNOWN reconciliation, reminders, and PII retention." },
                    { icon: Lock, title: "Fernet + HMAC", desc: "Encrypted PII at rest, keyed phone hashes, and signed HttpOnly cookies." },
                    { icon: Globe2, title: "Next.js 15 Console", desc: "3-pane Rescue Desk, Performance Analytics, and Voice Simulator." },
                  ].map((item, idx) => {
                    const Icon = item.icon;
                    return (
                      <motion.div
                        key={item.title}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.2, delay: idx * 0.05 }}
                      >
                        <Card className="h-full p-5">
                          <Icon className="h-4 w-4 text-accent-strong" />
                          <h3 className="mt-3 text-sm font-semibold text-ink">{item.title}</h3>
                          <p className="mt-1.5 text-xs leading-5 text-ink-muted">{item.desc}</p>
                        </Card>
                      </motion.div>
                    );
                  })}
                </div>
              </motion.section>
            )}

            {activeSection === "api" && (
              <motion.section
                key="api"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-4"
              >
                <div>
                  <h2 className="text-2xl font-semibold tracking-[-0.025em] text-ink">API Reference</h2>
                  <p className="mt-1 text-xs text-ink-muted">
                    All <code className="font-mono-tabular text-ink">/api/ops/*</code> endpoints require an authenticated operator session cookie or <code className="font-mono-tabular text-ink">X-Ops-Key</code> when <code className="font-mono-tabular text-ink">OPS_REQUIRE_LOGIN=true</code>.
                  </p>
                </div>

                <div className="space-y-3.5">
                  {API_GROUPS.map((group) => (
                    <Card key={group.group} className="overflow-hidden">
                      <div className="border-b border-line bg-subtle px-4 py-2 text-xs font-semibold text-ink">
                        {group.group}
                      </div>
                      <div className="divide-y divide-line">
                        {group.endpoints.map((ep) => (
                          <div key={ep.path} className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:gap-3">
                            <span className="font-mono-tabular w-20 shrink-0 text-[11px] font-bold text-accent-strong">
                              {ep.method}
                            </span>
                            <code className="font-mono-tabular shrink-0 text-xs font-semibold text-ink sm:w-64">
                              {ep.path}
                            </code>
                            <span className="text-xs text-ink-muted">{ep.desc}</span>
                          </div>
                        ))}
                      </div>
                    </Card>
                  ))}
                </div>
              </motion.section>
            )}

            {activeSection === "guardrails" && (
              <motion.section
                key="guardrails"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-5"
              >
                <div>
                  <h2 className="text-2xl font-semibold tracking-[-0.025em] text-ink">
                    Policy Guardrails &amp; State Machine
                  </h2>
                  <p className="mt-1 text-xs text-ink-muted">
                    Click any transition to inspect how ReDeliver enforces deterministic safety rules.
                  </p>
                </div>

                <div className="grid gap-4 md:grid-cols-[1fr_0.9fr]">
                  <div className="space-y-2">
                    {STATE_TRANSITIONS.map((item, idx) => (
                      <button
                        key={item.state}
                        type="button"
                        onClick={() => setActiveStateIdx(idx)}
                        className={`w-full rounded-xl border px-4 py-2.5 text-left transition ${
                          activeStateIdx === idx
                            ? "border-accent/50 bg-card shadow-2xs"
                            : "border-line bg-subtle/60 hover:border-line-strong"
                        }`}
                      >
                        <div className="font-mono-tabular text-xs font-semibold text-ink">{item.state}</div>
                      </button>
                    ))}
                  </div>
                  <Card className="flex flex-col justify-center p-6">
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={activeStateIdx}
                        initial={{ opacity: 0, x: 8 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -8 }}
                        transition={{ duration: 0.18 }}
                      >
                        <div className="font-mono-tabular text-xs font-bold text-accent-strong">
                          Active Transition
                        </div>
                        <h3 className="mt-2 font-mono-tabular text-base font-semibold text-ink">
                          {STATE_TRANSITIONS[activeStateIdx].state}
                        </h3>
                        <p className="mt-3 text-sm leading-6 text-ink-muted">
                          {STATE_TRANSITIONS[activeStateIdx].desc}
                        </p>
                      </motion.div>
                    </AnimatePresence>
                  </Card>
                </div>
              </motion.section>
            )}

            {activeSection === "multilingual" && (
              <motion.section
                key="multilingual"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-5"
              >
                <div>
                  <h2 className="text-2xl font-semibold tracking-[-0.025em] text-ink">
                    Voice &amp; Multilingual Pipeline
                  </h2>
                  <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-muted">
                    Inbound voice notes (WhatsApp OGG or browser WebM) are transcribed via Gemini multimodal STT, matched to their spoken language, processed through the policy engine, localized back into the exact same language (including native Hindi &amp; Tamil scripts), and synthesized via gTTS into MP3 audio.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {[
                    "English (en-IN)",
                    "Hinglish",
                    "हिन्दी (hi-IN)",
                    "தமிழ் (ta-IN)",
                    "తెలుగు (te-IN)",
                    "मराठी (mr-IN)",
                    "മലയാളം (ml-IN)",
                    "ಕನ್ನಡ (kn-IN)",
                    "বাংলা (bn-IN)",
                    "ગુજરાતી (gu-IN)",
                  ].map((lang) => (
                    <span key={lang} className="rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-medium text-ink-secondary">
                      {lang}
                    </span>
                  ))}
                </div>
                <Card className="p-5">
                  <div className="text-xs font-semibold text-ink">Voice Endpoints</div>
                  <div className="mt-2 space-y-1.5 font-mono-tabular text-xs text-ink-muted">
                    <div>POST /api/conversations/&#123;id&#125;/voice — Customer voice input &amp; same-language MP3 reply</div>
                    <div>POST /api/ops/conversations/&#123;id&#125;/voice — Operator voice reply (also dispatches to WhatsApp)</div>
                    <div>POST /api/ops/conversations/&#123;id&#125;/voice-call — Outbound Twilio / AI voice call</div>
                  </div>
                </Card>
              </motion.section>
            )}

            {activeSection === "deployment" && (
              <motion.section
                key="deployment"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-4"
              >
                <div>
                  <h2 className="text-2xl font-semibold tracking-[-0.025em] text-ink">
                    Deployment &amp; Evaluation CLI
                  </h2>
                  <p className="mt-1 text-xs text-ink-muted">
                    Production Docker Compose, admin bootstrap, and 300-sample evaluation commands.
                  </p>
                </div>
                <CopyCodeBlock
                  title="Production Docker Stack & Admin Bootstrap"
                  code={`# 1. Start PostgreSQL, FastAPI, Background Worker, and Next.js
docker compose -f docker-compose.prod.yml up -d --build

# 2. Bootstrap initial Ops Lead account in production
python -m app.cli create-admin --email ops@company.com --name "Ops Lead" --password "StrongPassword123"

# 3. Run the 300-sample evaluation harness
python -m eval.run_eval --offline`}
                />
              </motion.section>
            )}
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
