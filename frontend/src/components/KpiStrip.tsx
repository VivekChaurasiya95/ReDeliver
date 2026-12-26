"use client";

import { Clock3, MessageSquareText, PackageCheck, TrendingUp } from "lucide-react";
import { Alert, Card, Skeleton } from "@/components/ui";
import { formatINR, formatMinutes } from "@/lib/format";
import type { MetricsSummary } from "@/types/ops";

interface KpiStripProps {
  metrics: MetricsSummary | null;
  loading?: boolean;
  error?: string | null;
}

export function KpiStrip({ metrics, loading = false, error = null }: KpiStripProps) {
  if (error && !metrics) {
    return (
      <div className="mb-3">
        <Alert tone="warning" title="Performance metrics unavailable">
          {error}
        </Alert>
      </div>
    );
  }

  const cards = [
    {
      label: "Tracked NDRs",
      value: metrics ? String(metrics.total_shipments) : "—",
      detail: "Ingested shipments",
      icon: PackageCheck,
      iconClass: "bg-subtle text-ink-secondary",
    },
    {
      label: "Contacted",
      value: metrics ? String(metrics.contacted) : "—",
      detail: metrics ? `${metrics.resolved} resolved` : "Active records",
      icon: MessageSquareText,
      iconClass: "bg-info-bg text-info-text",
    },
    {
      label: "Rescue rate",
      value: metrics ? `${metrics.rescue_rate_pct}%` : "—",
      detail: metrics ? `${metrics.rescued} rescued` : "Confirmed rescues",
      icon: TrendingUp,
      iconClass: "bg-success-bg text-success-text",
    },
    {
      label: "Median TTR",
      value: formatMinutes(metrics?.median_time_to_resolve_minutes),
      detail:
        metrics?.estimated_cost_per_rescue_inr != null
          ? `${formatINR(metrics.estimated_cost_per_rescue_inr)} / rescue`
          : "Resolution time",
      icon: Clock3,
      iconClass: "bg-warning-bg text-warning-text",
    },
  ];

  return (
    <section aria-label="Operations summary" className="mb-3">
      {error && (
        <Alert tone="warning" title="Showing last loaded metrics" className="mb-2.5">
          {error}
        </Alert>
      )}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.label} className="px-3.5 py-2.5">
              {loading && !metrics ? (
                <div className="space-y-2">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-6 w-16" />
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-ink-muted">{card.label}</div>
                    <div className="mt-0.5 flex items-baseline gap-2">
                      <span className="text-xl font-semibold leading-7 tracking-[-0.03em] text-ink tabular-nums">
                        {card.value}
                      </span>
                      <span className="truncate text-[11px] text-ink-muted" title={card.detail}>
                        {card.detail}
                      </span>
                    </div>
                  </div>
                  <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${card.iconClass}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </section>
  );
}
