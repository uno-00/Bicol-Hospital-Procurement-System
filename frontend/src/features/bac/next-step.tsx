"use client";

import { useState } from "react";
import { CircleDashed, LockKeyhole } from "lucide-react";
import { Button, type ButtonSize, type ButtonVariant } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { runBacAction } from "@/lib/api/procurement-commands";
import { runTransition } from "@/mock/actions";
import { actorOf, useSession } from "@/mock/session";
import type { MockRecord } from "@/mock/types";
import { evaluateActions, isOutOfReach, stateMeta, type ActionAvailability, type WorkflowActionDef, type WorkflowDef } from "@/mock/workflow";

/** Destructive actions are outlined on the page; solid red is kept for the confirm dialog. */
function variantOf<R extends MockRecord>(action: WorkflowActionDef<R>): ButtonVariant {
  if (action.variant === "danger") {
    return "danger-outline";
  }

  return action.variant === "secondary" ? "secondary" : "primary";
}

/**
 * What the viewer can do next on a record. Actions only someone else can take are
 * hidden; actions held back by a business gate or segregation of duties are listed
 * as "Waiting on" rows with the reason.
 */
export function NextStepActions<R extends MockRecord>({
  workflow,
  record,
  onDone,
  size = "md",
}: {
  workflow: WorkflowDef<R>;
  record: R;
  onDone?: (toStatus: string) => void;
  size?: ButtonSize;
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
      {permitted.length > 0 ? (
        <div className="flex flex-wrap gap-2">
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

      {availability.length === 0 ? <p className="text-sm text-slate-500">No action for you at this stage.</p> : null}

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

          if (PROCUREMENT_FROM_API) {
            // Connected mode: the backend runs the step and its checks.
            const outcome = await runBacAction(workflow.collection, record as unknown as Parameters<typeof runBacAction>[1], pending.action.code, reason || undefined);

            if (!outcome.ok) {
              return outcome.error;
            }

            toast.success(pending.action.successMessage ?? `${pending.action.label} recorded.`);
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

/** The "Next step" card of a record page: what the current status means and what the viewer can do. */
export function NextStepCard<R extends MockRecord>({
  workflow,
  record,
  onDone,
  title = "Next step",
}: {
  workflow: WorkflowDef<R>;
  record: R;
  onDone?: (toStatus: string) => void;
  title?: string;
}) {
  const description = stateMeta(workflow, record.status).description;

  return (
    <Card title={title}>
      <div className="space-y-4">
        {description ? <p className="text-sm text-slate-600">{description}</p> : null}
        <NextStepActions workflow={workflow} record={record} onDone={onDone} />
      </div>
    </Card>
  );
}

/** The same next step, as a compact section for side drawers. */
export function NextStepSection<R extends MockRecord>({ workflow, record, onDone }: { workflow: WorkflowDef<R>; record: R; onDone?: (toStatus: string) => void }) {
  const description = stateMeta(workflow, record.status).description;

  return (
    <section className="rounded-lg border border-slate-200 p-4" aria-label="Next step">
      <h3 className="text-sm font-semibold text-slate-900">Next step</h3>
      {description ? <p className="mt-1 text-sm text-slate-600">{description}</p> : null}
      <div className="mt-3">
        <NextStepActions workflow={workflow} record={record} onDone={onDone} size="sm" />
      </div>
    </section>
  );
}
