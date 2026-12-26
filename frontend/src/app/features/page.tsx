import Link from "next/link";
import { Footer } from "@/components/Footer";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock3,
  Globe2,
  Lock,
  MessageSquareText,
  RefreshCw,
  ShieldCheck,
  Truck,
  UserCheck,
} from "lucide-react";
import { Brand } from "@/components/Brand";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { Card } from "@/components/ui";

const CAPABILITIES = [
  {
    icon: RefreshCw,
    title: "Continuous NDR detection",
    text: "Webhooks and scheduled polling feed a deduplicated exception queue, keeping delivery failures visible even after network interruptions.",
  },
  {
    icon: Globe2,
    title: "Multilingual customer outreach",
    text: "English, Hinglish, Hindi, and Tamil conversations match the customer’s language and script where possible.",
  },
  {
    icon: Clock3,
    title: "Valid reattempt scheduling",
    text: "Reattempt offers follow date, slot, and serviceability rules. The TMS is updated only after explicit customer confirmation.",
  },
  {
    icon: Truck,
    title: "Address correction",
    text: "Collect the required address components and validate pincode serviceability before writing a corrected delivery instruction.",
  },
  {
    icon: MessageSquareText,
    title: "COD-to-prepaid conversion",
    text: "Offer an official prepaid path when cash is not ready, without inventing discounts, refunds, or unsupported delivery promises.",
  },
  {
    icon: UserCheck,
    title: "Human takeover",
    text: "Operators can pause automation, handle the conversation directly, and return it to AI with an explicit audited action.",
  },
];

const SAFEGUARDS = [
  ["Privacy boundary", "Customer identifiers are encrypted at rest and masked in the console. Direct identifiers stay out of third-party AI prompts and logs."],
  ["Duplicate-write protection", "Stable idempotency keys protect TMS updates across retries, timeouts, and repeated customer confirmations."],
  ["Opt-out enforcement", "STOP immediately blocks future automated and human outbound messages for the conversation."],
  ["Single-reminder cap", "Customers receive at most one follow-up reminder. Unanswered cases stay visible to the operations team."],
];

export default function FeaturesPage() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-card/95 backdrop-blur-md">
        <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between px-4 sm:px-6">
          <Brand subtitle="NDR rescue operations" />
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link href="/" className="focus-ring hidden items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-ink-muted hover:bg-subtle sm:inline-flex">
              <ArrowLeft className="h-3.5 w-3.5" /> Overview
            </Link>
            <Link href="/ops" className="focus-ring inline-flex min-h-10 items-center gap-2 rounded-md bg-accent px-4 py-2 text-[13px] font-semibold text-accent-ink hover:bg-accent-hover">
              Open rescue desk <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20">
        <div className="max-w-3xl">
          <div className="kicker">Product capabilities</div>
          <h1 className="text-balance mt-4 text-4xl font-semibold leading-[1.06] tracking-[-0.025em] text-ink sm:text-5xl">
            Conversational resolution with operational guardrails.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-ink-muted">
            ReDeliver combines multilingual customer conversations with deterministic policies, idempotent TMS writes, and a console designed for human oversight.
          </p>
        </div>

        <section aria-label="Capabilities" className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CAPABILITIES.map((capability) => {
            const Icon = capability.icon;
            return (
              <Card key={capability.title} className="p-6">
                <div className="flex h-10 w-10 items-center justify-center rounded-md bg-subtle text-accent-strong">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="mt-5 text-base font-semibold text-ink">{capability.title}</h2>
                <p className="mt-2 text-[13px] leading-6 text-ink-muted">{capability.text}</p>
              </Card>
            );
          })}
        </section>

        <section className="mt-16 grid gap-8 rounded-[14px] bg-brand-deep p-7 text-white sm:p-10 lg:grid-cols-[0.75fr_1.25fr]">
          <div>
            <div className="flex h-11 w-11 items-center justify-center rounded-md bg-card/10 text-accent-hover"><ShieldCheck className="h-5 w-5" /></div>
            <h2 className="mt-5 text-3xl font-semibold tracking-[-0.035em]">Safety that remains visible.</h2>
            <p className="mt-4 text-sm leading-7 text-white/60">
              The system does not hide uncertain writes or override customer choices. Operators can see when automation is active, paused, blocked, or waiting on the TMS.
            </p>
            <div className="mt-6 inline-flex items-center gap-2 rounded-md border border-white/10 bg-card/[0.05] px-3 py-2 text-xs text-white/60">
              <Lock className="h-3.5 w-3.5 text-accent-hover" /> Masked identifiers by default
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {SAFEGUARDS.map(([title, text]) => (
              <div key={title} className="rounded-md border border-white/10 bg-card/[0.045] p-5">
                <CheckCircle2 className="h-4 w-4 text-accent-hover" />
                <h3 className="mt-3 text-sm font-semibold">{title}</h3>
                <p className="mt-2 text-xs leading-6 text-white/60">{text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-16 flex flex-col items-start justify-between gap-6 rounded-[10px] border border-line bg-card p-7 sm:p-9 lg:flex-row lg:items-center">
          <div>
            <h2 className="text-2xl font-semibold tracking-[-0.03em] text-ink">See the workflow in action.</h2>
            <p className="mt-2 text-sm leading-6 text-ink-muted">Use the simulator for a guided customer journey, or go directly to the operational queue.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/login" className="focus-ring inline-flex min-h-11 items-center rounded-md border border-line bg-card px-5 py-2.5 text-sm font-semibold text-ink-secondary hover:bg-subtle">Operator sign in</Link>
            <Link href="/ops/simulator" className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink hover:bg-accent-hover">Open simulator <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
