"use client";

import { useMemo } from "react";
import { CircleDashed } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { StatusBadge } from "@/components/ui/badge";
import { RefCode } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { formatDateTime } from "@/lib/format";
import { useMockState } from "@/mock/hooks";
import { officeName } from "@/mock/people";
import { workQueueFor, type WorkItem, type WorkItemAction } from "@/mock/registry";
import { actorOf, useSession } from "@/mock/session";

const readyNow = (item: WorkItem) => item.actions.some((action) => action.permitted);

/** Steps you can take now as plain text; steps waiting on a condition or another person, quieter, with the reason on hover. */
function NextSteps({ actions }: { actions: WorkItemAction[] }) {
  const ready = actions.filter((action) => action.permitted);
  const waiting = actions.filter((action) => !action.permitted);

  return (
    <ul className="min-w-44 space-y-1">
      {ready.map((action) => (
        <li key={action.code} className="text-sm font-medium text-slate-700">
          {action.label}
        </li>
      ))}
      {waiting.map((action) => (
        <li key={action.code} title={action.reasons.join(" ")} className="flex items-center gap-1.5 text-xs text-slate-500">
          <CircleDashed className="size-3.5 shrink-0 text-slate-400" aria-hidden />
          {action.label}
          <span className="sr-only">(waiting: {action.reasons.join(" ")})</span>
        </li>
      ))}
    </ul>
  );
}

function WorkQueueContent() {
  const { user } = useSession();
  const state = useMockState();
  const items = useMemo(() => (user ? workQueueFor(state, actorOf(user)) : []), [state, user]);

  const modules = Array.from(new Set(items.map((item) => item.moduleLabel)));
  const statuses = Array.from(new Set(items.map((item) => item.statusLabel)));
  const readyCount = items.filter(readyNow).length;
  const waitingCount = items.length - readyCount;
  const anyWaiting = items.some((item) => item.actions.some((action) => !action.permitted));

  const columns: Column<WorkItem>[] = [
    {
      key: "title",
      header: "Record",
      sortValue: (item) => item.title,
      cell: (item) => (
        <div className="min-w-64">
          <p className="font-medium text-slate-900">{item.title}</p>
          <p className="text-xs text-slate-500">
            {item.entityLabel}
            {item.reference ? (
              <>
                {" · "}
                <RefCode>{item.reference}</RefCode>
              </>
            ) : null}
          </p>
        </div>
      ),
    },
    { key: "status", header: "Status", sortValue: (item) => item.statusLabel, cell: (item) => <StatusBadge label={item.statusLabel} tone={item.statusTone} /> },
    { key: "actions", header: "Your next step", cell: (item) => <NextSteps actions={item.actions} /> },
    { key: "module", header: "Module", sortValue: (item) => item.moduleLabel, cell: (item) => <span className="whitespace-nowrap">{item.moduleLabel}</span>, hideBelow: "lg" },
    { key: "office", header: "Office", sortValue: (item) => officeName(item.officeId, true), cell: (item) => officeName(item.officeId, true), hideBelow: "xl" },
    {
      key: "updated",
      header: "Last updated",
      sortValue: (item) => item.updatedAt,
      cell: (item) => <span className="whitespace-nowrap text-xs text-slate-500 tabular-nums">{formatDateTime(item.updatedAt)}</span>,
      hideBelow: "xl",
    },
  ];

  const filters: TableFilter<WorkItem>[] = [
    {
      key: "readiness",
      label: "Next step",
      options: [
        { value: "ready", label: "Ready for you" },
        { value: "waiting", label: "Waiting" },
      ],
      predicate: (item, value) => (value === "ready" ? readyNow(item) : !readyNow(item)),
    },
    { key: "module", label: "Module", options: modules.map((value) => ({ value, label: value })), predicate: (item, value) => item.moduleLabel === value },
    { key: "status", label: "Status", options: statuses.map((value) => ({ value, label: value })), predicate: (item, value) => item.statusLabel === value },
  ];

  return (
    <div>
      <PageHeader
        title="My work queue"
        description="Records waiting on a step you are responsible for, across all modules."
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "My work queue" }]}
        meta={
          items.length > 0 ? (
            <>
              <MetaItem>
                <span className="tabular-nums">{readyCount}</span> ready for you
              </MetaItem>
              <MetaItem>
                <span className="tabular-nums">{waitingCount}</span> waiting
              </MetaItem>
            </>
          ) : undefined
        }
      />
      <DataTable
        rows={items}
        columns={columns}
        rowKey={(item) => item.key}
        rowHref={(item) => item.href}
        searchText={(item) => `${item.title} ${item.reference ?? ""} ${item.entityLabel}`}
        searchPlaceholder="Search your queue…"
        filters={filters}
        initialSort={{ key: "updated", direction: "desc" }}
        emptyTitle="Nothing needs your action"
        emptyDescription="When a record reaches a step you are responsible for, it will appear here."
        caption="Work queue"
      />
      {anyWaiting ? (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
          <CircleDashed className="size-3.5 shrink-0 text-slate-400" aria-hidden />
          Waiting on a condition or on another person. Hover the step or open the record to see why.
        </p>
      ) : null}
    </div>
  );
}

export default function WorkQueuePage() {
  return (
    <RequirePermission anyOf={["dashboard.own.view"]}>
      <WorkQueueContent />
    </RequirePermission>
  );
}
