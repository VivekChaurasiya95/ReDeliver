"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Download,
  Globe2,
  IndianRupee,
  MessageSquareText,
  PackageCheck,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  TrendingUp,
  Truck,
  UserCheck,
} from "lucide-react";
import { Alert, Button, Card, Field, Input, Select, Skeleton } from "@/components/ui";
import { useOpsSession } from "@/components/ops/OpsSessionContext";
import { ApiError, opsApi } from "@/lib/api";
import { formatINR, formatMinutes, formatRelativeTime } from "@/lib/format";
import type { BrandItem, MetricsSummary } from "@/types/ops";

const LANG_LABELS: Record<string, string> = {
  en: "English",
  hinglish: "Hinglish",
  hi: "Hindi",
  ta: "Tamil",
  te: "Telugu",
  mr: "Marathi",
  ml: "Malayalam",
  kn: "Kannada",
  bn: "Bengali",
  gu: "Gujarati",
};

const LANG_COLORS = ["#f53b0a", "#3b82f6", "#10b981", "#8b5cf6", "#f59e0b", "#ec4899"];

const REASON_LABELS: Record<string, string> = {
  CUSTOMER_NOT_REACHABLE: "Customer Unreachable",
  ADDRESS_ISSUE: "Address Correction",
  FUTURE_DELIVERY_REQUESTED: "Future Delivery",
  CUSTOMER_REFUSED: "Customer Refused",
  COD_NOT_READY: "COD Not Ready",
};

const OUTCOME_LABELS: Record<string, string> = {
  reattempt: "Reattempt Scheduled",
  address_update: "Address Updated",
  prepaid: "Prepaid Converted",
  rto: "RTO Confirmed",
  no_reply: "No Reply",
  close_politely: "Closed Politely",
  opt_out: "Opted Out",
  redirect: "Redirected",
  no_promise: "No Promise",
};

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return "Sign in as an operator or configure an operations key to view performance.";
    return error.message;
  }
  return "Performance data could not be loaded.";
}

function isoDateDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

