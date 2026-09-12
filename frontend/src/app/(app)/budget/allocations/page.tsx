"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FilePlus2, PieChart } from "lucide-react";
import { FullPageLoader, RequirePermission } from "@/components/access/guards";
import { BarChartBasic } from "@/components/charts/charts";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { Money, RefCode } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { Drawer } from "@/components/ui/modal";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { AllocationFormModal } from "@/features/budget/allocation-form";
import { AllocationPanel } from "@/features/budget/allocation-panel";
import { ALLOCATION_VIEW_PERMISSIONS } from "@/features/budget/permissions";
import { BALANCE_CHART_COLORS, BalanceBar, BalanceFigures, BalanceLegend, FundClassBadge, fundCode, utilisationPercent } from "@/features/budget/ui";
import { useBudgetData } from "@/features/budget/use-budget";
import { compareAmounts, sumAmounts } from "@/lib/decimal";
import { formatDate, formatMoney, formatMoneyCompact, formatPercent } from "@/lib/format";
import { divisionBalances, fundUnallocated, totalBalance } from "@/mock/modules/budget/balances";
import { BUDGET_FY, DIVISION_IDS } from "@/mock/modules/budget/constants";
import { allocationHref } from "@/mock/modules/budget/links";
import type { Allocation } from "@/mock/modules/budget/types";
import { allocationWorkflow } from "@/mock/modules/budget/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

const COLUMNS: Column<Allocation>[] = [
  {
    key: "allocation",
    header: "Allocation",
    sortValue: (row) => row.number,
    cell: (row) => (
      <div className="min-w-60 max-w-md">
        <RefCode className="block text-xs text-slate-500">{row.number}</RefCode>
        <p className="font-medium text-slate-900">{row.title}</p>
      </div>
    ),
  },
  {
    key: "status",
    header: "Status",
    sortValue: (row) => row.status,
    cell: (row) => {
      const meta = stateMeta(allocationWorkflow, row.status);

      return <StatusBadge label={meta.label} tone={meta.tone} />;
    },
  },
  { key: "division", header: "Division", sortValue: (row) => officeName(row.officeId, true), cell: (row) => officeName(row.officeId, true), hideBelow: "md" },
  { key: "kind", header: "Kind", sortValue: (row) => row.kind, cell: (row) => <span className="text-slate-600">{row.kind === "annual" ? "Annual" : "Augmentation"}</span>, hideBelow: "lg" },
  { key: "proposed", header: "Proposed", align: "right", sortValue: (row) => Number(row.amount), cell: (row) => <Money value={row.amount} className="whitespace-nowrap" /> },
  {
    key: "inForce",
    header: "In force",
    align: "right",
    sortValue: (row) => Number(row.confirmedAmount ?? 0),
    cell: (row) => (row.confirmedAmount ? <Money value={row.confirmedAmount} className="whitespace-nowrap font-medium text-slate-900" /> : <span className="text-xs text-slate-500">Not yet</span>),
  },
  { key: "updated", header: "Updated", sortValue: (row) => row.updatedAt, cell: (row) => <span className="whitespace-nowrap text-xs text-slate-600">{formatDate(row.updatedAt)}</span>, hideBelow: "xl" },
];

function AllocationsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedId = searchParams.get("allocation");
  const { user, can } = useSession();
  const { funds, allocations, ledger } = useBudgetData();
  const [creating, setCreating] = useState(false);

  if (!user) {
    return null;
  }

  const divisions: string[] = DIVISION_IDS.filter((divisionId) => canSeeOffice(user, divisionId));
  const balances = divisionBalances(allocations, ledger, funds, BUDGET_FY).filter((row) => divisions.includes(row.divisionId));
  const total = totalBalance(balances);
  const records = allocations.filter((allocation) => allocation.fiscalYear === BUDGET_FY && canSeeOffice(user, allocation.officeId));
  const selected = records.find((allocation) => allocation.id === selectedId);
  const yearFunds = funds.filter((fund) => fund.fiscalYear === BUDGET_FY && fund.status !== "draft");
  const unallocated = sumAmounts(yearFunds.map((fund) => fundUnallocated(fund, allocations)));

  const chartData = balances.map((row) => ({
    division: officeName(row.divisionId, true),
    committed: Number(row.committed),
    reserved: Number(row.reserved),
    available: Math.max(0, Number(row.available)),
  }));

  const filters: TableFilter<Allocation>[] = [
    { key: "status", label: "Status", options: Object.entries(allocationWorkflow.states).map(([value, meta]) => ({ value, label: meta.label })), predicate: (row, value) => row.status === value },
    { key: "division", label: "Division", options: divisions.map((value) => ({ value, label: officeName(value, true) })), predicate: (row, value) => row.officeId === value },
    {
      key: "kind",
      label: "Kind",
      options: [
        { value: "annual", label: "Annual" },
        { value: "augmentation", label: "Augmentation" },
      ],
      predicate: (row, value) => row.kind === value,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Division allocations"
        description="Amounts distributed from recorded funds to each division; only confirmed amounts are in force."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Budget" }, { label: "Allocations" }]}
        meta={<MetaItem>FY {BUDGET_FY}</MetaItem>}
        actions={
          can("budget.allocation.create") ? (
            <Button icon={FilePlus2} onClick={() => setCreating(true)}>
              New allocation
            </Button>
          ) : undefined
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Allocated in force" value={formatMoneyCompact(total.allocated)} hint={`${divisions.length} division${divisions.length === 1 ? "" : "s"} in your scope`} />
        <StatCard label="Committed" value={formatMoneyCompact(total.committed)} hint="CAFs issued" href={routes.cafs} />
        <StatCard label="Reserved" value={formatMoneyCompact(total.reserved)} hint="Approved PRs awaiting a CAF" href={routes.ledger} />
        <StatCard
          label="Available"
          value={formatMoneyCompact(total.available)}
          hint={can("budget.fund.view") ? `Unallocated reserve ${formatMoneyCompact(unallocated)}` : `${formatPercent(utilisationPercent(total), 0)} used`}
        />
      </div>

      <DataTable
        rows={records}
        columns={COLUMNS}
        rowKey={(row) => row.id}
        rowHref={(row) => allocationHref(row.id)}
        searchText={(row) => `${row.number} ${row.title} ${row.purpose} ${officeName(row.officeId)}`}
        searchPlaceholder="Search allocation, division or purpose…"
        filters={filters}
        initialSort={{ key: "updated", direction: "desc" }}
        emptyTitle="No allocations in your scope"
        emptyDescription="Allocations are prepared by the Planning Unit and confirmed by the Budget Officer."
        caption="Division allocations"
      />

      {balances.length === 0 ? (
        <Card>
          <EmptyState icon={PieChart} title="No division in your scope" description="Division allocations are shown to users whose office scope covers a whole division." compact />
        </Card>
      ) : (
        <section className="space-y-4" aria-labelledby="by-division">
          <SectionHeader title={<span id="by-division">By division</span>} description="Committed on issued CAFs, reserved on approved PRs, and what remains available." actions={<BalanceLegend />} />

          <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {balances.map((row) => {
              const annual = records.find((allocation) => allocation.officeId === row.divisionId && allocation.kind === "annual");
              const waiting = records.filter((allocation) => allocation.officeId === row.divisionId && allocation.status !== "confirmed").length;

              return (
                <Card key={row.divisionId}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{officeName(row.divisionId)}</p>
                      <p className="text-xs text-slate-500">{annual ? <RefCode>{annual.number}</RefCode> : "No annual allocation"}</p>
                    </div>
                    <span className="shrink-0 text-xs tabular-nums text-slate-500">{formatPercent(utilisationPercent(row), 0)} used</span>
                  </div>
                  <p className="mt-3 text-xl font-semibold tabular-nums text-slate-900">{formatMoney(row.allocated)}</p>
                  <BalanceBar balance={row} className="mt-3" />
                  <div className="mt-3">
                    <BalanceFigures balance={row} compact />
                  </div>
                  <ul className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs">
                    {row.byFund
                      .filter((line) => compareAmounts(line.allocated, "0") > 0)
                      .map((line) => (
                        <li key={line.fundId} className="flex items-center justify-between gap-3">
                          <FundClassBadge code={fundCode(funds, line.fundId)} />
                          <span className="tabular-nums text-slate-600">
                            {formatMoneyCompact(line.available)} available of {formatMoneyCompact(line.allocated)}
                          </span>
                        </li>
                      ))}
                  </ul>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-slate-500">{waiting > 0 ? `${waiting} awaiting action` : "All confirmed"}</span>
                    {annual ? (
                      <TextLink href={allocationHref(annual.id)} arrow>
                        Open
                      </TextLink>
                    ) : null}
                  </div>
                </Card>
              );
            })}
          </div>

          <Card title="Allocation use by division">
            <BarChartBasic
              data={chartData}
              xKey="division"
              horizontal
              stacked
              valueKind="money"
              height={Math.max(200, balances.length * 56)}
              series={[
                { key: "committed", label: "Committed", color: BALANCE_CHART_COLORS.committed },
                { key: "reserved", label: "Reserved", color: BALANCE_CHART_COLORS.reserved },
                { key: "available", label: "Available", color: BALANCE_CHART_COLORS.available },
              ]}
            />
          </Card>
        </section>
      )}

      <Drawer open={selected !== undefined} onClose={() => router.replace(routes.allocations, { scroll: false })} title={selected ? selected.number : ""} description={selected?.title} width="lg">
        {selected ? <AllocationPanel allocation={selected} /> : null}
      </Drawer>

      <AllocationFormModal open={creating} onClose={() => setCreating(false)} onSaved={(id) => router.replace(allocationHref(id), { scroll: false })} />
    </div>
  );
}

export default function AllocationsPage() {
  return (
    <RequirePermission anyOf={ALLOCATION_VIEW_PERMISSIONS}>
      <Suspense fallback={<FullPageLoader />}>
        <AllocationsContent />
      </Suspense>
    </RequirePermission>
  );
}
