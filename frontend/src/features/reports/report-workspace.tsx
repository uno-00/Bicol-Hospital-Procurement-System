"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Download, FileSpreadsheet, Filter, History, Info, LockKeyhole, Play, Printer, RotateCcw, ShieldCheck } from "lucide-react";
import { Badge, MockBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DescriptionList } from "@/components/ui/data-display";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { useToast } from "@/components/ui/toast";
import { routes } from "@/config/routes";
import { formatDateTime } from "@/lib/format";
import { useCollection, useMockState } from "@/mock/hooks";
import { categoryLabel, type ReportDefinition } from "@/mock/modules/reports/definitions";
import type { ReportFilters, ReportRun } from "@/mock/modules/reports/types";
import { useSession } from "@/mock/session";
import { csvOf, rowCountOf, runReport, type ReportResult } from "./compute";
import { downloadTextFile, exportFileName } from "./csv";
import { REPORT_ICONS } from "./icons";
import { nextRunNumber, recordReportRun } from "./run";
import { defaultFilters, FISCAL_YEARS, filterSummary, filtersFromQuery, officeOptions, scopeLabel, validateFilters } from "./scope";
import { AuditView } from "./views/audit-view";
import { BudgetView } from "./views/budget-view";
import { PipelineView } from "./views/pipeline-view";
import { RedFlagsView, SAMPLE_RULES_LABEL } from "./views/red-flags-view";
import { SuppliersView } from "./views/suppliers-view";
import { VarianceView } from "./views/variance-view";

interface AppliedRun {
  filters: ReportFilters;
  result: ReportResult;
  run: ReportRun;
}

function ResultView({ result }: { result: ReportResult }) {
  switch (result.slug) {
    case "procurement-pipeline":
      return <PipelineView data={result.data} />;
    case "ppmp-vs-app-variance":
      return <VarianceView data={result.data} />;
    case "budget-utilization":
      return <BudgetView data={result.data} />;
    case "supplier-compliance":
      return <SuppliersView data={result.data} />;
    case "red-flags":
      return <RedFlagsView data={result.data} />;
    case "audit-trail":
      return <AuditView data={result.data} />;
  }
}

/**
 * One registered report: filters → scope check → result → run recorded →
 * view or export (docs/diagrams/05). Results are a snapshot taken when the
 * report is run, like a generated report in the live system.
 */
