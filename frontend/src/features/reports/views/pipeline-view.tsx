"use client";

import { AlarmClock, Briefcase, Layers, Trophy } from "lucide-react";
import { BarChartBasic } from "@/components/charts/charts";
import { Badge, MockBadge, StatusBadge } from "@/components/ui/badge";
import { Money } from "@/components/ui/data-display";
import type { Column, TableFilter } from "@/components/ui/data-table";
import { StatCard } from "@/components/ui/stat-card";
import { CHART_COLORS } from "@/components/ui/tone";
import { formatMoneyCompact } from "@/lib/format";
import { STAGE_SLA_DAYS } from "@/mock/modules/reports/facts";
import { LIFECYCLE_PHASES, STAGES, type ActivityStage } from "@/mock/spine";
import { ChartCard, KpiGrid, ReportSection, ReportTable } from "../components";
import { CALENDAR_STATUS, type CalendarStatus, type PipelineResult, type PipelineRow } from "../compute/pipeline";

const STAGE_ORDER: ActivityStage[] = [...LIFECYCLE_PHASES.flatMap((phase) => phase.stages), "suspended", "failed", "cancelled"];
const CALENDAR_ORDER: CalendarStatus[] = ["behind", "due_soon", "exception", "on_track", "open_for_bids", "implementation", "not_started", "completed"];

