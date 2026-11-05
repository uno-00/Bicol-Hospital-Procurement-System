"use client";

import { useState, type ReactNode } from "react";
import { CircleDashed, LockKeyhole } from "lucide-react";
import { Button, type ButtonVariant } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { BUDGET_FROM_API } from "@/config/env";
import { runBudgetAction } from "@/lib/api/budget-commands";
import { runTransition } from "@/mock/actions";
import { actorOf, useSession } from "@/mock/session";
import type { MockRecord } from "@/mock/types";
import { evaluateActions, isOutOfReach, stateMeta, type ActionAvailability, type WorkflowActionDef, type WorkflowDef } from "@/mock/workflow";

/** Destructive transitions are outlined on the page; the solid red is kept for the dialog's final confirm. */
function variantOf<R extends MockRecord>(action: WorkflowActionDef<R>): ButtonVariant {
  if (action.variant === "danger") {
    return "danger-outline";
  }

  return action.variant === "secondary" ? "secondary" : "primary";
}

/**
 * What the signed-in person can do next on a record. Permitted actions are
 * buttons; actions held by a business rule or segregation of duties are
 * "Waiting on" rows with the reason. Actions this person can never take here
 * (permission, office scope) are left out.
 */
export function NextStepActions<R extends MockRecord>({
  workflow,
  record,
  onDone,
  extra,
  size = "md",
}: {
  workflow: WorkflowDef<R>;
  record: R;
  onDone?: (toStatus: string) => void;
  /** Non-workflow commands on the same record (e.g. release a commitment), shown beside the buttons. */
  extra?: ReactNode;
  size?: "sm" | "md";
}) {
  const { user } = useSession();
  const toast = useToast();
  const [pending, setPending] = useState<ActionAvailability<R> | null>(null);

  if (!user) {
    return null;
  }

  const availability = evaluateActions(workflow, record, actorOf(user)).filter((item) => !isOutOfReach(item));
  const permitted = availability.filter((item) => item.permitted);
  const waiting = availability.filter((item) => !item.permitted);

  return (
    <div className="space-y-4">
      {permitted.length > 0 || extra ? (
        <div className="flex flex-wrap gap-2">
          {extra}
          {permitted.map((item) => (
            <Button key={item.action.code} size={size} variant={variantOf(item.action)} icon={item.stepUp ? LockKeyhole : undefined} onClick={() => setPending(item)}>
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
                  <p className="text-sm font-medium text-slate-700">{item.action.label}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{item.reasons.join(" ")}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {permitted.length === 0 && waiting.length === 0 && !extra ? <p className="text-sm text-slate-500">No action for you at this stage.</p> : null}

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

          if (BUDGET_FROM_API) {
            const outcome = await runBudgetAction(workflow.collection, record, pending.action.code, reason || undefined);

            if (!outcome.ok) {
              return outcome.error;
            }

            toast.success(pending.action.successMessage ?? `Done. Status: ${stateMeta(workflow, pending.action.to).label}.`);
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
 * The "Next step" card of a budget record: what the current status means,
 * any context the page adds, and the actions. `onDone` runs a transition's
 * recorded follow-ups (ledger postings, replacement CAF, superseding the
 * previous version).
 */
export function BudgetStatusCard<R extends MockRecord>({
  workflow,
  record,
  onDone,
  title = "Next step",
  children,
  extraActions,
}: {
  workflow: WorkflowDef<R>;
  record: R;
  onDone?: (toStatus: string) => void;
  title?: string;
  children?: ReactNode;
  extraActions?: ReactNode;
}) {
  const meta = stateMeta(workflow, record.status);

  return (
    <Card title={title}>
      <div className="space-y-4">
        {meta.description ? <p className="text-sm text-slate-600">{meta.description}</p> : null}
        {children}
        <NextStepActions workflow={workflow} record={record} onDone={onDone} extra={extraActions} />
      </div>
    </Card>
  );
}
