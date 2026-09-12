"use client";

import { Wallet } from "lucide-react";
import { BarChartBasic, DonutChart } from "@/components/charts/charts";
import { MockBadge, StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Money, RefCode } from "@/components/ui/data-display";
import { TH_CLASS, THEAD_CLASS, type Column, type TableFilter } from "@/components/ui/data-table";
import { EmptyState, HelpDisclosure, ProgressBar } from "@/components/ui/feedback";
import { StatCard } from "@/components/ui/stat-card";
import { CHART_COLORS } from "@/components/ui/tone";
import { cn } from "@/lib/cn";
import { percentOf } from "@/lib/decimal";
import { formatDate, formatMoneyCompact, formatPercent } from "@/lib/format";
import { STAGES } from "@/mock/spine";
import { ChartCard, KpiGrid, ReportSection, ReportTable } from "../components";
import type { BudgetProjectRow, BudgetResult, DivisionRow, FundRow } from "../compute/budget";

const BASIS_LABEL = { contract: "Signed contract", caf: "CAF certified", none: "No CAF yet" } as const;

const TH_LEFT = cn(TH_CLASS, "text-left");
const TH_RIGHT = cn(TH_CLASS, "text-right");
const TH_RIGHT_MD = cn(TH_CLASS, "hidden text-right md:table-cell");

