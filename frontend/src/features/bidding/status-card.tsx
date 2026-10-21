"use client";

import { useState, type ReactNode } from "react";
import { CircleDashed, LockKeyhole } from "lucide-react";
import { Button, type ButtonVariant } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { runTransition } from "@/mock/actions";
import { actorOf, useSession } from "@/mock/session";
import type { MockRecord } from "@/mock/types";
import { evaluateActions, isOutOfReach, stateMeta, type ActionAvailability, type WorkflowDef } from "@/mock/workflow";

/** Something the record waits on before an action becomes available. */
export interface WaitingItem {
  key: string;
  label: string;
  reason: string;
}

type ActionVariant = "primary" | "secondary" | "danger" | undefined;

function buttonVariant(variant: ActionVariant): ButtonVariant {
  return variant === "danger" ? "danger-outline" : variant === "secondary" ? "secondary" : "primary";
}

/** Primary first, destructive last. */
const VARIANT_ORDER: Record<string, number> = { primary: 0, secondary: 1, "danger-outline": 2 };

export function WaitingList({ items }: { items: WaitingItem[] }) {
  return (
    <div>
      <p className="text-[13px] text-slate-500">Waiting on</p>
      <ul className="mt-2 space-y-3">
        {items.map((item) => (
          <li key={item.key} className="flex items-start gap-2.5">
            <CircleDashed className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-800">{item.label}</p>
              <p className="mt-0.5 text-xs text-slate-500">{item.reason}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Sends a status action to the backend (connected mode). */
export type ActionRunner = (actionCode: string, reason?: string) => Promise<{ ok: true } | { ok: false; error: string }>;

/**
 * The actions this person can take from the record's status, then what the record
 * waits on. Actions blocked only by who the person is (permission, scope) are not shown.
 */
export function NextStepActions<R extends MockRecord>({
  workflow,
  record,
  onDone,
  intercept,
  waiting = [],
  runner,
}: {
  workflow: WorkflowDef<R>;
  record: R;
  onDone?: (toStatus: string) => void;
  /** Hand an action's confirmation to the page (e.g. a dialog with more context). */
  intercept?: Partial<Record<string, () => void>>;
  /** Extra waiting rows that are not actions of this record. */
  waiting?: WaitingItem[];
  /** Connected mode: sends the action to the backend instead of the sample transition. */
  runner?: ActionRunner;
}) {
  const { user } = useSession();
  const toast = useToast();
  const [pending, setPending] = useState<ActionAvailability<R> | null>(null);

  if (!user) {
    return null;
  }

  const availability = evaluateActions(workflow, record, actorOf(user)).filter((item) => !isOutOfReach(item));
  const permitted = availability
    .filter((item) => item.permitted)
    .sort((a, b) => VARIANT_ORDER[buttonVariant(a.action.variant)] - VARIANT_ORDER[buttonVariant(b.action.variant)]);
  const rows: WaitingItem[] = [
    ...availability.filter((item) => !item.permitted).map((item) => ({ key: item.action.code, label: item.action.label, reason: item.reasons.join(" ") })),
    ...waiting,
  ];

  return (
    <div className="space-y-4">
      {permitted.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {permitted.map((item) => (
            <Button
              key={item.action.code}
              variant={buttonVariant(item.action.variant)}
              icon={item.stepUp ? LockKeyhole : undefined}
              onClick={() => {
                const handler = intercept?.[item.action.code];

                if (handler) {
                  handler();
                } else {
                  setPending(item);
                }
              }}
            >
              {item.action.label}
            </Button>
          ))}
        </div>
      ) : null}

      {rows.length > 0 ? <WaitingList items={rows} /> : null}

      {permitted.length === 0 && rows.length === 0 ? <p className="text-sm text-slate-500">No action for you at this stage.</p> : null}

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

          if (runner) {
            const outcome = await runner(pending.action.code, reason || undefined);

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

/**
 * The "Next step" card of a record page: what the current status means, any
 * condition that needs attention, then the actions (with an `onDone` hook so a
 * transition can trigger its recorded follow-ups).
 */
export function StatusActionsCard<R extends MockRecord>({
  workflow,
  record,
  onDone,
  title = "Next step",
  description,
  children,
  footer,
  intercept,
  waiting,
  runner,
}: {
  workflow: WorkflowDef<R>;
  record: R;
  onDone?: (toStatus: string) => void;
  runner?: ActionRunner;
  title?: string;
  /** Replaces the status description (e.g. stage guidance that names who acts). */
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  intercept?: Partial<Record<string, () => void>>;
  waiting?: WaitingItem[];
}) {
  const meta = stateMeta(workflow, record.status);
  const lead = description ?? meta.description;

  return (
    <Card title={title}>
      <div className="space-y-4">
        {lead ? typeof lead === "string" ? <p className="text-sm text-slate-600">{lead}</p> : lead : null}
        {children}
        <NextStepActions workflow={workflow} record={record} onDone={onDone} intercept={intercept} waiting={waiting} runner={runner} />
        {footer ? <div className="border-t border-slate-100 pt-4">{footer}</div> : null}
      </div>
    </Card>
  );
}