export function PipelineView({ data }: { data: PipelineResult }) {
  const columns: Column<PipelineRow>[] = [
    {
      key: "project",
      header: "Procurement",
      sortValue: (row) => row.title,
      cell: (row) => (
        <div className="min-w-60">
          <p className="font-medium text-slate-900">{row.title}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
            <span>
              {row.reference} · {row.modeLabel}
            </span>
            {row.live ? <Badge tone="info">Updated by Procurement</Badge> : null}
          </p>
        </div>
      ),
    },
    { key: "office", header: "Office", sortValue: (row) => row.officeLabel, cell: (row) => row.officeLabel, hideBelow: "md" },
    { key: "abc", header: "ABC", align: "right", sortValue: (row) => Number(row.abc), cell: (row) => <Money value={row.abc} className="whitespace-nowrap" /> },
    {
      key: "stage",
      header: "Stage",
      sortValue: (row) => STAGE_ORDER.indexOf(row.stage),
      cell: (row) => <StatusBadge label={STAGES[row.stage].label} tone={STAGES[row.stage].tone} />,
    },
    {
      key: "days",
      header: "Days in stage",
      align: "right",
      sortValue: (row) => row.daysInStage ?? -1,
      cell: (row) => (row.daysInStage === null ? "—" : <span className="tabular-nums">{row.slaDays ? `${row.daysInStage} / ${row.slaDays}` : row.daysInStage}</span>),
      hideBelow: "lg",
    },
    {
      key: "calendar",
      header: "Against calendar",
      sortValue: (row) => CALENDAR_ORDER.indexOf(row.calendar),
      cell: (row) => (
        <div className="min-w-44">
          <StatusBadge label={CALENDAR_STATUS[row.calendar].label} tone={CALENDAR_STATUS[row.calendar].tone} />
          <p className="mt-1 text-xs text-slate-500">{row.calendarNote}</p>
        </div>
      ),
    },
    { key: "next", header: "Next actor", sortValue: (row) => row.nextActor, cell: (row) => <span className="text-xs text-slate-600">{row.nextActor}</span>, hideBelow: "lg" },
  ];

  const phases = Array.from(new Set(data.rows.map((row) => row.phaseLabel)));
  const divisions = Array.from(new Set(data.rows.map((row) => row.divisionLabel)));

  const filters: TableFilter<PipelineRow>[] = [
    { key: "phase", label: "Phase", options: phases.map((value) => ({ value, label: value })), predicate: (row, value) => row.phaseLabel === value },
    { key: "calendar", label: "Calendar", options: CALENDAR_ORDER.filter((status) => data.rows.some((row) => row.calendar === status)).map((status) => ({ value: status, label: CALENDAR_STATUS[status].label })), predicate: (row, value) => row.calendar === value },
    { key: "division", label: "Division", options: divisions.map((value) => ({ value, label: value })), predicate: (row, value) => row.divisionLabel === value },
  ];

  const phaseData = data.byPhase.filter((phase) => phase.count > 0 || phase.phase !== "Failed / suspended");

  return (
    <div className="space-y-6">
      <KpiGrid>
        <StatCard label="Procurements in view" value={data.totals.count} icon={Layers} tone="brand" hint={`${formatMoneyCompact(data.totals.abc)} total ABC`} />
        <StatCard label="Active" value={data.totals.active} icon={Briefcase} tone="violet" hint={`${formatMoneyCompact(data.totals.activeAbc)} moving through the lifecycle`} />
        <StatCard
          label="Behind calendar"
          value={data.totals.behind}
          icon={AlarmClock}
          tone={data.totals.behind > 0 ? "danger" : "success"}
          hint={`${data.totals.dueSoon} due soon · ${data.totals.exceptions} exception${data.totals.exceptions === 1 ? "" : "s"}`}
        />
        <StatCard label="Awarded value" value={formatMoneyCompact(data.totals.awardedValue)} icon={Trophy} tone="success" hint={`${data.totals.awarded} award${data.totals.awarded === 1 ? "" : "s"} approved or later`} />
      </KpiGrid>

      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard
          title="Value by lifecycle phase"
          description="Approved budget (ABC) of the procurements currently in each phase."
          legend={phaseData.map((phase) => ({ label: `${phase.phase} (${phase.count})`, value: formatMoneyCompact(phase.value), color: CHART_COLORS.brand }))}
        >
          <BarChartBasic data={phaseData} xKey="phase" series={[{ key: "value", label: "ABC", color: CHART_COLORS.brand }]} valueKind="money" horizontal height={330} />
        </ChartCard>
        <ChartCard
          title="Value by division"
          description="Department procurements roll up to their parent service."
          legend={data.byDivision.map((division) => ({ label: division.division, value: formatMoneyCompact(division.value), color: CHART_COLORS.brand }))}
        >
          <BarChartBasic data={data.byDivision} xKey="division" series={[{ key: "value", label: "ABC", color: CHART_COLORS.brand }]} valueKind="money" horizontal height={Math.max(160, data.byDivision.length * 56)} />
        </ChartCard>
      </div>

      <ReportSection title="Procurements" description="Current stage and time in stage against the calendar target. Select a row to open the procurement record.">
        <ReportTable
          printTitle="Procurements"
          rows={data.rows}
          columns={columns}
          rowKey={(row) => row.key}
          rowHref={(row) => row.href}
          searchText={(row) => `${row.title} ${row.reference} ${row.officeLabel} ${row.modeLabel}`}
          searchPlaceholder="Search title, reference or office…"
          filters={filters}
          initialSort={{ key: "calendar", direction: "asc" }}
          emptyTitle="No procurements match these filters"
          emptyDescription="Widen the date range or choose another office. Only records within your scope are included."
          caption="Procurement pipeline"
        />
      </ReportSection>

      <details className="no-print rounded-xl border border-slate-200 bg-white p-4 text-sm shadow-card">
        <summary className="flex cursor-pointer flex-wrap items-center gap-2 font-medium text-slate-800">
          Calendar targets used in this report <MockBadge />
        </summary>
        <p className="mt-2 text-slate-500">
          Days a procurement may remain in each stage before it is shown as behind calendar. The real targets come from the procurement timeline rules
          (decision register item 12) and the Calendar of Activities.
        </p>
        <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(STAGE_SLA_DAYS).map(([stage, days]) => (
            <div key={stage} className="flex items-center justify-between gap-3 border-b border-slate-100 py-1">
              <dt className="text-slate-600">{STAGES[stage as ActivityStage].label}</dt>
              <dd className="font-medium tabular-nums text-slate-900">{days} days</dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  );
}