export default function PerformancePage() {
  const { opsKey } = useOpsSession();
  const [metrics, setMetrics] = useState<MetricsSummary | null>(null);
  const [brands, setBrands] = useState<BrandItem[]>([]);
  const [brand, setBrand] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [draftBrand, setDraftBrand] = useState("");
  const [draftFrom, setDraftFrom] = useState("");
  const [draftTo, setDraftTo] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);
  const [hoveredLang, setHoveredLang] = useState<string | null>(null);

  const loadMetrics = useCallback(async () => {
    setLoading(true);
    try {
      const data = await opsApi.getMetrics(
        { brand, from_date: fromDate || undefined, to_date: toDate || undefined },
        opsKey
      );
      setMetrics(data);
      setError(null);
      setLastRefreshed(new Date());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [brand, fromDate, toDate, opsKey]);

  useEffect(() => {
    loadMetrics();
  }, [loadMetrics]);

  useEffect(() => {
    opsApi.listBrands(opsKey).then((data) => setBrands(data.items || [])).catch(() => setBrands([]));
  }, [opsKey]);

  function applyFilters(event: React.FormEvent) {
    event.preventDefault();
    setBrand(draftBrand);
    setFromDate(draftFrom);
    setToDate(draftTo);
  }

  function applyPreset(days: number | null) {
    if (days === null) {
      setDraftFrom("");
      setDraftTo("");
      setFromDate("");
      setToDate("");
    } else {
      const from = isoDateDaysAgo(days);
      const to = isoDateDaysAgo(0);
      setDraftFrom(from);
      setDraftTo(to);
      setFromDate(from);
      setToDate(to);
    }
  }

  function resetFilters() {
    setDraftBrand("");
    setDraftFrom("");
    setDraftTo("");
    setBrand("");
    setFromDate("");
    setToDate("");
  }

  function exportCsv() {
    if (!metrics) return;
    const rows = [
      ["Metric", "Value"],
      ["Brand Filter", brand || "All brands"],
      ["From Date", fromDate || "All"],
      ["To Date", toDate || "All"],
      ["Tracked NDRs", String(metrics.total_shipments)],
      ["Conversations", String(metrics.contacted)],
      ["Resolved", String(metrics.resolved)],
      ["Rescued", String(metrics.rescued)],
      ["Rescue Rate %", String(metrics.rescue_rate_pct)],
      ["RTO Count", String(metrics.rto_count)],
      ["RTO Rate %", String(metrics.rto_rate_pct)],
      ["Median Time to Resolve (min)", String(metrics.median_time_to_resolve_minutes ?? "")],
      ["Est. Cost per Rescue (INR)", String(metrics.estimated_cost_per_rescue_inr ?? "")],
      ["Est. RTO Freight Saved (INR)", String(metrics.estimated_freight_saved_inr ?? "")],
      ["Customer Opt-Outs (STOP)", String(metrics.opted_out)],
    ];
    const csv = rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `redeliver-performance-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const contacted = metrics?.contacted || 0;
  const rescued = metrics?.rescued || 0;
  const rto = metrics?.rto_count || 0;
  const other = Math.max(0, contacted - rescued - rto);
  const rescuePct = metrics?.rescue_rate_pct ?? 0;

  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (Math.min(100, rescuePct) / 100) * circumference;

  const kpiCards = [
    {
      label: "Tracked NDRs",
      value: metrics ? String(metrics.total_shipments) : "—",
      detail: "Shipments in selected cohort",
      icon: PackageCheck,
      style: "bg-subtle text-ink-secondary",
    },
    {
      label: "Conversations",
      value: metrics ? String(metrics.contacted) : "—",
      detail: "Customer conversation records",
      icon: MessageSquareText,
      style: "bg-info-bg text-info-text",
    },
    {
      label: "Resolved",
      value: metrics ? String(metrics.resolved) : "—",
      detail: "With resolution timestamp",
      icon: CheckCircle2,
      style: "bg-success-bg text-success-text",
    },
    {
      label: "Rescue rate (engaged)",
      value: metrics
        ? `${metrics.engaged_rescue_rate_pct ?? metrics.rescue_rate_pct}%`
        : "—",
      detail: metrics
        ? `${metrics.rescued} rescued ÷ ${metrics.engaged_count ?? metrics.contacted} replied (${metrics.rescue_rate_pct}% overall)`
        : "Rescued ÷ engaged",
      icon: TrendingUp,
      style: "bg-success-bg text-success-text",
    },
    {
      label: "RTO rate",
      value: metrics ? `${metrics.rto_rate_pct}%` : "—",
      detail: metrics ? `${metrics.rto_count} confirmed return${metrics.rto_count === 1 ? "" : "s"}` : "Confirmed returns ÷ contacted",
      icon: RotateCcw,
      style: "bg-danger-bg text-danger-text",
    },
    {
      label: "Median time to resolve",
      value: formatMinutes(metrics?.median_time_to_resolve_minutes),
      detail: "Conversation start to resolution",
      icon: Clock3,
      style: "bg-warning-bg text-warning-text",
    },
    {
      label: "Est. cost / rescue",
      value: formatINR(metrics?.estimated_cost_per_rescue_inr),
      detail: `Freight saved: ${formatINR(metrics?.estimated_freight_saved_inr)}`,
      icon: IndianRupee,
      style: "bg-accent-soft text-accent-strong",
    },
    {
      label: "Customer opt-outs",
      value: metrics ? String(metrics.opted_out) : "—",
      detail: "STOP requests in cohort",
      icon: ShieldAlert,
      style: "bg-violet-bg text-violet-text",
    },
  ];

  const outcomeEntries = Object.entries(metrics?.outcome_breakdown || {}).sort((a, b) => b[1] - a[1]);
  const langRows = metrics?.language_breakdown || [];
  const reasonRows = metrics?.reason_breakdown || [];
  const tmsHealth = metrics?.tms_action_health;

  return (
    <div className="mx-auto max-w-[1480px] space-y-5 p-4 sm:p-6">
      {/* Structured Horizontal Filter Bar */}
      <Card className="p-4">
        <form onSubmit={applyFilters} className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_1fr_1fr_auto] lg:items-end">
          <Field label="Brand" htmlFor="performance-brand">
            <Select id="performance-brand" value={draftBrand} onChange={(event) => setDraftBrand(event.target.value)}>
              <option value="">All brands</option>
              {brands.map((item) => (
                <option key={item.id} value={item.name}>
                  {item.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="From date" htmlFor="performance-from">
            <Input
              id="performance-from"
              type="date"
              value={draftFrom}
              onChange={(event) => setDraftFrom(event.target.value)}
              max={draftTo || undefined}
            />
          </Field>
          <Field label="To date" htmlFor="performance-to">
            <Input
              id="performance-to"
              type="date"
              value={draftTo}
              onChange={(event) => setDraftTo(event.target.value)}
              min={draftFrom || undefined}
            />
          </Field>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" variant="primary" loading={loading}>
              Apply filters
            </Button>
            <Button type="button" variant="secondary" onClick={resetFilters}>
              Reset
            </Button>
            <Button type="button" variant="secondary" icon={<Download className="h-3.5 w-3.5" />} onClick={exportCsv} disabled={!metrics}>
              Export CSV
            </Button>
          </div>
        </form>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-[11px] text-ink-muted">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5" />
              {fromDate || toDate ? `${fromDate || "Beginning"} → ${toDate || "Now"}` : "All available dates"}
            </span>
            <span>·</span>
            <span>{brand || "All brands"}</span>
            {lastRefreshed && (
              <>
                <span>·</span>
                <span>Updated {formatRelativeTime(lastRefreshed.toISOString())}</span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { label: "All time", days: null },
              { label: "Today", days: 0 },
              { label: "7d", days: 7 },
              { label: "30d", days: 30 },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyPreset(preset.days)}
                className="rounded-md border border-line bg-subtle px-2 py-0.5 text-[11px] font-medium text-ink-secondary transition hover:border-line-strong hover:bg-hover cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
            <button
              type="button"
              onClick={loadMetrics}
              className="inline-flex items-center gap-1 rounded-md border border-line bg-subtle px-2 py-0.5 text-[11px] font-medium text-ink-secondary transition hover:border-line-strong hover:bg-hover cursor-pointer"
            >
              <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>
      </Card>

      {error && (
        <Alert tone="danger" title={metrics ? "Showing last loaded performance data" : "Performance data unavailable"}>
          <div>{error}</div>
          <button type="button" onClick={loadMetrics} className="focus-ring mt-1.5 rounded font-semibold underline">
            Try again
          </button>
        </Alert>
      )}

      {/* 8-Card Full KPI Grid */}
      <section aria-label="Performance metrics" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpiCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={card.label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: idx * 0.03 }}
              whileHover={{ y: -2 }}
            >
              <Card className="h-full p-4 transition-colors hover:border-line-strong">
                {loading && !metrics ? (
                  <div className="space-y-2.5">
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className="h-7 w-16" />
                    <Skeleton className="h-3 w-32" />
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-ink-muted">{card.label}</div>
                      <div className="mt-1.5 text-2xl font-bold tracking-[-0.03em] text-ink tabular-nums">
                        {card.value}
                      </div>
                      <div className="mt-1 truncate text-[11px] text-ink-muted" title={card.detail}>
                        {card.detail}
                      </div>
                    </div>
                    <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${card.style}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                )}
              </Card>
            </motion.div>
          );
        })}
      </section>

      {/* Outcome Distribution + TMS Sync & Safety */}
      <div className="grid gap-4 lg:grid-cols-[1.35fr_0.65fr]">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, delay: 0.1 }}>
          <Card className="h-full p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-ink">Outcome distribution</h3>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Distribution across {contacted} contacted conversation{contacted === 1 ? "" : "s"}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="text-2xl font-bold tracking-tight text-success-text tabular-nums">
                    {rescuePct}%
                  </div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                    Rescue rate
                  </div>
                </div>
                <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
                  <svg className="h-16 w-16 -rotate-90" viewBox="0 0 80 80">
                    <circle cx="40" cy="40" r={radius} strokeWidth="6" fill="none" className="stroke-subtle" />
                    <motion.circle
                      cx="40"
                      cy="40"
                      r={radius}
                      strokeWidth="6"
                      fill="none"
                      strokeLinecap="round"
                      className="stroke-success-text"
                      strokeDasharray={circumference}
                      initial={{ strokeDashoffset: circumference }}
                      animate={{ strokeDashoffset }}
                      transition={{ duration: 0.8, ease: "easeOut" }}
                    />
                  </svg>
                  <TrendingUp className="absolute h-3.5 w-3.5 text-success-text" />
                </div>
              </div>
            </div>

            <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-subtle">
              {[
                { label: "Rescued", value: rescued, color: "bg-success-text" },
                { label: "Other", value: other, color: "bg-ink-muted" },
                { label: "RTO", value: rto, color: "bg-danger-text" },
              ].map((seg) => (
                <motion.div
                  key={seg.label}
                  initial={{ width: 0 }}
                  animate={{ width: contacted ? `${(seg.value / contacted) * 100}%` : "0%" }}
                  transition={{ duration: 0.7, ease: "easeOut" }}
                  className={seg.color}
                  title={`${seg.label}: ${seg.value}`}
                />
              ))}
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {[
                { label: "Rescued", value: rescued, color: "bg-success-text", text: "text-success-text" },
                { label: "Other outcomes", value: other, color: "bg-ink-muted", text: "text-ink-muted" },
                { label: "RTO", value: rto, color: "bg-danger-text", text: "text-danger-text" },
              ].map((seg) => (
                <div key={seg.label} className="rounded-xl border border-line bg-subtle/60 p-3">
                  <div className="flex items-center gap-2 text-xs text-ink-muted">
                    <span className={`h-2 w-2 rounded-full ${seg.color}`} />
                    {seg.label}
                  </div>
                  <div className={`mt-1 text-xl font-bold tabular-nums ${seg.text}`}>{seg.value}</div>
                  <div className="text-[10px] text-ink-muted tabular-nums">
                    {contacted ? ((seg.value / contacted) * 100).toFixed(1) : "0.0"}% of contacted
                  </div>
                </div>
              ))}
            </div>

            {outcomeEntries.length > 0 && (
              <div className="mt-4 grid gap-2 border-t border-line pt-4 sm:grid-cols-3">
                {outcomeEntries.map(([key, count]) => (
                  <div key={key} className="flex items-center justify-between rounded-lg border border-line bg-card px-3 py-2">
                    <span className="text-[11px] font-medium text-ink-secondary">
                      {OUTCOME_LABELS[key] || key}
                    </span>
                    <span className="font-mono-tabular text-xs font-bold text-ink">{count}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </motion.div>

        {/* TMS Sync & Safety Health */}
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, delay: 0.14 }}>
          <Card className="h-full p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink">TMS sync & safety</h3>
              <Activity className="h-4 w-4 text-accent-strong" />
            </div>
            <p className="mt-0.5 text-xs text-ink-muted">Write-back reliability & desk controls</p>

            <div className="mt-4 space-y-2.5">
              {[
                { label: "TMS Writes Confirmed", val: (tmsHealth?.succeeded || 0) + (tmsHealth?.reconciled || 0), icon: CheckCircle2, tone: "text-success-text" },
                { label: "Pending / Unknown", val: (tmsHealth?.pending || 0) + (tmsHealth?.unknown || 0), icon: Clock3, tone: "text-warning-text" },
                { label: "Failed Writes", val: tmsHealth?.failed || 0, icon: RotateCcw, tone: "text-danger-text" },
                { label: "Human Takeovers", val: metrics?.human_takeover_count || 0, icon: UserCheck, tone: "text-info-text" },
                { label: "Customer Opt-Outs (STOP)", val: metrics?.opted_out || 0, icon: ShieldAlert, tone: "text-violet-text" },
              ].map((row) => {
                const Icon = row.icon;
                return (
                  <div key={row.label} className="flex items-center justify-between rounded-xl border border-line bg-subtle/50 px-3.5 py-2.5">
                    <div className="flex items-center gap-2.5 text-xs font-medium text-ink-secondary">
                      <Icon className={`h-3.5 w-3.5 ${row.tone}`} />
                      <span>{row.label}</span>
                    </div>
                    <span className="font-mono-tabular text-sm font-bold text-ink">{row.val}</span>
                  </div>
                );
              })}
            </div>
          </Card>
        </motion.div>
      </div>

      {/* Language & Reason Breakdown */}
      <div className="grid gap-4 lg:grid-cols-2">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, delay: 0.18 }}>
          <Card className="h-full p-5">
            <div className="mb-5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Globe2 className="h-4 w-4 text-accent-strong" />
                <h3 className="text-sm font-semibold text-ink">Language mix &amp; rescue</h3>
              </div>
              <span className="text-[11px] text-ink-muted">Hover segment to inspect</span>
            </div>
            {langRows.length === 0 ? (
              <div className="py-8 text-center text-xs text-ink-muted">No language telemetry yet.</div>
            ) : (() => {
              const totalLangVol = langRows.reduce((sum, r) => sum + r.total, 0) || 1;
              const radius = 52;
              const circumference = 2 * Math.PI * radius;
              let offsetAcc = 0;
              const activeRow = langRows.find((r) => r.language === hoveredLang) || langRows[0];

              return (
                <div className="grid items-center gap-6 sm:grid-cols-[150px_1fr]">
                  <div className="relative mx-auto flex h-36 w-36 items-center justify-center">
                    <svg viewBox="0 0 132 132" className="h-full w-full -rotate-90">
                      <circle cx="66" cy="66" r={radius} fill="none" stroke="var(--surface-subtle)" strokeWidth="14" />
                      {langRows.map((row, idx) => {
                        const frac = row.total / totalLangVol;
                        const segLen = Math.max(2, frac * circumference);
                        const dashOffset = -offsetAcc;
                        offsetAcc += frac * circumference;
                        const isActive = hoveredLang ? hoveredLang === row.language : idx === 0;
                        return (
                          <motion.circle
                            key={row.language}
                            cx="66"
                            cy="66"
                            r={radius}
                            fill="none"
                            stroke={LANG_COLORS[idx % LANG_COLORS.length]}
                            strokeWidth={isActive ? 16 : 12}
                            strokeDasharray={`${segLen} ${circumference}`}
                            strokeDashoffset={dashOffset}
                            strokeLinecap="round"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: hoveredLang && !isActive ? 0.35 : 1 }}
                            transition={{ duration: 0.25 }}
                            onMouseEnter={() => setHoveredLang(row.language)}
                            onMouseLeave={() => setHoveredLang(null)}
                            className="cursor-pointer transition-all"
                          />
                        );
                      })}
                    </svg>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                      <span className="text-base font-bold text-ink tabular-nums">
                        {Math.round((activeRow.total / totalLangVol) * 100)}%
                      </span>
                      <span className="text-[10px] font-medium text-ink-muted">
                        {LANG_LABELS[activeRow.language] || activeRow.language}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {langRows.map((row, idx) => {
                      const sharePct = Math.round((row.total / totalLangVol) * 100);
                      const color = LANG_COLORS[idx % LANG_COLORS.length];
                      const active = hoveredLang === row.language;
                      return (
                        <div
                          key={row.language}
                          onMouseEnter={() => setHoveredLang(row.language)}
                          onMouseLeave={() => setHoveredLang(null)}
                          className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2 text-xs transition ${
                            active ? "border-line-strong bg-hover" : "border-line bg-subtle/50 hover:border-line-strong"
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                            <span className="font-semibold text-ink-secondary">
                              {LANG_LABELS[row.language] || row.language}
                            </span>
                            <span className="text-[10px] text-ink-muted tabular-nums">{sharePct}% vol</span>
                          </div>
                          <div className="text-right tabular-nums">
                            <span className="font-semibold text-ink">{row.rescued}</span>
                            <span className="text-ink-muted">/{row.total}</span>
                            <span className="ml-1.5 rounded bg-card px-1.5 py-0.5 text-[10px] font-semibold text-accent-strong">
                              {row.rescue_rate_pct}%
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, delay: 0.22 }}>
          <Card className="h-full p-5">
            <div className="mb-5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Truck className="h-4 w-4 text-accent-strong" />
                <h3 className="text-sm font-semibold text-ink">Delivery failure reasons</h3>
              </div>
              <span className="text-[11px] text-ink-muted">Proportional volume &amp; rescued</span>
            </div>
            {reasonRows.length === 0 ? (
              <div className="py-8 text-center text-xs text-ink-muted">No reason telemetry yet.</div>
            ) : (() => {
              const maxReasonVol = Math.max(...reasonRows.map((r) => r.total), 1);
              return (
                <div className="space-y-3.5">
                  {reasonRows.map((row, idx) => {
                    const volPct = Math.round((row.total / maxReasonVol) * 100);
                    return (
                      <div key={row.reason_code} className="group">
                        <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-ink-secondary">
                            {REASON_LABELS[row.reason_code] || row.reason_code}
                          </span>
                          <div className="flex items-center gap-2 tabular-nums">
                            <span className="text-[11px] text-ink-muted">{row.total} cases</span>
                            <span className="rounded-md bg-success-bg px-1.5 py-0.5 text-[10px] font-semibold text-success-text">
                              {row.rescued} rescued ({row.rescue_rate_pct}%)
                            </span>
                          </div>
                        </div>
                        <div className="relative h-2.5 overflow-hidden rounded-full bg-subtle">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${Math.max(8, volPct)}%` }}
                            transition={{ duration: 0.6, delay: idx * 0.06, ease: "easeOut" }}
                            className="h-full rounded-full bg-info-text/45 transition-colors group-hover:bg-info-text/65"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </Card>
        </motion.div>
      </div>

      {/* Metric Definitions & Accounting Notes */}
      <Card className="p-5">
        <div>
          <h3 className="text-sm font-semibold text-ink">Metric definitions</h3>
          <p className="mt-0.5 text-xs text-ink-muted">
            Formulas applied across the selected brand and date cohort.
          </p>
        </div>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Engaged rescue rate", "Rescued outcomes ÷ replied conversations (excluding No Reply)"],
            ["RTO rate", metrics?.definitions?.rto_rate || "Confirmed RTO ÷ contacted conversations"],
            ["Median time to resolve", metrics?.definitions?.median_time_to_resolve || "Median resolution duration in minutes"],
            ["Cost & freight impact", metrics?.definitions?.cost_per_rescue || "Modeled variable cost ÷ rescued (vs ₹175 avg RTO freight)"],
          ].map(([term, def]) => (
            <div key={term} className="rounded-xl border border-line bg-subtle/50 p-3.5">
              <dt className="text-xs font-semibold text-ink-secondary">{term}</dt>
              <dd className="mt-1 text-[11px] leading-5 text-ink-muted">{def}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </div>
  );
}
