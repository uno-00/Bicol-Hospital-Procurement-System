"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo } from "react";
import { Download, FileSearch, Fingerprint, History, Info, RotateCcw, Users, X } from "lucide-react";
import { FullPageLoader, RequirePermission } from "@/components/access/guards";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { DescriptionList } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { Alert } from "@/components/ui/feedback";
import { Drawer } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { HistoryTimeline } from "@/components/workflow/history";
import { routes } from "@/config/routes";
import { rerunHref } from "@/features/reports/scope";
import { formatDate, formatDateTime } from "@/lib/format";
import { dateFromToday } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import { REPORT_DEFINITIONS, reportDefinition } from "@/mock/modules/reports/definitions";
import type { ReportRun } from "@/mock/modules/reports/types";
import { OUTPUT_LABELS, reportRunWorkflow } from "@/mock/modules/reports/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

const OUTPUT_TONE = { screen: "neutral", csv: "brand", pdf: "violet" } as const;

const COLUMNS: Column<ReportRun>[] = [
  {
    key: "run",
    header: "Run",
    sortValue: (run) => run.number,
    cell: (run) => (
      <div className="min-w-48">
        <p className="font-medium text-slate-900">{run.reportTitle}</p>
        <p className="text-xs text-slate-500">{run.number}</p>
      </div>
    ),
  },
  {
    key: "by",
    header: "Run by",
    sortValue: (run) => run.runByName,
    cell: (run) => (
      <div className="min-w-40">
        <p className="text-slate-800">{run.runByName}</p>
        <p className="text-xs text-slate-500">{run.runByRole}</p>
      </div>
    ),
  },
  { key: "filters", header: "Filters", cell: (run) => <span className="block min-w-48 text-xs text-slate-600">{run.filterSummary}</span>, hideBelow: "lg" },
  { key: "output", header: "Output", sortValue: (run) => run.output, cell: (run) => <Badge tone={OUTPUT_TONE[run.output]}>{OUTPUT_LABELS[run.output]}</Badge> },
  { key: "rows", header: "Rows", align: "right", sortValue: (run) => run.rowCount, cell: (run) => <span className="tabular-nums">{run.rowCount.toLocaleString()}</span>, hideBelow: "sm" },
  {
    key: "status",
    header: "Outcome",
    sortValue: (run) => run.status,
    cell: (run) => <StatusBadge label={stateMeta(reportRunWorkflow, run.status).label} tone={stateMeta(reportRunWorkflow, run.status).tone} />,
    hideBelow: "md",
  },
  { key: "at", header: "When", sortValue: (run) => run.runAt, cell: (run) => <span className="whitespace-nowrap text-xs text-slate-500">{formatDateTime(run.runAt)}</span> },
];

function RunDetails({ run, canRerun }: { run: ReportRun; canRerun: boolean }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge label={stateMeta(reportRunWorkflow, run.status).label} tone={stateMeta(reportRunWorkflow, run.status).tone} size="md" />
        <Badge tone={OUTPUT_TONE[run.output]}>{OUTPUT_LABELS[run.output]}</Badge>
      </div>
      <DescriptionList
        columns={2}
        items={[
          { label: "Report", value: run.reportTitle, span: 2 },
          { label: "Run by", value: run.runByName, hint: run.runByRole },
          { label: "Office", value: officeName(run.officeId, true) },
          { label: "When", value: formatDateTime(run.runAt) },
          { label: "Rows", value: run.rowCount.toLocaleString() },
          { label: "Scope applied", value: run.scopeLabel, span: 2 },
          { label: "Filters", value: run.filterSummary, span: 2 },
          { label: "File", value: run.fileName ?? "Not exported — viewed on screen", span: 2 },
          ...(run.purpose ? [{ label: "Purpose recorded", value: run.purpose, span: 2 as const }] : []),
        ]}
      />
      <div>
        <h3 className="mb-3 text-sm font-semibold text-slate-900">History</h3>
        <HistoryTimeline history={run.history} workflow={reportRunWorkflow} />
      </div>
      <Alert tone="neutral" icon={Fingerprint}>
        Report runs are audit evidence: they are append-only and cannot be edited or deleted.
      </Alert>
      {canRerun ? (
        <LinkButton href={rerunHref(run.reportSlug, run.filters)} icon={RotateCcw}>
          Run again with these filters
        </LinkButton>
      ) : (
        <p className="text-xs text-slate-500">Your role can see who ran this report but cannot run it.</p>
      )}
    </div>
  );
}

