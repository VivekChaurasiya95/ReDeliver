"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Database,
  Globe2,
  Lock,
  MessageSquareText,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { Footer } from "@/components/Footer";
import { PublicNavbar } from "@/components/PublicNavbar";
import { Card } from "@/components/ui";

const PIPELINE_STAGES = [
  {
    id: "ingest",
    step: "01",
    title: "TMS NDR Ingestion",
    icon: RefreshCw,
    summary: "Webhook & rate-limited polling capture failed deliveries the moment an NDR is logged.",
    details: [
      "Deduplicates shipments by AWB and normalizes reason codes (Unreachable, Address Issue, Future Delivery, Refused, COD Not Ready).",
      "Respects 30 RPM per-key TMS rate limits with DB-backed buckets, Retry-After headers, and bounded 5xx backoff.",
      "Flags high-value COD orders (≥ ₹2,500) for SLA priority tracking.",
    ],
  },
  {
    id: "privacy",
    step: "02",
    title: "PII Redaction & Guardrails",
    icon: Lock,
    summary: "Customer identifiers are encrypted at rest and stripped before reaching any AI model.",
    details: [
      "Names, phone numbers, and street addresses are Fernet-encrypted in PostgreSQL and masked in all UI views and logs.",
      "Deterministic policy engine blocks refunds, discounts, free delivery, or guaranteed arrival time promises.",
      "Instant STOP / opt-out detection permanently halts automated and human outbound messages.",
    ],
  },
  {
    id: "agent",
    step: "03",
    title: "Multilingual AI & Voice",
    icon: Bot,
    summary: "Engages shoppers in their own language across text and voice notes.",
    details: [
      "Supports 10+ languages including English, Hinglish, Hindi (देवनागरी), Tamil (தமிழ்), Telugu, Marathi, Malayalam, Kannada, Bengali, and Gujarati.",
      "Enforces brand-level tone, allowed actions, and allowed languages configured by Ops Leads.",
      "Automatically triggers an outbound AI voice call if a customer does not reply after 1 reminder.",
    ],
  },
  {
    id: "channel",
    step: "04",
    title: "WhatsApp & UPI Checkout",
    icon: MessageSquareText,
    summary: "Interactive buttons, voice notes, and instant COD-to-Prepaid conversion.",
    details: [
      "Meta WhatsApp Cloud API integration with X-Hub-Signature-256 verification and interactive confirmation buttons.",
      "Validates corrected pincodes against TMS serviceability before confirming address updates.",
      "Generates UPI / Razorpay checkout links for COD-to-Prepaid conversions with webhook confirmation.",
    ],
  },
  {
    id: "tms",
    step: "05",
    title: "Idempotent TMS & Rescue Desk",
    icon: Database,
    summary: "Every confirmed decision writes back safely with full auditability.",
    details: [
      "Uses stable Idempotency-Key headers so retries never double-reschedule a shipment.",
      "Real-time SSE stream pushes live customer replies and TMS updates to the /ops Rescue Desk.",
      "Operators can take over any conversation by text or voice and return it to AI when resolved.",
    ],
  },
];

