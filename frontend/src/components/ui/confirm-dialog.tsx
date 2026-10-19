"use client";

import { BACKEND_ON } from "@/config/env";
import { apiPost, errorMessage } from "@/lib/api/client";
import { useState, type ReactNode } from "react";
import { AlertTriangle, Fingerprint } from "lucide-react";
import { Button } from "./button";
import { Field, Input, Textarea } from "./form";
import { Modal } from "./modal";

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  /** Return an error message to keep the dialog open, or nothing to close it. */
  onConfirm: (input: { reason: string }) => string | void | Promise<string | void>;
  title: ReactNode;
  message?: ReactNode;
  confirmLabel?: string;
  tone?: "primary" | "danger";
  requireReason?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  /** Ask the user to re-confirm their identity (docs/10 §3 step-up actions). */
  stepUp?: boolean;
  children?: ReactNode;
}

/** The demo password for every sample account; the real app re-authenticates against the identity provider. */
export const DEMO_PASSWORD = "password";

export function ConfirmDialog(props: ConfirmDialogProps) {
  if (!props.open) {
    return null;
  }

  // Mounting a fresh body each time the dialog opens resets its fields.
  return <ConfirmDialogBody {...props} />;
}

function ConfirmDialogBody({
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = "Confirm",
  tone = "primary",
  requireReason = false,
  reasonLabel = "Reason",
  reasonPlaceholder = "Explain the reason. It is recorded in the audit trail.",
  stepUp = false,
  children,
}: ConfirmDialogProps) {
  const [reason, setReason] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (requireReason && reason.trim().length < 5) {
      setReasonError("Please give a reason (at least 5 characters).");
      return;
    }

    if (stepUp && !BACKEND_ON && password !== DEMO_PASSWORD) {
      setError("That password is incorrect. Please try again.");
      return;
    }

    setBusy(true);

    if (stepUp && BACKEND_ON) {
      // The backend confirms the password and records the step-up (ADR-013 interim provider).
      try {
        await apiPost("/auth/step-up", { password });
      } catch (stepUpError) {
        setBusy(false);
        setError(errorMessage(stepUpError));
        return;
      }
    }

    const result = await Promise.resolve(onConfirm({ reason: reason.trim() })).finally(() => setBusy(false));

    if (typeof result === "string") {
      setError(result);
      return;
    }

    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={tone === "danger" ? "danger" : "primary"} onClick={() => void submit()} disabled={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {tone === "danger" ? (
          <div className="flex items-start gap-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>This action is recorded permanently and cannot be undone. Corrections are made by a new, superseding record.</span>
          </div>
        ) : null}
        {message ? <div className="text-sm text-slate-600">{message}</div> : null}
        {children}
        {requireReason ? (
          <Field label={reasonLabel} required error={reasonError}>
            <Textarea
              value={reason}
              rows={3}
              placeholder={reasonPlaceholder}
              invalid={reasonError !== null}
              onChange={(event) => {
                setReason(event.target.value);
                setReasonError(null);
              }}
            />
          </Field>
        ) : null}
        {stepUp ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
            <div className="flex items-start gap-3">
              <Fingerprint className="mt-0.5 size-5 shrink-0 text-slate-600" aria-hidden />
              <div className="flex-1 space-y-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900">Confirm it&apos;s you</p>
                  <p className="text-xs text-slate-800">This is a high-risk action. Re-enter your password to continue.</p>
                </div>
                <Input
                  type="password"
                  autoComplete="current-password"
                  placeholder="Password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setError(null);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      submit();
                    }
                  }}
                />
              </div>
            </div>
          </div>
        ) : null}
        {error ? (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
