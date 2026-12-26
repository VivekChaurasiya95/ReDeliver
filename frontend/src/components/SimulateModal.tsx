"use client";

import { FlaskConical, KeyRound } from "lucide-react";
import { Alert, Button, Dialog, Field, Input } from "@/components/ui";

interface SimulateModalProps {
  open: boolean;
  awb: string;
  tmsKey: string;
  busy: boolean;
  error?: string | null;
  onAwbChange: (value: string) => void;
  onTmsKeyChange: (value: string) => void;
  onClose: () => void;
  onSubmit: (event: React.FormEvent) => void;
}

export function SimulateModal({
  open,
  awb,
  tmsKey,
  busy,
  error,
  onAwbChange,
  onTmsKeyChange,
  onClose,
  onSubmit,
}: SimulateModalProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Start a test conversation"
      description="Load an AWB from the Dellivery TMS sandbox and exercise the customer journey."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="simulate-conversation-form" variant="primary" loading={busy} icon={<FlaskConical className="h-4 w-4" />}>
            Start test
          </Button>
        </>
      }
    >
      <form id="simulate-conversation-form" onSubmit={onSubmit} className="space-y-4">
        {error && <Alert tone="danger" title="Could not start the conversation">{error}</Alert>}
        <Alert tone="warning" title="Sandbox integration">
          This test uses the real conversation workflow and can write to the configured TMS sandbox. It is not a dry run.
        </Alert>
        <Field label="AWB number" htmlFor="simulate-awb" required>
          <Input
            id="simulate-awb"
            required
            value={awb}
            onChange={(event) => onAwbChange(event.target.value)}
            placeholder="e.g. DLVS92A3CDC5"
            className="font-mono-tabular"
            autoFocus
          />
        </Field>
        <Field
          label="TMS API key"
          htmlFor="simulate-tms-key"
          hint="Optional when the server has a default"
        >
          <div className="relative">
            <KeyRound className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-ink-muted" />
            <Input
              id="simulate-tms-key"
              type="password"
              value={tmsKey}
              onChange={(event) => onTmsKeyChange(event.target.value)}
              placeholder="Bearer token for this test"
              className="pl-9"
              autoComplete="off"
            />
          </div>
          <p className="mt-1.5 text-[11px] leading-5 text-ink-muted">
            The key is held in memory for this session and is never stored in local storage.
          </p>
        </Field>
      </form>
    </Dialog>
  );
}
