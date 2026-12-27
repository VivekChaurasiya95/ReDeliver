"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BarChart3,
  Building2,
  ChevronRight,
  FlaskConical,
  HelpCircle,
  Inbox,
  KeyRound,
  LogIn,
  LogOut,
  Menu,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { Brand } from "@/components/Brand";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { Button, Dialog, Field, IconButton, Input } from "@/components/ui";
import { initials } from "@/lib/format";
import { opsApi } from "@/lib/api";
import { VOICE_LANGUAGES } from "@/lib/workflow";
import type { BrandItem } from "@/types/ops";
import { useOpsSession } from "./OpsSessionContext";

const NAV_ITEMS = [
  {
    href: "/ops",
    label: "Rescue desk",
    description: "Cases and conversations",
    icon: Inbox,
  },
  {
    href: "/ops/performance",
    label: "Performance",
    description: "Outcomes and efficiency",
    icon: BarChart3,
  },
  {
    href: "/ops/simulator",
    label: "Simulator",
    description: "Test a customer journey",
    icon: FlaskConical,
  },
];

function pageTitle(pathname: string) {
  if (pathname.startsWith("/ops/performance")) return "Performance";
  if (pathname.startsWith("/ops/simulator")) return "Conversation simulator";
  return "Rescue desk";
}

