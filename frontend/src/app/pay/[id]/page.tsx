"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { CheckCircle2, CreditCard, Lock, ShieldCheck } from "lucide-react";
import { Brand } from "@/components/Brand";
import { Alert, Button, Card } from "@/components/ui";
import { API_BASE, opsApi } from "@/lib/api";

export default function SandboxPaymentPage() {
  const params = useParams<{ id: string }>();
  const conversationId = params?.id || "";
  const [awbMasked, setAwbMasked] = useState<string>("");
  const [status, setStatus] = useState<"loading" | "ready" | "paying" | "paid" | "error">("loading");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!conversationId) return;
    opsApi
      .getPublicConversation(conversationId)
      .then((conv) => {
        setAwbMasked(conv.awb_masked);
        setStatus(conv.outcome === "prepaid" && conv.state === "RESOLVED" ? "paid" : "ready");
      })
      .catch(() => {
        setError("Payment link not found or expired.");
        setStatus("error");
      });
  }, [conversationId]);

  async function handlePayNow() {
    setStatus("paying");
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/webhooks/payment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference_id: conversationId, status: "paid" }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || "Payment confirmation failed.");
      }
      setStatus("paid");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment failed.");
      setStatus("ready");
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12 text-ink">
      <div className="mb-6">
        <Brand href="/" subtitle="Prepaid conversion checkout" />
      </div>

      <Card className="w-full max-w-md p-6 sm:p-7">
        <div className="flex items-center justify-between border-b border-line pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-soft text-accent-strong">
              <CreditCard className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-semibold text-ink">Switch COD to Prepaid</h1>
              <p className="font-mono-tabular text-[11px] text-ink-muted">
                Order {awbMasked || conversationId.slice(0, 8)}
              </p>
            </div>
          </div>
          <span className="rounded-full bg-subtle px-2.5 py-0.5 text-[10px] font-semibold text-ink-muted">
            UPI Checkout
          </span>
        </div>

        {error && (
          <Alert tone="danger" title="Checkout error" className="mt-4">
            {error}
          </Alert>
        )}

        {status === "loading" && (
          <p className="py-8 text-center text-xs text-ink-muted">Loading order details...</p>
        )}

        {status === "paid" && (
          <div className="py-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-success-bg text-success-text">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-ink">Payment confirmed</h2>
            <p className="mt-1.5 text-xs leading-5 text-ink-muted">
              Your order ({awbMasked}) has been switched to prepaid and updated in the delivery system.
            </p>
            <div className="mt-5">
              <Link
                href={`/ops?case=${encodeURIComponent(conversationId)}`}
                className="text-xs font-semibold text-accent-strong hover:underline"
              >
                View case in Rescue Desk →
              </Link>
            </div>
          </div>
        )}

        {(status === "ready" || status === "paying") && (
          <div className="mt-5 space-y-4">
            <div className="rounded-lg border border-line bg-subtle p-3.5 text-xs text-ink-secondary">
              <div className="flex items-center gap-2 font-semibold text-ink">
                <ShieldCheck className="h-4 w-4 text-accent-strong" />
                Instant UPI / Prepaid Verification
              </div>
              <p className="mt-1.5 text-[11px] leading-5 text-ink-muted">
                Confirming payment switches your Cash-on-Delivery shipment to Prepaid and triggers an automatic TMS update.
              </p>
            </div>

            <Button
              type="button"
              variant="primary"
              size="lg"
              loading={status === "paying"}
              onClick={handlePayNow}
              className="w-full"
            >
              {status === "paying" ? "Confirming UPI payment..." : "Complete UPI Payment"}
            </Button>

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-ink-muted">
              <Lock className="h-3 w-3" />
              <span>Secured sandbox checkout · No card or PAN required</span>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
