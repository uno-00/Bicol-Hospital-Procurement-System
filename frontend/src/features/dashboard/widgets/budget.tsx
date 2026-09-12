"use client";

import Link from "next/link";
import { BadgeCheck, BarChart3 } from "lucide-react";
import { BarChartBasic } from "@/components/charts/charts";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { prsAwaitingCaf, type PurchaseRequestLite } from "@/features/budget/external";
import { BALANCE_CHART_COLORS, FundClassBadge, fundCode, utilisationPercent } from "@/features/budget/ui";
import { useBudgetData, useDivisionBalances } from "@/features/budget/use-budget";
import type { DashboardWidget } from "@/features/dashboard/types";
import { CardSummary, ROW_LINK } from "@/features/dashboard/ui";
import { sumAmounts } from "@/lib/decimal";
import { formatDate, formatMoney, formatMoneyCompact, formatPercent } from "@/lib/format";
import { useCollection } from "@/mock/hooks";
import { totalBalance } from "@/mock/modules/budget/balances";
import { BUDGET_FY } from "@/mock/modules/budget/constants";
import { canSeeOffice, officeName } from "@/mock/people";
import { useSession } from "@/mock/session";

/**
 * Dashboard cards contributed by the budget module (owned by that module). The
 * FY budget donut is the reports module's "Budget utilisation" card, which every
 * role holding these permissions already sees.
 */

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
    <Card
      title="CAFs to issue"
      description="Issuing numbers the certificate and locks the amount."
      padded={false}
      actions={
        <TextLink href={routes.cafs} arrow>
          All CAFs
        </TextLink>
      }
    >
      <CardSummary
        value={prepared.length}
        aside={
          intake.length > 0 ? (
            <TextLink href={routes.cafs}>
              {intake.length} approved PR{intake.length === 1 ? "" : "s"} awaiting preparation
            </TextLink>
          ) : undefined
        }
      >
        prepared · {formatMoney(total)} to certify
      </CardSummary>
      {prepared.length === 0 ? (
        <EmptyState icon={BadgeCheck} title="No CAF waiting to be issued" description="Prepared CAFs appear here for review and issue." compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {prepared.map((caf) => (
            <li key={caf.id}>
              <Link href={routes.caf(caf.id)} className={ROW_LINK}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900">{caf.title}</span>
                  <span className="block text-xs tabular-nums text-slate-500">
                    {caf.prNo} · {officeName(caf.officeId, true)} · prepared {formatDate(caf.preparedAt)}
                  </span>
                </span>
                <FundClassBadge code={fundCode(funds, caf.fundId)} />
                <span className="text-sm font-medium tabular-nums text-slate-900">{formatMoney(caf.amount)}</span>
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
    <Card
      title="Utilisation by division"
      description={`FY ${BUDGET_FY} allocations in force.`}
      actions={
        <TextLink href={routes.ledger} arrow>
          Ledger
        </TextLink>
      }
    >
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

export const budgetWidgets: DashboardWidget[] = [
  { id: "budget-cafs-to-issue", title: "CAFs to issue", anyPermission: ["budget.caf.issue"], column: "main", order: 20, Component: CafsToIssue },
  { id: "budget-utilisation-by-division", title: "Utilisation by division", anyPermission: ["budget.allocation.confirm"], column: "main", order: 21, Component: UtilisationByDivision },
];
