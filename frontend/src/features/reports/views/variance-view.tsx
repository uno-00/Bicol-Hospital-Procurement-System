"use client";

import { ArrowLeftRight, CircleCheck, ClipboardList, FileClock, Scale } from "lucide-react";
import { BarChartBasic, DonutChart } from "@/components/charts/charts";
import { StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/data-display";
import type { Column, TableFilter } from "@/components/ui/data-table";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { StatCard } from "@/components/ui/stat-card";
import { CHART_COLORS } from "@/components/ui/tone";
import { compareAmounts } from "@/lib/decimal";
import { formatMoneyCompact } from "@/lib/format";
import { ChartCard, KpiGrid, ReportSection, ReportTable } from "../components";
import { CHANGE_TYPES, type ChangeType, type VarianceResult, type VarianceRow } from "../compute/variance";
import { signedMoney, SignedMoney } from "../money";

const CHANGE_ORDER: ChangeType[] = ["added", "increased", "decreased", "dropped", "unchanged"];
const CHANGE_COLORS: Record<ChangeType, string> = {
  added: CHART_COLORS.brand,
  increased: CHART_COLORS.warning,
  decreased: CHART_COLORS.info,
  dropped: CHART_COLORS.danger,
  unchanged: CHART_COLORS.neutral,
};

export function VarianceView({ data }: { data: VarianceResult }) {
  if (!data.available) {
    return (
      <Card>
        <EmptyState icon={FileClock} title="No final plan to compare yet" description={data.unavailableReason} />
      </Card>
    );
  }

  const columns: Column<VarianceRow>[] = [
    {
      key: "item",
      header: "Plan item",
      sortValue: (row) => row.title,
      cell: (row) => (
        <div className="min-w-60">
          <p className="font-medium text-slate-900">{row.title}</p>
          <p className="text-xs text-slate-500">
            {row.appRef !== "—" ? `${row.appRef} · ` : ""}
            {row.ppmpRef}
          </p>
        </div>
      ),
    },
    { key: "office", header: "Office", sortValue: (row) => row.officeLabel, cell: (row) => row.officeLabel, hideBelow: "md" },
    { key: "indicative", header: "Indicative", align: "right", sortValue: (row) => Number(row.indicative ?? 0), cell: (row) => (row.indicative ? <Money value={row.indicative} className="whitespace-nowrap" /> : <span className="text-slate-400">Not in plan</span>) },
    { key: "final", header: "Final APP", align: "right", sortValue: (row) => Number(row.finalApp ?? 0), cell: (row) => (row.finalApp ? <Money value={row.finalApp} className="whitespace-nowrap" /> : <span className="text-slate-400">Dropped</span>) },
    { key: "change", header: "Change", align: "right", sortValue: (row) => Number(row.change), cell: (row) => <SignedMoney value={row.change} className="whitespace-nowrap" /> },
    { key: "type", header: "Change type", sortValue: (row) => CHANGE_ORDER.indexOf(row.changeType), cell: (row) => <StatusBadge label={CHANGE_TYPES[row.changeType].label} tone={CHANGE_TYPES[row.changeType].tone} /> },
    { key: "note", header: "Reason recorded", cell: (row) => <span className="block min-w-56 text-xs text-slate-600">{row.note}</span>, hideBelow: "lg" },
  ];

  const divisions = Array.from(new Set(data.rows.map((row) => row.divisionLabel)));
  const filters: TableFilter<VarianceRow>[] = [
    { key: "type", label: "Change type", options: CHANGE_ORDER.filter((type) => data.totals.counts[type] > 0).map((type) => ({ value: type, label: CHANGE_TYPES[type].label })), predicate: (row, value) => row.changeType === value },
    { key: "division", label: "Division", options: divisions.map((value) => ({ value, label: value })), predicate: (row, value) => row.divisionLabel === value },
  ];

  const changed = data.totals.counts.added + data.totals.counts.dropped + data.totals.counts.increased + data.totals.counts.decreased;
  const net = compareAmounts(data.totals.net, "0");
  const donut = CHANGE_ORDER.map((type) => ({ name: CHANGE_TYPES[type].label, value: data.totals.counts[type], color: CHANGE_COLORS[type] })).filter((segment) => segment.value > 0);

  return (
    <div className="space-y-6">
      <KpiGrid>
        <StatCard label="Indicative APP" value={formatMoneyCompact(data.totals.indicative)} icon={ClipboardList} tone="neutral" hint={`${data.rows.filter((row) => row.indicative !== null).length} items in the indicative plan`} />
        <StatCard label="Final APP" value={formatMoneyCompact(data.totals.finalApp)} icon={Scale} tone="brand" hint={`${data.totals.finalItems} items funded`} />
        <StatCard label="Net change" value={signedMoney(data.totals.net, true)} icon={ArrowLeftRight} tone={net < 0 ? "info" : net > 0 ? "warning" : "neutral"} hint="Final APP minus Indicative APP" />
        <StatCard label="Items changed" value={changed} icon={ArrowLeftRight} tone="violet" hint={`${data.totals.counts.added} added · ${data.totals.counts.dropped} dropped · ${data.totals.counts.increased + data.totals.counts.decreased} re-costed`} />
      </KpiGrid>

      {data.totals.finalItems > 0 ? (
        data.totals.reconciled === data.totals.finalItems ? (
          <Alert tone="success" icon={CircleCheck} title="Final PPMP and Final APP agree">
            All {data.totals.finalItems} funded items carry the same amount in the Final PPMP and the Final APP.
          </Alert>
        ) : (
          <Alert tone="warning" title="Final PPMP and Final APP differ">
            {data.totals.finalItems - data.totals.reconciled} item(s) carry different amounts. Reconcile them through a controlled PPMP revision.
          </Alert>
        )
      ) : null}

      <div className="grid gap-6 lg:grid-cols-5">
        <ChartCard className="lg:col-span-3" title="Indicative vs final by division" description="Planned amounts before and after the GAA, per division.">
          <BarChartBasic
            data={data.byDivision}
            xKey="division"
            series={[
              { key: "indicative", label: "Indicative APP", color: CHART_COLORS.neutral },
              { key: "final", label: "Final APP", color: CHART_COLORS.brand },
            ]}
            valueKind="money"
            height={300}
          />
        </ChartCard>
        <ChartCard
          className="lg:col-span-2"
          title="Items by change type"
          legend={donut.map((segment) => ({ label: segment.name, value: String(segment.value), color: segment.color }))}
        >
          <DonutChart data={donut} height={200} centerValue={String(data.rows.length)} centerLabel="plan items" />
        </ChartCard>
      </div>

      <ReportSection title="Item-by-item comparison" description="Indicative APP against the Final PPMP and Final APP. Amounts are the approved budget per item.">
        <ReportTable
          printTitle="Item-by-item comparison"
          rows={data.rows}
          columns={columns}
          rowKey={(row) => row.key}
          rowHref={(row) => row.href ?? ""}
          searchText={(row) => `${row.title} ${row.appRef} ${row.ppmpRef} ${row.officeLabel} ${row.note}`}
          searchPlaceholder="Search item, reference or office…"
          filters={filters}
          initialSort={{ key: "type", direction: "asc" }}
          emptyTitle="No plan items in this scope"
          emptyDescription="Choose another office, or clear the filters."
          caption="PPMP vs APP variance"
        />
      </ReportSection>
    </div>
  );
}
