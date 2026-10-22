"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Flag, Layers, PiggyBank, Wallet } from "lucide-react";
import { BarChartBasic, ChartLegend, DonutChart } from "@/components/charts/charts";
import { MockBadge, StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { TextLink } from "@/components/ui/text-link";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import type { DashboardWidget } from "@/features/dashboard/types";
import { CONNECTED_REPORT_WIDGETS } from "./reports-connected";
import { computeBudget } from "@/features/reports/compute/budget";
import { AWARDED_STAGES, computePipeline } from "@/features/reports/compute/pipeline";
import { evaluateRedFlags, flagVisible, sortFlags, type RedFlag } from "@/features/reports/compute/red-flags";
import { defaultFilters } from "@/features/reports/scope";
import { projectViews } from "@/features/reports/sources";
import { RULE_SHORT, SAMPLE_RULES_LABEL } from "@/features/reports/views/red-flags-view";
import { percentOf, subtractAmounts, sumAmounts } from "@/lib/decimal";
import { formatMoney, formatMoneyCompact, formatPercent } from "@/lib/format";
import { useMockState } from "@/mock/hooks";
import { canSeeOffice } from "@/mock/people";
import { useSession } from "@/mock/session";

/** High-severity exceptions need follow-up (amber dot); medium ones are listed without colour. */
function FlagSeverity({ severity }: { severity: RedFlag["severity"] }) {
  return <StatusBadge label={severity === "high" ? "High" : "Medium"} tone={severity === "high" ? "warning" : "neutral"} />;
}

function PipelineValueWidget() {
  const { user, can } = useSession();
  const state = useMockState();
  const data = useMemo(() => (user ? computePipeline({ state, user, filters: defaultFilters() }) : null), [state, user]);

  if (!user || !data) {
    return null;
  }

  const phases = data.byPhase.filter((phase) => phase.count > 0);

  return (
    <Card
      title="Procurement value by lifecycle phase"
      description="FY 2026 approved budget (ABC) in your scope."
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
            {data.totals.count} procurements · {formatMoneyCompact(data.totals.abc)} total ABC · {data.totals.behind} behind calendar
          </p>
        </>
      )}
    </Card>
  );
}

function BudgetUtilisationWidget() {
  const { user, can } = useSession();
  const state = useMockState();
  const data = useMemo(() => (user ? computeBudget({ state, user, filters: defaultFilters() }) : null), [state, user]);

  if (!user || !data) {
    return null;
  }

  const committedShare = data.allocationView ? data.totals.committedShare : 0;

  return (
    <Card
      title="Budget utilisation FY 2026"
      description={data.agencyView ? "Appropriations against commitments." : "Your division's allocation against commitments."}
      actions={
        can("report.budget.run") ? (
          <TextLink href={routes.report("budget-utilization")} arrow>
            Open report
          </TextLink>
        ) : undefined
      }
    >
      {data.donut.every((segment) => segment.value === 0) ? (
        <EmptyState icon={Wallet} title="No allocation in your scope" compact />
      ) : (
        <div className="grid items-center gap-4 sm:grid-cols-2 lg:grid-cols-1">
          <DonutChart data={data.donut} valueKind="money" height={190} centerValue={formatPercent(committedShare, 0)} centerLabel="of allocations committed" />
          <ChartLegend items={data.donut.map((segment) => ({ label: segment.name, value: formatMoneyCompact(segment.amount), color: segment.color }))} />
        </div>
      )}
      <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">Payments tracked {formatMoneyCompact(data.totals.payments)} — recorded by Accounting, not a disbursement.</p>
    </Card>
  );
}

