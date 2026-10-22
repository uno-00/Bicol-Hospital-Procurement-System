"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Flag, Layers, PiggyBank, Wallet } from "lucide-react";
import { BarChartBasic } from "@/components/charts/charts";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { AWARDED_STAGES } from "@/features/reports/compute/pipeline";
import { apiGet } from "@/lib/api/client";
import { percentOf, subtractAmounts, sumAmounts } from "@/lib/decimal";
import { formatMoney, formatMoneyCompact, formatPercent } from "@/lib/format";
import { useCollection } from "@/mock/hooks";
import { balanceFor } from "@/mock/modules/budget/balances";
import { BUDGET_FY } from "@/mock/modules/budget/constants";
import type { Allocation, LedgerEntry } from "@/mock/modules/budget/types";
import { canSeeOffice } from "@/mock/people";
import { useSession } from "@/mock/session";
import { LIFECYCLE_PHASES, phaseIndexOf, type ActivityStage } from "@/mock/spine";

/**
 * The reports module's dashboard cards with every phase on the backend. They
 * read the records loaded for this user (already scoped by the backend) or
 * the backend's management dashboard; they never run a report, because a
 * run is recorded and audited.
 */

interface Activity {
  id: string;
  title: string;
  officeId: string;
  status: string;
  abc: string;
}

interface ContractRow {
  id: string;
  activityId: string;
  title?: string;
  abc: string;
  amount: string;
  status: string;
}

function useScopedActivities(): Activity[] {
  const { user } = useSession();
  const activities = useCollection<Activity>("procurementActivities");

  return useMemo(() => (user ? activities.filter((activity) => canSeeOffice(user, activity.officeId)) : []), [activities, user]);
}

function PipelineValueWidget() {
  const { can } = useSession();
  const activities = useScopedActivities();
  const phases = useMemo(
    () =>
      LIFECYCLE_PHASES.map((phase, index) => {
        const inPhase = activities.filter((activity) => phaseIndexOf(activity.status as ActivityStage) === index);

        return { phase: phase.label, count: inPhase.length, value: Number(sumAmounts(inPhase.map((activity) => activity.abc))) };
      }).filter((phase) => phase.count > 0),
    [activities],
  );
  const total = sumAmounts(activities.map((activity) => activity.abc));

  return (
    <Card
      title="Procurement value by lifecycle phase"
      description="Approved budget (ABC) of the procurements in your scope."
      actions={
        can("report.operational.run") ? (
          <TextLink href={routes.report("procurement-pipeline")} arrow>
            Open report
          </TextLink>
        ) : undefined
      }
    >
      {phases.length === 0 ? (
        <EmptyState icon={Layers} title="No procurements in your scope" compact />
      ) : (
        <>
          <BarChartBasic data={phases} xKey="phase" series={[{ key: "value", label: "ABC" }]} valueKind="money" horizontal height={Math.max(180, phases.length * 36)} />
          <p className="mt-3 text-xs text-slate-500">
            {activities.length} procurement{activities.length === 1 ? "" : "s"} · {formatMoneyCompact(total)} total ABC
          </p>
        </>
      )}
    </Card>
  );
}

