"use client";

import Link from "next/link";
import { useState } from "react";
import { BookText, Hourglass, Lock, RotateCcw, Wallet } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Segmented } from "@/components/ui/tabs";
import { routes } from "@/config/routes";
import { LEDGER_VIEW_PERMISSIONS } from "@/features/budget/permissions";
import { BalanceBar, BalanceLegend, FundClassBadge, LedgerTypeBadge, fundCode, utilisationPercent } from "@/features/budget/ui";
import { useBudgetData } from "@/features/budget/use-budget";
import { sumAmounts } from "@/lib/decimal";
import { formatDateTime, formatMoneyCompact, formatPercent } from "@/lib/format";
import { balanceFor, ledgerBuckets } from "@/mock/modules/budget/balances";
import { BUDGET_FY, DIVISION_IDS, LEDGER_TYPE_META } from "@/mock/modules/budget/constants";
import type { LedgerEntry, LedgerEntryType } from "@/mock/modules/budget/types";
import { canSeeOffice, officeName } from "@/mock/people";
import { useSession } from "@/mock/session";

const AMOUNT_TONE: Record<LedgerEntryType, string> = {
  reservation: "text-sky-700",
  commitment: "text-brand-700",
  reversal: "text-amber-700",
  release: "text-slate-600",
};