export default function AboutPage() {
  const [activeStage, setActiveStage] = useState(0);
  const current = PIPELINE_STAGES[activeStage];
  const CurrentIcon = current.icon;

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <PublicNavbar />

      <main>
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-line bg-card">
          <div className="grid-texture pointer-events-none absolute inset-0 opacity-70" />
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-24">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="max-w-3xl"
            >
              <span className="inline-flex items-center rounded-full border border-line bg-subtle px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-accent-strong">
                About ReDeliver
              </span>
              <h1 className="text-balance mt-4 text-4xl font-semibold leading-[1.08] tracking-[-0.03em] text-ink sm:text-5xl">
                Built to stop avoidable Cash-on-Delivery returns before they happen.
              </h1>
              <p className="mt-5 text-base leading-7 text-ink-muted">
                Across India&apos;s D2C logistics network, roughly 18% of COD orders fail on the first delivery attempt—costing brands ₹150–₹200 per Return-to-Origin (RTO). ReDeliver replaces manual ops phone trees with a multilingual, policy-enforced AI agent connected directly to WhatsApp, voice, and the Transport Management System.
              </p>
            </motion.div>
          </div>
        </section>

        {/* Interactive Pipeline */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-20">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-semibold tracking-[-0.03em] text-ink sm:text-3xl">
              End-to-end rescue architecture
            </h2>
            <p className="mt-2 text-sm text-ink-muted">
              Select any stage below to inspect how ReDeliver handles exceptions from NDR ingestion to verified TMS write-back.
            </p>
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
            <div className="space-y-2.5">
              {PIPELINE_STAGES.map((stage, idx) => {
                const Icon = stage.icon;
                const active = idx === activeStage;
                return (
                  <motion.button
                    key={stage.id}
                    type="button"
                    whileHover={{ x: 3 }}
                    onClick={() => setActiveStage(idx)}
                    className={`relative flex w-full items-center gap-3.5 rounded-xl border p-4 text-left transition ${
                      active
                        ? "border-accent/50 bg-card shadow-sm"
                        : "border-line bg-subtle/60 hover:border-line-strong hover:bg-card"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="about-stage-bar"
                        className="absolute inset-y-3 left-0 w-1 rounded-r bg-accent"
                      />
                    )}
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                        active ? "bg-accent text-accent-ink" : "bg-card text-ink-muted"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tabular text-[10px] font-bold text-accent-strong">
                          {stage.step}
                        </span>
                        <span className="text-sm font-semibold text-ink">{stage.title}</span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-ink-muted">{stage.summary}</p>
                    </div>
                  </motion.button>
                );
              })}
            </div>

            <Card className="flex flex-col justify-between p-6 sm:p-8">
              <AnimatePresence mode="wait">
                <motion.div
                  key={current.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent-soft text-accent-strong">
                      <CurrentIcon className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="font-mono-tabular text-xs font-bold text-accent-strong">
                        Stage {current.step}
                      </div>
                      <h3 className="text-xl font-semibold text-ink">{current.title}</h3>
                    </div>
                  </div>
                  <p className="mt-4 text-sm leading-6 text-ink-secondary">{current.summary}</p>
                  <ul className="mt-6 space-y-3">
                    {current.details.map((detail) => (
                      <li key={detail} className="flex items-start gap-2.5 text-xs leading-6 text-ink-muted">
                        <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-success-text" />
                        <span>{detail}</span>
                      </li>
                    ))}
                  </ul>
                </motion.div>
              </AnimatePresence>

              <div className="mt-8 flex items-center justify-between border-t border-line pt-5 text-xs">
                <Link href="/docs" className="font-semibold text-accent-strong hover:underline">
                  Read technical documentation →
                </Link>
                <Link href="/ops/simulator" className="font-semibold text-ink-secondary hover:text-ink">
                  Try simulator →
                </Link>
              </div>
            </Card>
          </div>
        </section>

        {/* Roles & Operations Model */}
        <section className="border-t border-line bg-card py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <h2 className="text-2xl font-semibold tracking-[-0.03em] text-ink">
              Designed for real delivery teams
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-ink-muted">
              Role-based access separates frontline case handling from brand policy and team administration.
            </p>
            <div className="mt-8 grid gap-5 md:grid-cols-3">
              {[
                {
                  icon: Globe2,
                  title: "D2C Shoppers",
                  text: "Never log in. They reply naturally on WhatsApp (text, interactive buttons, or voice notes) in their own language.",
                },
                {
                  icon: UserCheck,
                  title: "Desk Agents",
                  text: "Monitor live cases, verify pincode serviceability, take over sensitive chats via text or voice, and retry TMS writes.",
                },
                {
                  icon: ShieldCheck,
                  title: "Ops Leads",
                  text: "Configure per-brand tone, allowed actions, and languages, manage operator accounts, and trigger manual TMS syncs.",
                },
              ].map((role, idx) => {
                const Icon = role.icon;
                return (
                  <motion.div
                    key={role.title}
                    initial={{ opacity: 0, y: 12 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.28, delay: idx * 0.08 }}
                  >
                    <Card className="h-full p-6">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-subtle text-accent-strong">
                        <Icon className="h-5 w-5" />
                      </div>
                      <h3 className="mt-4 text-base font-semibold text-ink">{role.title}</h3>
                      <p className="mt-2 text-xs leading-6 text-ink-muted">{role.text}</p>
                    </Card>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
