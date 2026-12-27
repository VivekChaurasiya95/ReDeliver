"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlaskConical, KeyRound, RefreshCw } from "lucide-react";
import { ConversationPane } from "@/components/ConversationPane";
import { InspectorPanel } from "@/components/InspectorPanel";
import { KpiStrip } from "@/components/KpiStrip";
import { QueueRail } from "@/components/QueueRail";
import { useOpsSession } from "@/components/ops/OpsSessionContext";
import { Alert, Button, Dialog, Field, IconButton, Input } from "@/components/ui";
import { useToast } from "@/components/ui";
import { playVoiceReply } from "@/components/VoiceRecorderButton";
import { ApiError, API_BASE, opsApi } from "@/lib/api";
import { formatRelativeTime, isRecent } from "@/lib/format";
import { canSendHumanMessage, matchesQueueView, type QueueView } from "@/lib/workflow";
import type {
  BrandItem,
  ConversationDetail,
  MetricsSummary,
  PollerStatus,
  ShipmentItem,
} from "@/types/ops";

function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return "Sign in as an operator or configure a valid operations key to load this workspace.";
    return error.message;
  }
  return "Something went wrong while loading this data.";
}

export default function OpsConsolePage() {
  const { opsKey, operator } = useOpsSession();
  const { notify } = useToast();

  const [shipments, setShipments] = useState<ShipmentItem[]>([]);
  const [metrics, setMetrics] = useState<MetricsSummary | null>(null);
  const [poller, setPoller] = useState<PollerStatus | null>(null);
  const [brands, setBrands] = useState<BrandItem[]>([]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<ConversationDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [awbFilter, setAwbFilter] = useState("");
  const [reasonFilter, setReasonFilter] = useState("");
  const [langFilter, setLangFilter] = useState("");
  const [brandFilter, setBrandFilter] = useState("");
  const [queueView, setQueueView] = useState<QueueView>("attention");

  const [queueLoading, setQueueLoading] = useState(true);
  const [metricsLoading, setMetricsLoading] = useState(true);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [metricsError, setMetricsError] = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);

  const [composerInput, setComposerInput] = useState("");
  const [sending, setSending] = useState(false);
  const [callingVoice, setCallingVoice] = useState(false);
  const [takingOver, setTakingOver] = useState(false);
  const [retryingActionId, setRetryingActionId] = useState<string | null>(null);

  const [mobileTab, setMobileTab] = useState<"queue" | "chat" | "inspector">("queue");
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [syncKey, setSyncKey] = useState("");
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const detailRequest = useRef(0);
  const initialSelectionDone = useRef(false);

  const loadConversation = useCallback(
    async (
      conversationId: string,
      options: { updateUrl?: boolean; openMobile?: boolean; silent?: boolean; preserveDraft?: boolean } = {}
    ) => {
      const requestId = ++detailRequest.current;
      if (!options.silent) {
        setDetailLoading(true);
        setSelected(null);
      }
      setDetailError(null);
      setSelectedId(conversationId);
      if (!options.preserveDraft) setComposerInput("");
      if (options.openMobile) setMobileTab("chat");
      if (options.updateUrl !== false) {
        window.history.replaceState(null, "", `/ops?case=${encodeURIComponent(conversationId)}`);
      }

      try {
        const detail = await opsApi.getConversation(conversationId, opsKey);
        if (detailRequest.current !== requestId) return;
        setSelected(detail);
      } catch (error) {
        if (detailRequest.current !== requestId) return;
        setSelected(null);
        setDetailError(errorText(error));
      } finally {
        if (detailRequest.current === requestId) setDetailLoading(false);
      }
    },
    [opsKey]
  );

  const loadQueue = useCallback(
    async (silent = false) => {
      if (!silent) setQueueLoading(true);
      try {
        const data = await opsApi.listShipments(
          {
            awb: awbFilter.trim(),
            reason_code: reasonFilter,
            language: langFilter,
            brand: brandFilter,
            limit: 200,
          },
          opsKey
        );
        const items = data.items || [];
        setShipments(items);
        setQueueError(null);
        setLastRefreshed(new Date());

        if (!initialSelectionDone.current) {
          initialSelectionDone.current = true;
          const urlCase = new URLSearchParams(window.location.search).get("case");
          const candidate = urlCase
            ? items.find((item) => item.conversation_id === urlCase)
            : items.find((item) => item.conversation_id && matchesQueueView(item, queueView));
          if (candidate?.conversation_id) {
            loadConversation(candidate.conversation_id, { updateUrl: !urlCase, openMobile: false });
          }
        }
      } catch (error) {
        setQueueError(errorText(error));
      } finally {
        setQueueLoading(false);
      }
    },
    [awbFilter, reasonFilter, langFilter, brandFilter, queueView, opsKey, loadConversation]
  );

  const loadMetrics = useCallback(async () => {
    try {
      const data = await opsApi.getMetrics({ brand: brandFilter }, opsKey);
      setMetrics(data);
      setMetricsError(null);
    } catch (error) {
      setMetricsError(errorText(error));
    } finally {
      setMetricsLoading(false);
    }
  }, [brandFilter, opsKey]);

  const loadPoller = useCallback(async () => {
    try {
      setPoller(await opsApi.getPollerStatus(opsKey));
    } catch {
      // Poller status is secondary. Keep the last known value and avoid blocking the queue.
    }
  }, [opsKey]);

  const loadBrands = useCallback(async () => {
    try {
      const data = await opsApi.listBrands(opsKey);
      setBrands(data.items || []);
    } catch {
      // The queue still works with an empty brand filter if this secondary request fails.
    }
  }, [opsKey]);

  const refreshWorkspace = useCallback(
    async (silent = true) => {
      await Promise.all([
        loadQueue(silent),
        loadMetrics(),
        loadPoller(),
        loadBrands(),
      ]);
    },
    [loadQueue, loadMetrics, loadPoller, loadBrands]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      refreshWorkspace(false);
    }, awbFilter ? 300 : 0);
    return () => window.clearTimeout(timer);
  }, [refreshWorkspace, awbFilter]);

  useEffect(() => {
    const urlCase = new URLSearchParams(window.location.search).get("case");
    if (!urlCase) return;
    initialSelectionDone.current = true;
    loadConversation(urlCase, { updateUrl: false, openMobile: false });
  }, [loadConversation]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      loadQueue(true);
      loadMetrics();
      loadPoller();
    }, 45000);
    return () => window.clearInterval(interval);
  }, [loadQueue, loadMetrics, loadPoller]);

  // Real-time Server-Sent Events (SSE) stream for instant message & TMS updates
  useEffect(() => {
    if (typeof EventSource === "undefined") return;
    const source = new EventSource(`${API_BASE}/api/ops/events`, { withCredentials: true });
    const handleUpdate = (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data) as { conversation_id?: string };
        loadQueue(true);
        loadMetrics();
        if (data.conversation_id && data.conversation_id === selectedId) {
          loadConversation(data.conversation_id, { updateUrl: false, silent: true, preserveDraft: true });
        }
      } catch {
        // Ignore malformed keepalive frames
      }
    };
    source.addEventListener("update", handleUpdate);
    return () => {
      source.removeEventListener("update", handleUpdate);
      source.close();
    };
  }, [selectedId, loadQueue, loadMetrics, loadConversation]);

  async function handleTakeover(takeover: boolean) {
    if (!selected || takingOver) return;
    setTakingOver(true);
    try {
      if (takeover) {
        await opsApi.takeover(selected.conversation_id, opsKey);
        notify({
          tone: "success",
          title: "Human control enabled",
          description: "AI replies and reminders are paused. You can now send a customer-visible reply.",
        });
      } else {
        await opsApi.release(selected.conversation_id, opsKey);
        notify({
          tone: "success",
          title: "Returned to automation",
          description: "ReDeliver will handle future customer replies. The release was added to the audit timeline.",
        });
      }
      await Promise.all([
        loadConversation(selected.conversation_id, { updateUrl: false, silent: true, preserveDraft: true }),
        loadQueue(true),
      ]);
    } catch (error) {
      notify({ tone: "error", title: takeover ? "Could not take over" : "Could not return to AI", description: errorText(error) });
    } finally {
      setTakingOver(false);
    }
  }

  async function handleSendMessage(event: React.FormEvent) {
    event.preventDefault();
    if (!selected || !composerInput.trim() || sending) return;
    if (!canSendHumanMessage(selected.state, selected.human_takeover, selected.opted_out)) {
      notify({
        tone: "error",
        title: "Message not sent",
        description: "Take over the conversation before sending a human reply. Closed and opted-out cases are read-only.",
      });
      return;
    }

    const text = composerInput.trim();
    setSending(true);
    try {
      await opsApi.sendHumanMessage(selected.conversation_id, text, opsKey);
      setComposerInput("");
      await Promise.all([
        loadConversation(selected.conversation_id, { updateUrl: false, silent: true, preserveDraft: true }),
        loadQueue(true),
      ]);
    } catch (error) {
      notify({ tone: "error", title: "Message not sent", description: errorText(error) });
    } finally {
      setSending(false);
    }
  }

  async function handleSendVoice(payload: { blob: Blob | null; transcript: string; languageHint: string }) {
    if (!selected || sending) return;
    if (!canSendHumanMessage(selected.state, selected.human_takeover, selected.opted_out)) {
      notify({
        tone: "info",
        title: "Voice message not sent",
        description: "Take over the conversation before sending a human voice reply.",
      });
      return;
    }
    setSending(true);
    try {
      await opsApi.sendOperatorVoice(selected.conversation_id, payload, opsKey);
      await Promise.all([
        loadConversation(selected.conversation_id, { updateUrl: false, silent: true, preserveDraft: true }),
        loadQueue(true),
      ]);
      notify({
        tone: "success",
        title: "Voice reply sent",
        description: "Delivered to the conversation and WhatsApp channel (when configured).",
      });
    } catch (error) {
      notify({ tone: "error", title: "Voice message not sent", description: errorText(error) });
    } finally {
      setSending(false);
    }
  }

  async function handleVoiceCall() {
    if (!selected || callingVoice) return;
    setCallingVoice(true);
    try {
      const res = await opsApi.triggerOutboundVoiceCall(selected.conversation_id, opsKey);
      notify({
        tone: "success",
        title: `Outbound AI voice call (${res.language})`,
        description: res.provider === "twilio"
          ? `Placed live Twilio call (${res.call_sid || "queued"}).`
          : "Generated localized voice call audio.",
      });
      await loadConversation(selected.conversation_id, { updateUrl: false, silent: true, preserveDraft: true });
      await playVoiceReply({
        audio_base64: res.audio_base64,
        mime_type: res.mime_type,
        text: res.script,
        language: res.language,
      });
    } catch (error) {
      notify({ tone: "error", title: "Voice call failed", description: errorText(error) });
    } finally {
      setCallingVoice(false);
    }
  }

  async function handleRetryAction(actionId: string) {
    if (!selected || retryingActionId) return;
    setRetryingActionId(actionId);
    try {
      const result = await opsApi.retryAction(actionId, opsKey);
      await Promise.all([
        loadConversation(selected.conversation_id, { updateUrl: false, silent: true, preserveDraft: true }),
        loadQueue(true),
      ]);
      const succeeded = result.status === "SUCCEEDED" || result.status === "RECONCILED";
      notify({
        tone: succeeded ? "success" : "info",
        title: succeeded ? "TMS write confirmed" : `TMS write is ${result.status.toLowerCase()}`,
        description: succeeded
          ? "The TMS accepted the update. Review the case state and audit timeline for the latest outcome."
          : "The write is not confirmed. The original idempotency key was reused; review the action before trying again.",
      });
    } catch (error) {
      notify({ tone: "error", title: "TMS retry failed", description: errorText(error) });
    } finally {
      setRetryingActionId(null);
    }
  }

  async function handleSync(event: React.FormEvent) {
    event.preventDefault();
    if (syncing) return;
    setSyncing(true);
    setSyncError(null);
    try {
      const result = await opsApi.triggerPoller(syncKey, opsKey);
      setSyncOpen(false);
      setSyncKey("");
      notify({
        tone: "success",
        title: "NDR feed synchronized",
        description: `${result.ingested_count} open NDR record${result.ingested_count === 1 ? "" : "s"} ingested or refreshed.`,
      });
      await refreshWorkspace(true);
    } catch (error) {
      setSyncError(errorText(error));
    } finally {
      setSyncing(false);
    }
  }

  async function handleSelectShipment(shipment: ShipmentItem) {
    if (shipment.conversation_id) {
      loadConversation(shipment.conversation_id, { openMobile: true });
      return;
    }
    try {
      const res = await opsApi.contactShipment(shipment.shipment_id, opsKey);
      notify({
        tone: "success",
        title: "Outreach initiated",
        description: `Started conversation for ${shipment.awb_masked}.`,
      });
      await loadQueue(true);
      loadConversation(res.conversation_id, { openMobile: true });
    } catch (error) {
      notify({ tone: "error", title: "Could not start outreach", description: errorText(error) });
    }
  }

  const canSync = !operator || operator.role === "ops_lead";
  const pollerFresh = isRecent(poller?.last_success_at, 5);

  return (
    <div className="flex min-h-[calc(100dvh-64px)] flex-col p-3 sm:p-4 lg:h-[calc(100dvh-64px)] lg:overflow-hidden">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-2.5 py-1 text-[11px] font-medium text-ink-muted">
          <span className={`h-1.5 w-1.5 rounded-full ${pollerFresh ? "bg-success-text" : poller?.last_success_at ? "bg-warning-text" : "bg-ink-muted"}`} />
          {poller?.last_success_at
            ? `${pollerFresh ? "Feed synced" : "Feed stale"} ${formatRelativeTime(poller.last_success_at)}`
            : "Feed not synced"}
          {poller?.environment && ` · ${poller.environment}`}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/ops/performance"
            className="focus-ring inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-ink-secondary transition hover:bg-card hover:text-accent-strong"
          >
            View performance ↗
          </Link>
          <Link
            href="/ops/simulator"
            className="focus-ring inline-flex items-center justify-center gap-1.5 rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-semibold text-ink-secondary transition-colors hover:bg-hover"
          >
            <FlaskConical className="h-3.5 w-3.5" />
            Test conversation
          </Link>
          {canSync && (
            <Button size="sm" variant="primary" icon={<RefreshCw className="h-3.5 w-3.5" />} onClick={() => setSyncOpen(true)}>
              Sync NDRs
            </Button>
          )}
        </div>
      </div>

      <KpiStrip metrics={metrics} loading={metricsLoading} error={metricsError} />

      <div className="mb-3 grid grid-cols-3 gap-1 rounded-[10px] border border-line bg-card p-1 lg:hidden" role="tablist" aria-label="Workspace panels">
        {([
          ["queue", "Queue"],
          ["chat", "Conversation"],
          ["inspector", "Details"],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={mobileTab === id}
            onClick={() => setMobileTab(id)}
            className={`focus-ring rounded-lg px-2 py-2 text-xs font-semibold ${
              mobileTab === id ? "bg-accent text-accent-ink" : "text-ink-muted hover:bg-subtle"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid min-h-[560px] flex-1 grid-cols-1 gap-4 lg:min-h-0 lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)_360px]">
        <div className={`${mobileTab === "queue" ? "block" : "hidden"} min-h-0 lg:block`}>
          <QueueRail
            shipments={shipments}
            brands={brands}
            selectedConvId={selectedId}
            awbFilter={awbFilter}
            reasonFilter={reasonFilter}
            langFilter={langFilter}
            brandFilter={brandFilter}
            view={queueView}
            loading={queueLoading}
            error={queueError}
            lastRefreshed={lastRefreshed}
            onAwbChange={setAwbFilter}
            onReasonChange={setReasonFilter}
            onLangChange={setLangFilter}
            onBrandChange={setBrandFilter}
            onViewChange={setQueueView}
            onSelect={handleSelectShipment}
            onRefresh={() => refreshWorkspace(false)}
          />
        </div>

        <div className={`${mobileTab === "chat" ? "block" : "hidden"} min-h-0 lg:block`}>
          <ConversationPane
            selected={selected}
            loading={detailLoading}
            error={detailError}
            composerInput={composerInput}
            sending={sending}
            takingOver={takingOver}
            onComposerInputChange={setComposerInput}
            onSend={handleSendMessage}
            onSendVoice={handleSendVoice}
            onVoiceCall={handleVoiceCall}
            callingVoice={callingVoice}
            onTakeover={handleTakeover}
            onRetryLoad={() => selectedId && loadConversation(selectedId, { updateUrl: false })}
            onOpenInspector={() => {
              if (window.innerWidth < 1024) setMobileTab("inspector");
              else setInspectorOpen(true);
            }}
          />
        </div>

        <div className={`${mobileTab === "inspector" ? "block" : "hidden"} min-h-0 lg:hidden xl:block`}>
          <InspectorPanel
            selected={selected}
            retryingActionId={retryingActionId}
            onRetryAction={handleRetryAction}
            opsKey={opsKey}
          />
        </div>
      </div>

      {inspectorOpen && (
        <div className="fixed inset-0 z-50 hidden lg:block xl:hidden">
          <button
            type="button"
            aria-label="Close case details"
            className="absolute inset-0 bg-[var(--overlay)]/45"
            onClick={() => setInspectorOpen(false)}
          />
          <div className="absolute inset-y-0 right-0 w-full max-w-[390px] bg-card p-3 shadow-2xl">
            <InspectorPanel
              selected={selected}
              retryingActionId={retryingActionId}
              onRetryAction={handleRetryAction}
              onClose={() => setInspectorOpen(false)}
            />
          </div>
        </div>
      )}

      <Dialog
        open={syncOpen}
        onClose={() => {
          setSyncOpen(false);
          setSyncError(null);
        }}
        title="Synchronize the NDR feed"
        description="Fetch the latest open delivery exceptions from Dellivery TMS. Existing shipment records are refreshed by their unique identifiers."
        footer={
          <>
            <Button variant="secondary" onClick={() => setSyncOpen(false)}>Cancel</Button>
            <Button type="submit" form="sync-ndr-form" variant="primary" loading={syncing} icon={<RefreshCw className="h-4 w-4" />}>
              Sync now
            </Button>
          </>
        }
      >
        <form id="sync-ndr-form" onSubmit={handleSync} className="space-y-4">
          {syncError && <Alert tone="danger" title="Synchronization failed">{syncError}</Alert>}
          <Alert tone="info">
            The TMS key is used only for this request. Leave it blank to use the server’s configured development credential.
          </Alert>
          <Field label="TMS API key" htmlFor="sync-tms-key" hint="Optional">
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-ink-muted" />
              <Input
                id="sync-tms-key"
                type="password"
                value={syncKey}
                onChange={(event) => setSyncKey(event.target.value)}
                placeholder="Bearer token for this sync"
                className="pl-9"
                autoComplete="off"
              />
            </div>
          </Field>
        </form>
      </Dialog>
    </div>
  );
}
