"use client";

import { useState, type ReactNode } from "react";
import { CircleDashed, LockKeyhole } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Button, type ButtonVariant } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { runTransition } from "@/mock/actions";
import { actorOf, useSession } from "@/mock/session";
import type { MockRecord } from "@/mock/types";
import { evaluateActions, isOutOfReach, stateMeta, type ActionAvailability, type WorkflowDef } from "@/mock/workflow";

/** Shown in a "Next step" card when nothing is left for the signed-in person. */
export const NO_ACTION_TEXT = "No action for you at this stage.";

export function WorkflowStatusBadge<R extends MockRecord>({ workflow, status, size = "sm" }: { workflow: WorkflowDef<R>; status: string; size?: "sm" | "md" }) {
  const meta = stateMeta(workflow, status);

  return <StatusBadge label={meta.label} tone={meta.tone} size={size} />;
}

/** One solid primary per group; destructive actions are outlined on the page (the dialog's final confirm stays solid red). */
function buttonVariant<R extends MockRecord>(item: ActionAvailability<R>, primary: ActionAvailability<R> | undefined): ButtonVariant {
  if (item.action.variant === "danger") {
    return "danger-outline";
  }

  return item === primary ? "primary" : "secondary";
}

/**
 * The actions the signed-in person can take from the record's status, as
 * buttons, and the ones waiting on a business gate or segregation of duties, as
 * quiet "Waiting on" rows. Actions blocked only by who the person is (missing
 * permission, platform-admin rule, office scope) are not shown.
 */
export function WorkflowActions<R extends MockRecord>({
  workflow,
  record,
  onDone,
  showBlocked = true,
  size = "md",
  emptyText = NO_ACTION_TEXT,
  runAction,
}: {
  workflow: WorkflowDef<R>;
  record: R;
  onDone?: (toStatus: string) => void;
  /** Sends the action to the backend instead of the in-browser store; returns a refusal message, if any. */
  runAction?: (actionCode: string, reason: string) => Promise<string | void>;
  /** List actions waiting on a gate or segregation of duties. */
  showBlocked?: boolean;
  size?: "sm" | "md";
  /** Shown when nothing is left for this person; pass null to show nothing. */
  emptyText?: ReactNode;
}) {
  const { user } = useSession();
  const toast = useToast();
  const [pending, setPending] = useState<ActionAvailability<R> | null>(null);

  if (!user) {
    return null;
  }

  const availability = evaluateActions(workflow, record, actorOf(user));
  const permitted = availability.filter((item) => item.permitted);
  const waiting = showBlocked ? availability.filter((item) => !item.permitted && !isOutOfReach(item)) : [];
  const primary = permitted.find((item) => item.action.variant !== "danger" && item.action.variant !== "secondary");

  if (permitted.length === 0 && waiting.length === 0 && pending === null) {
    return emptyText === null ? null : <p className="text-sm text-slate-500">{emptyText}</p>;
  }

  return (
    <div className="space-y-4">
      {permitted.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {permitted.map((item) => (
            <Button
              key={item.action.code}
              size={size}
              variant={buttonVariant(item, primary)}
              icon={item.stepUp ? LockKeyhole : undefined}
              title={item.stepUp ? "You will be asked to confirm your password" : undefined}
              onClick={() => setPending(item)}
            >
              {item.action.label}
            </Button>
          ))}
        </div>
      ) : null}

      {waiting.length > 0 ? (
        <div>
          <p className="text-xs font-medium text-slate-500">Waiting on</p>
          <ul className="mt-2 space-y-2.5">
            {waiting.map((item) => (
              <li key={item.action.code} className="flex items-start gap-2">
                <CircleDashed className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
                <div className="min-w-0">
                  <p className="text-sm text-slate-700">{item.action.label}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{item.reasons.join(" ")}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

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
        onConfirm={async ({ reason }) => {
          if (!pending) {
            return;
          }

          if (runAction) {
            const refusal = await runAction(pending.action.code, reason);

            if (refusal) {
              return refusal;
            }

            toast.success(pending.action.successMessage ?? pending.action.label);
            onDone?.(pending.action.to);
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

/**
 * The "Next step" card for record pages: what the current status means, then
 * the actions. The status itself is shown in the page header, not here.
 */
export function WorkflowPanel<R extends MockRecord>({
  workflow,
  record,
  title = "Next step",
  onDone,
  children,
  runAction,
}: {
  workflow: WorkflowDef<R>;
  record: R;
  title?: string;
  onDone?: (toStatus: string) => void;
  /** See WorkflowActions. */
  runAction?: (actionCode: string, reason: string) => Promise<string | void>;
  /** Extra content between the status description and the actions (e.g. a readiness check). */
  children?: ReactNode;
}) {
  const meta = stateMeta(workflow, record.status);

  return (
    <Card title={title}>
      <div className="space-y-4">
        {meta.description ? <p className="text-sm text-slate-600">{meta.description}</p> : null}
        {children}
        <WorkflowActions workflow={workflow} record={record} onDone={onDone} runAction={runAction} />
      </div>
    </Card>
  );
}
