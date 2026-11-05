"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ArrowLeft, CircleDashed, LockKeyhole, SearchX, type LucideIcon } from "lucide-react";
import { MockBadge } from "@/components/ui/badge";
import { Button, LinkButton, type ButtonVariant } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/feedback";
import { Segmented } from "@/components/ui/tabs";
import { TextLink } from "@/components/ui/text-link";
import { useToast } from "@/components/ui/toast";
import { PLANNING_FROM_API } from "@/config/env";
import { runPlanningAction } from "@/lib/api/planning-commands";
import { useCanOpen } from "@/lib/access/can-open";
import { cn } from "@/lib/cn";
import { runTransition } from "@/mock/actions";
import { actorOf, useSession } from "@/mock/session";
import type { MockRecord } from "@/mock/types";
import { evaluateActions, isOutOfReach, stateMeta, type ActionAvailability, type WorkflowActionDef, type WorkflowDef } from "@/mock/workflow";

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

function buttonVariant<R extends MockRecord>(action: WorkflowActionDef<R>): ButtonVariant {
  if (action.variant === "danger") {
    return "danger-outline";
  }

  return action.variant === "secondary" ? "secondary" : "primary";
}

/** One quiet row for something the record is waiting on before an action can be taken. */
export function WaitingRow({ label, reason }: { label: ReactNode; reason?: ReactNode }) {
  return (
    <li className="flex items-start gap-2">
      <CircleDashed className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
      <span className="min-w-0">
        <span className="block text-sm text-slate-700">{label}</span>
        {reason ? <span className="block text-xs text-slate-500">{reason}</span> : null}
      </span>
    </li>
  );
}

/**
 * The "Next step" card of a planning record. The header already shows the status,
 * so the card opens with what the status means, then the actions this person can
 * take. Actions blocked only by who the person is are hidden; actions blocked by
 * a business gate or segregation of duties are listed as quiet "waiting on" rows.
 *
 * `extraActions` are commands handled outside the workflow (e.g. a form that
 * records an external reference); `skip` hides workflow actions those replace.
 */
export function PlanningStatusCard<R extends MockRecord>({
  workflow,
  record,
  onDone,
  title = "Next step",
  children,
  extraActions,
  skip = [],
}: {
  workflow: WorkflowDef<R>;
  record: R;
  onDone?: (toStatus: string) => void;
  title?: string;
  children?: ReactNode;
  extraActions?: ReactNode;
  skip?: string[];
}) {
  const { user } = useSession();
  const toast = useToast();
  const [pending, setPending] = useState<ActionAvailability<R> | null>(null);

  if (!user) {
    return null;
  }

  const sessionUser = user;
  const meta = stateMeta(workflow, record.status);
  const available = evaluateActions(workflow, record, actorOf(user)).filter((item) => !skip.includes(item.action.code) && !isOutOfReach(item));
  const permitted = available.filter((item) => item.permitted);
  const waiting = available.filter((item) => !item.permitted);
  const hasActions = permitted.length > 0 || Boolean(extraActions);

  return (
    <Card title={title}>
      <div className="space-y-4">
        {meta.description ? <p className="text-sm text-slate-600">{meta.description}</p> : null}
        {children}
        {hasActions ? (
          <div className="flex flex-wrap gap-2">
            {permitted.map((item) => (
              <Button key={item.action.code} variant={buttonVariant(item.action)} icon={item.stepUp ? LockKeyhole : undefined} onClick={() => setPending(item)}>
                {item.action.label}
              </Button>
            ))}
            {extraActions}
          </div>
        ) : null}
        {waiting.length > 0 ? (
          <ul className="space-y-2.5">
            {waiting.map((item) => (
              <WaitingRow key={item.action.code} label={item.action.label} reason={item.reasons.join(" ")} />
            ))}
          </ul>
        ) : null}
        {!hasActions && waiting.length === 0 ? <p className="text-sm text-slate-500">No action for you at this stage.</p> : null}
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
          if (!pending) {
            return;
          }

          if (PLANNING_FROM_API) {
            const outcome = await runPlanningAction(workflow.collection, record, pending.action.code, reason || undefined);

            if (!outcome.ok) {
              return outcome.error;
            }

            toast.success(pending.action.successMessage ?? `Done. Status: ${stateMeta(workflow, pending.action.to).label}.`);
            onDone?.(pending.action.to);

            return;
          }

          const result = runTransition(workflow, record.id, pending.action.code, actorOf(sessionUser), reason);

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

/** Quiet "View all"-style navigation link (kept for the planning dashboard widgets). */
export function ViewAllLink({ href, label }: { href: string; label: string }) {
  return (
    <TextLink href={href} arrow>
      {label}
    </TextLink>
  );
}

/** Fiscal-year switcher for plan pages. */
export function FySwitcher({ years, value, onChange, includeAll = false }: { years: number[]; value: string; onChange: (value: string) => void; includeAll?: boolean }) {
  const options = [...(includeAll ? [{ id: "all", label: "All years" }] : []), ...years.map((year) => ({ id: String(year), label: `FY ${year}` }))];

  return <Segmented options={options} value={value} onChange={onChange} />;
}

/**
 * Record reference link used in tables and lists: tabular figures, quiet, underline on hover.
 * `muted` is for a reference shown above a title (e.g. the proposal number in a table row).
 */
export function RecordLink({ href, children, muted = false, className }: { href: string; children: ReactNode; muted?: boolean; className?: string }) {
  const canOpen = useCanOpen();

  if (!canOpen(href)) {
    return <span className={cn("tabular-nums", muted ? "text-slate-500" : "font-medium text-slate-900", className)}>{children}</span>;
  }

  return (
    <Link
      href={href}
      onClick={(event) => event.stopPropagation()}
      className={cn("rounded tabular-nums underline-offset-4 hover:underline", muted ? "text-slate-500 hover:text-slate-900" : "font-medium text-slate-900", className)}
    >
      {children}
    </Link>
  );
}

export interface LinkedItem {
  label: string;
  value: ReactNode;
}

/** The body of a "Linked records" side card: label on the left, references on the right. */
export function LinkedRecordList({ items, className }: { items: LinkedItem[]; className?: string }) {
  return (
    <ul className={cn("divide-y divide-slate-100 text-sm", className)} aria-label="Linked records">
      {items.map((item, index) => (
        <li key={`${item.label}-${index}`} className="flex items-start justify-between gap-4 py-2 first:pt-0 last:pb-0">
          <span className="shrink-0 text-slate-500">{item.label}</span>
          <span className="min-w-0 space-y-1 text-right">{item.value}</span>
        </li>
      ))}
    </ul>
  );
}

/** One reference inside a LinkedRecordList value: the link (or plain text) and a short detail below. */
export function LinkedRef({ href, children, detail }: { href?: string; children: ReactNode; detail?: ReactNode }) {
  return (
    <span className="block">
      {href ? <RecordLink href={href}>{children}</RecordLink> : <span className="font-medium tabular-nums text-slate-900">{children}</span>}
      {detail ? <span className="block text-xs text-slate-500">{detail}</span> : null}
    </span>
  );
}

export function NotYet({ children = "Not yet" }: { children?: ReactNode }) {
  return <span className="text-slate-500">{children}</span>;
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
