"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, Headset, Lock, Mail, ShieldCheck } from "lucide-react";
import { Brand } from "@/components/Brand";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { Alert, Button, Field, Input } from "@/components/ui";
import { ApiError, authApi } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [selectedRole, setSelectedRole] = useState<"ops_lead" | "desk_agent">("ops_lead");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function selectRole(role: "ops_lead" | "desk_agent") {
    setSelectedRole(role);
    setError(null);
    const defaultEmails = new Set(["", "ops@redeliver.in", "lead@redeliver.in", "agent@redeliver.in", "desk@redeliver.in"]);
    if (defaultEmails.has(email.trim().toLowerCase())) {
      const leadEmail = process.env.NODE_ENV === "production" ? "ops@redeliver.in" : "lead@redeliver.in";
      const agentEmail = process.env.NODE_ENV === "production" ? "agent@redeliver.in" : "desk@redeliver.in";
      setEmail(role === "ops_lead" ? leadEmail : agentEmail);
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await authApi.login(email.trim(), password, selectedRole);
      router.push("/ops");
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to sign in. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  function useDemoAccount(account: "lead" | "agent") {
    setSelectedRole(account === "lead" ? "ops_lead" : "desk_agent");
    setEmail(account === "lead" ? "lead@redeliver.in" : "desk@redeliver.in");
    setPassword("redeliver123");
    setError(null);
  }

  return (
    <div className="grid min-h-screen bg-canvas lg:grid-cols-[minmax(380px,0.85fr)_1.15fr]">
      <section className="relative hidden overflow-hidden bg-brand-deep p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
        <div className="grid-texture pointer-events-none absolute inset-0 opacity-50" />
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-accent/10 blur-3xl" />
        <div className="absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-[#626bb4]/10 blur-3xl" />
        <div className="relative">
          <Brand href="/" inverse subtitle="NDR rescue operations" />
        </div>

        <div className="relative max-w-lg">
          <div className="inline-flex items-center gap-2 rounded border border-white/10 bg-card/[0.06] px-3 py-1 font-mono-tabular text-[11px] font-medium uppercase tracking-[0.04em] text-white/60">
            <ShieldCheck className="h-3.5 w-3.5 text-accent-hover" />
            Controlled automation for delivery operations
          </div>
          <h1 className="text-balance mt-6 text-4xl font-semibold leading-[1.08] tracking-[-0.025em] xl:text-5xl">
            Every exception has a clear next step.
          </h1>
          <p className="mt-5 max-w-md text-sm leading-7 text-white/60">
            Review customer conversations, take control when needed, and verify every TMS update from one calm operations workspace.
          </p>
          <div className="mt-9 space-y-4">
            {[
              "Action-oriented case queue with explicit states",
              "Human takeover that pauses AI replies and reminders",
              "Auditable, idempotent TMS write-backs",
            ].map((item) => (
              <div key={item} className="flex items-center gap-3 text-[13px] text-white/70">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent/15 text-accent-hover">✓</span>
                {item}
              </div>
            ))}
          </div>
        </div>

        <div className="relative text-[11px] text-white/45">
          Customer data is masked by default. Direct identifiers never belong in AI prompts or logs.
        </div>
      </section>

      <section className="flex min-h-screen flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between lg:justify-end">
          <div className="lg:hidden"><Brand compact /></div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link
              href="/"
              className="focus-ring inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-ink-muted hover:bg-hover hover:text-ink"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to overview
            </Link>
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[400px]">
            <div className="mb-8">
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-md bg-subtle text-accent-strong">
                <Lock className="h-5 w-5" />
              </div>
              <h2 className="text-2xl font-semibold tracking-[-0.025em] text-ink">Sign in to your workspace</h2>
              <p className="mt-2 text-[13px] leading-6 text-ink-muted">
                Use your operator account to manage cases and customer conversations.
              </p>
            </div>

            {error && <Alert tone="danger" title="Sign-in failed" className="mb-5">{error}</Alert>}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <div className="mb-1.5 text-xs font-medium text-ink-secondary">Sign in as</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => selectRole("ops_lead")}
                    className={`focus-ring flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left transition ${
                      selectedRole === "ops_lead"
                        ? "border-accent bg-accent/10 text-ink"
                        : "border-line bg-card text-ink-secondary hover:bg-hover"
                    }`}
                  >
                    <ShieldCheck className={`mt-0.5 h-4 w-4 shrink-0 ${selectedRole === "ops_lead" ? "text-accent-strong" : "text-ink-muted"}`} />
                    <span>
                      <span className="block text-xs font-semibold">Ops lead</span>
                      <span className="mt-0.5 block text-[10px] text-ink-muted">Full desk &amp; controls</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => selectRole("desk_agent")}
                    className={`focus-ring flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left transition ${
                      selectedRole === "desk_agent"
                        ? "border-accent bg-accent/10 text-ink"
                        : "border-line bg-card text-ink-secondary hover:bg-hover"
                    }`}
                  >
                    <Headset className={`mt-0.5 h-4 w-4 shrink-0 ${selectedRole === "desk_agent" ? "text-accent-strong" : "text-ink-muted"}`} />
                    <span>
                      <span className="block text-xs font-semibold">Desk agent</span>
                      <span className="mt-0.5 block text-[10px] text-ink-muted">Case handling access</span>
                    </span>
                  </button>
                </div>
              </div>

              <Field label="Operator email" htmlFor="operator-email" required>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-ink-muted" />
                  <Input
                    id="operator-email"
                    type="email"
                    required
                    autoFocus
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder={selectedRole === "ops_lead" ? "ops@redeliver.in" : "agent@redeliver.in"}
                    className="pl-9"
                  />
                </div>
              </Field>

              <Field label="Password" htmlFor="operator-password" required>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-ink-muted" />
                  <Input
                    id="operator-password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Enter your password"
                    className="pl-9 pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="focus-ring absolute right-2 top-2 rounded-lg p-1.5 text-ink-muted hover:bg-subtle hover:text-ink-secondary"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </Field>

              <Button type="submit" variant="primary" size="lg" loading={busy} className="mt-2 w-full">
                {busy ? "Signing in…" : "Sign in to rescue desk"}
                {!busy && <ArrowRight className="h-4 w-4" />}
              </Button>
            </form>

            {process.env.NODE_ENV !== "production" && (
              <div className="mt-7 rounded-[10px] border border-line bg-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-ink-secondary">Development accounts</div>
                    <p className="mt-0.5 text-[11px] text-ink-muted">Select a role to fill its pilot credentials.</p>
                  </div>
                  <span className="rounded-md bg-subtle px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-ink-muted">Dev only</span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => useDemoAccount("lead")}
                    className="focus-ring rounded-lg border border-line bg-card px-3 py-2.5 text-left hover:border-line"
                  >
                    <span className="block text-xs font-semibold text-ink-secondary">Ops lead</span>
                    <span className="mt-0.5 block text-[10px] text-ink-muted">Queue and feed controls</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => useDemoAccount("agent")}
                    className="focus-ring rounded-lg border border-line bg-card px-3 py-2.5 text-left hover:border-line"
                  >
                    <span className="block text-xs font-semibold text-ink-secondary">Desk agent</span>
                    <span className="mt-0.5 block text-[10px] text-ink-muted">Case handling access</span>
                  </button>
                </div>
              </div>
            )}

            <p className="mt-6 text-center text-[11px] leading-5 text-ink-muted">
              Access is restricted to authorized delivery operations personnel. Sessions expire after 12 hours.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
