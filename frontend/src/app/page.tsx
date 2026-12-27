"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { animate, motion, useInView } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  Globe2,
  Lock,
  MessageSquareText,
  PackageCheck,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Truck,
  UserCheck,
} from "lucide-react";
import { Brand } from "@/components/Brand";
import { Footer } from "@/components/Footer";
import { HeroRescuePreview } from "@/components/HeroRescuePreview";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { Badge, Button, Card, Skeleton } from "@/components/ui";
import { publicApi, type PublicSummary } from "@/lib/api";
import { formatMinutes } from "@/lib/format";

const WORKFLOW = [
  {
    step: "01",
    icon: RefreshCw,
    title: "Detect every failed delivery",
    text: "Ingest open NDRs through polling and webhooks, with a deduplicated operational queue for your team.",
  },
  {
    step: "02",
    icon: MessageSquareText,
    title: "Resolve in the customer’s language",
    text: "ReDeliver handles scheduling, address, refusal, and COD issues in English, Hinglish, Hindi, or Tamil.",
  },
  {
    step: "03",
    icon: ShieldCheck,
    title: "Confirm, write, and verify",
    text: "Customer confirmation and policy checks precede idempotent TMS writes. Operators can inspect every outcome.",
  },
];

const CAPABILITIES = [
  {
    icon: Globe2,
    title: "Multilingual customer conversations",
    text: "Language and script matching across English, Hinglish, Hindi, and Tamil, with respectful opt-out handling.",
  },
  {
    icon: Clock3,
    title: "Policy-aware reattempts",
    text: "Offer valid delivery dates and slots, excluding unavailable days and confirming before any dispatch update.",
  },
  {
    icon: Truck,
    title: "Address and payment resolution",
    text: "Collect serviceable address corrections or move a COD order to prepaid without unsupported promises.",
  },
  {
    icon: UserCheck,
    title: "Human control when it matters",
    text: "Take over a conversation with one action. AI replies and reminders pause until you explicitly return it.",
  },
  {
    icon: ShieldCheck,
    title: "Idempotent TMS write-backs",
    text: "Every write carries a stable idempotency key. Pending, failed, and unknown states remain visible and honest.",
  },
  {
    icon: Lock,
    title: "Privacy by default",
    text: "Customer identifiers stay masked in the console and out of third-party AI prompts and application logs.",
  },
];

function AnimatedMetric({ value, duration = 1.1 }: { value: string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const match = value.match(/^(\d+(?:\.\d+)?)(.*)$/);
  const target = match ? Number(match[1]) : null;
  const decimals = match && match[1].includes(".") ? match[1].split(".")[1].length : 0;
  const suffix = match ? match[2] : "";
  const [display, setDisplay] = useState(() =>
    target !== null ? `${(0).toFixed(decimals)}${suffix}` : value
  );

  useEffect(() => {
    if (!inView || target === null) return;
    const controls = animate(0, target, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => {
        setDisplay(`${latest.toFixed(decimals)}${suffix}`);
      },
    });
    return () => controls.stop();
  }, [inView, target, decimals, suffix, duration]);

  return <span ref={ref}>{target === null ? value : display}</span>;
}

