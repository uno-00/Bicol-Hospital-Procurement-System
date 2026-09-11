"use client";

import Link from "next/link";
import { CheckCircle2, ClipboardCheck, CornerUpLeft, FileClock, Send } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { EmptyState, ProgressBar } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { routes } from "@/config/routes";
import { FINAL_PPMP_VIEW_PERMISSIONS } from "@/features/budget/permissions";
import { useBudgetData } from "@/features/budget/use-budget";
import { compareAmounts, percentOf } from "@/lib/decimal";
import { formatDate, formatMoney, formatPercent } from "@/lib/format";
import { allocatedInForce, itemsTotal } from "@/mock/modules/budget/balances";
import { BUDGET_FY, DIVISION_IDS } from "@/mock/modules/budget/constants";
import { currentPpmp, isCurrentPpmp } from "@/mock/modules/budget/selectors";
import type { FinalPpmp } from "@/mock/modules/budget/types";
import { finalPpmpWorkflow } from "@/mock/modules/budget/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

type PpmpRow = { ppmp: FinalPpmp; total: string; allocated: string; current: boolean };

const COLUMNS: Column<PpmpRow>[] = [
  {
    key: "ppmp",
    header: "Final PPMP",
    sortValue: (row) => row.ppmp.number,
    cell: (row) => (
      <div className="min-w-60 max-w-md">
        <p className="font-mono text-xs text-slate-500">{row.ppmp.number}</p>
        <p className="font-medium text-slate-900">{row.ppmp.title}</p>
      </div>
    ),
  },
  { key: "division", header: "Division", sortValue: (row) => officeName(row.ppmp.officeId, true), cell: (row) => officeName(row.ppmp.officeId, true), hideBelow: "md" },
  { key: "items", header: "Items", align: "center", sortValue: (row) => row.ppmp.items.length, cell: (row) => <span className="tabular-nums">{row.ppmp.items.length}</span>, hideBelow: "lg" },
  { key: "total", header: "Total", align: "right", sortValue: (row) => Number(row.total), cell: (row) => <Money value={row.total} className="whitespace-nowrap font-medium text-slate-900" /> },
  {
    key: "allocation",
    header: "Of allocation",
    hideBelow: "lg",
    sortValue: (row) => percentOf(row.total, row.allocated),
    cell: (row) => {
      const share = percentOf(row.total, row.allocated);
      const over = compareAmounts(row.total, row.allocated) > 0;

      return (
        <div className="w-36">
          <ProgressBar value={Math.min(100, share)} tone={over ? "danger" : "brand"} />
          <p className={over ? "mt-1 text-xs font-medium text-rose-700" : "mt-1 text-xs text-slate-500"}>
            {formatPercent(share, 1)} of {formatMoney(row.allocated)}
          </p>
        </div>
      );
    },
  },
  {
    key: "status",
    header: "Status",
    sortValue: (row) => row.ppmp.status,
    cell: (row) => {
      const meta = stateMeta(finalPpmpWorkflow, row.ppmp.status);

      return (
        <div className="flex flex-wrap gap-1.5">
          <StatusBadge label={meta.label} tone={meta.tone} />
          {row.current ? <Badge tone="brand">Current version</Badge> : null}
          {row.ppmp.supersededById ? <Badge tone="neutral">Superseded</Badge> : null}
        </div>
      );
    },
  },
  { key: "updated", header: "Updated", sortValue: (row) => row.ppmp.updatedAt, cell: (row) => <span className="whitespace-nowrap text-xs text-slate-600">{formatDate(row.ppmp.updatedAt)}</span>, hideBelow: "lg" },
];

