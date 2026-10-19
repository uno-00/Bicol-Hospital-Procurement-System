"use client";

import { PROCUREMENT_FROM_API } from "@/config/env";
import { openActivity as openProcurementActivity } from "@/lib/api/procurement-commands";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertOctagon, Briefcase, CalendarClock, Inbox, Megaphone, Scale } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Money } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { useToast } from "@/components/ui/toast";
import { routes } from "@/config/routes";
import { STAGE_GROUPS, nextMilestone, stageGroupOf } from "@/features/procurement/activity-logic";
import { ACTIVITY_VIEW_PERMISSIONS } from "@/features/procurement/permissions";
import { cafFor, type CafInfo, type CafLite } from "@/features/procurement/pr-logic";
import { openActivityFromPr } from "@/features/procurement/store-ops";
import { formatPlanned } from "@/features/procurement/ui";
import { formatDate, formatMoney } from "@/lib/format";
import { daysFromToday } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import type { CalendarEvent, ProcurementActivity, PurchaseRequest } from "@/mock/modules/procurement/types";
import { activityDetailWorkflow } from "@/mock/modules/procurement/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

interface ActivityRow {
  activity: ProcurementActivity;
  next?: CalendarEvent;
  modeText: string;
}

interface ReadyPr {
  pr: PurchaseRequest;
  caf: CafInfo;
}