function LedgerContent() {
  const { user, can } = useSession();
  const { funds, allocations, ledger, cafs } = useBudgetData();
  const [fundFilter, setFundFilter] = useState("all");

  if (!user) {
    return null;
  }

  const divisions: string[] = DIVISION_IDS.filter((divisionId) => canSeeOffice(user, divisionId));
  const yearFunds = funds.filter((fund) => fund.fiscalYear === BUDGET_FY && fund.status !== "draft");
  const bars = divisions.map((divisionId) => ({ divisionId, balance: balanceFor(allocations, ledger, BUDGET_FY, divisionId, fundFilter === "all" ? undefined : fundFilter) }));
  const rows = ledger.filter((entry) => entry.fiscalYear === BUDGET_FY && canSeeOffice(user, entry.officeId));
  const buckets = ledgerBuckets(rows, {});
  const released = sumAmounts(rows.filter((entry) => entry.type === "release").map((entry) => entry.amount));
  const knownCafs = new Set(cafs.map((caf) => caf.id));
  const canOpenCaf = can("budget.caf.view");
  const canOpenPr = can("procurement.pr.view");

  const columns: Column<LedgerEntry>[] = [
    {
      key: "entry",
      header: "Entry",
      sortValue: (row) => row.postedAt,
      cell: (row) => (
        <div className="whitespace-nowrap">
          <p className="font-mono text-xs font-medium text-slate-900">{row.entryNo}</p>
          <p className="text-xs text-slate-500">{formatDateTime(row.postedAt)}</p>
        </div>
      ),
    },
    { key: "type", header: "Type", sortValue: (row) => row.type, cell: (row) => <LedgerTypeBadge type={row.type} /> },
    {
      key: "office",
      header: "Office",
      hideBelow: "md",
      sortValue: (row) => officeName(row.officeId, true),
      cell: (row) => (
        <div>
          <p className="text-slate-800">{officeName(row.officeId, true)}</p>
          <p className="text-xs text-slate-500">{officeName(row.divisionId, true)}</p>
        </div>
      ),
    },
    { key: "fund", header: "Fund", sortValue: (row) => fundCode(funds, row.fundId) ?? "", cell: (row) => <FundClassBadge code={fundCode(funds, row.fundId)} /> },
    {
      key: "refs",
      header: "PR / CAF",
      sortValue: (row) => row.prNo ?? "",
      cell: (row) => (
        <div className="whitespace-nowrap text-xs">
          {row.prNo ? (
            canOpenPr && row.prId ? (
              <Link href={routes.purchaseRequest(row.prId)} onClick={(event) => event.stopPropagation()} className="block font-medium text-brand-700 hover:underline">
                {row.prNo}
              </Link>
            ) : (
              <span className="block font-medium text-slate-700">{row.prNo}</span>
            )
          ) : null}
          {row.cafNo ? (
            canOpenCaf && row.cafId && knownCafs.has(row.cafId) ? (
              <Link href={routes.caf(row.cafId)} onClick={(event) => event.stopPropagation()} className="block text-brand-700 hover:underline">
                {row.cafNo}
              </Link>
            ) : (
              <span className="block text-slate-500">{row.cafNo}</span>
            )
          ) : null}
        </div>
      ),
    },
    {
      key: "description",
      header: "Description",
      hideBelow: "lg",
      cell: (row) => (
        <div className="max-w-sm">
          <p className="text-slate-700">{row.description}</p>
          <p className="text-xs text-slate-500">{row.postedByName}</p>
        </div>
      ),
    },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      sortValue: (row) => Number(row.amount),
      cell: (row) => (
        <div className="whitespace-nowrap">
          <Money value={row.amount} className={`font-medium ${AMOUNT_TONE[row.type]}`} />
          <p className="text-[11px] text-slate-500">{LEDGER_TYPE_META[row.type].effect}</p>
        </div>
      ),
    },
  ];

  const filters: TableFilter<LedgerEntry>[] = [
    { key: "type", label: "Type", options: (Object.keys(LEDGER_TYPE_META) as LedgerEntryType[]).map((value) => ({ value, label: LEDGER_TYPE_META[value].label })), predicate: (row, value) => row.type === value },
    { key: "division", label: "Division", options: DIVISION_IDS.filter((divisionId) => rows.some((row) => row.divisionId === divisionId)).map((value) => ({ value, label: officeName(value, true) })), predicate: (row, value) => row.divisionId === value },
    { key: "fund", label: "Fund", options: yearFunds.map((fund) => ({ value: fund.id, label: fund.classCode })), predicate: (row, value) => row.fundId === value },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Balances and reservation ledger"
        description="Every movement on the FY 2026 allocations: reservations on PR approval, commitments on CAF issue, reversals on supersession and releases. Available = allocated − committed − reserved."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Budget" }, { label: "Balances & Ledger" }]}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Entries posted" value={rows.length} icon={BookText} tone="neutral" hint={`FY ${BUDGET_FY} · your scope`} />
        <StatCard label="Reserved — awaiting CAF" value={formatMoneyCompact(buckets.reserved)} icon={Hourglass} tone="info" hint="Approved PRs not yet certified" />
        <StatCard label="Committed — CAF issued" value={formatMoneyCompact(buckets.committed)} icon={Lock} tone="success" hint="Certified amounts locked" />
        <StatCard label="Released to available" value={formatMoneyCompact(released)} icon={RotateCcw} tone="warning" hint="Procurements that ended without award" />
      </div>

      <Card
        title="Balances by division"
        description={`Allocations in force for FY ${BUDGET_FY}${fundFilter === "all" ? "" : ` on ${yearFunds.find((fund) => fund.id === fundFilter)?.title ?? "the selected fund"}`}.`}
        icon={Wallet}
        actions={<Segmented options={[{ id: "all", label: "All funds" }, ...yearFunds.map((fund) => ({ id: fund.id, label: fund.classCode }))]} value={fundFilter} onChange={setFundFilter} />}
      >
        {bars.length === 0 ? (
          <EmptyState icon={Wallet} title="No division in your scope" description="Division balances are shown to users whose office scope covers a whole division. Your office's entries are listed below." compact />
        ) : (
          <div className="space-y-5">
            <ul className="space-y-4">
              {bars.map((row) => (
                <li key={row.divisionId} className="grid gap-2 md:grid-cols-[14rem_1fr_16rem] md:items-center md:gap-4">
                  <span className="text-sm font-medium text-slate-800">{officeName(row.divisionId)}</span>
                  <BalanceBar balance={row.balance} height="h-3" />
                  <span className="text-xs tabular-nums text-slate-600 md:text-right">
                    <span className="font-semibold text-emerald-700">{formatMoneyCompact(row.balance.available)}</span> available of {formatMoneyCompact(row.balance.allocated)} ·{" "}
                    {formatPercent(utilisationPercent(row.balance), 0)} used
                  </span>
                </li>
              ))}
            </ul>
            <BalanceLegend className="border-t border-slate-100 pt-3" />
          </div>
        )}
      </Card>

      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(row) => row.id}
        searchText={(row) => `${row.entryNo} ${row.prNo ?? ""} ${row.cafNo ?? ""} ${row.description} ${officeName(row.officeId)}`}
        searchPlaceholder="Search entry, PR, CAF or description…"
        filters={filters}
        initialSort={{ key: "entry", direction: "desc" }}
        pageSize={15}
        emptyTitle="No ledger entries in your scope"
        emptyDescription="Entries are posted when a Purchase Request is approved and when a CAF is issued, superseded or released."
        caption="Reservation ledger"
      />
    </div>
  );
}

export default function LedgerPage() {
  return (
    <RequirePermission anyOf={LEDGER_VIEW_PERMISSIONS}>
      <LedgerContent />
    </RequirePermission>
  );
}
