"use client";

import type { ReactNode } from "react";
import { CheckCircle2, CircleDashed, Info } from "lucide-react";
import { Card } from "@/components/ui/card";
import { WorkflowActions, WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { cn } from "@/lib/cn";
import type { MockRecord } from "@/mock/types";
import { stateMeta, type WorkflowDef } from "@/mock/workflow";

/**
 * Same as the shared WorkflowPanel, plus an `onDone` hook so this module can
 * move the shared procurement activity after a milestone transition, and an
 * optional gate checklist above the actions.
 */
export function WorkflowCard<R extends MockRecord>({
  workflow,
  record,
  onDone,
  children,
  title = "Status & actions",
}: {
  workflow: WorkflowDef<R>;
  record: R;
  onDone?: (toStatus: string) => void;
  children?: ReactNode;
  title?: string;
}) {
  const meta = stateMeta(workflow, record.status);

  return (
    <Card title={title}>
      <div className="space-y-4">
        <div>
          <WorkflowStatusBadge workflow={workflow} status={record.status} size="md" />
          {meta.description ? <p className="mt-2 text-sm text-slate-600">{meta.description}</p> : null}
        </div>
        {children}
        <WorkflowActions workflow={workflow} record={record} onDone={onDone} />
        <p className="flex items-start gap-1.5 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          Actions appear according to your role, office scope and the record&apos;s status. Every action is recorded in the history and audit trail.
        </p>
      </div>
    </Card>
  );
}

export interface GateItem {
  label: string;
  ok: boolean;
  hint?: string;
}

/** Checklist of the business gates in front of the next decision. */
export function GateList({ title, items }: { title: string; items: GateItem[] }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</p>
      <ul className="mt-2 space-y-1.5">
        {items.map((item) => (
          <li key={item.label} className="flex items-start gap-2 text-sm">
            {item.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden /> : <CircleDashed className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />}
            <span>
              <span className={cn(item.ok ? "text-slate-700" : "font-medium text-slate-900")}>{item.label}</span>
              {item.hint ? <span className="block text-xs text-slate-500">{item.hint}</span> : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
