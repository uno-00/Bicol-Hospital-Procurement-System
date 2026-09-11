"use client";

import { useMemo } from "react";
import { CheckCircle2 } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { StatusBadge } from "@/components/ui/badge";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { formatDateTime } from "@/lib/format";
import { useMockState } from "@/mock/hooks";
import { officeName } from "@/mock/people";
import { workQueueFor, type WorkItem } from "@/mock/registry";
import { actorOf, useSession } from "@/mock/session";

function WorkQueueContent() {
  const { user } = useSession();
  const state = useMockState();
  const items = useMemo(() => (user ? workQueueFor(state, actorOf(user)) : []), [state, user]);

  const modules = Array.from(new Set(items.map((item) => item.moduleLabel)));
  const statuses = Array.from(new Set(items.map((item) => item.statusLabel)));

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
            {item.reference ? ` · ${item.reference}` : ""}
          </p>
        </div>
      ),
    },
    { key: "module", header: "Module", sortValue: (item) => item.moduleLabel, cell: (item) => item.moduleLabel, hideBelow: "md" },
    { key: "office", header: "Office", sortValue: (item) => officeName(item.officeId, true), cell: (item) => officeName(item.officeId, true), hideBelow: "lg" },
    { key: "status", header: "Status", sortValue: (item) => item.statusLabel, cell: (item) => <StatusBadge label={item.statusLabel} tone={item.statusTone} /> },
    {
      key: "actions",
      header: "Your next step",
      cell: (item) => (
        <div className="flex flex-wrap gap-1.5">
          {item.actions.map((action) => (
            <span
              key={action.code}
              title={action.permitted ? undefined : action.reasons.join(" ")}
              className={action.permitted ? "rounded-md bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700" : "rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500"}
            >
              {action.label}
              {action.permitted ? "" : " (blocked)"}
            </span>
          ))}
        </div>
      ),
    },
    { key: "updated", header: "Last updated", sortValue: (item) => item.updatedAt, cell: (item) => <span className="whitespace-nowrap text-xs text-slate-500">{formatDateTime(item.updatedAt)}</span>, hideBelow: "md" },
  ];

  const filters: TableFilter<WorkItem>[] = [
    { key: "module", label: "Module", options: modules.map((value) => ({ value, label: value })), predicate: (item, value) => item.moduleLabel === value },
    { key: "status", label: "Status", options: statuses.map((value) => ({ value, label: value })), predicate: (item, value) => item.statusLabel === value },
  ];

  return (
    <div>
      <PageHeader
        title="My work queue"
        description="Everything waiting on a step you are responsible for, across all modules. Items blocked by a business rule show why."
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "My work queue" }]}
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
      <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
        <CheckCircle2 className="size-3.5" aria-hidden />
        Items you cannot act on because of segregation of duties are not shown.
      </p>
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
