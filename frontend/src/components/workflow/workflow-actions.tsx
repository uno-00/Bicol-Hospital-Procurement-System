"use client";

import { useState } from "react";
import { CircleSlash, Info, LockKeyhole } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { runTransition } from "@/mock/actions";
import { actorOf, useSession } from "@/mock/session";
import type { MockRecord } from "@/mock/types";
import { evaluateActions, stateMeta, type ActionAvailability, type WorkflowDef } from "@/mock/workflow";

export function WorkflowStatusBadge<R extends MockRecord>({ workflow, status, size = "sm" }: { workflow: WorkflowDef<R>; status: string; size?: "sm" | "md" }) {
  const meta = stateMeta(workflow, status);

  return <StatusBadge label={meta.label} tone={meta.tone} size={size} />;
}

/**
 * Buttons for the actions available from the record's status. Permitted
 * actions are shown as buttons; actions the user cannot take are listed with
 * the reason (permission, scope, segregation of duties, business gate).
 */
export function WorkflowActions<R extends MockRecord>({
  workflow,
  record,
  onDone,
  showBlocked = true,
  size = "md",
}: {
  workflow: WorkflowDef<R>;
  record: R;
  onDone?: (toStatus: string) => void;
  showBlocked?: boolean;
  size?: "sm" | "md";
}) {
  const { user } = useSession();
  const toast = useToast();
  const [pending, setPending] = useState<ActionAvailability<R> | null>(null);

  if (!user) {
    return null;
  }

  const availability = evaluateActions(workflow, record, actorOf(user));
  const permitted = availability.filter((item) => item.permitted);
  const blocked = availability.filter((item) => !item.permitted);

  return (
    <div className="space-y-3">
      {permitted.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {permitted.map((item) => (
            <Button
              key={item.action.code}
              size={size}
              variant={item.action.variant === "danger" ? "danger" : item.action.variant === "secondary" ? "secondary" : "primary"}
              icon={item.stepUp ? LockKeyhole : undefined}
              onClick={() => setPending(item)}
            >
              {item.action.label}
            </Button>
          ))}
        </div>
      ) : null}

      {showBlocked && blocked.length > 0 ? (
        <ul className="space-y-2">
          {blocked.map((item) => (
            <li key={item.action.code} className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              <CircleSlash className="mt-0.5 size-3.5 shrink-0 text-slate-400" aria-hidden />
              <span>
                <span className="font-medium text-slate-700">{item.action.label}</span> — {item.reasons.join(" ")}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {availability.length === 0 ? <p className="text-sm text-slate-500">No further actions are available from this status.</p> : null}

      <ConfirmDialog
        open={pending !== null}
        onClose={() => setPending(null)}
        title={pending?.action.confirmTitle ?? `${pending?.action.label ?? ""}?`}
        message={pending?.action.confirmMessage}
        confirmLabel={pending?.action.label}
        tone={pending?.action.variant === "danger" ? "danger" : "primary"}
        requireReason={pending?.action.requiresReason}
        reasonLabel={pending?.action.reasonLabel}
        stepUp={pending?.stepUp}
        onConfirm={({ reason }) => {
          if (!pending) {
            return;
          }

          const result = runTransition(workflow, record.id, pending.action.code, actorOf(user), reason);

          if (!result.ok) {
            return result.reasons.join(" ");
          }

          toast.success(result.message);
          onDone?.(result.toStatus);
        }}
      />
    </div>
  );
}

/** Side panel for detail pages: current status, what it means, and the actions. */
export function WorkflowPanel<R extends MockRecord>({ workflow, record, title = "Status & actions" }: { workflow: WorkflowDef<R>; record: R; title?: string }) {
  const meta = stateMeta(workflow, record.status);

  return (
    <Card title={title}>
      <div className="space-y-4">
        <div>
          <WorkflowStatusBadge workflow={workflow} status={record.status} size="md" />
          {meta.description ? <p className="mt-2 text-sm text-slate-600">{meta.description}</p> : null}
        </div>
        <WorkflowActions workflow={workflow} record={record} />
        <p className="flex items-start gap-1.5 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          Actions appear according to your role, office scope and the record&apos;s status. Every action is recorded in the history and audit trail.
        </p>
      </div>
    </Card>
  );
}
