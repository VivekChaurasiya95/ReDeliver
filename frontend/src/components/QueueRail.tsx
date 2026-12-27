"use client";

import { useMemo, useState } from "react";
import { Filter, Inbox, RefreshCw, Search, ShieldAlert, UserCheck, X } from "lucide-react";
import { Alert, Badge, Button, EmptyState, IconButton, Input, Select, Skeleton, StateBadge } from "@/components/ui";
import { formatINR, formatRelativeTime } from "@/lib/format";
import { getLanguageLabel, getReasonLabel, matchesQueueView, type QueueView } from "@/lib/workflow";
import type { BrandItem, ShipmentItem } from "@/types/ops";

interface QueueRailProps {
  shipments: ShipmentItem[];
  brands: BrandItem[];
  selectedConvId: string | null;
  awbFilter: string;
  reasonFilter: string;
  langFilter: string;
  brandFilter: string;
  view: QueueView;
  loading: boolean;
  error: string | null;
  lastRefreshed: Date | null;
  onAwbChange: (value: string) => void;
  onReasonChange: (value: string) => void;
  onLangChange: (value: string) => void;
  onBrandChange: (value: string) => void;
  onViewChange: (view: QueueView) => void;
  onSelect: (shipment: ShipmentItem) => void;
  onRefresh: () => void;
}

const VIEWS: { id: QueueView; label: string }[] = [
  { id: "attention", label: "Needs attention" },
  { id: "waiting", label: "Waiting" },
  { id: "resolved", label: "Closed" },
  { id: "all", label: "All" },
];