function HistoryContent() {
  const { user, canAny } = useSession();
  const runs = useCollection<ReportRun>("reportRuns");
  const params = useSearchParams();
  const router = useRouter();
  const selectedId = params.get("run");
  const reportFilter = reportDefinition(params.get("report"));

  const visible = useMemo(() => (user ? runs.filter((run) => canSeeOffice(user, run.officeId)) : []), [runs, user]);

  if (!user) {
    return null;
  }

  const rows = reportFilter ? visible.filter((run) => run.reportSlug === reportFilter.slug) : visible;
  const selected = selectedId ? runs.find((run) => run.id === selectedId) : undefined;
  const since = dateFromToday(-30);
  const recent = visible.filter((run) => run.runAt.slice(0, 10) >= since);
  const baseHref = reportFilter ? `${routes.reportHistory}?report=${reportFilter.slug}` : routes.reportHistory;
  const people = Array.from(new Map(visible.map((run) => [run.runById, run.runByName])).entries()).sort((a, b) => a[1].localeCompare(b[1]));

  const filters: TableFilter<ReportRun>[] = [
    ...(reportFilter ? [] : [{ key: "report", label: "Report", options: REPORT_DEFINITIONS.map((definition) => ({ value: definition.slug, label: definition.title })), predicate: (run: ReportRun, value: string) => run.reportSlug === value }]),
    { key: "output", label: "Output", options: (Object.keys(OUTPUT_LABELS) as Array<keyof typeof OUTPUT_LABELS>).map((value) => ({ value, label: OUTPUT_LABELS[value] })), predicate: (run, value) => run.output === value },
    { key: "status", label: "Outcome", options: Object.entries(reportRunWorkflow.states).map(([value, meta]) => ({ value, label: meta.label })), predicate: (run, value) => run.status === value },
    { key: "person", label: "Run by", options: people.map(([value, label]) => ({ value, label })), predicate: (run, value) => run.runById === value },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Report run history"
        description="Who ran which report, when, with which filters, and what left the system. Report runs are recorded automatically and cannot be changed."
        breadcrumbs={[{ label: "Reports", href: routes.reports }, { label: "Run history" }]}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Runs in the last 30 days" value={recent.length} icon={History} tone="brand" hint={`Since ${formatDate(since)}`} />
        <StatCard label="Exports" value={recent.filter((run) => run.output !== "screen").length} icon={Download} tone="violet" hint="CSV files and PDF prints, last 30 days" />
        <StatCard label="Audit trail exports" value={visible.filter((run) => run.reportSlug === "audit-trail" && run.output !== "screen").length} icon={Fingerprint} tone="warning" hint="All recorded COA extracts" />
        <StatCard label="People running reports" value={new Set(recent.map((run) => run.runById)).size} icon={Users} tone="info" hint="Distinct users, last 30 days" />
      </div>

      {reportFilter ? (
        <Alert
          tone="info"
          icon={Info}
          title={`Showing runs of “${reportFilter.title}”`}
          action={
            <Button size="sm" variant="secondary" icon={X} onClick={() => router.replace(routes.reportHistory, { scroll: false })}>
              Show all reports
            </Button>
          }
        />
      ) : null}

      {selectedId && !selected ? (
        <Alert tone="warning" title="Run not found">
          No report run matches this link. It may have been removed.
        </Alert>
      ) : null}

      <DataTable
        rows={rows}
        columns={COLUMNS}
        rowKey={(run) => run.id}
        rowHref={(run) => `${routes.reportHistory}?${reportFilter ? `report=${reportFilter.slug}&` : ""}run=${run.id}`}
        searchText={(run) => `${run.number} ${run.reportTitle} ${run.runByName} ${run.filterSummary} ${run.fileName ?? ""} ${run.purpose ?? ""}`}
        searchPlaceholder="Search run number, report, person or file…"
        filters={filters}
        initialSort={{ key: "at", direction: "desc" }}
        pageSize={15}
        emptyTitle="No report runs yet"
        emptyDescription="Runs appear here as soon as anyone runs or exports a report."
        caption="Report run history"
      />

      <Drawer
        open={Boolean(selected)}
        onClose={() => router.replace(baseHref, { scroll: false })}
        title={selected ? selected.number : "Report run"}
        description={selected?.reportTitle}
        width="lg"
      >
        {selected ? <RunDetails run={selected} canRerun={canAny(reportDefinition(selected.reportSlug)?.runPermissions ?? ["__none__"])} /> : null}
      </Drawer>

      <p className="flex items-center gap-1.5 text-xs text-slate-500">
        <FileSearch className="size-3.5" aria-hidden />
        Each run is also written to the audit trail with the person&apos;s source address.
      </p>
    </div>
  );
}

export default function ReportHistoryPage() {
  return (
    <RequirePermission anyOf={["report.run_history.view"]}>
      <Suspense fallback={<FullPageLoader />}>
        <HistoryContent />
      </Suspense>
    </RequirePermission>
  );
}