/** Approved PRs with certified funds and no activity yet — the BAC Secretariat opens them. */
function ReadyToOpenCard({ ready, activities, otherActivityIds }: { ready: ReadyPr[]; activities: ProcurementActivity[]; otherActivityIds: string[] }) {
  const { user } = useSession();
  const router = useRouter();
  const toast = useToast();
  const [pending, setPending] = useState<ReadyPr | null>(null);

  if (!user || ready.length === 0) {
    return null;
  }

  const sessionUser = user;

  return (
    <Card title="Ready to open" description="Approved purchase requests whose CAF is issued. Opening an activity asks the BAC Chairperson for the mode decision." icon={Inbox} padded={false}>
      <ul className="divide-y divide-slate-100">
        {ready.map((entry) => (
          <li key={entry.pr.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
            <span className="min-w-0 flex-1">
              <span className="block font-mono text-xs text-slate-500">
                {entry.pr.number} · {entry.caf.number}
              </span>
              <span className="block truncate text-sm font-medium text-slate-900">{entry.pr.title}</span>
              <span className="block text-xs text-slate-500">
                {officeName(entry.pr.officeId, true)} · {formatMoney(entry.pr.total)}
              </span>
            </span>
            <LinkButton href={routes.purchaseRequest(entry.pr.id)} variant="ghost" size="sm">
              View PR
            </LinkButton>
            <Button size="sm" icon={Briefcase} onClick={() => setPending(entry)}>
              Open activity
            </Button>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={pending !== null}
        onClose={() => setPending(null)}
        title="Open the procurement activity?"
        message={pending ? `An activity record is opened for ${pending.pr.number} (${formatMoney(pending.pr.total)}). The system recommends a mode; the BAC Chairperson decides it.` : undefined}
        confirmLabel="Open activity"
        onConfirm={async () => {
          if (!pending) {
            return;
          }

          if (PROCUREMENT_FROM_API) {
            const outcome = await openProcurementActivity(pending.pr.id);

            if (!outcome.ok) {
              return outcome.error;
            }

            toast.success("Procurement activity opened", "Request the mode decision from the BAC Chairperson next.");
            router.push(routes.activity(outcome.value));

            return;
          }

          const opened = openActivityFromPr({ pr: pending.pr, caf: pending.caf, activities, otherActivityIds, actor: actorOf(sessionUser) });

          toast.success(`${opened.referenceNo} opened`, "The BAC Chairperson has been asked to decide the procurement mode.");
          router.push(routes.activity(opened.id));
        }}
      />
    </Card>
  );
}

function ActivitiesContent() {
  const { user, can } = useSession();
  const activities = useCollection<ProcurementActivity>("procurementActivities");
  const prs = useCollection<PurchaseRequest>("purchaseRequests");
  const cafs = useCollection<CafLite>("cafs");
  const awards = useCollection<{ id: string; activityId?: unknown }>("awards");

  if (!user) {
    return null;
  }

  const scoped = activities.filter((activity) => canSeeOffice(user, activity.officeId));
  const rows: ActivityRow[] = scoped.map((activity) => ({
    activity,
    next: nextMilestone(activity),
    modeText: activity.mode.decidedCode && activity.modeLabel ? activity.modeLabel : "Pending decision",
  }));
  const ready: ReadyPr[] = can("procurement.activity.open")
    ? prs
        .filter((pr) => pr.status === "approved" && !pr.activityId && canSeeOffice(user, pr.officeId))
        .map((pr) => ({ pr, caf: cafFor(pr, cafs) }))
        .filter((entry) => entry.caf.state === "issued")
    : [];
  const otherActivityIds = awards.map((award) => (typeof award.activityId === "string" ? award.activityId : "")).filter(Boolean);

  const modePending = rows.filter((row) => row.activity.status === "method_pending").length;
  const preparing = rows.filter((row) => ["method_approved", "preparation", "posted"].includes(row.activity.status)).length;
  const receiving = rows.filter((row) => row.activity.status === "receiving");
  const nextDeadline = receiving.map((row) => row.activity.bidDeadline).filter((value): value is string => Boolean(value)).sort()[0];
  const exceptions = rows.filter((row) => ["suspended", "failed", "cancelled"].includes(row.activity.status)).length;

  const columns: Column<ActivityRow>[] = [
    {
      key: "reference",
      header: "Procurement",
      sortValue: (row) => row.activity.referenceNo,
      cell: (row) => (
        <div className="min-w-64 max-w-md">
          <p className="font-mono text-xs text-slate-500">{row.activity.referenceNo}</p>
          <p className="font-medium text-slate-900">{row.activity.title}</p>
          <p className="text-xs text-slate-500">
            {officeName(row.activity.officeId, true)} · {row.activity.prNos.join(", ")}
          </p>
        </div>
      ),
    },
    {
      key: "mode",
      header: "Mode",
      sortValue: (row) => row.modeText,
      cell: (row) =>
        row.activity.mode.decidedCode ? (
          <span className="text-sm text-slate-700">{row.modeText}</span>
        ) : (
          <div className="space-y-1">
            <Badge tone="warning">Pending decision</Badge>
            <p className="text-xs text-slate-500">Recommended: {row.activity.mode.recommendation.label}</p>
          </div>
        ),
      hideBelow: "md",
    },
    { key: "abc", header: "ABC", align: "right", sortValue: (row) => Number(row.activity.abc), cell: (row) => <Money value={row.activity.abc} className="whitespace-nowrap font-medium text-slate-900" /> },
    {
      key: "stage",
      header: "Stage",
      sortValue: (row) => row.activity.status,
      cell: (row) => {
        const meta = stateMeta(activityDetailWorkflow, row.activity.status);

        return <StatusBadge label={meta.label} tone={meta.tone} />;
      },
    },
    {
      key: "next",
      header: "Next milestone",
      sortValue: (row) => row.next?.plannedAt ?? "9999",
      cell: (row) => {
        if (!row.next) {
          return <span className="text-xs text-slate-400">—</span>;
        }

        const days = daysFromToday(row.next.plannedAt);

        return (
          <div className="min-w-40">
            <p className="text-sm text-slate-800">{row.next.label}</p>
            <p className={days <= 7 ? "text-xs font-medium text-amber-700" : "text-xs text-slate-500"}>
              {formatPlanned(row.next.plannedAt)} · {days === 0 ? "today" : `in ${days} day${days === 1 ? "" : "s"}`}
            </p>
          </div>
        );
      },
      hideBelow: "lg",
    },
    { key: "updated", header: "Last updated", sortValue: (row) => row.activity.updatedAt, cell: (row) => <span className="whitespace-nowrap text-xs text-slate-500">{formatDate(row.activity.updatedAt)}</span>, hideBelow: "lg" },
  ];

  const stagesPresent = Array.from(new Set(rows.map((row) => row.activity.status)));
  const modes = Array.from(new Set(rows.map((row) => row.modeText))).sort();
  const offices = Array.from(new Set(rows.map((row) => row.activity.officeId))).sort((a, b) => officeName(a, true).localeCompare(officeName(b, true)));

  const filters: TableFilter<ActivityRow>[] = [
    { key: "phase", label: "Phase", options: STAGE_GROUPS.map((group) => ({ value: group.id, label: group.label })), predicate: (row, value) => stageGroupOf(row.activity.status)?.id === value },
    {
      key: "stage",
      label: "Stage",
      options: Object.entries(activityDetailWorkflow.states)
        .filter(([value]) => stagesPresent.includes(value as ProcurementActivity["status"]))
        .map(([value, meta]) => ({ value, label: meta.label })),
      predicate: (row, value) => row.activity.status === value,
    },
    { key: "mode", label: "Mode", options: modes.map((value) => ({ value, label: value })), predicate: (row, value) => row.modeText === value },
    { key: "office", label: "Office", options: offices.map((value) => ({ value, label: officeName(value, true) })), predicate: (row, value) => row.activity.officeId === value },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Procurement activities"
        description="Each activity runs from the mode decision through the Calendar of Activities, posting and bid intake. Opening, evaluation, award and contract are recorded in their own modules."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Procurement" }, { label: "Procurement activities" }]}
        actions={
          <LinkButton href={routes.procurementCalendar} variant="secondary" icon={CalendarClock}>
            Calendar of Activities
          </LinkButton>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Mode decisions pending" value={modePending} icon={Scale} tone="warning" hint="Awaiting the BAC Chairperson" />
        <StatCard label="Preparing and posted" value={preparing} icon={Megaphone} tone="brand" hint="Calendar, documents and posting" />
        <StatCard label="Receiving bids" value={receiving.length} icon={Inbox} tone="violet" hint={nextDeadline ? `Next deadline ${formatPlanned(nextDeadline)}` : "No bid intake open"} />
        <StatCard label="Suspended, failed or cancelled" value={exceptions} icon={AlertOctagon} tone="danger" hint="Need a recorded next step" />
      </div>

      <ReadyToOpenCard ready={ready} activities={activities} otherActivityIds={otherActivityIds} />

      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(row) => row.activity.id}
        rowHref={(row) => routes.activity(row.activity.id)}
        searchText={(row) => `${row.activity.referenceNo} ${row.activity.title} ${row.activity.prNos.join(" ")} ${officeName(row.activity.officeId)} ${row.modeText} ${row.activity.philgepsRef ?? ""}`}
        searchPlaceholder="Search reference, title, PR or PhilGEPS reference…"
        filters={filters}
        initialSort={{ key: "updated", direction: "desc" }}
        emptyTitle="No procurement activities in your scope"
        emptyDescription="An activity is opened once a purchase request is approved and its CAF is issued."
        caption="Procurement activities"
      />
    </div>
  );
}

export default function ProcurementActivitiesPage() {
  return (
    <RequirePermission anyOf={ACTIVITY_VIEW_PERMISSIONS}>
      <ActivitiesContent />
    </RequirePermission>
  );
}
