"use client";

import { Fragment, useState, type ReactNode } from "react";
import { CircleDashed, LockKeyhole } from "lucide-react";
import { Button, type ButtonVariant } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_API_COLLECTIONS, PROCUREMENT_FROM_API } from "@/config/env";
import { runProcurementAction } from "@/lib/api/procurement-commands";
import { runTransition } from "@/mock/actions";
import { actorOf, useSession } from "@/mock/session";
import type { MockRecord } from "@/mock/types";
import { evaluateActions, isOutOfReach, stateMeta, type ActionAvailability, type WorkflowActionDef, type WorkflowDef } from "@/mock/workflow";

/**
 * Body of a "Next step" card. Workflow actions the viewer can take are buttons;
 * actions blocked by a business gate or segregation of duties are listed as
 * "Waiting on" rows; actions blocked only by who the viewer is are hidden.
 * `before` and `after` add steps rendered by dedicated controls (e.g. resume).
 */

export type NextStepItem = { key: string; button: ReactNode } | { key: string; waiting: { label: string; reason: ReactNode } };

type ButtonItem = Extract<NextStepItem, { button: ReactNode }>;
type WaitingItem = Extract<NextStepItem, { waiting: unknown }>;

const VARIANT_ORDER: Partial<Record<ButtonVariant, number>> = { primary: 0, secondary: 1, "danger-outline": 2 };

function variantOf<R extends MockRecord>(action: WorkflowActionDef<R>): ButtonVariant {
  return action.variant === "danger" ? "danger-outline" : action.variant === "secondary" ? "secondary" : "primary";
}

export function WaitingRow({ label, reason }: { label: string; reason: ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <CircleDashed className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-800">{label}</p>
        <div className="mt-0.5 text-xs text-slate-500">{reason}</div>
      </div>
    </li>
  );
}

export function NextStepActions<R extends MockRecord>({
  workflow,
  record,
  before = [],
  after = [],
  describeWaiting,
}: {
  workflow: WorkflowDef<R>;
  record: R;
  before?: NextStepItem[];
  after?: NextStepItem[];
  /** Replaces the default reason text of a waiting row. */
  describeWaiting?: (availability: ActionAvailability<R>) => ReactNode | undefined;
}) {
  const { user } = useSession();
  const toast = useToast();
  const [pending, setPending] = useState<ActionAvailability<R> | null>(null);

  if (!user) {
    return null;
  }

  const actor = actorOf(user);
  const reachable = evaluateActions(workflow, record, actor).filter((item) => !isOutOfReach(item));
  const permitted = reachable
    .filter((item) => item.permitted)
    .sort((a, b) => (VARIANT_ORDER[variantOf(a.action)] ?? 0) - (VARIANT_ORDER[variantOf(b.action)] ?? 0));
  const blocked = reachable.filter((item) => !item.permitted);

  const items: NextStepItem[] = [
    ...before,
    ...permitted.map((item) => ({
      key: item.action.code,
      button: (
        <Button variant={variantOf(item.action)} icon={item.stepUp ? LockKeyhole : undefined} onClick={() => setPending(item)}>
          {item.action.label}
        </Button>
      ),
    })),
    ...blocked.map((item) => ({ key: item.action.code, waiting: { label: item.action.label, reason: describeWaiting?.(item) ?? item.reasons.join(" ") } })),
    ...after,
  ];
  const buttons = items.filter((item): item is ButtonItem => "button" in item);
  const waiting = items.filter((item): item is WaitingItem => "waiting" in item);

  return (
    <div className="space-y-4">
      {buttons.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {buttons.map((item) => (
            <Fragment key={item.key}>{item.button}</Fragment>
          ))}
        </div>
      ) : null}

      {waiting.length > 0 ? (
        <div>
          <p className="text-[13px] text-slate-500">Waiting on</p>
          <ul className="mt-2 space-y-3">
            {waiting.map((item) => (
              <WaitingRow key={item.key} label={item.waiting.label} reason={item.waiting.reason} />
            ))}
          </ul>
        </div>
      ) : null}

      {buttons.length === 0 && waiting.length === 0 ? <p className="text-sm text-slate-500">No action for you at this stage.</p> : null}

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

          if (PROCUREMENT_FROM_API && (PROCUREMENT_API_COLLECTIONS as readonly string[]).includes(workflow.collection)) {
            const outcome = await runProcurementAction(workflow.collection, record, pending.action.code, reason || undefined);

            if (!outcome.ok) {
              return outcome.error;
            }

            toast.success(pending.action.successMessage ?? `Done. Status: ${stateMeta(workflow, pending.action.to).label}.`);

            return;
          }

          const result = runTransition(workflow, record.id, pending.action.code, actor, reason);

          if (!result.ok) {
            return result.reasons.join(" ");
          }

          toast.success(result.message);
        }}
      />
    </div>
  );
}