export function QueueRail({
  shipments,
  brands,
  selectedConvId,
  awbFilter,
  reasonFilter,
  langFilter,
  brandFilter,
  view,
  loading,
  error,
  lastRefreshed,
  onAwbChange,
  onReasonChange,
  onLangChange,
  onBrandChange,
  onViewChange,
  onSelect,
  onRefresh,
}: QueueRailProps) {
  const [showFilters, setShowFilters] = useState(false);
  const filtered = useMemo(
    () => shipments.filter((shipment) => matchesQueueView(shipment, view)),
    [shipments, view]
  );
  const activeFilterCount = [reasonFilter, langFilter, brandFilter].filter(Boolean).length;

  return (
    <aside className="surface flex h-full min-h-0 flex-col overflow-hidden rounded-[10px]" aria-label="NDR case queue">
      <div className="border-b border-line p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-ink-secondary">Case queue</h2>
              <span className="rounded-md bg-subtle px-2 py-0.5 text-[11px] font-semibold text-ink-muted tabular-nums">
                {loading && shipments.length === 0 ? "…" : filtered.length}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-ink-muted">
              {lastRefreshed ? `Refreshed ${formatRelativeTime(lastRefreshed.toISOString())}` : "Not refreshed yet"}
            </p>
          </div>
          <IconButton label="Refresh case queue" onClick={onRefresh} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </IconButton>
        </div>

        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" />
          <Input
            value={awbFilter}
            onChange={(event) => onAwbChange(event.target.value)}
            placeholder="Search AWB"
            aria-label="Search by AWB"
            className="py-2 pl-9 pr-9 text-[13px]"
          />
          {awbFilter && (
            <button
              type="button"
              aria-label="Clear AWB search"
              onClick={() => onAwbChange("")}
              className="focus-ring absolute right-2 top-2 rounded-md p-1 text-ink-muted hover:bg-subtle"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="mt-3 flex items-center gap-1 overflow-x-auto pb-0.5" role="tablist" aria-label="Queue view">
          {VIEWS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={view === item.id}
              onClick={() => onViewChange(item.id)}
              className={`focus-ring shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                view === item.id ? "bg-accent text-accent-ink" : "text-ink-muted hover:bg-subtle hover:text-ink-secondary"
              }`}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setShowFilters((visible) => !visible)}
            className={`focus-ring ml-auto inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold ${
              showFilters || activeFilterCount
                ? "border-line bg-subtle text-ink-secondary"
                : "border-transparent text-ink-muted hover:bg-subtle"
            }`}
            aria-expanded={showFilters}
          >
            <Filter className="h-3.5 w-3.5" />
            Filters
            {activeFilterCount > 0 && (
              <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[9px] text-accent-ink">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {showFilters && (
          <div className="mt-3 grid grid-cols-2 gap-2 rounded-[10px] border border-line bg-card p-3">
            <label className="col-span-2 text-[11px] font-medium text-ink-muted">
              NDR reason
              <Select value={reasonFilter} onChange={(event) => onReasonChange(event.target.value)} className="mt-1 bg-card px-2.5 py-2 text-xs">
                <option value="">All reasons</option>
                <option value="CUSTOMER_NOT_REACHABLE">Customer not reachable</option>
                <option value="ADDRESS_ISSUE">Address issue</option>
                <option value="FUTURE_DELIVERY_REQUESTED">Future delivery</option>
                <option value="CUSTOMER_REFUSED">Customer refused</option>
                <option value="COD_NOT_READY">COD not ready</option>
              </Select>
            </label>
            <label className="text-[11px] font-medium text-ink-muted">
              Language
              <Select value={langFilter} onChange={(event) => onLangChange(event.target.value)} className="mt-1 bg-card px-2.5 py-2 text-xs">
                <option value="">All</option>
                <option value="en">English</option>
                <option value="hinglish">Hinglish</option>
                <option value="hi">Hindi</option>
                <option value="ta">Tamil</option>
              </Select>
            </label>
            <label className="text-[11px] font-medium text-ink-muted">
              Brand
              <Select value={brandFilter} onChange={(event) => onBrandChange(event.target.value)} className="mt-1 bg-card px-2.5 py-2 text-xs">
                <option value="">All brands</option>
                {brands.map((brand) => (
                  <option key={brand.id} value={brand.name}>{brand.name}</option>
                ))}
              </Select>
            </label>
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  onReasonChange("");
                  onLangChange("");
                  onBrandChange("");
                }}
                className="focus-ring col-span-2 mt-1 rounded-lg py-1.5 text-[11px] font-semibold text-accent-strong hover:bg-accent-soft"
              >
                Clear advanced filters
              </button>
            )}
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
        {error && (
          <Alert tone="danger" title="Queue unavailable" className="mb-2">
            <div>{error}</div>
            <button type="button" onClick={onRefresh} className="focus-ring mt-2 rounded font-semibold underline">
              Try again
            </button>
          </Alert>
        )}

        {loading && shipments.length === 0 ? (
          <div className="space-y-2" aria-label="Loading cases">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="rounded-[10px] border border-line p-3.5">
                <Skeleton className="h-3.5 w-32" />
                <Skeleton className="mt-3 h-3 w-40" />
                <Skeleton className="mt-3 h-5 w-24" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Inbox className="h-5 w-5" />}
            title={shipments.length ? "No cases in this view" : "No NDR cases yet"}
            description={
              shipments.length
                ? "Try another queue view or clear the active filters."
                : "Sync the NDR feed, or open the simulator to test a customer journey."
            }
            action={
              shipments.length ? (
                <Button size="sm" variant="secondary" onClick={() => onViewChange("all")}>Show all loaded cases</Button>
              ) : undefined
            }
            className="py-12"
          />
        ) : (
          <div className="space-y-1.5">
            {filtered.map((shipment) => {
              const selected = Boolean(shipment.conversation_id && shipment.conversation_id === selectedConvId);
              return (
                <button
                  key={shipment.shipment_id}
                  type="button"
                  onClick={() => onSelect(shipment)}
                  aria-current={selected ? "true" : undefined}
                  className={`focus-ring group relative w-full rounded-[10px] border p-3.5 text-left transition-colors ${
                    selected
                      ? "border-line bg-hover shadow-[inset_3px_0_0_var(--accent)]"
                      : "border-transparent bg-card hover:border-line hover:bg-card"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-mono-tabular truncate text-xs font-semibold text-ink-secondary">
                        {shipment.awb_masked}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-ink-muted">
                        <span className="truncate font-medium text-ink-secondary">{shipment.brand || "Dellivery"}</span>
                        <span aria-hidden="true">·</span>
                        <span>{getLanguageLabel(shipment.language)}</span>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-xs font-semibold text-ink-secondary tabular-nums">{formatINR(shipment.cod_inr)}</div>
                      <div className="mt-1 text-[10px] text-ink-muted">{formatRelativeTime(shipment.attempted_at)}</div>
                    </div>
                  </div>
                  <div className="mt-2 truncate text-[11px] text-ink-muted">{getReasonLabel(shipment.reason_code)}</div>
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <StateBadge state={shipment.conversation_state} />
                      {shipment.high_value && (
                        <Badge tone="warning" className="px-1.5 text-[9px]">High Value</Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {shipment.human_takeover && <UserCheck className="h-3.5 w-3.5 text-warning-text" aria-label="Human controlled" />}
                      {shipment.opted_out && <ShieldAlert className="h-3.5 w-3.5 text-danger-text" aria-label="Customer opted out" />}
                      {shipment.reminder_count > 0 && (
                        <Badge tone="neutral" className="px-1.5 text-[9px]">Reminder sent</Badge>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="border-t border-line bg-card px-4 py-2.5 text-[10px] text-ink-muted">
        {shipments.length} loaded case{shipments.length === 1 ? "" : "s"} · Select a case to open its conversation
      </div>
    </aside>
  );
}