function FinalPpmpContent() {
  const { user } = useSession();
  const { allocations, finalPpmps } = useBudgetData();

  if (!user) {
    return null;
  }

  const visible = finalPpmps.filter((ppmp) => canSeeOffice(user, ppmp.officeId));
  const rows: PpmpRow[] = visible.map((ppmp) => ({ ppmp, total: itemsTotal(ppmp.items), allocated: allocatedInForce(allocations, ppmp.fiscalYear, ppmp.officeId), current: isCurrentPpmp(ppmp) }));
  const divisions: string[] = DIVISION_IDS.filter((divisionId) => canSeeOffice(user, divisionId));
  const submitted = visible.filter((ppmp) => ppmp.status === "submitted").length;
  const returned = visible.filter((ppmp) => ppmp.status === "returned").length;
  const drafts = visible.filter((ppmp) => ppmp.status === "draft").length;
  const currents = visible.filter(isCurrentPpmp).length;

  const filters: TableFilter<PpmpRow>[] = [
    { key: "status", label: "Status", options: Object.entries(finalPpmpWorkflow.states).map(([value, meta]) => ({ value, label: meta.label })), predicate: (row, value) => row.ppmp.status === value },
    { key: "division", label: "Division", options: divisions.map((value) => ({ value, label: officeName(value, true) })), predicate: (row, value) => row.ppmp.officeId === value },
    {
      key: "version",
      label: "Version",
      options: [
        { value: "current", label: "Current versions" },
        { value: "revision", label: "Revisions in progress" },
        { value: "superseded", label: "Superseded" },
      ],
      predicate: (row, value) => (value === "current" ? row.current : value === "superseded" ? Boolean(row.ppmp.supersededById) : ["draft", "submitted", "returned"].includes(row.ppmp.status)),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Final PPMP and WFP"
        description="Each division's Final PPMP and Work and Financial Plan, prepared within the amount actually allocated. Approved versions are the sources of the Final APP and of Purchase Requests."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Budget" }, { label: "Final PPMP / WFP" }]}
        badges={<Badge tone="neutral">FY {BUDGET_FY}</Badge>}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Current approved versions" value={currents} icon={CheckCircle2} tone="success" hint={`${divisions.length} division${divisions.length === 1 ? "" : "s"} in your scope`} />
        <StatCard label="Awaiting budget approval" value={submitted} icon={Send} tone="info" hint="Checked against the allocation per fund" />
        <StatCard label="Returned for correction" value={returned} icon={CornerUpLeft} tone="warning" hint="Reason recorded on the plan" />
        <StatCard label="Drafts" value={drafts} icon={FileClock} tone="neutral" hint="Being prepared by the division" />
      </div>

      {divisions.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {divisions.map((divisionId) => {
            const plan = currentPpmp(visible, divisionId, BUDGET_FY);
            const allocated = allocatedInForce(allocations, BUDGET_FY, divisionId);
            const total = plan ? itemsTotal(plan.items) : "0.00";
            const share = percentOf(total, allocated);
            const inProgress = visible.filter((ppmp) => ppmp.officeId === divisionId && ["draft", "submitted", "returned"].includes(ppmp.status));

            return (
              <Card key={divisionId}>
                <p className="text-sm font-semibold text-slate-900">{officeName(divisionId)}</p>
                {plan ? (
                  <>
                    <Link href={routes.finalPpmpDetail(plan.id)} className="mt-0.5 inline-block font-mono text-xs text-brand-700 hover:underline">
                      {plan.number}
                    </Link>
                    <p className="mt-3 text-xl font-semibold tabular-nums text-slate-900">{formatMoney(total)}</p>
                    <p className="text-xs text-slate-500">
                      {formatPercent(share, 1)} of the {formatMoney(allocated)} allocation · {plan.items.length} items
                    </p>
                    <ProgressBar value={Math.min(100, share)} tone={compareAmounts(total, allocated) > 0 ? "danger" : "brand"} className="mt-3" />
                  </>
                ) : (
                  <p className="mt-3 text-sm text-slate-500">No approved Final PPMP yet.</p>
                )}
                {inProgress.length > 0 ? (
                  <ul className="mt-4 space-y-1.5 border-t border-slate-100 pt-3">
                    {inProgress.map((ppmp) => {
                      const meta = stateMeta(finalPpmpWorkflow, ppmp.status);

                      return (
                        <li key={ppmp.id}>
                          <Link href={routes.finalPpmpDetail(ppmp.id)} className="flex items-center justify-between gap-2 text-xs hover:underline">
                            <span className="font-medium text-slate-700">Revision {ppmp.version}</span>
                            <StatusBadge label={meta.label} tone={meta.tone} />
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </Card>
            );
          })}
        </div>
      ) : (
        <Card>
          <EmptyState icon={ClipboardCheck} title="No division in your scope" description="Final PPMPs are kept per division. They are shown to users whose office scope covers a whole division." compact />
        </Card>
      )}

      <DataTable
        rows={rows}
        columns={COLUMNS}
        rowKey={(row) => row.ppmp.id}
        rowHref={(row) => routes.finalPpmpDetail(row.ppmp.id)}
        searchText={(row) => `${row.ppmp.number} ${row.ppmp.title} ${officeName(row.ppmp.officeId)} ${row.ppmp.items.map((entry) => `${entry.id} ${entry.description}`).join(" ")}`}
        searchPlaceholder="Search plan, division or item…"
        filters={filters}
        initialSort={{ key: "updated", direction: "desc" }}
        emptyTitle="No Final PPMPs in your scope"
        emptyDescription="A division prepares its Final PPMP and WFP after its allocation is confirmed."
        caption="Final PPMP versions"
      />
    </div>
  );
}

export default function FinalPpmpPage() {
  return (
    <RequirePermission anyOf={FINAL_PPMP_VIEW_PERMISSIONS}>
      <FinalPpmpContent />
    </RequirePermission>
  );
}
