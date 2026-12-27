"use client";

import { useState } from "react";
import { Activity, AlertTriangle, CheckCircle2, Clock3, MapPin, Package, RefreshCw, X } from "lucide-react";
import { Badge, Button, EmptyState, IconButton, Input, StateBadge } from "@/components/ui";
import { opsApi } from "@/lib/api";
import { formatDateTimeIST, formatINR, humanize } from "@/lib/format";
import { getLanguageLabel } from "@/lib/workflow";
import type { ConversationDetail, TMSActionItem } from "@/types/ops";

interface InspectorPanelProps {
  selected: ConversationDetail | null;
  retryingActionId: string | null;
  onRetryAction: (actionId: string) => void;
  opsKey?: string;
  onClose?: () => void;
}

const ACTION_TONES: Record<string, "neutral" | "info" | "success" | "warning" | "danger" | "violet"> = {
  SUCCEEDED: "success",
  RECONCILED: "info",
  PENDING: "warning",
  UNKNOWN: "danger",
  FAILED: "danger",
  PROPOSED: "violet",
  CONFIRMED: "info",
};

function ActionCard({
  action,
  retrying,
  onRetry,
}: {
  action: TMSActionItem;
  retrying: boolean;
  onRetry: () => void;
}) {
  const tone = ACTION_TONES[action.status] || "neutral";
  const successful = action.status === "SUCCEEDED" || action.status === "RECONCILED";
  const canRetry = action.status === "FAILED" || action.status === "UNKNOWN";
  return (
    <div className="rounded-[10px] border border-line bg-card p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs font-semibold text-ink-secondary">{humanize(action.action_type)}</div>
          <div className="mt-1 text-[10px] text-ink-muted">Updated {formatDateTimeIST(action.updated_at)}</div>
        </div>
        <Badge tone={tone}>{successful && <CheckCircle2 className="h-3 w-3" />}{humanize(action.status)}</Badge>
      </div>
      <div className="mt-3 flex items-center justify-between text-[11px] text-ink-muted">
        <span className="tabular-nums">{action.attempt_count} write attempt{action.attempt_count === 1 ? "" : "s"}</span>
        {!successful && action.status !== "PROPOSED" && action.status !== "CONFIRMED" && (
          <span className="inline-flex items-center gap-1 font-medium text-warning-text">
            <AlertTriangle className="h-3 w-3" />
            Not confirmed
          </span>
        )}
      </div>
      {action.last_error_code && (
        <div className="mt-2 rounded-lg border border-danger-border bg-danger-bg px-2.5 py-2 text-[11px] text-danger-text">
          Error: <span className="font-mono-tabular">{action.last_error_code}</span>
        </div>
      )}
      {canRetry && (
        <div className="mt-3 border-t border-line pt-3">
          <p className="mb-2 text-[10px] leading-4 text-ink-muted">
            Retry uses the original idempotency key, so the TMS cannot create a duplicate resolution.
          </p>
          <Button
            variant="secondary"
            size="sm"
            icon={<RefreshCw className="h-3.5 w-3.5" />}
            loading={retrying}
            onClick={onRetry}
            className="w-full"
          >
            Retry TMS write
          </Button>
        </div>
      )}
    </div>
  );
}

