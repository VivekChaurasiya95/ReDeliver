"use client";

import Link from "next/link";
import { KeyRound, LogIn, LogOut, Plus, RefreshCw } from "lucide-react";
import { motion } from "framer-motion";
import type { OperatorSession } from "@/lib/api";
import type { PollerStatus } from "@/types/ops";

interface TopBarProps {
  poller: PollerStatus | null;
  operator: OperatorSession | null;
  opsKey: string;
  onOpsKeyChange: (val: string) => void;
  onTriggerPoller: () => void;
  onOpenSimulate: () => void;
  onLogout: () => void;
  busy: boolean;
}

export function TopBar({
  poller,
  operator,
  opsKey,
  onOpsKeyChange,
  onTriggerPoller,
  onOpenSimulate,
  onLogout,
  busy,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/70 bg-brand-deep text-white shadow-sm">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-3 transition hover:opacity-90">
            <img
              src="/logo.svg"
              alt="ReDeliver"
              className="h-9 w-9 rounded-full ring-2 ring-white/15"
            />
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight">ReDeliver</span>
                <span className="rounded-full border border-white/15 bg-card/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-ink-secondary">
                  Sandbox
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                </span>
                <span>
                  Poller:{" "}
                  {poller?.last_success_at
                    ? new Date(poller.last_success_at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : "Standby"}
                </span>
              </div>
            </div>
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex items-center">
            <KeyRound className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="password"
              value={opsKey}
              onChange={(e) => onOpsKeyChange(e.target.value)}
              placeholder="Ops Key (optional)"
              aria-label="Ops API Key"
              className="w-36 rounded-lg border border-white/15 bg-card/10 py-1.5 pl-8 pr-2.5 text-xs text-white placeholder-slate-400 transition focus:border-accent focus:bg-card/15 focus:outline-none sm:w-44"
            />
          </div>

          <motion.button
            whileTap={{ scale: 0.97 }}
            onClick={onTriggerPoller}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-card/10 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-card/20 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
            <span>Poll NDRs</span>
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={onOpenSimulate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-accent-strong cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Simulate Chat</span>
          </motion.button>

          {operator ? (
            <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-card/10 px-2.5 py-1 text-[11px]">
              <span className="font-medium text-white">{operator.name}</span>
              <span className="rounded bg-card/15 px-1.5 py-0.5 text-[10px] uppercase text-ink-secondary">
                {operator.role}
              </span>
              <button
                onClick={onLogout}
                title="Sign Out"
                className="ml-1 text-ink-muted transition hover:text-white cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-card/10 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-card/20"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Sign In</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