function BudgetUtilisationWidget() {
  const { can } = useSession();
  const allocations = useCollection<Allocation>("allocations");
  const ledger = useCollection<LedgerEntry>("ledgerEntries");
  const balance = useMemo(() => balanceFor(allocations, ledger, BUDGET_FY), [allocations, ledger]);
  const rows = [
    { label: "Committed (CAF issued)", amount: balance.committed },
    { label: "Reserved (PR approved)", amount: balance.reserved },
    { label: "Available", amount: balance.available },
  ];

  return (
    <Card
      title={`Budget utilisation FY ${BUDGET_FY}`}
      description="Confirmed allocations in your scope against reservations and commitments."
      actions={
        can("report.budget.run") ? (
          <TextLink href={routes.report("budget-utilization")} arrow>
            Open report
          </TextLink>
        ) : undefined
      }
    >
      {Number(balance.allocated) === 0 ? (
        <EmptyState icon={Wallet} title="No allocation in your scope" compact />
      ) : (
        <div className="space-y-3">
          <div>
            <p className="text-2xl font-semibold tracking-tight tabular-nums text-slate-900">{formatPercent(percentOf(balance.committed, balance.allocated), 0)}</p>
            <p className="text-sm text-slate-600">of {formatMoneyCompact(balance.allocated)} allocated is committed</p>
          </div>
          <ul className="space-y-1.5 border-t border-slate-100 pt-3 text-sm">
            {rows.map((row) => (
              <li key={row.label} className="flex items-baseline justify-between gap-3">
                <span className="text-slate-600">{row.label}</span>
                <span className="tabular-nums text-slate-900">{formatMoney(row.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

interface ManagementDashboard {
  open_protests?: number;
  suspended_activities?: number;
  overdue_dates?: number;
}

function RedFlagsWidget() {
  const { can } = useSession();
  const management = can("dashboard.management.view");
  const [data, setData] = useState<ManagementDashboard | null>(null);

  useEffect(() => {
    if (!management) {
      return;
    }

    let live = true;

    apiGet<ManagementDashboard>("/dashboard/management")
      .then((value) => live && setData(value))
      .catch(() => live && setData({}));

    return () => {
      live = false;
    };
  }, [management]);

  const counts = data
    ? [
        { label: "Overdue scheduled dates", value: data.overdue_dates ?? 0 },
        { label: "Unresolved protests", value: data.open_protests ?? 0 },
        { label: "Suspended procurements", value: data.suspended_activities ?? 0 },
      ]
    : [];

  return (
    <Card
      title="Red flags"
      description={management ? "Exceptions in your scope, counted by the backend." : "Exceptions found in the records in your scope."}
      actions={
        can("report.compliance.run") ? (
          <TextLink href={routes.report("red-flags")} arrow>
            All red flags
          </TextLink>
        ) : undefined
      }
    >
      {management ? (
        <ul className="space-y-1.5 text-sm">
          {counts.map((item) => (
            <li key={item.label} className="flex items-baseline justify-between gap-3">
              <span className="text-slate-600">{item.label}</span>
              <span className="font-semibold tabular-nums text-slate-900">{item.value}</span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={Flag} title="Run the red flags report" description="It lists overdue dates, unresolved protests, flagged conflict checks, overdue milestones and expired supplier documents. Every run is recorded." compact />
      )}
    </Card>
  );
}

function SavingsWidget() {
  const { can } = useSession();
  const activities = useScopedActivities();
  const contracts = useCollection<ContractRow>("contracts");
  const summary = useMemo(() => {
    const awarded = new Map(activities.filter((activity) => AWARDED_STAGES.includes(activity.status as ActivityStage)).map((activity) => [activity.id, activity]));
    const rows = contracts.filter((contract) => awarded.has(contract.activityId) && contract.amount);
    const abc = sumAmounts(rows.map((contract) => contract.abc));
    const contracted = sumAmounts(rows.map((contract) => contract.amount));

    return {
      rows: rows.map((contract) => ({ id: contract.id, title: awarded.get(contract.activityId)?.title ?? contract.title ?? contract.id, savings: subtractAmounts(contract.abc, contract.amount) })),
      abc,
      contracted,
      savings: subtractAmounts(abc, contracted),
      share: percentOf(subtractAmounts(abc, contracted), abc),
    };
  }, [activities, contracts]);

  return (
    <Card
      title="Savings vs ABC"
      description="Contracts of awarded procurements in your scope."
      actions={
        can("report.operational.run") ? (
          <TextLink href={routes.report("procurement-pipeline")} arrow>
            Pipeline
          </TextLink>
        ) : undefined
      }
    >
      {summary.rows.length === 0 ? (
        <EmptyState icon={PiggyBank} title="No awards in your scope yet" compact />
      ) : (
        <div className="space-y-4">
          <div>
            <p className="text-2xl font-semibold tracking-tight tabular-nums text-slate-900">{formatMoneyCompact(summary.savings)}</p>
            <p className="mt-1 text-sm text-slate-600">
              {formatPercent(summary.share)} below the approved budget across {summary.rows.length} contract{summary.rows.length === 1 ? "" : "s"}
            </p>
          </div>
          <ul className="space-y-1.5 border-t border-slate-100 pt-3 text-sm">
            {summary.rows.map((item) => (
              <li key={item.id} className="flex items-baseline justify-between gap-3">
                <Link href={routes.contract(item.id)} className="min-w-0 truncate rounded text-slate-600 transition-colors hover:text-slate-900">
                  {item.title}
                </Link>
                <span className="shrink-0 tabular-nums text-slate-900">{formatMoney(item.savings)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

export const CONNECTED_REPORT_WIDGETS = {
  "reports.pipeline-value": PipelineValueWidget,
  "reports.budget-utilisation": BudgetUtilisationWidget,
  "reports.red-flags": RedFlagsWidget,
  "reports.savings": SavingsWidget,
} as const;