export default function LandingPage() {
  const [summary, setSummary] = useState<PublicSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);

  useEffect(() => {
    publicApi.summary()
      .then((data) => setSummary(data))
      .catch(() => setSummary(null))
      .finally(() => setSummaryLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-card/95 backdrop-blur-md">
        <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between gap-5 px-4 sm:px-6">
          <Brand subtitle="NDR rescue operations" />
          <nav aria-label="Main navigation" className="hidden items-center gap-7 text-[13px] font-medium text-ink-muted md:flex">
            <a href="#workflow" className="focus-ring rounded-md hover:text-ink">How it works</a>
            <a href="#capabilities" className="focus-ring rounded-md hover:text-ink">Capabilities</a>
            <a href="#governance" className="focus-ring rounded-md hover:text-ink">Governance</a>
            <Link href="/features" className="focus-ring rounded-md hover:text-ink">Product details</Link>
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link
              href="/login"
              className="focus-ring hidden rounded-lg px-3 py-2 text-[13px] font-semibold text-ink-secondary hover:bg-subtle sm:inline-flex"
            >
              Sign in
            </Link>
            <Link
              href="/ops"
              className="focus-ring inline-flex min-h-10 items-center gap-2 rounded-md bg-accent px-4 py-2 text-[13px] font-semibold text-accent-ink hover:bg-accent-hover"
            >
              Open rescue desk
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="relative flex overflow-hidden border-b border-line bg-card lg:min-h-[calc(100vh-68px)] lg:items-center">
          <div className="grid-texture pointer-events-none absolute inset-0 opacity-80" style={{ maskImage: "radial-gradient(80% 70% at 70% 40%, black, transparent 85%)" }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/40 to-transparent" />
          <div className="mx-auto grid w-full max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[0.95fr_1.05fr] lg:py-20">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: "easeOut" }}
            >
              <h1 className="text-balance max-w-xl text-4xl font-semibold leading-[1.04] tracking-[-0.025em] text-ink sm:text-5xl lg:text-[62px]">
                Failed deliveries don’t have to become returns.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-7 text-ink-muted">
                ReDeliver contacts customers in their language via WhatsApp and voice, resolves delivery issues under strict policy guardrails, and writes verified outcomes back to your TMS.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }}>
                  <Link
                    href="/ops"
                    className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink shadow-sm transition hover:bg-accent-hover"
                  >
                    Launch operations workspace
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </motion.div>
                <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }}>
                  <Link
                    href="/ops/simulator"
                    className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-[10px] border border-line bg-card px-5 py-2.5 text-sm font-semibold text-ink-secondary transition hover:border-line-strong"
                  >
                    Test a customer journey
                  </Link>
                </motion.div>
              </div>
            </motion.div>

            <HeroRescuePreview />
          </div>
        </section>

        <section aria-label="Live operations summary" className="border-b border-line bg-subtle py-10">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-ink-secondary">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                <span>Live Operations Telemetry</span>
              </div>
              <span className="text-[11px] text-ink-muted">Synced from workspace database</span>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              {summaryLoading ? (
                Array.from({ length: 4 }).map((_, index) => (
                  <div key={index} className="rounded-2xl border border-line bg-card p-5">
                    <Skeleton className="h-5 w-24" />
                    <Skeleton className="mt-4 h-8 w-20" />
                    <Skeleton className="mt-3 h-1.5 w-full" />
                  </div>
                ))
              ) : summary ? (
                [
                  {
                    value: String(summary.total_shipments),
                    label: "Shipments tracked",
                    tag: "Queue",
                    icon: Truck,
                    barPct: 100,
                    barColor: "bg-ink-secondary",
                  },
                  {
                    value: String(summary.contacted),
                    label: "Customers contacted",
                    tag: summary.total_shipments
                      ? `${Math.round((summary.contacted / summary.total_shipments) * 100)}% reach`
                      : "Active",
                    icon: MessageSquareText,
                    barPct: summary.total_shipments
                      ? Math.min(100, Math.round((summary.contacted / summary.total_shipments) * 100))
                      : 0,
                    barColor: "bg-info-text",
                  },
                  {
                    value: `${summary.rescue_rate_pct}%`,
                    label: "Rescue rate",
                    tag: `${summary.rescued} rescued`,
                    icon: TrendingUp,
                    barPct: Math.min(100, Math.max(8, summary.rescue_rate_pct)),
                    barColor: "bg-accent",
                  },
                  {
                    value:
                      summary.median_time_to_resolve_minutes != null
                        ? formatMinutes(summary.median_time_to_resolve_minutes)
                        : "—",
                    label: "Median resolution",
                    tag: "Speed",
                    icon: Clock3,
                    barPct: 85,
                    barColor: "bg-success-solid",
                  },
                ].map((metric, idx) => {
                  const Icon = metric.icon;
                  return (
                    <motion.div
                      key={metric.label}
                      initial={{ opacity: 0, y: 14 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, margin: "-40px" }}
                      transition={{ duration: 0.32, delay: idx * 0.07 }}
                      whileHover={{ y: -3 }}
                      className="group relative overflow-hidden rounded-2xl border border-line bg-card p-5 shadow-xs transition-colors hover:border-line-strong"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-subtle text-ink-secondary transition-colors group-hover:border-accent/40 group-hover:text-accent-strong">
                          <Icon className="h-4 w-4" />
                        </div>
                        <span className="rounded-full border border-line bg-subtle px-2.5 py-0.5 text-[10px] font-semibold text-ink-muted">
                          {metric.tag}
                        </span>
                      </div>

                      <div className="mt-4 flex items-baseline justify-between gap-2">
                        <div className="text-3xl font-bold tracking-[-0.03em] text-ink tabular-nums">
                          <AnimatedMetric value={metric.value} />
                        </div>
                      </div>
                      <div className="mt-1 text-xs font-medium text-ink-muted">{metric.label}</div>

                      <div className="mt-4 h-1 w-full overflow-hidden rounded-full bg-subtle">
                        <motion.div
                          initial={{ scaleX: 0 }}
                          whileInView={{ scaleX: 1 }}
                          viewport={{ once: true }}
                          transition={{ duration: 0.7, delay: 0.15 + idx * 0.08, ease: "easeOut" }}
                          style={{ width: `${metric.barPct}%`, transformOrigin: "left" }}
                          className={`h-full rounded-full ${metric.barColor}`}
                        />
                      </div>
                    </motion.div>
                  );
                })
              ) : (
                <div className="col-span-full rounded-2xl border border-line bg-card p-5 text-xs text-ink-muted">
                  Operations metrics are available after the API connection is configured.
                </div>
              )}
            </div>
          </div>
        </section>

        <section id="workflow" className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.35 }}
            className="max-w-2xl"
          >
            <span className="inline-flex items-center rounded-full border border-line bg-card px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-accent-strong">
              How it works
            </span>
            <h2 className="text-balance mt-3 text-3xl font-semibold tracking-[-0.035em] text-ink sm:text-4xl">
              One controlled path from delivery exception to verified outcome.
            </h2>
            <p className="mt-4 text-sm leading-7 text-ink-muted">
              Automation handles repetitive coordination. Your team keeps the context, controls, and evidence needed to intervene.
            </p>
          </motion.div>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {WORKFLOW.map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.step}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-50px" }}
                  transition={{ duration: 0.32, delay: idx * 0.08 }}
                  whileHover={{ y: -3 }}
                >
                  <Card className="group h-full p-6 transition-all duration-200 hover:border-accent/40 hover:shadow-md">
                    <div className="flex items-center justify-between">
                      <span className="font-mono-tabular rounded-md bg-accent-soft px-2.5 py-1 text-xs font-bold text-accent-strong transition-transform duration-200 group-hover:scale-105">
                        Step {item.step}
                      </span>
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-subtle text-ink-secondary transition-colors duration-200 group-hover:border-accent/40 group-hover:text-accent-strong">
                        <Icon className="h-4 w-4 transition-transform duration-200 group-hover:scale-110" />
                      </div>
                    </div>
                    <h3 className="mt-6 text-base font-semibold text-ink">{item.title}</h3>
                    <p className="mt-2 text-[13px] leading-6 text-ink-muted">{item.text}</p>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        </section>

        <section id="capabilities" className="border-y border-line bg-card">
          <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.35 }}
              className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
            >
              <div className="max-w-2xl">
                <span className="inline-flex items-center rounded-full border border-line bg-subtle px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-accent-strong">
                  Capabilities
                </span>
                <h2 className="mt-3 text-3xl font-semibold tracking-[-0.035em] text-ink">
                  Built for real delivery operations.
                </h2>
              </div>
              <Link
                href="/features"
                className="focus-ring inline-flex items-center gap-1.5 rounded-md text-sm font-semibold text-ink-secondary transition hover:text-accent-strong"
              >
                Explore product details <ArrowRight className="h-4 w-4" />
              </Link>
            </motion.div>

            {/* Asymmetric Bento Grid */}
            <div className="mt-10 grid grid-cols-1 gap-4 lg:grid-cols-12">
              {CAPABILITIES.map((item, idx) => {
                const Icon = item.icon;
                const spans = [
                  "lg:col-span-7",
                  "lg:col-span-5",
                  "lg:col-span-5",
                  "lg:col-span-7",
                  "lg:col-span-6",
                  "lg:col-span-6",
                ][idx] || "lg:col-span-6";

                const chips =
                  idx === 0
                    ? ["English", "Hinglish", "हिन्दी", "தமிழ்"]
                    : idx === 1
                    ? ["Morning", "Afternoon", "Evening", "IST · No Sunday"]
                    : idx === 3
                    ? ["1-Click Pause", "Audited Release"]
                    : idx === 4
                    ? ["Idempotency-Key", "30 RPM Guard"]
                    : null;

                return (
                  <motion.div
                    key={item.title}
                    initial={{ opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: "-40px" }}
                    transition={{ duration: 0.3, delay: idx * 0.05 }}
                    whileHover={{ y: -3 }}
                    className={`${spans} group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-line bg-subtle/70 p-6 transition-colors hover:border-line-strong hover:bg-subtle`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-card text-accent-strong shadow-2xs transition-colors group-hover:border-accent/40">
                          <Icon className="h-4 w-4" />
                        </div>
                        <span className="font-mono-tabular text-[11px] font-semibold text-ink-muted">
                          0{idx + 1}
                        </span>
                      </div>
                      <h3 className="mt-5 text-base font-semibold text-ink">{item.title}</h3>
                      <p className="mt-2 max-w-xl text-xs leading-6 text-ink-muted">{item.text}</p>
                    </div>

                    {chips && (
                      <div className="mt-5 flex flex-wrap gap-1.5">
                        {chips.map((chip) => (
                          <span
                            key={chip}
                            className="rounded-md border border-line bg-card px-2.5 py-1 text-[10px] font-medium text-ink-secondary"
                          >
                            {chip}
                          </span>
                        ))}
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>

        <section id="governance" className="bg-brand-deep text-white">
          <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[0.85fr_1.15fr] lg:py-20">
            <motion.div
              initial={{ opacity: 0, x: -14 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.35 }}
              className="flex flex-col justify-between"
            >
              <div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-accent-hover">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <h2 className="mt-5 text-3xl font-semibold tracking-[-0.035em]">
                  Automation your operations team can trust.
                </h2>
                <p className="mt-4 text-sm leading-7 text-white/65">
                  ReDeliver keeps customers in control and operators in the loop. Safety states are explicit, deterministic, and auditable.
                </p>
              </div>

              <div className="mt-8 grid grid-cols-2 gap-3">
                <motion.div
                  whileHover={{ y: -2 }}
                  transition={{ duration: 0.2 }}
                  className="rounded-xl border border-white/10 bg-white/[0.04] p-4 transition-colors hover:border-white/25"
                >
                  <div className="text-xl font-bold text-white tabular-nums">
                    <AnimatedMetric value="100%" duration={0.9} />
                  </div>
                  <div className="mt-0.5 text-[11px] text-white/60">STOP opt-out enforcement</div>
                </motion.div>
                <motion.div
                  whileHover={{ y: -2 }}
                  transition={{ duration: 0.2 }}
                  className="rounded-xl border border-white/10 bg-white/[0.04] p-4 transition-colors hover:border-accent/40"
                >
                  <div className="text-xl font-bold text-accent-hover tabular-nums">0</div>
                  <div className="mt-0.5 text-[11px] text-white/60">Raw PII in AI prompts</div>
                </motion.div>
              </div>
            </motion.div>

            <div className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
              {[
                [
                  "01",
                  "Immediate opt-out",
                  "Enforced",
                  "STOP blocks future automated and human outbound messages and remains visible in the case history.",
                ],
                [
                  "02",
                  "One-reminder discipline",
                  "Capped at 1",
                  "A single reminder cap prevents repetitive outreach. Unanswered cases remain available for review.",
                ],
                [
                  "03",
                  "Human takeover",
                  "Audited",
                  "Taking control pauses automation. Returning to AI requires a deliberate, audited action.",
                ],
                [
                  "04",
                  "Masked customer data",
                  "Encrypted",
                  "Phone numbers, addresses, and landmarks stay out of the interface, external prompts, and logs.",
                ],
              ].map(([num, title, tag, text], idx) => (
                <motion.div
                  key={title}
                  initial={{ opacity: 0, x: 12 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, margin: "-40px" }}
                  transition={{ duration: 0.28, delay: idx * 0.06 }}
                  className="group flex items-start gap-4 p-5 transition-colors hover:bg-white/[0.04]"
                >
                  <span className="font-mono-tabular mt-0.5 text-xs font-bold text-accent-hover">
                    {num}
                  </span>
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-white">{title}</h3>
                      <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold text-white/80">
                        {tag}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-6 text-white/65">{text}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.35 }}
            className="relative overflow-hidden flex flex-col items-start justify-between gap-6 rounded-2xl border border-line bg-card p-7 shadow-xs sm:p-10 lg:flex-row lg:items-center"
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/40 to-transparent" />
            <div>
              <div className="inline-flex items-center gap-2.5 border-l-2 border-accent pl-3 text-xs font-semibold tracking-wide text-ink-secondary">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                <span>WhatsApp &amp; Voice AI · Built for D2C Logistics</span>
              </div>
              <h2 className="mt-3 text-2xl font-semibold tracking-[-0.03em] text-ink sm:text-3xl">
                See what needs attention, then act with confidence.
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-muted">
                Open the rescue desk to review live cases, or use the simulator to experience the multilingual customer journey first.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2.5">
              <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }}>
                <Link href="/ops/simulator" className="focus-ring inline-flex min-h-11 items-center rounded-xl border border-line bg-subtle px-5 py-2.5 text-sm font-semibold text-ink-secondary transition hover:border-line-strong hover:bg-hover">
                  Open simulator
                </Link>
              </motion.div>
              <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }}>
                <Link href="/ops" className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink shadow-sm transition hover:bg-accent-hover">
                  Open rescue desk <ArrowRight className="h-4 w-4" />
                </Link>
              </motion.div>
            </div>
          </motion.div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
