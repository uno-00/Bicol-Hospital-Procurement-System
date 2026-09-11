"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, ArrowRight, Info, SearchX, type LucideIcon } from "lucide-react";
import { Badge, MockBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { Segmented } from "@/components/ui/tabs";
import { WorkflowActions, WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { cn } from "@/lib/cn";
import type { MockRecord } from "@/mock/types";
import { stateMeta, type WorkflowDef } from "@/mock/workflow";

export function FyBadge({ fy }: { fy: number }) {
  return <Badge tone="neutral">FY {fy}</Badge>;
}

/** Legal or configuration values BRHMC has not confirmed yet. */
export function PendingValidation({ children }: { children?: ReactNode }) {
  return <MockBadge>{children ?? "Pending validation"}</MockBadge>;
}

/** Actions performed outside BPMS (e.g. the DBM submission) that staff record. */
export function RecordedByStaff() {
  return <MockBadge>Recorded by staff</MockBadge>;
}

/** Friendly not-found state with a way back. */
export function NotFoundCard({ title, description, href, label, icon = SearchX }: { title: string; description?: ReactNode; href: string; label: string; icon?: LucideIcon }) {
  return (
    <Card>
      <EmptyState
        icon={icon}
        title={title}
        description={description ?? "It may have been removed, or the link is incorrect."}
        action={
          <LinkButton href={href} variant="secondary" icon={ArrowLeft}>
            {label}
          </LinkButton>
        }
      />
    </Card>
  );
}

/** WorkflowPanel layout with an `onDone` hook for follow-up records (e.g. a new PPMP version). */
export function PlanningStatusCard<R extends MockRecord>({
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

export function ViewAllLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
      {label} <ArrowRight className="size-4" aria-hidden />
    </Link>
  );
}

/** Fiscal-year switcher for plan pages. */
export function FySwitcher({ years, value, onChange, includeAll = false }: { years: number[]; value: string; onChange: (value: string) => void; includeAll?: boolean }) {
  const options = [...(includeAll ? [{ id: "all", label: "All years" }] : []), ...years.map((year) => ({ id: String(year), label: `FY ${year}` }))];

  return <Segmented options={options} value={value} onChange={onChange} />;
}

/** Small linked record reference used in tables and lists. */
export function RecordLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link href={href} onClick={(event) => event.stopPropagation()} className={cn("font-medium text-brand-700 hover:underline", className)}>
      {children}
    </Link>
  );
}

/** Label/value row for compact summaries inside cards. */
export function SummaryRow({ label, children, strong = false }: { label: ReactNode; children: ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5 text-sm">
      <span className="text-slate-600">{label}</span>
      <span className={cn("text-right tabular-nums", strong ? "font-semibold text-slate-900" : "text-slate-800")}>{children}</span>
    </div>
  );
}
