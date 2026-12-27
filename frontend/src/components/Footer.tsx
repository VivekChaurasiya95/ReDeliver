"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUp, ArrowUpRight } from "lucide-react";
import { Brand } from "@/components/Brand";

export function Footer() {
  return (
    <footer className="border-t border-line bg-card transition-colors duration-300">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-14">
        <div className="grid gap-10 lg:grid-cols-12">
          {/* Brand & Summary */}
          <div className="lg:col-span-5">
            <Brand compact />
            <p className="mt-4 max-w-sm text-xs leading-6 text-ink-muted">
              Automated cash-on-delivery failure rescue for last-mile logistics. Contacts consignees in their preferred language, enforces deterministic delivery policies, and keeps operations teams in full control.
            </p>
            <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-line bg-subtle px-3 py-1 text-[11px] font-medium text-ink-secondary">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              <span>IST Scheduling · Policy Guardrails Active</span>
            </div>
          </div>

          {/* Navigation Columns */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-7">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-ink">
                Platform
              </div>
              <ul className="mt-3.5 space-y-2.5 text-xs text-ink-muted">
                <li>
                  <Link href="/" className="transition hover:text-ink">
                    Overview
                  </Link>
                </li>
                <li>
                  <Link href="/about" className="transition hover:text-ink">
                    About
                  </Link>
                </li>
                <li>
                  <Link href="/docs" className="transition hover:text-ink">
                    Documentation
                  </Link>
                </li>
                <li>
                  <Link href="/features" className="transition hover:text-ink">
                    Capabilities
                  </Link>
                </li>
                <li>
                  <Link
                    href="/ops"
                    className="inline-flex items-center gap-1 font-semibold text-ink-secondary transition hover:text-accent-strong"
                  >
                    <span>Rescue Desk</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </Link>
                </li>
                <li>
                  <Link href="/ops/simulator" className="transition hover:text-ink">
                    Chat Simulator
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-ink">
                Operations
              </div>
              <ul className="mt-3.5 space-y-2.5 text-xs text-ink-muted">
                <li>
                  <Link href="/#workflow" className="transition hover:text-ink">
                    Rescue Workflow
                  </Link>
                </li>
                <li>
                  <Link href="/#governance" className="transition hover:text-ink">
                    Privacy & Control
                  </Link>
                </li>
                <li>
                  <Link href="/login" className="transition hover:text-ink">
                    Operator Sign In
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-ink">
                Guarantees
              </div>
              <ul className="mt-3.5 space-y-2.5 text-xs text-ink-muted">
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                  <span>Zero PII to LLMs</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                  <span>Instant STOP Opt-Out</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                  <span>1-Reminder Cap</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                  <span>Idempotent Writes</span>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-line pt-6 text-[11px] text-ink-muted sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>© 2026 ReDeliver · Dellivery NDR Rescue</span>
            <span className="hidden sm:inline">·</span>
            <span>English · Hinglish · हिन्दी · தமிழ் · తెలుగు · मराठी · മലയാളം · ಕನ್ನಡ · বাংলা · ગુજરાતી</span>
          </div>
          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            aria-label="Return to top"
            className="focus-ring group inline-flex items-center gap-2 rounded-full border border-line bg-subtle px-3.5 py-1.5 text-xs font-semibold text-ink-secondary transition hover:border-accent/50 hover:text-ink"
          >
            <span>Return to top</span>
            <ArrowUp className="h-3.5 w-3.5 text-accent-strong transition-transform duration-200 group-hover:-translate-y-0.5" />
          </motion.button>
        </div>
      </div>
    </footer>
  );
}
