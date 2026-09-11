"use client";

import Link from "next/link";
import { ArrowRight, BadgeCheck, BarChart3, PieChart } from "lucide-react";
import { BarChartBasic, ChartLegend, DonutChart } from "@/components/charts/charts";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { routes } from "@/config/routes";
import { prsAwaitingCaf, type PurchaseRequestLite } from "@/features/budget/external";
import { BALANCE_CHART_COLORS, FundClassBadge, fundCode, utilisationPercent } from "@/features/budget/ui";
import { useBudgetData, useDivisionBalances } from "@/features/budget/use-budget";
import type { DashboardWidget } from "@/features/dashboard/types";
import { sumAmounts } from "@/lib/decimal";
import { formatDate, formatMoney, formatMoneyCompact, formatPercent } from "@/lib/format";
import { useCollection } from "@/mock/hooks";
import { fundUnallocated, totalBalance } from "@/mock/modules/budget/balances";
import { BUDGET_FY } from "@/mock/modules/budget/constants";
import { canSeeOffice, officeName } from "@/mock/people";
import { useSession } from "@/mock/session";

/** Dashboard cards contributed by the budget module (owned by that module). */

function ViewAll({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
      {label} <ArrowRight className="size-4" aria-hidden />
    </Link>
  );
}

/** Budget Officer: prepared CAFs waiting to be issued, and PRs waiting for a CAF. */
function CafsToIssue() {
  const { user } = useSession();
  const { funds, cafs } = useBudgetData();
  const prs = useCollection<PurchaseRequestLite>("purchaseRequests");

  if (!user) {
    return null;
  }

  const prepared = cafs.filter((caf) => caf.status === "prepared" && canSeeOffice(user, caf.officeId)).sort((a, b) => a.preparedAt.localeCompare(b.preparedAt));
  const intake = prsAwaitingCaf(prs, cafs).filter((pr) => canSeeOffice(user, pr.officeId));
  const total = sumAmounts(prepared.map((caf) => caf.amount));

  return (
    <Card title="CAFs to issue" description="Issuing numbers the certificate and locks the amount." icon={BadgeCheck} padded={false} actions={<ViewAll href={routes.cafs} label="All CAFs" />}>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 border-b border-slate-100 px-5 py-4">
        <span className="text-3xl font-semibold tabular-nums text-slate-900">{prepared.length}</span>
        <span className="text-sm text-slate-500">prepared · {formatMoney(total)} to certify</span>
        {intake.length > 0 ? (
          <Link href={routes.cafs} className="ml-auto text-xs font-medium text-amber-700 hover:underline">
            {intake.length} approved PR{intake.length === 1 ? "" : "s"} awaiting preparation
          </Link>
        ) : null}
      </div>
      {prepared.length === 0 ? (
        <EmptyState icon={BadgeCheck} title="No CAF waiting to be issued" description="Prepared CAFs appear here for review and issue." compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {prepared.map((caf) => (
            <li key={caf.id}>
              <Link href={routes.caf(caf.id)} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3.5 hover:bg-slate-50">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900">{caf.title}</span>
                  <span className="block text-xs text-slate-500">
                    {caf.prNo} · {officeName(caf.officeId, true)} · prepared {formatDate(caf.preparedAt)}
                  </span>
                </span>
                <FundClassBadge code={fundCode(funds, caf.fundId)} />
                <span className="text-sm font-semibold tabular-nums text-slate-900">{formatMoney(caf.amount)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Budget Officer: committed, reserved and available per division. */
function UtilisationByDivision() {
  const { user } = useSession();
  const { rows } = useDivisionBalances(BUDGET_FY);

  if (!user) {
    return null;
  }

  const visible = rows.filter((row) => canSeeOffice(user, row.divisionId));
  const total = totalBalance(visible);
  const data = visible.map((row) => ({
    division: officeName(row.divisionId, true),
    committed: Number(row.committed),
    reserved: Number(row.reserved),
    available: Math.max(0, Number(row.available)),
  }));

  return (
    <Card title="Utilisation by division" description={`FY ${BUDGET_FY} allocations in force.`} icon={BarChart3} actions={<ViewAll href={routes.ledger} label="Ledger" />}>
      {visible.length === 0 ? (
        <EmptyState icon={BarChart3} title="No division in your scope" compact />
      ) : (
        <div className="space-y-3">
          <BarChartBasic
            data={data}
            xKey="division"
            horizontal
            stacked
            valueKind="money"
            height={Math.max(200, visible.length * 48)}
            series={[
              { key: "committed", label: "Committed", color: BALANCE_CHART_COLORS.committed },
              { key: "reserved", label: "Reserved", color: BALANCE_CHART_COLORS.reserved },
              { key: "available", label: "Available", color: BALANCE_CHART_COLORS.available },
            ]}
          />
          <p className="text-xs text-slate-500">
            {formatPercent(utilisationPercent(total), 1)} of {formatMoneyCompact(total.allocated)} committed or reserved · {formatMoneyCompact(total.available)} available
          </p>
        </div>
      )}
    </Card>
  );
}

/** Planning Officer, HoPE and Accounting: the FY 2026 budget at a glance. */
function BudgetUtilisation() {
  const { user, can } = useSession();
  const { funds, allocations } = useBudgetData();
  const { rows } = useDivisionBalances(BUDGET_FY);

  if (!user) {
    return null;
  }

  const total = totalBalance(rows.filter((row) => canSeeOffice(user, row.divisionId)));
  const showReserve = can("budget.fund.view");
  const reserve = sumAmounts(funds.filter((fund) => fund.fiscalYear === BUDGET_FY && fund.status !== "draft").map((fund) => fundUnallocated(fund, allocations)));
  const slices = [
    { name: "Committed", amount: total.committed, color: BALANCE_CHART_COLORS.committed },
    { name: "Reserved", amount: total.reserved, color: BALANCE_CHART_COLORS.reserved },
    { name: "Available", amount: total.available, color: BALANCE_CHART_COLORS.available },
    ...(showReserve ? [{ name: "Unallocated reserve", amount: reserve, color: BALANCE_CHART_COLORS.unallocated }] : []),
  ];

  return (
    <Card title={`Division allocations FY ${BUDGET_FY}`} description="Division allocations by what is committed, reserved and still available." icon={PieChart} actions={can("budget.balance.view") ? <ViewAll href={routes.ledger} label="Balances" /> : undefined}>
      <div className="grid items-center gap-5 sm:grid-cols-2">
        <DonutChart
          data={slices.map((slice) => ({ name: slice.name, value: Math.max(0, Number(slice.amount)), color: slice.color }))}
          valueKind="money"
          height={200}
          centerValue={formatPercent(utilisationPercent(total), 0)}
          centerLabel="committed or reserved"
        />
        <div className="space-y-3">
          <ChartLegend items={slices.map((slice) => ({ label: slice.name, value: formatMoneyCompact(slice.amount), color: slice.color }))} />
          <p className="border-t border-slate-100 pt-3 text-xs text-slate-500">{formatMoney(total.allocated)} allocated to divisions in force.</p>
        </div>
      </div>
    </Card>
  );
}

export const budgetWidgets: DashboardWidget[] = [
  { id: "budget-cafs-to-issue", title: "CAFs to issue", anyPermission: ["budget.caf.issue"], size: "half", order: 20, Component: CafsToIssue },
  { id: "budget-utilisation-by-division", title: "Utilisation by division", anyPermission: ["budget.allocation.confirm"], size: "half", order: 21, Component: UtilisationByDivision },
  {
    id: "budget-utilisation-fy",
    title: `Division allocations FY ${BUDGET_FY}`,
    anyPermission: ["budget.fund.record", "dashboard.management.view", "contract.payment.track"],
    size: "half",
    order: 22,
    Component: BudgetUtilisation,
  },
];