export function OpsShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { operator, authResolved, opsKey, setOpsKey, signOut } = useOpsSession();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [connectionOpen, setConnectionOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [draftKey, setDraftKey] = useState(opsKey);
  const [waStatus, setWaStatus] = useState<{
    configured: boolean;
    access_token_configured?: boolean;
    phone_number_id_configured?: boolean;
    app_secret_configured?: boolean;
    webhook_verify_configured?: boolean;
    api_version?: string;
    phone_number_id_masked: string | null;
  } | null>(null);
  const [waTestPhone, setWaTestPhone] = useState("");
  const [waTestBusy, setWaTestBusy] = useState(false);
  const [waTestFeedback, setWaTestFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [teamOpen, setTeamOpen] = useState(false);
  const [operators, setOperators] = useState<
    { id: string; email: string; name: string; role: string; is_active: boolean }[]
  >([]);
  const [newOpEmail, setNewOpEmail] = useState("");
  const [newOpName, setNewOpName] = useState("");
  const [newOpRole, setNewOpRole] = useState<"desk_agent" | "ops_lead">("desk_agent");
  const [newOpPassword, setNewOpPassword] = useState("");
  const [teamError, setTeamError] = useState<string | null>(null);
  const [teamBusy, setTeamBusy] = useState(false);
  const [brandsOpen, setBrandsOpen] = useState(false);
  const [brandsList, setBrandsList] = useState<BrandItem[]>([]);
  const [brandName, setBrandName] = useState("");
  const [brandTone, setBrandTone] = useState("concise_respectful");
  const [brandGreeting, setBrandGreeting] = useState("");
  const [brandLangs, setBrandLangs] = useState<string[]>(["en", "hinglish", "hi", "ta"]);
  const [brandActions, setBrandActions] = useState<string[]>(["reattempt", "address_update", "prepaid", "rto"]);
  const [brandTmsKey, setBrandTmsKey] = useState("");
  const [brandWebhookSecret, setBrandWebhookSecret] = useState("");
  const [brandStatus, setBrandStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [brandBusy, setBrandBusy] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);
  useEffect(() => setMobileOpen(false), [pathname]);
  useEffect(() => {
    opsApi
      .getWhatsAppStatus(opsKey)
      .then((res) => setWaStatus(res))
      .catch(() => setWaStatus({ configured: false, phone_number_id_masked: null }));
  }, [opsKey, connectionOpen]);

  useEffect(() => {
    if (!teamOpen) return;
    setTeamError(null);
    opsApi
      .listOperators(opsKey)
      .then((res) => setOperators(res.items || []))
      .catch((err) => setTeamError(err instanceof Error ? err.message : "Could not load operators."));
  }, [teamOpen, opsKey]);

  useEffect(() => {
    if (!brandsOpen) return;
    setBrandStatus(null);
    opsApi
      .listBrands(opsKey)
      .then((res) => setBrandsList(res.items || []))
      .catch(() => setBrandsList([]));
  }, [brandsOpen, opsKey]);

  const sidebar = (
    <div className="flex h-full flex-col border-r border-line bg-sidebar text-ink">
      <div className="flex h-16 items-center justify-between border-b border-line px-5">
        <Brand href="/ops" />
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
          className="focus-ring rounded-md p-2 text-ink-muted hover:bg-hover lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-5">
        <div className="mb-2 px-3 font-mono-tabular text-[10px] font-medium uppercase tracking-[0.14em] text-ink-muted">
          Workspace
        </div>
        <nav aria-label="Operations navigation" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const active = item.href === "/ops" ? pathname === "/ops" : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`focus-ring group flex items-center gap-3 rounded-md px-3 py-2.5 transition-colors ${
                  active ? "bg-accent-soft text-accent-strong" : "text-ink-muted hover:bg-hover hover:text-ink"
                }`}
              >
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-md ${
                    active ? "bg-accent text-accent-ink" : "bg-hover text-ink-muted group-hover:text-ink"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-semibold">{item.label}</span>
                  <span className={`block truncate text-[11px] ${active ? "text-accent-strong" : "text-ink-muted"}`}>
                    {item.description}
                  </span>
                </span>
                {active && <ChevronRight className="h-3.5 w-3.5 text-ink-muted" />}
              </Link>
            );
          })}
        </nav>

        <div className="mx-2 mt-7 rounded-lg border border-line bg-card p-3.5">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
              Channel status
            </span>
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
          </div>
          <div className="space-y-2 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">WhatsApp</span>
              <span className={`font-mono-tabular font-semibold ${waStatus?.configured ? "text-success-text" : "text-ink-secondary"}`}>
                {waStatus?.configured ? (waStatus.phone_number_id_masked || "Live") : "Sandbox"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">Live stream</span>
              <span className="font-mono-tabular font-semibold text-success-text">SSE Active</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">Guardrails</span>
              <span className="inline-flex items-center gap-1 font-semibold text-ink-secondary">
                <ShieldCheck className="h-3 w-3 text-accent-strong" />
                Enforced
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="focus-ring mt-3 w-full rounded-md border border-line bg-subtle py-1.5 text-[11px] font-semibold text-ink-secondary transition hover:border-line-strong hover:text-ink"
          >
            Desk guide →
          </button>
        </div>
      </div>

      <div className="border-t border-line p-3">
        <button
          type="button"
          onClick={() => {
            setDraftKey(opsKey);
            setConnectionOpen(true);
          }}
          className="focus-ring mb-2 flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-ink-muted transition-colors hover:bg-hover hover:text-ink"
        >
          <KeyRound className="h-4 w-4" />
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-semibold">API connection</span>
            <span className="block truncate text-[10px] text-ink-secondary">
              {opsKey ? "Operations key configured" : "Session or development access"}
            </span>
          </span>
        </button>

        {authResolved && operator ? (
          <div className="flex items-center gap-3 rounded-md border border-line bg-card px-3 py-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-subtle text-[11px] font-bold text-ink-secondary">
              {initials(operator.name)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-ink">{operator.name}</div>
              <div className="truncate text-[10px] capitalize text-ink-secondary">
                {operator.role.replace("_", " ")}
              </div>
            </div>
            <button
              type="button"
              aria-label="Sign out"
              title="Sign out"
              onClick={signOut}
              className="focus-ring rounded-md p-2 text-ink-muted hover:bg-hover hover:text-ink"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <Link
            href="/login"
            className="focus-ring flex items-center justify-center gap-2 rounded-md border border-line px-3 py-2.5 text-xs font-semibold text-ink-secondary hover:bg-hover hover:text-ink"
          >
            <LogIn className="h-4 w-4" />
            Operator sign in
          </Link>
        )}
      </div>
    </div>
  );

  if (!mounted) {
    return <div className="min-h-screen bg-canvas" />;
  }

  return (
    <div className="min-h-screen bg-canvas">
      <a
        href="#main-content"
        className="focus-ring fixed left-3 top-3 z-[150] -translate-y-20 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-ink shadow-lg transition-transform focus:translate-y-0"
      >
        Skip to content
      </a>

      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[248px] lg:block">{sidebar}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            className="absolute inset-0 bg-[var(--overlay)]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative h-full w-[272px] shadow-2xl">{sidebar}</aside>
        </div>
      )}

      <div className="flex min-h-screen flex-col lg:pl-[248px]">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-line bg-card/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <IconButton label="Open navigation" onClick={() => setMobileOpen(true)} className="lg:hidden">
              <Menu className="h-5 w-5" />
            </IconButton>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-[15px] font-semibold tracking-[-0.01em] text-ink">
                  {pageTitle(pathname)}
                </h1>
                <span className="hidden rounded border border-line bg-subtle px-2 py-0.5 font-mono-tabular text-[10px] uppercase tracking-wide text-ink-muted sm:inline-flex">
                  Operations
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setDraftKey(opsKey);
                    setConnectionOpen(true);
                  }}
                  className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold transition sm:inline-flex ${
                    waStatus?.configured
                      ? "border-success-border bg-success-bg text-success-text"
                      : "border-warning-border bg-warning-bg text-warning-text"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      waStatus?.configured ? "bg-emerald-500" : "bg-amber-500"
                    }`}
                  />
                  {waStatus?.configured ? "WhatsApp Live" : "WhatsApp Setup"}
                </button>
              </div>
              <p className="hidden truncate text-[11px] text-ink-muted sm:block">
                Customer resolution and TMS control
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            {(!operator || operator.role === "ops_lead") && (
              <>
                <Button variant="ghost" size="sm" icon={<Building2 className="h-4 w-4" />} onClick={() => setBrandsOpen(true)}>
                  <span className="hidden sm:inline">Brands</span>
                </Button>
                <Button variant="ghost" size="sm" icon={<Users className="h-4 w-4" />} onClick={() => setTeamOpen(true)}>
                  <span className="hidden sm:inline">Team</span>
                </Button>
              </>
            )}
            <Button variant="ghost" size="sm" icon={<HelpCircle className="h-4 w-4" />} onClick={() => setGuideOpen(true)}>
              <span className="hidden sm:inline">Guide</span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={<KeyRound className="h-4 w-4" />}
              onClick={() => {
                setDraftKey(opsKey);
                setConnectionOpen(true);
              }}
            >
              <span className="hidden sm:inline">Connection</span>
            </Button>
          </div>
        </header>

        <main id="main-content" className="min-w-0 flex-1">
          {children}
        </main>
      </div>

      <Dialog
        open={connectionOpen}
        onClose={() => setConnectionOpen(false)}
        title="API connection"
        description="Configure access for this browser session. The operations key is held in memory and is never saved to local storage."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConnectionOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setOpsKey(draftKey.trim());
                setConnectionOpen(false);
              }}
            >
              Apply connection
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          <AlertOrSession signedIn={Boolean(operator)} />
          <Field label="Operations API key" htmlFor="ops-api-key" hint="Optional in development">
            <Input
              id="ops-api-key"
              type="password"
              value={draftKey}
              onChange={(event) => setDraftKey(event.target.value)}
              placeholder="Enter X-Ops-Key"
              autoComplete="off"
            />
          </Field>
          <p className="text-xs leading-5 text-ink-muted">
            A signed-in operator session takes precedence. If operations access requires an API key, enter it here.
            Clearing the field restores session or development access.
          </p>

          <div className="border-t border-line pt-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-ink">WhatsApp Cloud API</div>
                <div className="text-[11px] text-ink-muted">
                  Webhook: <code className="font-mono-tabular">/api/webhooks/whatsapp</code>
                </div>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                  waStatus?.configured ? "bg-success-bg text-success-text" : "bg-warning-bg text-warning-text"
                }`}
              >
                {waStatus?.configured
                  ? `Connected${waStatus.phone_number_id_masked ? ` · ${waStatus.phone_number_id_masked}` : ""}`
                  : "Incomplete"}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
              {[
                ["Access Token", waStatus?.access_token_configured],
                ["Phone Number ID", waStatus?.phone_number_id_configured],
                ["App Secret", waStatus?.app_secret_configured],
                ["Verify Token", waStatus?.webhook_verify_configured],
              ].map(([label, ok]) => (
                <div
                  key={String(label)}
                  className="flex items-center justify-between rounded-md border border-line bg-subtle px-2.5 py-1.5"
                >
                  <span className="text-ink-secondary">{label}</span>
                  <span className={ok ? "font-semibold text-success-text" : "font-semibold text-warning-text"}>
                    {ok ? "Set" : "Missing"}
                  </span>
                </div>
              ))}
            </div>

            {waStatus?.configured ? (
              <div className="mt-3 space-y-2 rounded-lg border border-line bg-subtle p-3">
                <div className="text-[11px] font-semibold text-ink">Send test WhatsApp message</div>
                <div className="flex gap-2">
                  <Input
                    value={waTestPhone}
                    onChange={(e) => setWaTestPhone(e.target.value)}
                    placeholder="+919876543210"
                    className="h-9 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    loading={waTestBusy}
                    disabled={!waTestPhone.trim() || waTestBusy}
                    onClick={async () => {
                      setWaTestBusy(true);
                      setWaTestFeedback(null);
                      try {
                        await opsApi.testWhatsApp(waTestPhone.trim(), undefined, opsKey);
                        setWaTestFeedback({ ok: true, text: "Test WhatsApp message sent!" });
                      } catch (err) {
                        setWaTestFeedback({
                          ok: false,
                          text: err instanceof Error ? err.message : "Failed to send test message.",
                        });
                      } finally {
                        setWaTestBusy(false);
                      }
                    }}
                  >
                    Send test
                  </Button>
                </div>
                {waTestFeedback && (
                  <p className={`text-[11px] ${waTestFeedback.ok ? "text-success-text" : "text-danger-text"}`}>
                    {waTestFeedback.text}
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-2.5 text-[11px] leading-5 text-ink-muted">
                Add the missing <code className="font-mono-tabular">WHATSAPP_*</code> keys to{" "}
                <code className="font-mono-tabular">.env</code> and restart the backend server to enable live WhatsApp
                messaging.
              </p>
            )}
          </div>
        </div>
      </Dialog>

      <Dialog
        open={brandsOpen}
        onClose={() => setBrandsOpen(false)}
        title="Brand configuration"
        description="Configure tone, allowed languages, allowed actions, and per-brand TMS credentials."
        size="lg"
        footer={<Button variant="secondary" onClick={() => setBrandsOpen(false)}>Close</Button>}
      >
        <div className="space-y-4">
          {brandsList.length > 0 && (
            <div>
              <div className="mb-1.5 text-[11px] font-semibold text-ink-muted">Existing brands</div>
              <div className="flex flex-wrap gap-1.5">
                {brandsList.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setBrandName(b.name);
                      setBrandTone(b.tone_config?.style || "concise_respectful");
                      setBrandGreeting(b.tone_config?.greeting_prefix || "");
                      setBrandLangs(b.allowed_languages || ["en", "hinglish", "hi", "ta"]);
                      setBrandActions(b.policy_config?.allowed_actions || ["reattempt", "address_update", "prepaid", "rto"]);
                      setBrandTmsKey("");
                      setBrandWebhookSecret("");
                      setBrandStatus(null);
                    }}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                      brandName === b.name
                        ? "border-accent bg-accent-soft text-accent-strong"
                        : "border-line bg-subtle text-ink-secondary hover:border-line-strong"
                    }`}
                  >
                    {b.name}
                    {b.has_tms_api_key ? " · TMS" : ""}
                  </button>
                ))}
              </div>
            </div>
          )}

          {brandStatus && (
            <div
              className={`rounded-lg border px-3 py-2 text-xs ${
                brandStatus.ok
                  ? "border-success-border bg-success-bg text-success-text"
                  : "border-danger-border bg-danger-bg text-danger-text"
              }`}
            >
              {brandStatus.text}
            </div>
          )}

          <form
            className="space-y-3 rounded-lg border border-line bg-subtle p-3.5"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!brandName.trim()) return;
              setBrandBusy(true);
              setBrandStatus(null);
              try {
                const saved = await opsApi.upsertBrand(
                  {
                    name: brandName.trim(),
                    tone_config: {
                      style: brandTone,
                      ...(brandGreeting.trim() ? { greeting_prefix: brandGreeting.trim() } : {}),
                    },
                    allowed_languages: brandLangs.length ? brandLangs : ["en"],
                    policy_config: {
                      max_reminders: 1,
                      allow_prepaid: brandActions.includes("prepaid"),
                      allowed_actions: brandActions,
                    },
                    ...(brandTmsKey.trim() ? { tms_api_key: brandTmsKey.trim() } : {}),
                    ...(brandWebhookSecret.trim() ? { webhook_secret: brandWebhookSecret.trim() } : {}),
                  },
                  opsKey
                );
                setBrandsList((prev) => {
                  const idx = prev.findIndex((x) => x.id === saved.id || x.name === saved.name);
                  if (idx >= 0) {
                    const copy = [...prev];
                    copy[idx] = saved;
                    return copy;
                  }
                  return [...prev, saved];
                });
                setBrandTmsKey("");
                setBrandWebhookSecret("");
                setBrandStatus({ ok: true, text: `Saved configuration for ${saved.name}.` });
              } catch (err) {
                setBrandStatus({ ok: false, text: err instanceof Error ? err.message : "Failed to save brand." });
              } finally {
                setBrandBusy(false);
              }
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Brand name" htmlFor="brand-name-input" required>
                <Input
                  id="brand-name-input"
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  placeholder="e.g. MamaEarth"
                  required
                  className="h-9 text-xs"
                />
              </Field>
              <Field label="Tone style" htmlFor="brand-tone-select">
                <select
                  id="brand-tone-select"
                  value={brandTone}
                  onChange={(e) => setBrandTone(e.target.value)}
                  className="h-9 w-full rounded-lg border border-line bg-card px-2.5 text-xs text-ink"
                >
                  <option value="concise_respectful">Concise &amp; respectful</option>
                  <option value="warm_friendly">Warm &amp; friendly</option>
                  <option value="formal_enterprise">Formal enterprise</option>
                </select>
              </Field>
            </div>

            <Field label="Greeting prefix" htmlFor="brand-greeting-input" hint="Optional">
              <Input
                id="brand-greeting-input"
                value={brandGreeting}
                onChange={(e) => setBrandGreeting(e.target.value)}
                placeholder="e.g. Welcome to MamaEarth Support!"
                className="h-9 text-xs"
              />
            </Field>

            <div>
              <div className="mb-1.5 text-[11px] font-semibold text-ink-secondary">Allowed actions</div>
              <div className="flex flex-wrap gap-2">
                {[
                  ["reattempt", "Reattempt"],
                  ["address_update", "Address update"],
                  ["prepaid", "COD → Prepaid"],
                  ["rto", "Confirm RTO"],
                ].map(([code, label]) => {
                  const active = brandActions.includes(code);
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() =>
                        setBrandActions((prev) =>
                          prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code]
                        )
                      }
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
                        active
                          ? "border-accent bg-accent-soft text-accent-strong"
                          : "border-line bg-card text-ink-muted"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-[11px] font-semibold text-ink-secondary">Allowed languages</div>
              <div className="flex flex-wrap gap-1.5">
                {VOICE_LANGUAGES.map((lang) => {
                  const active = brandLangs.includes(lang.code);
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() =>
                        setBrandLangs((prev) =>
                          prev.includes(lang.code) ? prev.filter((x) => x !== lang.code) : [...prev, lang.code]
                        )
                      }
                      className={`rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                        active
                          ? "border-accent bg-accent-soft text-accent-strong"
                          : "border-line bg-card text-ink-muted"
                      }`}
                    >
                      {lang.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Brand TMS API key" htmlFor="brand-tms-key" hint="Encrypted at rest">
                <Input
                  id="brand-tms-key"
                  type="password"
                  value={brandTmsKey}
                  onChange={(e) => setBrandTmsKey(e.target.value)}
                  placeholder="Leave blank to keep existing"
                  className="h-9 text-xs"
                />
              </Field>
              <Field label="Brand webhook secret" htmlFor="brand-wh-secret" hint="Optional">
                <Input
                  id="brand-wh-secret"
                  type="password"
                  value={brandWebhookSecret}
                  onChange={(e) => setBrandWebhookSecret(e.target.value)}
                  placeholder="Leave blank to keep existing"
                  className="h-9 text-xs"
                />
              </Field>
            </div>

            <div className="flex justify-end">
              <Button type="submit" size="sm" variant="primary" loading={brandBusy}>
                Save brand configuration
              </Button>
            </div>
          </form>
        </div>
      </Dialog>

      <Dialog
        open={teamOpen}
        onClose={() => setTeamOpen(false)}
        title="Operations team"
        description="Create and manage operator accounts and roles for the Rescue Desk."
        size="lg"
        footer={<Button variant="secondary" onClick={() => setTeamOpen(false)}>Close</Button>}
      >
        <div className="space-y-4">
          {teamError && (
            <div className="rounded-lg border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger-text">
              {teamError}
            </div>
          )}
          <form
            className="grid gap-2 rounded-lg border border-line bg-subtle p-3 sm:grid-cols-2"
            onSubmit={async (e) => {
              e.preventDefault();
              setTeamBusy(true);
              setTeamError(null);
              try {
                const created = await opsApi.createOperator(
                  { email: newOpEmail, name: newOpName, role: newOpRole, password: newOpPassword },
                  opsKey
                );
                setOperators((prev) => [...prev, created]);
                setNewOpEmail("");
                setNewOpName("");
                setNewOpPassword("");
              } catch (err) {
                setTeamError(err instanceof Error ? err.message : "Failed to add operator.");
              } finally {
                setTeamBusy(false);
              }
            }}
          >
            <Input
              placeholder="Operator name"
              required
              value={newOpName}
              onChange={(e) => setNewOpName(e.target.value)}
              className="h-9 text-xs"
            />
            <Input
              type="email"
              placeholder="operator@company.com"
              required
              value={newOpEmail}
              onChange={(e) => setNewOpEmail(e.target.value)}
              className="h-9 text-xs"
            />
            <select
              value={newOpRole}
              onChange={(e) => setNewOpRole(e.target.value as "desk_agent" | "ops_lead")}
              className="h-9 rounded-lg border border-line bg-card px-2.5 text-xs text-ink"
            >
              <option value="desk_agent">Desk Agent</option>
              <option value="ops_lead">Ops Lead</option>
            </select>
            <div className="flex gap-2">
              <Input
                type="password"
                placeholder="Password (8+ chars)"
                required
                minLength={8}
                value={newOpPassword}
                onChange={(e) => setNewOpPassword(e.target.value)}
                className="h-9 flex-1 text-xs"
              />
              <Button type="submit" size="sm" variant="primary" loading={teamBusy}>
                Add
              </Button>
            </div>
          </form>

          <div className="max-h-60 space-y-1.5 overflow-y-auto">
            {operators.map((op) => (
              <div
                key={op.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-line bg-card px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold text-ink">{op.name}</div>
                  <div className="truncate text-[11px] text-ink-muted">
                    {op.email} · {op.role.replace("_", " ")}
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={async () => {
                    try {
                      const updated = await opsApi.updateOperator(op.id, { is_active: !op.is_active }, opsKey);
                      setOperators((prev) => prev.map((x) => (x.id === op.id ? updated : x)));
                    } catch (err) {
                      setTeamError(err instanceof Error ? err.message : "Failed to update operator.");
                    }
                  }}
                >
                  {op.is_active ? "Active" : "Disabled"}
                </Button>
              </div>
            ))}
          </div>
        </div>
      </Dialog>

      <Dialog
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        title="How the rescue desk works"
        description="Work from the queue, resolve the customer issue, then verify the TMS result."
        size="lg"
        footer={<Button variant="primary" onClick={() => setGuideOpen(false)}>Got it</Button>}
      >
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            {
              step: "01",
              title: "Choose a case",
              text: "Start with cases marked Needs human or TMS update failed. Filters help you focus the queue.",
            },
            {
              step: "02",
              title: "Resolve safely",
              text: "Review the conversation and shipment context. Take over only when you need to send a human reply.",
            },
            {
              step: "03",
              title: "Verify the outcome",
              text: "Check TMS write-backs and the audit timeline. Pending and unknown states are never shown as successful.",
            },
          ].map((item) => (
            <div key={item.step} className="rounded-[10px] border border-line bg-card p-4">
              <div className="font-mono-tabular text-xs font-bold text-accent-strong">{item.step}</div>
              <h3 className="mt-3 text-sm font-semibold text-ink-secondary">{item.title}</h3>
              <p className="mt-1.5 text-xs leading-5 text-ink-muted">{item.text}</p>
            </div>
          ))}
        </div>
        <div className="mt-5 rounded-[10px] border border-warning-border bg-warning-bg p-4 text-xs leading-5 text-warning-text">
          Customer opt-out is final for the conversation. Human takeover pauses automation. Releasing a case requires an
          explicit operator action.
        </div>
      </Dialog>
    </div>
  );
}

function AlertOrSession({ signedIn }: { signedIn: boolean }) {
  return signedIn ? (
    <div className="rounded-lg border border-success-border bg-success-bg px-3.5 py-3 text-xs text-success-text">
      Your operator session will be used for authenticated requests.
    </div>
  ) : (
    <div className="rounded-lg border border-line bg-card px-3.5 py-3 text-xs leading-5 text-ink-muted">
      No operator session is active. You can use development access or an operations API key.
    </div>
  );
}
