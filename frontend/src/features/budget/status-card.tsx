"use client";

import type { ReactNode } from "react";
import { Info } from "lucide-react";
import { Card } from "@/components/ui/card";
import { WorkflowActions, WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import type { MockRecord } from "@/mock/types";
import { stateMeta, type WorkflowDef } from "@/mock/workflow";

/**
 * The WorkflowPanel layout with an `onDone` hook, so a transition can run its
 * recorded follow-ups (ledger postings, replacement CAF, superseding the
 * previous version).
 */
export function BudgetStatusCard<R extends MockRecord>({
  workflow,
  record,
  onDone,
  title = "Status & actions",
  children,
}: {
  workflow: WorkflowDef<R>;
  record: R;
  onDone?: (toStatus: string) => void;
  title?: string;
  children?: ReactNode;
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
