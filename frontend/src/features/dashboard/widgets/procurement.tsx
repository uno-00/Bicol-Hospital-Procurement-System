"use client";

import Link from "next/link";
import { Briefcase, CheckCircle2, FilePlus2, ShoppingCart } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import type { DashboardWidget } from "@/features/dashboard/types";
import { ROW_LINK } from "@/features/dashboard/ui";
import { STAGE_GROUPS, stageGroupOf } from "@/features/procurement/activity-logic";
import { cafFor, prNextStep, type CafLite } from "@/features/procurement/pr-logic";
import { cn } from "@/lib/cn";
import { sumAmounts } from "@/lib/decimal";
import { formatMoney, formatMoneyCompact } from "@/lib/format";
import { daysFromToday } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import type { ProcurementActivity, PurchaseRequest } from "@/mock/modules/procurement/types";
import { prWorkflow } from "@/mock/modules/procurement/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import { evaluateActions, stateMeta } from "@/mock/workflow";

/** Dashboard cards contributed by the procurement module (owned by that module). */

/** End users: the requests they raised and what happens next. */
function MyPurchaseRequests() {
  const { user, can } = useSession();
  const prs = useCollection<PurchaseRequest>("purchaseRequests");
  const activities = useCollection<ProcurementActivity>("procurementActivities");
  const cafs = useCollection<CafLite>("cafs");

  if (!user) {
    return null;
  }

  const mine = prs
    .filter((pr) => canSeeOffice(user, pr.officeId) && (pr.requestedById === user.id || (!pr.requestedById && pr.requestedByName === user.name)))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const needsMe = mine.filter((pr) => pr.status === "draft" || pr.status === "returned").length;

  return (
    <Card
      title="My purchase requests"
      description={needsMe > 0 ? `${needsMe} need${needsMe === 1 ? "s" : ""} your attention (draft or returned).` : "Where each of your requests stands."}
      padded={false}
      actions={
        <TextLink href={routes.purchaseRequests} arrow>
          All requests
        </TextLink>
      }
      footer={
        can("procurement.pr.create") ? (
          <LinkButton href={routes.newPurchaseRequest} size="sm" variant="secondary" icon={FilePlus2}>
            New purchase request
          </LinkButton>
        ) : undefined
      }
    >
      {mine.length === 0 ? (
        <EmptyState icon={ShoppingCart} title="You have no purchase requests yet" description="Raise one from an approved Final PPMP item of your office." compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {mine.slice(0, 6).map((pr) => {
            const activity = pr.activityId ? activities.find((item) => item.id === pr.activityId) : undefined;
            const next = prNextStep(pr, cafFor(pr, cafs), activity);
            const meta = stateMeta(prWorkflow, pr.status);

            return (
              <li key={pr.id}>
                <Link href={routes.purchaseRequest(pr.id)} className={ROW_LINK}>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs tabular-nums text-slate-500">{pr.number}</span>
                    <span className="block truncate text-sm font-medium text-slate-900">{pr.title}</span>
                    <span className="block text-xs text-slate-500">{next.label}</span>
                  </span>
                  <span className="text-right">
                    <StatusBadge label={meta.label} tone={meta.tone} />
                    <span className="mt-1 block text-xs tabular-nums text-slate-500">{formatMoney(pr.total)}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/** Division heads and the Procurement Unit: requests waiting on an action they may take. */
function PrsAwaitingReview() {
  const { user } = useSession();
  const prs = useCollection<PurchaseRequest>("purchaseRequests");

  if (!user) {
    return null;
  }

  const actor = actorOf(user);
  const items = prs
    .filter((pr) => canSeeOffice(user, pr.officeId) && (pr.status === "submitted" || pr.status === "endorsed"))
    .map((pr) => ({ pr, actions: evaluateActions(prWorkflow, pr, actor).filter((availability) => availability.permitted && availability.action.code !== "return") }))
    .filter((entry) => entry.actions.length > 0)
    .sort((a, b) => (a.pr.submittedAt ?? a.pr.updatedAt).localeCompare(b.pr.submittedAt ?? b.pr.updatedAt));

  return (
    <Card
      title="PRs awaiting your review"
      padded={false}
      actions={
        <TextLink href={routes.purchaseRequests} arrow>
          All requests
        </TextLink>
      }
    >
      {items.length === 0 ? (
        <EmptyState icon={CheckCircle2} title="No purchase requests waiting on you" description="Requests submitted in your scope appear here when they reach your step." compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.slice(0, 6).map(({ pr, actions }) => {
            const meta = stateMeta(prWorkflow, pr.status);
            const waiting = pr.status === "endorsed" ? pr.endorsedAt : pr.submittedAt;
            const days = waiting ? -daysFromToday(waiting) : 0;

            return (
              <li key={pr.id}>
                <Link href={routes.purchaseRequest(pr.id)} className={ROW_LINK}>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs tabular-nums text-slate-500">
                      {pr.number} · {officeName(pr.officeId, true)}
                    </span>
                    <span className="block truncate text-sm font-medium text-slate-900">{pr.title}</span>
                    <span className="block text-xs text-slate-500">
                      {pr.requestedByName} · {formatMoney(pr.total)} · {days <= 0 ? "since today" : `waiting ${days} day${days === 1 ? "" : "s"}`}
                    </span>
                  </span>
                  <span className="flex flex-col items-end gap-1">
                    <StatusBadge label={meta.label} tone={meta.tone} />
                    <span className="text-xs text-slate-500">{actions.map((availability) => availability.action.label).join(" · ")}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/** BAC Secretariat and Chairperson: how the FY's activities are spread across the lifecycle. */
function ActivitiesByStage() {
  const { user } = useSession();
  const activities = useCollection<ProcurementActivity>("procurementActivities");

  if (!user) {
    return null;
  }

  const scoped = activities.filter((activity) => canSeeOffice(user, activity.officeId));
  const groups = STAGE_GROUPS.map((group) => {
    const members = scoped.filter((activity) => stageGroupOf(activity.status)?.id === group.id);

    return { ...group, count: members.length, value: sumAmounts(members.map((activity) => activity.abc)) };
  });
  const max = Math.max(1, ...groups.map((group) => group.count));

  return (
    <Card
      title="Activities by stage"
      description={`${scoped.length} procurement activities in your scope.`}
      actions={
        <TextLink href={routes.activities} arrow>
          All activities
        </TextLink>
      }
    >
      {scoped.length === 0 ? (
        <EmptyState icon={Briefcase} title="No procurement activities yet" compact />
      ) : (
        <ul className="space-y-3">
          {groups.map((group) => (
            <li key={group.id}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-slate-700">{group.label}</span>
                <span className="flex items-baseline gap-2">
                  <span className="text-xs tabular-nums text-slate-500">{group.count > 0 ? formatMoneyCompact(group.value) : ""}</span>
                  <span className="font-semibold tabular-nums text-slate-900">{group.count}</span>
                </span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                {/* Neutral bars; red only for the failed, suspended or cancelled group. */}
                <div className={cn("h-full origin-left animate-grow-x rounded-full", group.tone === "danger" ? "bg-red-500" : "bg-slate-400")} style={{ width: `${(group.count / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export const procurementWidgets: DashboardWidget[] = [
  { id: "procurement-my-prs", title: "My purchase requests", anyPermission: ["procurement.pr.create"], column: "main", order: 30, Component: MyPurchaseRequests },
  { id: "procurement-prs-awaiting-review", title: "PRs awaiting your review", anyPermission: ["procurement.pr.review", "procurement.pr.approve"], column: "main", order: 31, Component: PrsAwaitingReview },
  { id: "procurement-activities-by-stage", title: "Activities by stage", anyPermission: ["procurement.bulletin.issue", "procurement.mode.approve"], column: "side", order: 32, Component: ActivitiesByStage },
];
