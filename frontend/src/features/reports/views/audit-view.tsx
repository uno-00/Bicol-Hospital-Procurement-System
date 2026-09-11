"use client";

import { Fingerprint, Gavel, MessageSquareText, ScrollText, Users } from "lucide-react";
import { AreaChartBasic, BarChartBasic } from "@/components/charts/charts";
import { Badge, MockBadge } from "@/components/ui/badge";
import type { Column, TableFilter } from "@/components/ui/data-table";
import { Alert } from "@/components/ui/feedback";
import { StatCard } from "@/components/ui/stat-card";
import { CHART_COLORS } from "@/components/ui/tone";
import { formatDateTime } from "@/lib/format";
import { ChartCard, KpiGrid, ReportSection, ReportTable } from "../components";
import { AUDIT_SOURCES, type AuditResult, type AuditRow, type AuditSource } from "../compute/audit";

const SOURCE_TONE: Record<AuditSource, "brand" | "violet" | "neutral"> = { audit: "brand", workflow: "violet", milestone: "neutral" };

const COLUMNS: Column<AuditRow>[] = [
  { key: "at", header: "When", sortValue: (row) => row.at, cell: (row) => <span className="whitespace-nowrap text-xs text-slate-600">{formatDateTime(row.at)}</span> },
  {
    key: "actor",
    header: "Actor",
    sortValue: (row) => row.actorName,
    cell: (row) => (
      <div className="min-w-40">
        <p className="font-medium text-slate-900">{row.actorName}</p>
        <p className="text-xs text-slate-500">{row.actorRole || "—"}</p>
      </div>
    ),
  },
  {
    key: "action",
    header: "Action",
    sortValue: (row) => row.actionLabel,
    cell: (row) => (
      <div className="min-w-56">
        <p className="text-slate-800">{row.summary}</p>
        {row.action ? <code className="text-[11px] text-slate-500">{row.action}</code> : null}
        {row.reason ? <p className="mt-1 rounded border-l-2 border-slate-300 bg-slate-50 px-2 py-1 text-xs text-slate-700">Reason: “{row.reason}”</p> : null}
      </div>
    ),
  },
  { key: "record", header: "Record", sortValue: (row) => row.entityLabel, cell: (row) => <span className="whitespace-nowrap text-xs text-slate-700">{row.entityLabel}</span>, hideBelow: "md" },
  { key: "office", header: "Office", sortValue: (row) => row.officeLabel, cell: (row) => <span className="text-xs text-slate-600">{row.officeLabel}</span>, hideBelow: "lg" },
  { key: "source", header: "Source", sortValue: (row) => row.source, cell: (row) => <Badge tone={SOURCE_TONE[row.source]}>{AUDIT_SOURCES[row.source]}</Badge>, hideBelow: "sm" },
  { key: "ip", header: "Address", cell: (row) => <span className="font-mono text-[11px] text-slate-500">{row.ipAddress || "—"}</span>, hideBelow: "lg" },
];

export function AuditView({ data }: { data: AuditResult }) {
  const modules = Array.from(new Set(data.rows.map((row) => row.module))).sort();
  const filters: TableFilter<AuditRow>[] = [
    { key: "source", label: "Source", options: (Object.keys(AUDIT_SOURCES) as AuditSource[]).map((value) => ({ value, label: AUDIT_SOURCES[value] })), predicate: (row, value) => row.source === value },
    { key: "module", label: "Module", options: modules.map((value) => ({ value, label: value })), predicate: (row, value) => row.module === value },
    { key: "reason", label: "Reason", options: [{ value: "with", label: "With a recorded reason" }], predicate: (row) => row.reason !== "" },
  ];

  return (
    <div className="space-y-6">
      <KpiGrid>
        <StatCard label="Events in period" value={data.totals.events} icon={ScrollText} tone="brand" hint="Audit trail, workflow history and milestones" />
        <StatCard label="Decisions and milestones" value={data.totals.decisions} icon={Gavel} tone="violet" hint="Workflow steps and recorded milestones" />
        <StatCard label="Distinct actors" value={data.totals.actors} icon={Users} tone="info" hint="People who acted in the period" />
        <StatCard label="With a recorded reason" value={data.totals.withReason} icon={MessageSquareText} tone="neutral" hint="Returns, rejections, overrides" />
      </KpiGrid>

      <Alert tone="info" icon={Fingerprint} title={<span className="flex flex-wrap items-center gap-2">Integrity and completeness <MockBadge>Verification pending</MockBadge></span>}>
        The audit trail is append-only and hash-chained, and the chain is verified before an export is released. Procurement milestones are shown from the recorded dates where a module&apos;s own workflow history is not yet
        available.
      </Alert>

      <div className="grid gap-6 lg:grid-cols-5">
        <ChartCard className="lg:col-span-3" title="Activity over the period" description="Number of recorded events per week or month.">
          <AreaChartBasic data={data.volume} xKey="period" series={[{ key: "events", label: "Events", color: CHART_COLORS.brand }]} height={260} />
        </ChartCard>
        <ChartCard
          className="lg:col-span-2"
          title="Events by module"
          legend={data.byModule.map((item) => ({ label: item.module, value: String(item.events), color: CHART_COLORS.brand }))}
        >
          <BarChartBasic data={data.byModule} xKey="module" series={[{ key: "events", label: "Events", color: CHART_COLORS.brand }]} horizontal height={Math.max(160, data.byModule.length * 40)} />
        </ChartCard>
      </div>

      <ReportSection title="Events" description="Newest first. Select a row to open the record where a link is available.">
        <ReportTable
          printTitle="Audit events"
          rows={data.rows}
          columns={COLUMNS}
          rowKey={(row) => row.id}
          rowHref={(row) => row.href ?? ""}
          searchText={(row) => `${row.actorName} ${row.summary} ${row.action} ${row.entityLabel} ${row.reason}`}
          searchPlaceholder="Search actor, action, record or reason…"
          filters={filters}
          initialSort={{ key: "at", direction: "desc" }}
          pageSize={15}
          emptyTitle="No events in this period"
          emptyDescription="Choose a wider date range or another office."
          caption="Audit trail"
        />
      </ReportSection>
    </div>
  );
}