function RedFlagsWidget() {
  const { user, can } = useSession();
  const state = useMockState();
  const open = useMemo(() => {
    if (!user) {
      return [];
    }

    const context = { user, filters: defaultFilters() };

    return sortFlags(evaluateRedFlags({ state }).flags.filter((item) => item.status === "open" && flagVisible(context, item)));
  }, [state, user]);

  if (!user) {
    return null;
  }

  return (
    <Card
      title="Red flags"
      description={
        <span className="flex flex-wrap items-center gap-2">
          {open.length} open exception{open.length === 1 ? "" : "s"} for review <MockBadge>{SAMPLE_RULES_LABEL}</MockBadge>
        </span>
      }
      padded={false}
      actions={
        can("report.compliance.run") ? (
          <TextLink href={routes.report("red-flags")} arrow>
            All red flags
          </TextLink>
        ) : undefined
      }
    >
      {open.length === 0 ? (
        <EmptyState icon={Flag} title="No open exceptions" description="None of the exception rules is met in your scope." compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {open.slice(0, 5).map((item) => (
            <li key={item.id}>
              <Link href={item.href} className="row-link flex flex-wrap items-start gap-x-4 gap-y-1.5 px-5 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900">{item.title}</span>
                  <span className="block text-xs text-slate-500">
                    {RULE_SHORT[item.rule]} · {item.detail}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-3">
                  <FlagSeverity severity={item.severity} />
                  <span className="min-w-16 text-right text-xs tabular-nums text-slate-500">{item.daysOpen} d open</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function SavingsWidget() {
  const { user, can } = useSession();
  const state = useMockState();
  const summary = useMemo(() => {
    if (!user) {
      return null;
    }

    const projects = projectViews(state).filter((project) => project.fiscalYear === 2026 && canSeeOffice(user, project.officeId));
    const awarded = projects.filter((project) => AWARDED_STAGES.includes(project.stage) && project.spine?.contractAmount);
    const pending = projects.filter((project) => project.stage === "recommended" && project.spine?.contractAmount);
    const abc = sumAmounts(awarded.map((project) => project.abc));
    const contracted = sumAmounts(awarded.map((project) => project.spine?.contractAmount));

    return {
      awarded: awarded.map((project) => ({ key: project.key, title: project.title, href: project.href, savings: subtractAmounts(project.abc, project.spine?.contractAmount ?? project.abc) })),
      abc,
      contracted,
      savings: subtractAmounts(abc, contracted),
      share: percentOf(subtractAmounts(abc, contracted), abc),
      pending: pending.map((project) => ({ key: project.key, savings: subtractAmounts(project.abc, project.spine?.contractAmount ?? project.abc) })),
    };
  }, [state, user]);

  if (!summary) {
    return null;
  }

  return (
    <Card
      title="Savings vs ABC"
      description="Awarded contracts, FY 2026."
      actions={
        can("report.operational.run") ? (
          <TextLink href={routes.report("procurement-pipeline")} arrow>
            Pipeline
          </TextLink>
        ) : undefined
      }
    >
      {summary.awarded.length === 0 ? (
        <EmptyState icon={PiggyBank} title="No awards in your scope yet" compact />
      ) : (
        <div className="space-y-4">
          <div>
            <p className="text-2xl font-semibold tracking-tight tabular-nums text-slate-900">{formatMoneyCompact(summary.savings)}</p>
            <p className="mt-1 text-sm text-slate-600">
              {formatPercent(summary.share)} below the approved budget across {summary.awarded.length} award{summary.awarded.length === 1 ? "" : "s"}
            </p>
            <p className="text-xs text-slate-500">
              {formatMoneyCompact(summary.contracted)} contracted against {formatMoneyCompact(summary.abc)} ABC
            </p>
          </div>
          <ul className="space-y-1.5 border-t border-slate-100 pt-3 text-sm">
            {summary.awarded.map((item) => (
              <li key={item.key} className="flex items-baseline justify-between gap-3">
                <Link href={item.href} className="min-w-0 truncate rounded text-slate-600 transition-colors hover:text-slate-900">
                  {item.title}
                </Link>
                <span className="shrink-0 tabular-nums text-slate-900">{formatMoney(item.savings)}</span>
              </li>
            ))}
          </ul>
          {summary.pending.length > 0 ? (
            <p className="text-xs text-slate-500">
              {summary.pending.length} recommended award{summary.pending.length === 1 ? "" : "s"} awaiting HoPE approval would add {formatMoneyCompact(sumAmounts(summary.pending.map((item) => item.savings)))}.
            </p>
          ) : null}
        </div>
      )}
    </Card>
  );
}

/** With every phase on the backend the cards read real records (widgets/reports-connected.tsx). */
const pick = (id: keyof typeof CONNECTED_REPORT_WIDGETS, sample: () => React.ReactNode) => (PROCUREMENT_FROM_API ? CONNECTED_REPORT_WIDGETS[id] : sample);

/** Dashboard cards contributed by the reports module (owned by that module). Management cards come first. */
export const reportsWidgets: DashboardWidget[] = [
  { id: "reports.pipeline-value", title: "Procurement value by lifecycle phase", anyPermission: ["dashboard.management.view", "report.budget.run"], column: "main", order: 1, Component: pick("reports.pipeline-value", PipelineValueWidget) },
  { id: "reports.budget-utilisation", title: "Budget utilisation", anyPermission: ["dashboard.management.view", "report.budget.run"], column: "side", order: 2, Component: pick("reports.budget-utilisation", BudgetUtilisationWidget) },
  { id: "reports.red-flags", title: "Red flags", anyPermission: ["dashboard.management.view", "report.compliance.run"], column: "main", order: 3, Component: pick("reports.red-flags", RedFlagsWidget) },
  { id: "reports.savings", title: "Savings vs ABC", anyPermission: ["dashboard.management.view", "report.budget.run"], column: "side", order: 4, Component: pick("reports.savings", SavingsWidget) },
];
