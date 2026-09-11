"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { FilePlus2, Hourglass, Landmark, PieChart, Wallet } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Money } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Segmented } from "@/components/ui/tabs";
import { routes } from "@/config/routes";
import { FundFormModal } from "@/features/budget/fund-form";
import { FUND_VIEW_PERMISSIONS } from "@/features/budget/permissions";
import { FundClassBadge } from "@/features/budget/ui";
import { useBudgetData } from "@/features/budget/use-budget";
import { percentOf, subtractAmounts, sumAmounts } from "@/lib/decimal";
import { formatMoneyCompact, formatPercent } from "@/lib/format";
import { fundDrawn } from "@/mock/modules/budget/balances";
import { BUDGET_FY, FUND_CLASS_LABELS } from "@/mock/modules/budget/constants";
import type { Fund, FundClassCode } from "@/mock/modules/budget/types";
import { fundWorkflow } from "@/mock/modules/budget/workflows";
import { useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

type FundRow = { fund: Fund; drawn: string; remaining: string; share: number };

const COLUMNS: Column<FundRow>[] = [
  {
    key: "fund",
    header: "Fund",
    sortValue: (row) => row.fund.number,
    cell: (row) => (
      <div className="min-w-64 max-w-md">
        <p className="font-mono text-xs text-slate-500">{row.fund.number}</p>
        <p className="font-medium text-slate-900">{row.fund.title}</p>
        <p className="text-xs text-slate-500">{row.fund.source}</p>
      </div>
    ),
  },
  { key: "class", header: "Class", sortValue: (row) => row.fund.classCode, cell: (row) => <FundClassBadge code={row.fund.classCode} /> },
  { key: "year", header: "FY", sortValue: (row) => row.fund.fiscalYear, cell: (row) => <span className="text-slate-600">{row.fund.fiscalYear}</span>, hideBelow: "md" },
  { key: "amount", header: "Appropriation", align: "right", sortValue: (row) => Number(row.fund.amount), cell: (row) => <Money value={row.fund.amount} className="whitespace-nowrap font-medium text-slate-900" /> },
  { key: "allocated", header: "Allocated", align: "right", sortValue: (row) => Number(row.drawn), cell: (row) => <Money value={row.drawn} className="whitespace-nowrap" /> },
  { key: "remaining", header: "Remaining", align: "right", sortValue: (row) => Number(row.remaining), cell: (row) => <Money value={row.remaining} className="whitespace-nowrap font-medium text-emerald-700" /> },
  {
    key: "share",
    header: "Distributed",
    hideBelow: "lg",
    sortValue: (row) => row.share,
    cell: (row) => (
      <div className="w-32">
        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.min(100, row.share)}%` }} />
        </div>
        <p className="mt-1 text-xs text-slate-500">{formatPercent(row.share, 0)}</p>
      </div>
    ),
  },
  {
    key: "status",
    header: "Status",
    sortValue: (row) => row.fund.status,
    cell: (row) => {
      const meta = stateMeta(fundWorkflow, row.fund.status);

      return (
        <div className="flex flex-wrap gap-1.5">
          <StatusBadge label={meta.label} tone={meta.tone} />
          {row.fund.awaitingEnactment ? <Badge tone="warning">Awaiting enactment</Badge> : null}
        </div>
      );
    },
  },
];

const FILTERS: TableFilter<FundRow>[] = [
  { key: "status", label: "Status", options: Object.entries(fundWorkflow.states).map(([value, meta]) => ({ value, label: meta.label })), predicate: (row, value) => row.fund.status === value },
  {
    key: "class",
    label: "Class",
    options: (Object.keys(FUND_CLASS_LABELS) as FundClassCode[]).map((code) => ({ value: code, label: `${code} — ${FUND_CLASS_LABELS[code]}` })),
    predicate: (row, value) => row.fund.classCode === value,
  },
];

function FundsContent() {
  const router = useRouter();
  const { can } = useSession();
  const { funds, allocations } = useBudgetData();
  const [year, setYear] = useState(String(BUDGET_FY));
  const [creating, setCreating] = useState(false);

  const rows = useMemo<FundRow[]>(
    () =>
      funds.map((fund) => {
        const drawn = fundDrawn(fund, allocations);

        return { fund, drawn, remaining: subtractAmounts(fund.amount, drawn), share: percentOf(drawn, fund.amount) };
      }),
    [funds, allocations],
  );

  const years = Array.from(new Set(funds.map((fund) => fund.fiscalYear))).sort((a, b) => a - b);
  const visible = year === "all" ? rows : rows.filter((row) => String(row.fund.fiscalYear) === year);
  const recorded = visible.filter((row) => row.fund.status !== "draft");
  const drafts = visible.filter((row) => row.fund.status === "draft");
  const appropriation = sumAmounts(recorded.map((row) => row.fund.amount));
  const allocated = sumAmounts(recorded.map((row) => row.drawn));
  const unallocated = sumAmounts(recorded.map((row) => row.remaining));
  const yearLabel = year === "all" ? "All fiscal years" : `FY ${year}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Funds and appropriations"
        description="Appropriations and income authorities recorded with their legal basis. Divisions can only be allocated what a recorded fund still holds."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Budget" }, { label: "Funds & GAA" }]}
        actions={
          <>
            <Segmented options={[...years.map((value) => ({ id: String(value), label: `FY ${value}` })), { id: "all", label: "All years" }]} value={year} onChange={setYear} />
            {can("budget.fund.record") ? (
              <Button icon={FilePlus2} onClick={() => setCreating(true)}>
                Record new fund
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Appropriations recorded" value={formatMoneyCompact(appropriation)} icon={Landmark} tone="brand" hint={`${recorded.length} fund${recorded.length === 1 ? "" : "s"} · ${yearLabel}`} />
        <StatCard label="Allocated to divisions" value={formatMoneyCompact(allocated)} icon={PieChart} tone="violet" hint={`${formatPercent(percentOf(allocated, appropriation), 0)} of recorded funds`} href={routes.allocations} />
        <StatCard label="Unallocated reserve" value={formatMoneyCompact(unallocated)} icon={Wallet} tone="success" hint="Available for new allocations" />
        <StatCard label="Drafts not yet recorded" value={drafts.length} icon={Hourglass} tone="warning" hint={drafts.length > 0 ? `${formatMoneyCompact(sumAmounts(drafts.map((row) => row.fund.amount)))} awaiting enactment or authority` : "Nothing pending"} />
      </div>

      <DataTable
        rows={visible}
        columns={COLUMNS}
        rowKey={(row) => row.fund.id}
        rowHref={(row) => routes.fund(row.fund.id)}
        searchText={(row) => `${row.fund.number} ${row.fund.title} ${row.fund.source} ${row.fund.legalBasis} ${row.fund.allotmentRef}`}
        searchPlaceholder="Search fund, source or allotment…"
        filters={FILTERS}
        initialSort={{ key: "fund", direction: "asc" }}
        emptyTitle={`No funds for ${yearLabel}`}
        emptyDescription="Funds are recorded by the Planning Unit once the appropriation is enacted or the income authority is approved."
        caption="Funds and appropriations"
      />

      <FundFormModal open={creating} onClose={() => setCreating(false)} onSaved={(id) => router.push(routes.fund(id))} />
    </div>
  );
}

export default function FundsPage() {
  return (
    <RequirePermission anyOf={FUND_VIEW_PERMISSIONS}>
      <FundsContent />
    </RequirePermission>
  );
}
