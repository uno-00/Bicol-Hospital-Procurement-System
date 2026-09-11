"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { BookCheck, GitMerge, Lock } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { ChartLegend, DonutChart } from "@/components/charts/charts";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DescriptionList, Money } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { routes } from "@/config/routes";
import { ConsolidateAppModal } from "@/features/budget/consolidate-app";
import { consolidationPlan } from "@/features/budget/effects";
import { FINAL_APP_VIEW_PERMISSIONS } from "@/features/budget/permissions";
import { SupplementalAppCard } from "@/features/budget/ui";
import { useBudgetData } from "@/features/budget/use-budget";
import { compareAmounts, sumAmounts } from "@/lib/decimal";
import { formatDate, formatDateTime, formatMoney, formatMoneyCompact } from "@/lib/format";
import { BUDGET_FY } from "@/mock/modules/budget/constants";
import { currentApp, inFlightApp } from "@/mock/modules/budget/selectors";
import type { FinalApp } from "@/mock/modules/budget/types";
import { finalAppWorkflow } from "@/mock/modules/budget/workflows";
import { userName } from "@/mock/people";
import { useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

const FUND_COLORS: Record<string, string> = { MOOE: "#168375", CO: "#8b5cf6", RHI: "#f59e0b" };

type AppRow = { app: FinalApp; total: string; record: boolean };

const COLUMNS: Column<AppRow>[] = [
  {
    key: "version",
    header: "Version",
    sortValue: (row) => row.app.version,
    cell: (row) => (
      <div className="min-w-56">
        <p className="font-mono text-xs text-slate-500">{row.app.number}</p>
        <p className="font-medium text-slate-900">
          {row.app.title} — version {row.app.version}
        </p>
      </div>
    ),
  },
  { key: "items", header: "Lines", align: "center", sortValue: (row) => row.app.items.length, cell: (row) => <span className="tabular-nums">{row.app.items.length}</span>, hideBelow: "md" },
  { key: "total", header: "Total ABC", align: "right", sortValue: (row) => Number(row.total), cell: (row) => <Money value={row.total} className="whitespace-nowrap font-medium text-slate-900" /> },
  {
    key: "status",
    header: "Status",
    sortValue: (row) => row.app.status,
    cell: (row) => {
      const meta = stateMeta(finalAppWorkflow, row.app.status);

      return (
        <div className="flex flex-wrap gap-1.5">
          <StatusBadge label={meta.label} tone={meta.tone} />
          {row.record ? <Badge tone="brand">Version of record</Badge> : null}
          {row.app.supersededById ? <Badge tone="neutral">Superseded</Badge> : null}
        </div>
      );
    },
  },
  {
    key: "approved",
    header: "Approved",
    hideBelow: "lg",
    sortValue: (row) => row.app.approvedAt ?? "",
    cell: (row) => (row.app.approvedAt ? <span className="whitespace-nowrap text-xs text-slate-600">{formatDate(row.app.approvedAt)} · {userName(row.app.approvedById)}</span> : <span className="text-xs text-slate-400">Pending</span>),
  },
  {
    key: "locked",
    header: "Locked",
    hideBelow: "md",
    sortValue: (row) => row.app.lockedAt ?? "",
    cell: (row) => (row.app.lockedAt ? <span className="whitespace-nowrap text-xs text-slate-600">{formatDate(row.app.lockedAt)}</span> : <span className="text-xs text-slate-400">Not locked</span>),
  },
];

const FILTERS: TableFilter<AppRow>[] = [
  { key: "status", label: "Status", options: Object.entries(finalAppWorkflow.states).map(([value, meta]) => ({ value, label: meta.label })), predicate: (row, value) => row.app.status === value },
];

function FinalAppContent() {
  const router = useRouter();
  const { can } = useSession();
  const { funds, finalApps, finalPpmps } = useBudgetData();
  const [consolidating, setConsolidating] = useState(false);
  const record = currentApp(finalApps, BUDGET_FY);
  const pending = inFlightApp(finalApps, BUDGET_FY);
  const plan = consolidationPlan(finalPpmps, finalApps);
  const rows: AppRow[] = finalApps.map((app) => ({ app, total: sumAmounts(app.items.map((entry) => entry.abc)), record: app.id === record?.id }));
  const recordTotal = record ? sumAmounts(record.items.map((entry) => entry.abc)) : "0.00";
  const byFund = record
    ? funds
        .filter((fund) => fund.fiscalYear === record.fiscalYear)
        .map((fund) => ({ fund, amount: sumAmounts(record.items.filter((entry) => entry.fundId === fund.id).map((entry) => entry.abc)) }))
        .filter((row) => compareAmounts(row.amount, "0") > 0)
    : [];
  const canGenerate = can("planning.app.generate");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Final Consolidated APP"
        description="The agency-wide Final APP, consolidated from approved Final PPMPs. A locked version is the version of record and is never edited; changes are made through a new controlled version."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Budget" }, { label: "Final APP" }]}
        badges={<Badge tone="neutral">FY {BUDGET_FY}</Badge>}
        actions={
          canGenerate ? (
            <Button icon={GitMerge} disabled={!plan.ok} title={plan.reason} onClick={() => setConsolidating(true)}>
              Consolidate new version
            </Button>
          ) : undefined
        }
      />

      {pending ? (
        <Alert tone="warning" title={`${pending.number} is ${stateMeta(finalAppWorkflow, pending.status).label.toLowerCase()}`}>
          {pending.revisionNote ?? "A new version is moving through BAC review, HoPE approval and lock."}{" "}
          <Link href={routes.finalAppDetail(pending.id)} className="font-medium underline-offset-2 hover:underline">
            Open version {pending.version}
          </Link>
        </Alert>
      ) : null}
      {canGenerate && plan.ok ? (
        <Alert tone="info" title="An approved Final PPMP has changed">
          {plan.sources.filter((ppmp) => !plan.previous?.sourcePpmpIds.includes(ppmp.id)).map((ppmp) => ppmp.number).join(", ")} {plan.previous ? `was approved after ${plan.previous.number} was locked.` : "is approved."} Consolidate version {plan.version} to bring it into the Final APP.
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Version of record" description="The locked Final APP that Purchase Requests and procurement activities follow." icon={Lock}>
          {record ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <Link href={routes.finalAppDetail(record.id)} className="font-mono text-sm font-semibold text-brand-700 hover:underline">
                    {record.number}
                  </Link>
                  <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{formatMoney(recordTotal)}</p>
                  <p className="text-sm text-slate-500">{record.items.length} lines · total approved budget for the contracts</p>
                </div>
                <Badge tone="success" icon={Lock}>
                  Locked {formatDate(record.lockedAt)}
                </Badge>
              </div>
              <DescriptionList
                items={[
                  { label: "Approved by", value: record.approvedById ? `${userName(record.approvedById)}, ${formatDateTime(record.approvedAt)}` : "—" },
                  { label: "Locked by", value: record.lockedById ? `${userName(record.lockedById)}, ${formatDateTime(record.lockedAt)}` : "—" },
                  { label: "What this version changed", value: record.revisionNote ?? "First Final APP of the fiscal year.", span: 2 },
                ]}
              />
            </div>
          ) : (
            <EmptyState icon={BookCheck} title="No locked Final APP yet" description="The first version becomes the version of record when the HoPE approves it and the BAC Secretariat locks it." compact />
          )}
        </Card>

        <Card title="By fund source" description={record ? `${record.number}, total ABC` : "Version of record"}>
          {byFund.length === 0 ? (
            <p className="text-sm text-slate-500">No locked version yet.</p>
          ) : (
            <div className="space-y-4">
              <DonutChart
                data={byFund.map((row) => ({ name: row.fund.classCode, value: Number(row.amount), color: FUND_COLORS[row.fund.classCode] }))}
                valueKind="money"
                height={190}
                centerValue={formatMoneyCompact(recordTotal)}
                centerLabel="total ABC"
              />
              <ChartLegend items={byFund.map((row) => ({ label: row.fund.title, value: formatMoneyCompact(row.amount), color: FUND_COLORS[row.fund.classCode] }))} />
            </div>
          )}
        </Card>
      </div>

      <DataTable
        rows={rows}
        columns={COLUMNS}
        rowKey={(row) => row.app.id}
        rowHref={(row) => routes.finalAppDetail(row.app.id)}
        searchText={(row) => `${row.app.number} ${row.app.revisionNote ?? ""}`}
        searchPlaceholder="Search version or change note…"
        filters={FILTERS}
        initialSort={{ key: "version", direction: "desc" }}
        emptyTitle="No Final APP versions yet"
        emptyDescription="The BAC Secretariat consolidates the Final APP once every division's Final PPMP is approved."
        caption="Final APP versions"
      />

      <SupplementalAppCard />

      <ConsolidateAppModal open={consolidating} onClose={() => setConsolidating(false)} onCreated={(id) => router.push(routes.finalAppDetail(id))} />
    </div>
  );
}

export default function FinalAppPage() {
  return (
    <RequirePermission anyOf={FINAL_APP_VIEW_PERMISSIONS}>
      <FinalAppContent />
    </RequirePermission>
  );
}