export function InspectorPanel({ selected, retryingActionId, onRetryAction, opsKey, onClose }: InspectorPanelProps) {
  const [pinInput, setPinInput] = useState("");
  const [pinChecking, setPinChecking] = useState(false);
  const [pinResult, setPinResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function handleCheckPincode(e: React.FormEvent) {
    e.preventDefault();
    const clean = pinInput.trim();
    if (!clean || pinChecking) return;
    setPinChecking(true);
    setPinResult(null);
    try {
      const res = await opsApi.checkPincode(clean, opsKey);
      setPinResult({
        ok: res.valid && res.serviceable,
        text: res.valid && res.serviceable
          ? `${res.pincode} is serviceable${res.city ? ` (${res.city})` : ""}`
          : `${res.pincode} is not serviceable`,
      });
    } catch (err) {
      setPinResult({ ok: false, text: err instanceof Error ? err.message : "Pincode lookup failed" });
    } finally {
      setPinChecking(false);
    }
  }
  return (
    <aside className="surface flex h-full min-h-0 flex-col overflow-hidden rounded-[10px]" aria-label="Shipment and TMS details">
      <header className="flex items-center justify-between border-b border-line px-4 py-3.5">
        <div>
          <h2 className="text-sm font-semibold text-ink-secondary">Case details</h2>
          <p className="mt-0.5 text-[11px] text-ink-muted">Shipment, TMS writes, and audit history</p>
        </div>
        {onClose && <IconButton label="Close case details" onClick={onClose}><X className="h-4 w-4" /></IconButton>}
      </header>

      {!selected ? (
        <EmptyState
          icon={<Package className="h-5 w-5" />}
          title="No case selected"
          description="Select a conversation to inspect its shipment facts and TMS activity."
          className="flex-1"
        />
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <section className="border-b border-line p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-[0.07em] text-ink-muted">Case summary</h3>
              <StateBadge state={selected.state} />
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
              <div>
                <dt className="text-[10px] font-medium uppercase tracking-wide text-ink-muted">Outcome</dt>
                <dd className="mt-1 text-xs font-semibold text-ink-secondary">{selected.outcome ? humanize(selected.outcome) : "Not decided"}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-medium uppercase tracking-wide text-ink-muted">Language</dt>
                <dd className="mt-1 text-xs font-semibold text-ink-secondary">{getLanguageLabel(selected.language)}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-medium uppercase tracking-wide text-ink-muted">Reminders</dt>
                <dd className="mt-1 text-xs font-semibold text-ink-secondary tabular-nums">{selected.reminder_count} of 1 sent</dd>
              </div>
              <div>
                <dt className="text-[10px] font-medium uppercase tracking-wide text-ink-muted">Last activity</dt>
                <dd className="mt-1 text-xs font-semibold text-ink-secondary">{formatDateTimeIST(selected.last_activity_at)}</dd>
              </div>
            </dl>
          </section>

          <section className="border-b border-line p-4">
            <div className="mb-3 flex items-center gap-2">
              <Package className="h-4 w-4 text-ink-muted" />
              <h3 className="text-xs font-semibold text-ink-secondary">Shipment facts</h3>
            </div>
            <dl className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink-muted">COD amount</dt>
                <dd className="font-semibold text-ink-secondary tabular-nums">{formatINR(selected.shipment?.cod_inr)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink-muted">Payment mode</dt>
                <dd className="font-medium text-ink-secondary">{selected.shipment?.payment_mode || "—"}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink-muted">Shipment status</dt>
                <dd className="font-medium text-ink-secondary">{humanize(selected.shipment?.status)}</dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-ink-muted">Delivery attempt</dt>
                <dd className="max-w-[180px] text-right font-medium leading-5 text-ink-secondary">
                  {formatDateTimeIST(selected.shipment?.attempted_at)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink-muted">AWB</dt>
                <dd className="font-mono-tabular font-medium text-ink-secondary">{selected.awb_masked}</dd>
              </div>
            </dl>
          </section>

          <section className="border-b border-line p-4">
            <div className="mb-2.5 flex items-center gap-2">
              <MapPin className="h-4 w-4 text-ink-muted" />
              <h3 className="text-xs font-semibold text-ink-secondary">Pincode serviceability check</h3>
            </div>
            <form onSubmit={handleCheckPincode} className="flex gap-2">
              <Input
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="6-digit pincode"
                maxLength={6}
                className="h-8 flex-1 font-mono-tabular text-xs"
              />
              <Button type="submit" size="sm" variant="secondary" loading={pinChecking} disabled={pinInput.trim().length !== 6}>
                Check
              </Button>
            </form>
            {pinResult && (
              <p className={`mt-2 text-[11px] font-medium ${pinResult.ok ? "text-success-text" : "text-danger-text"}`}>
                {pinResult.text}
              </p>
            )}
          </section>

          <section className="border-b border-line p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-accent-strong" />
                <h3 className="text-xs font-semibold text-ink-secondary">TMS write-backs</h3>
              </div>
              {selected.actions.length > 0 && (
                <span className="text-[10px] font-medium text-ink-muted tabular-nums">{selected.actions.length} total</span>
              )}
            </div>
            {selected.actions.length === 0 ? (
              <div className="rounded-[10px] border border-dashed border-line bg-card px-4 py-5 text-center">
                <p className="text-xs font-medium text-ink-muted">No TMS writes yet</p>
                <p className="mt-1 text-[11px] leading-5 text-ink-muted">
                  A write is created only after the customer confirms a supported resolution.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {selected.actions.map((action) => (
                  <ActionCard
                    key={action.id}
                    action={action}
                    retrying={retryingActionId === action.id}
                    onRetry={() => onRetryAction(action.id)}
                  />
                ))}
              </div>
            )}
          </section>

          <section className="p-4">
            <div className="mb-4 flex items-center gap-2">
              <Clock3 className="h-4 w-4 text-ink-muted" />
              <h3 className="text-xs font-semibold text-ink-secondary">Audit timeline</h3>
            </div>
            {selected.timeline.length === 0 ? (
              <p className="text-xs text-ink-muted">No audit events recorded yet.</p>
            ) : (
              <ol className="relative space-y-4 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-hover">
                {[...selected.timeline].reverse().map((event) => (
                  <li key={event.id} className="relative pl-6">
                    <span className="absolute left-0 top-1.5 h-[11px] w-[11px] rounded-full border-2 border-white bg-ink-muted ring-1 ring-line" />
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-[11px] font-semibold text-ink-secondary">{humanize(event.event_type)}</span>
                      <span className="rounded bg-subtle px-1.5 py-0.5 text-[9px] font-medium capitalize text-ink-muted">
                        {event.actor_type}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-5 text-ink-muted">{event.summary}</p>
                    <time className="mt-0.5 block text-[10px] text-ink-muted" dateTime={event.created_at}>
                      {formatDateTimeIST(event.created_at)}
                    </time>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      )}
    </aside>
  );
}
