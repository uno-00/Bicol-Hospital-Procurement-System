"use client";

import { BarChartBasic } from "@/components/charts/charts";
import { Badge, MockBadge, StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { RefCode } from "@/components/ui/data-display";
import { TH_CLASS, THEAD_CLASS, type Column, type TableFilter } from "@/components/ui/data-table";
import { Alert } from "@/components/ui/feedback";
import { StatCard } from "@/components/ui/stat-card";
import { CHART_COLORS } from "@/components/ui/tone";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";
import type { RedFlagRuleCode } from "@/mock/modules/reports/facts";
import { ChartCard, KpiGrid, ReportSection, ReportTable } from "../components";
import type { RedFlag, RedFlagResult } from "../compute/red-flags";

export const RULE_SHORT: Record<RedFlagRuleCode, string> = {
  low_participation: "Low participation",
  caf_not_posted: "CAF not posted",
  failed_procurement: "Failed procurement",
  open_protest: "Open protest",
  supplier_documents: "Supplier documents",
  delivery_overdue: "Delivery overdue",
  contract_closeout: "Close-out pending",
};

export const SAMPLE_RULES_LABEL = "Pending validation";

/** High severity needs attention (amber); medium is informational. */
export function SeverityBadge({ severity }: { severity: RedFlag["severity"] }) {
  return <StatusBadge label={severity === "high" ? "High" : "Medium"} tone={severity === "high" ? "warning" : "neutral"} />;
}

const TH_LEFT = cn(TH_CLASS, "text-left");
const TH_RIGHT = cn(TH_CLASS, "text-right");

const COLUMNS: Column<RedFlag>[] = [
  {
    key: "flag",
    header: "Exception",
    sortValue: (row) => row.title,
    cell: (row) => (
      <div className="min-w-64">
        <p className="font-medium text-slate-900">{row.title}</p>
        <p className="mt-0.5 text-xs text-slate-600">{row.detail}</p>
        <RefCode className="mt-0.5 block text-xs text-slate-500">{row.reference}</RefCode>
      </div>
    ),
  },
  { key: "status", header: "Status", sortValue: (row) => (row.status === "open" ? 0 : 1), cell: (row) => <StatusBadge label={row.status === "open" ? "Open" : "Resolved"} tone={row.status === "open" ? "info" : "success"} /> },
  { key: "severity", header: "Severity", sortValue: (row) => (row.severity === "high" ? 0 : 1), cell: (row) => <SeverityBadge severity={row.severity} /> },
  { key: "rule", header: "Rule", sortValue: (row) => row.ruleTitle, cell: (row) => <Badge>{RULE_SHORT[row.rule]}</Badge>, hideBelow: "md" },
  {
    key: "since",
    header: "Since",
    sortValue: (row) => row.triggeredAt,
    cell: (row) => (
      <span className="whitespace-nowrap text-xs text-slate-600">
        {formatDate(row.triggeredAt)}
        <br />
        {row.status === "open" ? `${row.daysOpen} day${row.daysOpen === 1 ? "" : "s"} open` : `Resolved ${formatDate(row.resolvedAt)}`}
      </span>
    ),
  },
  { key: "office", header: "Office", sortValue: (row) => row.officeLabel, cell: (row) => row.officeLabel, hideBelow: "xl" },
  { key: "responsible", header: "Responsible", sortValue: (row) => row.responsible, cell: (row) => <span className="text-xs text-slate-600">{row.responsible}</span>, hideBelow: "xl" },
];

export function RedFlagsView({ data }: { data: RedFlagResult }) {
  const filters: TableFilter<RedFlag>[] = [
    { key: "status", label: "Status", options: [{ value: "open", label: "Open" }, { value: "resolved", label: "Resolved" }], predicate: (row, value) => row.status === value },
    { key: "rule", label: "Rule", options: data.rules.map((rule) => ({ value: rule.code, label: RULE_SHORT[rule.code] })), predicate: (row, value) => row.rule === value },
    { key: "severity", label: "Severity", options: [{ value: "high", label: "High" }, { value: "medium", label: "Medium" }], predicate: (row, value) => row.severity === value },
  ];

  const byRule = data.rules.map((rule) => ({ rule: RULE_SHORT[rule.code], open: rule.open, resolved: rule.resolved }));

  return (
    <div className="space-y-6">
      <Alert variant="provisional" title={<span className="flex flex-wrap items-center gap-2">Exception rules <MockBadge>{SAMPLE_RULES_LABEL}</MockBadge></span>}>
        The conditions and thresholds below are awaiting BRHMC and Legal confirmation. The system flags a condition
        for review; it does not decide that anything was done wrong. The responsible person records the follow-up in the source module.
      </Alert>

      <KpiGrid>
        <StatCard label="Open exceptions" value={data.totals.open} tone={data.totals.open > 0 ? "warning" : "neutral"} hint="Conditions still present today" />
        <StatCard label="High severity" value={data.totals.high} tone={data.totals.high > 0 ? "warning" : "neutral"} hint="Open and rated high" />
        <StatCard label="Resolved in period" value={data.totals.resolved} tone="neutral" hint="Condition cleared within the date range" />
        <StatCard label="Rules with open flags" value={`${data.totals.rulesWithOpen} of ${data.rules.length}`} tone="neutral" hint="Rule set pending validation" />
      </KpiGrid>

      <div className="grid gap-6 lg:grid-cols-5">
        <ChartCard className="lg:col-span-3" title="Exceptions by rule" description="Open and resolved flags in the selected period.">
          <BarChartBasic
            data={byRule}
            xKey="rule"
            series={[
              { key: "open", label: "Open", color: CHART_COLORS.info },
              { key: "resolved", label: "Resolved", color: CHART_COLORS.neutral },
            ]}
            stacked
            horizontal
            height={300}
          />
        </ChartCard>
        <ChartCard
          className="lg:col-span-2"
          title="Open exceptions by office"
          legend={data.byOffice.map((office) => ({ label: office.office, value: String(office.open), color: CHART_COLORS.series }))}
        >
          {data.byOffice.length > 0 ? (
            <BarChartBasic data={data.byOffice} xKey="office" series={[{ key: "open", label: "Open" }]} horizontal height={Math.max(160, data.byOffice.length * 44)} />
          ) : (
            <p className="py-10 text-center text-sm text-slate-500">No open exceptions in this view.</p>
          )}
        </ChartCard>
      </div>

      <ReportSection title="Exceptions" description="Select a row to open the record the exception relates to.">
        <ReportTable
          printTitle="Exceptions"
          rows={data.flags}
          columns={COLUMNS}
          rowKey={(row) => row.id}
          rowHref={(row) => row.href}
          searchText={(row) => `${row.title} ${row.detail} ${row.reference} ${row.ruleTitle} ${row.officeLabel}`}
          searchPlaceholder="Search exceptions…"
          filters={filters}
          initialSort={{ key: "status", direction: "asc" }}
          emptyTitle="No exceptions in this view"
          emptyDescription="None of the rules is met by records within your scope and filters."
          caption="Red flags"
        />
      </ReportSection>

      <ReportSection title="Rules evaluated" description="Each rule, its threshold and the number of flags it produced.">
        <Card padded={false}>
          <div className="overflow-x-auto scroll-thin">
            <table className="min-w-full divide-y divide-slate-100 text-sm">
              <thead className={THEAD_CLASS}>
                <tr>
                  <th className={TH_LEFT}>Rule</th>
                  <th className={TH_LEFT}>Threshold</th>
                  <th className={TH_LEFT}>Severity</th>
                  <th className={TH_RIGHT}>Open</th>
                  <th className={TH_RIGHT}>Resolved</th>
                  <th className={cn(TH_LEFT, "hidden lg:table-cell")}>Responsible</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.rules.map((rule) => (
                  <tr key={rule.code}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{rule.title}</p>
                      <p className="text-xs text-slate-500">{rule.condition}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-slate-700">{rule.threshold}</p>
                      <MockBadge />
                    </td>
                    <td className="px-4 py-3">
                      <SeverityBadge severity={rule.severity} />
                    </td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums">{rule.open}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-600">{rule.resolved}</td>
                    <td className="hidden px-4 py-3 text-xs text-slate-600 lg:table-cell">{rule.responsible}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </ReportSection>

      {data.documentSource === "snapshot" ? (
        <p className="text-xs text-slate-500">Supplier document flags use the compliance snapshot as at 11 Sep 2026 until the Supplier Management register is populated.</p>
      ) : null}
    </div>
  );
}
