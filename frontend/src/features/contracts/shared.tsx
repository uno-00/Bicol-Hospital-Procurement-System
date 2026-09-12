"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { MockBadge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import { updateRecord, type Actor } from "@/mock/actions";
import { DEMO_TODAY } from "@/mock/clock";
import { PENDING_LABEL } from "@/mock/modules/contracts/config";
import type { DeliveryState, MilestoneState } from "@/mock/modules/contracts/logic";
import type { ActivityStage } from "@/mock/spine";
import { getMockState } from "@/mock/store";
import type { Tone } from "@/mock/types";

export const DELIVERY_STATE: Record<DeliveryState, { label: string; tone: Tone }> = {
  for_inspection: { label: "For inspection", tone: "info" },
  awaiting_decision: { label: "Inspected — decision pending", tone: "info" },
  accepted: { label: "Accepted", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
};

export const MILESTONE_STATE: Record<MilestoneState, { label: string; tone: Tone }> = {
  accepted: { label: "Accepted", tone: "success" },
  for_inspection: { label: "Delivered — for inspection", tone: "info" },
  awaiting_decision: { label: "Inspected — decision pending", tone: "info" },
  replacement_due: { label: "Rejected — replacement due", tone: "warning" },
  overdue: { label: "Overdue", tone: "warning" },
  due_soon: { label: "Due within 14 days", tone: "warning" },
  upcoming: { label: "Upcoming", tone: "neutral" },
};

/** Marks a legal or policy value BRHMC has not yet validated (neutral "Pending validation" badge). */
export function PendingValue({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-1.5 text-xs text-slate-600", className)}>
      <MockBadge />
      <span>{children ?? PENDING_LABEL}</span>
    </span>
  );
}

/** Marks tracked-only or recorded-only information (payments, signatures, external postings). */
export function HonestyNote({ badge = "Recorded only", children, className }: { badge?: string; children: ReactNode; className?: string }) {
  return (
    <p className={cn("flex flex-wrap items-center gap-1.5 text-xs text-slate-600", className)}>
      <MockBadge>{badge}</MockBadge>
      <span>{children}</span>
    </p>
  );
}

/** A condition in the page header's meta row that needs attention: a small amber or red dot and its label. */
export function MetaCondition({ tone = "warning", children }: { tone?: "warning" | "danger"; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
      <span className={cn("size-1.5 shrink-0 rounded-full", tone === "danger" ? "bg-red-500" : "bg-amber-500")} aria-hidden />
      {children}
    </span>
  );
}

/** One row of the "Linked records" side card, styled like the traceability chain rows it sits under. */
export function LinkedRow({ label, reference, href }: { label: string; reference: string; href?: string }) {
  return (
    <li className="flex items-center justify-between gap-3 py-2 text-sm first:pt-0 last:pb-0">
      <span className="shrink-0 text-slate-500">{label}</span>
      {href ? (
        <Link href={href} className="min-w-0 rounded text-right font-medium tabular-nums text-slate-900 underline-offset-4 hover:underline">
          {reference}
        </Link>
      ) : (
        <span className="min-w-0 text-right font-medium tabular-nums text-slate-900">{reference}</span>
      )}
    </li>
  );
}

/** Heading of a group inside a card, in sentence case. */
export function Subheading({ children, className }: { children: ReactNode; className?: string }) {
  return <h3 className={cn("text-sm font-medium text-slate-900", className)}>{children}</h3>;
}

/** Validation helper for dates entered by staff: never in the future of the demo "today". */
export function notFuture(date: string): boolean {
  return date !== "" && date <= DEMO_TODAY;
}

/**
 * After one of this module's milestone transitions succeeds, move the shared
 * procurement activity (owned by the Procurement module) to the matching
 * stage. Read defensively: the activity may not exist in the mock store.
 */
export function syncActivityStage(activityId: string | undefined, stage: ActivityStage, actor: Actor, summary: string): void {
  if (!activityId) {
    return;
  }

  const activity = (getMockState().collections.procurementActivities ?? []).find((record) => record.id === activityId);

  if (!activity || activity.status === stage) {
    return;
  }

  updateRecord("procurementActivities", activityId, { status: stage }, actor, summary, { historyAction: summary });
}

/** Two-column label/value row used in compact side cards. */
export function FactRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="text-right font-medium text-slate-900">{children}</span>
    </div>
  );
}
