"use client";

import { useState, type ReactNode } from "react";
import { CheckCircle2, ChevronRight, CircleDashed, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import type { ActionRunner } from "@/features/bidding/status-card";
import { runTransition } from "@/mock/actions";
import { actorOf, useSession } from "@/mock/session";
import type { MockRecord } from "@/mock/types";
import { evaluateActions, isOutOfReach, stateMeta, type ActionAvailability, type WorkflowDef } from "@/mock/workflow";

/** Work on this record that is done inside one of its tabs (a delivery to inspect, a billing to record…). */
export interface RecordTask {
  label: string;
  hint?: string;
  onSelect: () => void;
}

/**
 * The "Next step" card of a record page: what the status means, the business
 * gates in front of the next decision, the actions this person can take, the
 * work waiting for them inside the tabs, and what the record is waiting on.
 * Actions blocked only by who the person is (permission, scope) are hidden.
 * `onDone` lets the page move the shared procurement activity afterwards.
 */
export function WorkflowCard<R extends MockRecord>({
  workflow,
  record,
  onDone,
  children,
  title = "Next step",
  tasks = [],
  extraAction,
  runner,
}: {
  workflow: WorkflowDef<R>;
  record: R;
  onDone?: (toStatus: string) => void;
  /** Connected mode: sends the action to the backend instead of the sample transition. */
  runner?: ActionRunner;
  /** Rendered under the status description, e.g. a <GateList/>. */
  children?: ReactNode;
  title?: string;
  tasks?: RecordTask[];
  /** A command that is not a workflow transition, e.g. "Prepare contract". */
  extraAction?: ReactNode;
}) {
  const { user } = useSession();
  const toast = useToast();
  const [pending, setPending] = useState<ActionAvailability<R> | null>(null);
  const meta = stateMeta(workflow, record.status);
  const availability = user ? evaluateActions(workflow, record, actorOf(user)) : [];
  const permitted = availability.filter((item) => item.permitted);
  const waiting = availability.filter((item) => !item.permitted && !isOutOfReach(item));
  const hasCommands = permitted.length > 0 || Boolean(extraAction);
  const nothingForYou = !hasCommands && tasks.length === 0 && waiting.length === 0;

  return (
    <Card title={title}>
      <div className="space-y-4">
        {meta.description ? <p className="text-sm text-slate-600">{meta.description}</p> : null}
        {children}
        {hasCommands ? (
          <div className="flex flex-wrap gap-2">
            {permitted.map((item) => (
              <Button
                key={item.action.code}
                variant={item.action.variant === "danger" ? "danger-outline" : item.action.variant === "secondary" ? "secondary" : "primary"}
                icon={item.stepUp ? LockKeyhole : undefined}
                onClick={() => setPending(item)}
              >
                {item.action.label}
              </Button>
            ))}
            {extraAction}
          </div>
        ) : null}
        {tasks.length > 0 ? <TaskList tasks={tasks} /> : null}
        {waiting.length > 0 ? (
          <div>
            <p className="text-xs font-medium text-slate-500">Waiting on</p>
            <ul className="mt-2 space-y-2.5">
              {waiting.map((item) => (
                <li key={item.action.code} className="flex items-start gap-2">
                  <CircleDashed className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-slate-700">{item.action.label}</span>
                    <span className="block text-xs text-slate-500">{item.reasons.join(" ")}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {nothingForYou ? <p className="text-sm text-slate-500">No action for you at this stage.</p> : null}
      </div>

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
          if (!pending || !user) {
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
    </Card>
  );
}

/** Shortcuts to the tab where each piece of this person's work is done. */
function TaskList({ tasks }: { tasks: RecordTask[] }) {
  return (
    <div>
      <p className="text-xs font-medium text-slate-500">Your tasks</p>
      <ul className="-mx-2 mt-1">
        {tasks.map((task) => (
          <li key={task.label}>
            <button type="button" onClick={task.onSelect} className="row-link group flex w-full items-center gap-3 rounded-md px-2 py-2 text-left">
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-slate-800">{task.label}</span>
                {task.hint ? <span className="block text-xs text-slate-500">{task.hint}</span> : null}
              </span>
              <ChevronRight className="size-4 shrink-0 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface GateItem {
  label: string;
  ok: boolean;
  hint?: string;
}

/** Checklist of the business gates in front of the next decision: met gates recede, missing ones stand out. */
export function GateList({ title, items }: { title: string; items: GateItem[] }) {
  return (
    <div>
      <p className="text-xs font-medium text-slate-500">{title}</p>
      <ul className="mt-2 space-y-2">
        {items.map((item) => (
          <li key={item.label} className="flex items-start gap-2 text-sm">
            {item.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden /> : <CircleDashed className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />}
            <span className="min-w-0">
              <span className="sr-only">{item.ok ? "Met: " : "Not yet met: "}</span>
              <span className={cn(item.ok ? "text-slate-600" : "font-medium text-slate-900")}>{item.label}</span>
              {item.hint ? <span className="block text-xs text-slate-500">{item.hint}</span> : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
