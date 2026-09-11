"use client";

import { StatusBadge } from "@/components/ui/badge";
import { Money } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import { daysToDeadline, type Opportunity, type OpportunityPhase } from "./opportunities";

const PHASE_LABEL: Record<OpportunityPhase, string> = {
  open: "Open",
  on_hold: "On hold",
  closed: "Closed — evaluation or award review",
  awarded: "Awarded or completed",
  failed: "Failed or cancelled",
};

const PHASE_ORDER: Record<OpportunityPhase, number> = { open: 0, on_hold: 1, closed: 2, awarded: 3, failed: 4 };

/** Deadline with a countdown while the opportunity is open. */
export function DeadlineCell({ opportunity }: { opportunity: Opportunity }) {
  if (!opportunity.deadline) {
    return <span className="text-xs text-slate-400">Not published</span>;
  }

  const days = daysToDeadline(opportunity);

  return (
    <div className="whitespace-nowrap text-xs">
      <p className="text-slate-700">{formatDateTime(opportunity.deadline)}</p>
      {opportunity.phase === "open" && days !== null ? (
        <p className={cn("font-medium", days <= 7 ? "text-amber-700" : "text-slate-500")}>{days <= 0 ? "Closes today" : `Closes in ${days} day${days === 1 ? "" : "s"}`}</p>
      ) : opportunity.deadlinePassed ? (
        <p className="text-slate-500">Deadline passed</p>
      ) : null}
    </div>
  );
}

export interface OpportunityTableProps {
  rows: Opportunity[];
  hrefFor: (opportunity: Opportunity) => string;
  extraColumns?: Column<Opportunity>[];
  extraFilters?: TableFilter<Opportunity>[];
  emptyTitle: string;
  emptyDescription: string;
  caption: string;
}

/** Opportunities list shared by the supplier portal and the public page. Rows keep the given order until a column is sorted. */
export function OpportunityTable({ rows, hrefFor, extraColumns = [], extraFilters = [], emptyTitle, emptyDescription, caption }: OpportunityTableProps) {
  const categories = Array.from(new Set(rows.map((row) => row.category))).sort();
  const modes = Array.from(new Set(rows.map((row) => row.modeLabel))).sort();

  const columns: Column<Opportunity>[] = [
    {
      key: "opportunity",
      header: "Opportunity",
      sortValue: (row) => row.reference,
      cell: (row) => (
        <div className="min-w-64 max-w-md">
          <p className="font-mono text-xs text-slate-500">{row.reference}</p>
          <p className="font-medium text-slate-900">{row.title}</p>
          <p className="text-xs text-slate-500">
            {row.category} · {row.modeLabel}
          </p>
        </div>
      ),
    },
    { key: "abc", header: "ABC", align: "right", sortValue: (row) => Number(row.abc), cell: (row) => <Money value={row.abc} className="whitespace-nowrap" />, hideBelow: "md" },
    { key: "deadline", header: "Deadline", sortValue: (row) => row.deadline ?? "", cell: (row) => <DeadlineCell opportunity={row} /> },
    ...extraColumns,
    { key: "status", header: "Status", sortValue: (row) => PHASE_ORDER[row.phase], cell: (row) => <StatusBadge label={row.statusLabel} tone={row.statusTone} /> },
  ];

  const filters: TableFilter<Opportunity>[] = [
    {
      key: "phase",
      label: "Status",
      options: (Object.keys(PHASE_LABEL) as OpportunityPhase[]).map((value) => ({ value, label: PHASE_LABEL[value] })),
      predicate: (row, value) => row.phase === value,
    },
    { key: "category", label: "Category", options: categories.map((value) => ({ value, label: value })), predicate: (row, value) => row.category === value },
    { key: "mode", label: "Mode", options: modes.map((value) => ({ value, label: value })), predicate: (row, value) => row.modeLabel === value },
    ...extraFilters,
  ];

  return (
    <DataTable
      rows={rows}
      columns={columns}
      rowKey={(row) => row.activityId}
      rowHref={hrefFor}
      searchText={(row) => `${row.reference} ${row.title} ${row.category} ${row.modeLabel} ${row.detail.scope}`}
      searchPlaceholder="Search reference, title or category…"
      filters={filters}
      emptyTitle={emptyTitle}
      emptyDescription={emptyDescription}
      caption={caption}
    />
  );
}