function DivisionTable({ rows }: { rows: DivisionRow[] }) {
  return (
    <div className="overflow-x-auto scroll-thin">
      <table className="min-w-full divide-y divide-slate-100 text-sm">
        <thead className={THEAD_CLASS}>
          <tr>
            <th className={TH_LEFT}>Division</th>
            <th className={TH_RIGHT}>Allocation</th>
            <th className={TH_RIGHT}>Committed</th>
            <th className={TH_RIGHT_MD}>Contracted</th>
            <th className={TH_RIGHT_MD}>Payments tracked</th>
            <th className={TH_RIGHT}>Available</th>
            <th className={cn(TH_LEFT, "w-40")}>Committed share</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => (
            <tr key={row.officeId}>
              <td className="px-4 py-3 font-medium text-slate-900">{row.label}</td>
              <td className="px-4 py-3 text-right"><Money value={row.allocation} /></td>
              <td className="px-4 py-3 text-right"><Money value={row.committed} /></td>
              <td className="hidden px-4 py-3 text-right md:table-cell"><Money value={row.contracted} /></td>
              <td className="hidden px-4 py-3 text-right md:table-cell"><Money value={row.payments} /></td>
              <td className="px-4 py-3 text-right font-medium text-slate-900"><Money value={row.available} /></td>
              <td className="px-4 py-3">
                <ProgressBar value={row.utilisation} tone={row.utilisation > 90 ? "warning" : "neutral"} label={formatPercent(row.utilisation)} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FundTable({ rows }: { rows: FundRow[] }) {
  return (
    <div className="overflow-x-auto scroll-thin">
      <table className="min-w-full divide-y divide-slate-100 text-sm">
        <thead className={THEAD_CLASS}>
          <tr>
            <th className={TH_LEFT}>Fund</th>
            <th className={TH_RIGHT}>Appropriation</th>
            <th className={TH_RIGHT}>Programmed (tracked projects)</th>
            <th className={TH_RIGHT}>Committed</th>
            <th className={TH_RIGHT_MD}>Contracted</th>
            <th className={TH_RIGHT_MD}>Payments tracked</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => (
            <tr key={row.code}>
              <td className="px-4 py-3 font-medium text-slate-900">{row.name}</td>
              <td className="px-4 py-3 text-right"><Money value={row.appropriation} /></td>
              <td className="px-4 py-3 text-right"><Money value={row.programmed} /></td>
              <td className="px-4 py-3 text-right"><Money value={row.committed} /></td>
              <td className="hidden px-4 py-3 text-right md:table-cell"><Money value={row.contracted} /></td>
              <td className="hidden px-4 py-3 text-right md:table-cell"><Money value={row.payments} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function BudgetView({ data }: { data: BudgetResult }) {
  if (!data.available) {
    return (
      <Card>
        <EmptyState icon={Wallet} title="No budget recorded for this fiscal year" description={data.unavailableReason} />
      </Card>
    );
  }

  const t = data.totals;
  const columns: Column<BudgetProjectRow>[] = [
    {
      key: "project",
      header: "Project",
      sortValue: (row) => row.title,
      cell: (row) => (
        <div className="min-w-56">
          <p className="font-medium text-slate-900">{row.title}</p>
          <p className="text-xs text-slate-500">
            <RefCode>{row.reference}</RefCode> · {row.fundLabel}
          </p>
        </div>
      ),
    },
    { key: "stage", header: "Stage", sortValue: (row) => row.stageLabel, cell: (row) => <StatusBadge label={row.stageLabel} tone={STAGES[row.stage].tone} /> },
    { key: "abc", header: "ABC", align: "right", sortValue: (row) => Number(row.abc), cell: (row) => <Money value={row.abc} className="whitespace-nowrap" /> },
    {
      key: "committed",
      header: "Committed",
      align: "right",
      sortValue: (row) => Number(row.committed),
      cell: (row) => (
        <div className="whitespace-nowrap">
          <Money value={row.committed} />
          <p className="text-xs text-slate-500">{BASIS_LABEL[row.basis]}</p>
        </div>
      ),
    },
    {
      key: "caf",
      header: "CAF",
      sortValue: (row) => row.cafDate ?? "",
      cell: (row) =>
        row.cafNo ? (
          <span className="whitespace-nowrap text-xs text-slate-600">
            <RefCode>{row.cafNo}</RefCode>
            <br />
            {formatDate(row.cafDate)}
          </span>
        ) : (
          <span className="text-xs text-slate-500">Not yet issued</span>
        ),
      hideBelow: "lg",
    },
    { key: "payments", header: "Payments tracked", align: "right", sortValue: (row) => Number(row.payments), cell: (row) => <Money value={row.payments} className="whitespace-nowrap" />, hideBelow: "xl" },
    { key: "office", header: "Office", sortValue: (row) => row.officeLabel, cell: (row) => row.officeLabel, hideBelow: "xl" },
  ];

  const funds = Array.from(new Set(data.rows.map((row) => row.fundLabel)));
  const divisions = Array.from(new Set(data.rows.map((row) => row.divisionLabel)));
  const filters: TableFilter<BudgetProjectRow>[] = [
    { key: "basis", label: "Commitment", options: (["contract", "caf", "none"] as const).map((value) => ({ value, label: BASIS_LABEL[value] })), predicate: (row, value) => row.basis === value },
    { key: "fund", label: "Fund", options: funds.map((value) => ({ value, label: value })), predicate: (row, value) => row.fundLabel === value },
    { key: "division", label: "Division", options: divisions.map((value) => ({ value, label: value })), predicate: (row, value) => row.divisionLabel === value },
  ];

  const donutTotal = data.donut.reduce((total, segment) => total + segment.value, 0);

  return (
    <div className="space-y-6">
      <KpiGrid>
        {data.agencyView ? (
          <>
            <StatCard label="Appropriations FY 2026" value={formatMoneyCompact(t.appropriation)} tone="neutral" hint="GAA MOOE, GAA Capital Outlay and retained income" />
            <StatCard label="Allocated to divisions" value={formatMoneyCompact(t.allocated)} tone="neutral" hint={`${formatPercent(percentOf(t.allocated, t.appropriation))} · ${formatMoneyCompact(t.reserve)} unallocated reserve`} />
          </>
        ) : data.allocationView ? (
          <>
            <StatCard label="Division allocation" value={formatMoneyCompact(t.allocated)} tone="neutral" hint="Confirmed FY 2026 allocation" />
            <StatCard label="Available in allocation" value={formatMoneyCompact(t.available)} tone="neutral" hint="Allocation less commitments" />
          </>
        ) : (
          <>
            <StatCard label="Programmed (ABC)" value={formatMoneyCompact(t.programmed)} tone="neutral" hint="Allocations are held by the parent division" />
            <StatCard label="Contracted" value={formatMoneyCompact(t.contracted)} tone="neutral" hint="Signed contracts" />
          </>
        )}
        <StatCard label="Committed" value={formatMoneyCompact(t.committed)} tone="neutral" hint={data.allocationView ? `${formatPercent(t.committedShare)} of allocations · CAFs and contracts` : "CAFs and contracts"} />
        <StatCard label="Payments tracked" value={formatMoneyCompact(t.payments)} tone="neutral" hint="Recorded by Accounting — not a disbursement" />
      </KpiGrid>

      <HelpDisclosure title="What this report can and cannot show">
        Committed amounts are CAF certifications (at ABC) until a contract is signed, then the contract amount. Payments tracked are the payment status recorded by Accounting{" "}
        <MockBadge>Tracked only</MockBadge> — they are not bank disbursements and nothing is transmitted to DBM or the bank.
      </HelpDisclosure>

      <div className="grid gap-6 lg:grid-cols-5">
        <ChartCard
          className="lg:col-span-2"
          title="Budget utilisation"
          description={data.agencyView ? "All FY 2026 appropriations." : "Your view of FY 2026 funds."}
          legend={data.donut.map((segment) => ({ label: segment.name, value: formatMoneyCompact(segment.amount), color: segment.color }))}
        >
          <DonutChart
            data={data.donut}
            valueKind="money"
            height={220}
            centerValue={donutTotal > 0 ? formatPercent((data.donut.slice(0, 2).reduce((total, segment) => total + segment.value, 0) / donutTotal) * 100, 0) : "0%"}
            centerLabel={data.agencyView ? "of appropriations committed" : data.allocationView ? "of allocation committed" : "of programmed value committed"}
          />
        </ChartCard>
        {data.allocationView && data.divisions.length > 0 ? (
          <ChartCard className="lg:col-span-3" title="Allocation and commitments by division" description="Confirmed allocation against CAF-certified and contracted amounts.">
            <BarChartBasic
              data={data.divisions.map((division) => ({ division: division.label.replace(" Service", ""), allocation: Number(division.allocation), committed: Number(division.committed) }))}
              xKey="division"
              series={[
                { key: "allocation", label: "Allocation", color: CHART_COLORS.neutral },
                { key: "committed", label: "Committed", color: CHART_COLORS.brand },
              ]}
              valueKind="money"
              height={300}
            />
          </ChartCard>
        ) : (
          <Card className="lg:col-span-3" title="Allocation context">
            <p className="text-sm text-slate-600">
              Allocations are confirmed per division. Department and unit projects roll up to their parent service, so this view lists the projects and
              their commitments without an allocation of their own. Choose the division in the office filter to see its allocation.
            </p>
          </Card>
        )}
      </div>

      {data.allocationView && data.divisions.length > 0 ? (
        <ReportSection title="Divisions" description="Confirmed FY 2026 allocations and what has been committed against them.">
          <Card padded={false}>
            <DivisionTable rows={data.divisions} />
          </Card>
        </ReportSection>
      ) : null}

      {data.funds.length > 0 ? (
        <ReportSection title="Funds" description="Appropriations by fund source. Programmed amounts cover the FY 2026 procurement projects tracked in this system.">
          <Card padded={false}>
            <FundTable rows={data.funds} />
          </Card>
        </ReportSection>
      ) : null}

      <ReportSection title="Projects" description="Every FY 2026 project in view with its CAF, commitment and payment status.">
        <ReportTable
          printTitle="Projects"
          rows={data.rows}
          columns={columns}
          rowKey={(row) => row.key}
          rowHref={(row) => row.href}
          searchText={(row) => `${row.title} ${row.reference} ${row.cafNo ?? ""} ${row.officeLabel}`}
          searchPlaceholder="Search project, PR or CAF number…"
          filters={filters}
          initialSort={{ key: "committed", direction: "desc" }}
          emptyTitle="No projects in this view"
          emptyDescription="Widen the CAF date range or choose another office."
          caption="Budget utilisation by project"
        />
      </ReportSection>
    </div>
  );
}