export function ReportWorkspace({ definition }: { definition: ReportDefinition }) {
  const { user, can } = useSession();
  const state = useMockState();
  const runs = useCollection<ReportRun>("reportRuns");
  const params = useSearchParams();
  const toast = useToast();
  const [draft, setDraft] = useState<ReportFilters>(() => (user ? filtersFromQuery(params, user) : null) ?? defaultFilters());
  const [fromLink] = useState(() => params.get("fy") !== null);
  const [applied, setApplied] = useState<AppliedRun | null>(null);
  const [printRun, setPrintRun] = useState<ReportRun | null>(null);
  const [pendingExport, setPendingExport] = useState<"csv" | "pdf" | null>(null);

  if (!user) {
    return null;
  }

  const signedIn = user;
  const Icon = REPORT_ICONS[definition.slug];
  const errors = validateFilters(draft);
  const hasErrors = Boolean(errors.dateFrom || errors.dateTo);
  const stale = applied !== null && JSON.stringify(applied.filters) !== JSON.stringify(draft);
  const extra = definition.exportPermissionsExtra ?? [];
  const canCsv = can("report.export.data") && extra.every((code) => can(code));
  const canPdf = can("report.export.pdf") && extra.every((code) => can(code));
  const limitedScope = signedIn.scope === "own_office" || signedIn.scope === "own_and_descendants";
  const allOfficesLabel = limitedScope ? `All of ${scopeLabel(signedIn)}` : "All offices";

  const run = () => {
    if (hasErrors) {
      return;
    }

    const result = runReport(definition.slug, { state, user: signedIn, filters: draft });
    const rows = rowCountOf(result);
    const record = recordReportRun({ user: signedIn, definition, filters: draft, output: "screen", rowCount: rows, existing: runs });

    setApplied({ filters: draft, result, run: record });
    setPrintRun(null);

    if (rows === 0) {
      toast.info("No matching records", `The run was still recorded as ${record.number}.`);
    } else {
      toast.success("Report ready", `${rows} row${rows === 1 ? "" : "s"} · recorded as ${record.number}.`);
    }
  };

  const exportCsv = (current: AppliedRun) => {
    const { csv, rows } = csvOf(current.result);
    const number = nextRunNumber(runs);
    const fileName = exportFileName(definition.slug, current.filters.fiscalYear, number, "csv");

    downloadTextFile(fileName, csv);
    recordReportRun({ user: signedIn, definition, filters: current.filters, output: "csv", rowCount: rows, existing: runs, number, fileName });
    toast.success("CSV downloaded", `${fileName} · ${rows} row${rows === 1 ? "" : "s"} · recorded as ${number}.`);
  };

  const exportPdf = (current: AppliedRun) => {
    const number = nextRunNumber(runs);
    const record = recordReportRun({
      user: signedIn,
      definition,
      filters: current.filters,
      output: "pdf",
      rowCount: rowCountOf(current.result),
      existing: runs,
      number,
      fileName: exportFileName(definition.slug, current.filters.fiscalYear, number, "pdf"),
    });

    setPrintRun(record);
    window.setTimeout(() => {
      window.print();
      toast.success("Print layout sent to your printer dialog", `Choose “Save as PDF” to keep a file. Recorded as ${number}.`);
    }, 250);
  };

  const requestExport = (kind: "csv" | "pdf") => {
    if (!applied) {
      return;
    }

    if (definition.stepUpExport) {
      setPendingExport(kind);
    } else if (kind === "csv") {
      exportCsv(applied);
    } else {
      exportPdf(applied);
    }
  };

  const exportActions = (
    <div className="no-print flex flex-wrap items-center gap-2">
      {canCsv ? (
        <Button variant="secondary" icon={definition.stepUpExport ? LockKeyhole : Download} disabled={!applied} title={applied ? undefined : "Run the report first"} onClick={() => requestExport("csv")}>
          CSV
        </Button>
      ) : null}
      {canPdf ? (
        <Button variant="secondary" icon={definition.stepUpExport ? LockKeyhole : Printer} disabled={!applied} title={applied ? undefined : "Run the report first"} onClick={() => requestExport("pdf")}>
          PDF
        </Button>
      ) : null}
      {canCsv ? (
        <Button
          variant="ghost"
          icon={FileSpreadsheet}
          disabled={!applied}
          onClick={() => toast.info("Export as CSV", "XLSX export is not enabled yet. CSV files open directly in Excel.")}
        >
          XLSX
        </Button>
      ) : null}
      {!canCsv && !canPdf ? (
        <Badge tone="neutral" icon={Info} title="Exporting needs the permission to export reports">
          View only — your role cannot export
        </Badge>
      ) : null}
    </div>
  );

  const printed = printRun ?? applied?.run ?? null;

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <PageHeader
          title={definition.title}
          description={definition.description}
          breadcrumbs={[{ label: "Reports", href: routes.reports }, { label: definition.title }]}
          badges={
            <>
              <Badge tone="brand" icon={Icon}>
                {categoryLabel(definition.category)}
              </Badge>
              {definition.slug === "red-flags" ? <MockBadge>{SAMPLE_RULES_LABEL}</MockBadge> : null}
              {definition.stepUpExport ? <Badge tone="violet" icon={LockKeyhole}>Exports need identity re-confirmation</Badge> : null}
            </>
          }
          actions={exportActions}
        />
      </div>

      {applied && printed ? (
        <div className="hidden border-b border-slate-300 pb-3 print:block">
          <p className="text-[11px] uppercase tracking-wide text-slate-500">Bicol Regional Hospital and Medical Center · Procurement Management System</p>
          <h1 className="mt-1 text-xl font-semibold text-slate-900">{definition.title}</h1>
          <p className="mt-1 text-xs text-slate-700">
            {printRun ? `Export ${printRun.number}` : `Run ${applied.run.number}`} · Generated {formatDateTime(printed.runAt)} by {signedIn.name} ({signedIn.primaryRole.name})
          </p>
          <p className="text-xs text-slate-700">
            Filters: {filterSummary(applied.filters, definition)} · Scope: {scopeLabel(signedIn)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Official report layout pending BRHMC validation.</p>
        </div>
      ) : null}

      <Card
        className="no-print"
        title="Filters"
        description="Choose what to include, then run the report. Results only include records within your scope."
        icon={Filter}
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck className="size-3.5 shrink-0" aria-hidden />
              Your scope: {scopeLabel(signedIn)} · every run and export is recorded in the report run history.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="ghost" icon={RotateCcw} onClick={() => setDraft(defaultFilters())}>
                Reset
              </Button>
              <Button icon={Play} onClick={run} disabled={hasErrors}>
                {applied ? "Run again" : "Run report"}
              </Button>
            </div>
          </div>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Field label="Fiscal year" htmlFor="report-fy" hint={definition.filters.fiscalYear}>
            <Select
              id="report-fy"
              value={String(draft.fiscalYear)}
              onChange={(event) => setDraft({ ...defaultFilters(Number(event.target.value)), officeId: draft.officeId })}
              options={FISCAL_YEARS.map((year) => ({ value: String(year), label: `FY ${year}` }))}
            />
          </Field>
          <Field label="Office" htmlFor="report-office" hint={definition.filters.office}>
            <Select
              id="report-office"
              value={draft.officeId}
              onChange={(event) => setDraft({ ...draft, officeId: event.target.value })}
              options={[{ value: "", label: allOfficesLabel }, ...officeOptions(signedIn)]}
            />
          </Field>
          <Field label="From" htmlFor="report-from" error={definition.filters.dateRange ? errors.dateFrom : null} hint={definition.filters.dateRange ?? "Not applicable to this report"}>
            <Input
              id="report-from"
              type="date"
              value={draft.dateFrom}
              min={`${draft.fiscalYear}-01-01`}
              max={`${draft.fiscalYear}-12-31`}
              disabled={!definition.filters.dateRange}
              invalid={Boolean(errors.dateFrom)}
              onChange={(event) => setDraft({ ...draft, dateFrom: event.target.value })}
            />
          </Field>
          <Field label="To" htmlFor="report-to" error={definition.filters.dateRange ? errors.dateTo : null} hint={definition.filters.dateRange ? "Inclusive" : "Not applicable to this report"}>
            <Input
              id="report-to"
              type="date"
              value={draft.dateTo}
              min={`${draft.fiscalYear}-01-01`}
              max={`${draft.fiscalYear}-12-31`}
              disabled={!definition.filters.dateRange}
              invalid={Boolean(errors.dateTo)}
              onChange={(event) => setDraft({ ...draft, dateTo: event.target.value })}
            />
          </Field>
        </div>
      </Card>

      {stale ? (
        <Alert
          tone="warning"
          className="no-print"
          title="Filters changed"
          action={
            <Button size="sm" icon={Play} onClick={run} disabled={hasErrors}>
              Run again
            </Button>
          }
        >
          The results below are from {applied?.run.number} ({applied ? filterSummary(applied.filters, definition) : ""}). Run the report again to apply the new filters.
        </Alert>
      ) : null}

      {!applied ? (
        <Card className="no-print">
          <EmptyState
            icon={Icon}
            title="Ready to run"
            description={
              <>
                {definition.summary} Set the filters above and select <strong>Run report</strong>. The run is recorded with your name, the filters and the number of rows.
                {fromLink ? " The filters were loaded from a previous run." : ""}
              </>
            }
            action={
              <Button icon={Play} onClick={run} disabled={hasErrors}>
                Run report
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          <div className="no-print flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 shadow-card">
            <span className="font-medium text-slate-900">{applied.run.number}</span>
            <span>{formatDateTime(applied.run.runAt)}</span>
            <span>
              {applied.run.rowCount} row{applied.run.rowCount === 1 ? "" : "s"}
            </span>
            <span>{filterSummary(applied.filters, definition)}</span>
            {can("report.run_history.view") ? (
              <Link href={`${routes.reportHistory}?run=${applied.run.id}`} className="ml-auto inline-flex items-center gap-1 font-medium text-brand-700 hover:underline">
                <History className="size-4" aria-hidden /> View in run history
              </Link>
            ) : null}
          </div>

          {limitedScope ? (
            <Alert tone="info" className="no-print" title={`Results are limited to ${scopeLabel(signedIn)}`}>
              The same report run by an agency-wide role covers every office. Scope is applied before any filter.
            </Alert>
          ) : null}

          <ResultView result={applied.result} />
        </>
      )}

      <Card title="About this report" icon={Info} className="break-inside-avoid">
        <DescriptionList
          columns={2}
          items={[
            { label: "Requirement", value: definition.requirement },
            { label: "Intended for", value: definition.audience },
            { label: "Data sources", value: definition.sources.join(" · ") },
            {
              label: "How filters apply",
              value: (
                <ul className="space-y-0.5">
                  <li>Fiscal year — {definition.filters.fiscalYear}</li>
                  <li>Office — {definition.filters.office}</li>
                  <li>Dates — {definition.filters.dateRange ?? "not applicable"}</li>
                </ul>
              ),
            },
            { label: "Layout", value: "The official format is pending BRHMC validation.", span: 2 },
          ]}
        />
      </Card>

      <ConfirmDialog
        open={pendingExport !== null}
        onClose={() => setPendingExport(null)}
        title={`Export the audit trail as ${pendingExport === "pdf" ? "PDF" : "CSV"}?`}
        message="Audit evidence is leaving the system. The export is recorded with your name, the filters and the number of rows, and appears in the audit trail itself."
        confirmLabel="Export"
        stepUp
        onConfirm={() => {
          if (!applied || !pendingExport) {
            return;
          }

          if (pendingExport === "csv") {
            exportCsv(applied);
          } else {
            exportPdf(applied);
          }
        }}
      />
    </div>
  );
}
