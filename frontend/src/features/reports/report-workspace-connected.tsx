"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Download, FileSpreadsheet, Info, Play, Printer, RotateCcw, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DescriptionList, RefCode } from "@/components/ui/data-display";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { TextLink } from "@/components/ui/text-link";
import { useToast } from "@/components/ui/toast";
import { routes } from "@/config/routes";
import { backendFilterSummary, exportBackendReport, fetchCatalog, officeCodeOf, refreshReportRuns, REPORT_CODES, runBackendReport, type BackendReport, type CatalogEntry } from "@/lib/api/reports-sync";
import { formatDateTime, formatMoney } from "@/lib/format";
import { downloadBlob } from "@/lib/simple-pdf";
import { categoryLabel, type ReportDefinition } from "@/mock/modules/reports/definitions";
import { BUDGET_FY } from "@/mock/modules/budget/constants";
import { manilaDate, manilaTime } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import { useSession } from "@/mock/session";
import { activityWorkflow } from "@/mock/modules/procurement/workflows";
import { stateMeta } from "@/mock/workflow";
import { REPORT_ICONS } from "./icons";
import { FISCAL_YEARS, officeOptions, scopeLabel } from "./scope";

/**
 * One registered report run by the backend. The backend applies the user's
 * office scope before any filter, records every run and export, and produces
 * the export files; this screen only collects the filters and shows the rows.
 */

type Row = Record<string, unknown>;

const MONEY = new Set(["contract_cost", "abc", "allocated", "reserved", "committed", "available", "payments_recorded", "indicative_amount", "final_amount", "variance"]);
const TIMES = new Set(["bid_deadline", "next_event_at", "at", "since"]);

const TEXT_FILTERS: Record<string, { label: string; hint?: string; type?: string }> = {
  category: { label: "Category" },
  mode: { label: "Mode code", hint: "For example competitive_bidding" },
  status: { label: "Status", hint: "A stage or registration status code" },
  within_days: { label: "Expiring within (days)", type: "number" },
  semester: { label: "Semester", hint: "1 (January–June) or 2 (July–December)", type: "number" },
  date_from: { label: "From", type: "date" },
  date_to: { label: "To", type: "date" },
  entity_type: { label: "Record type", hint: "For example procurement_activity" },
  entity_id: { label: "Record id" },
  action: { label: "Action", hint: "For example report.run" },
};

function cellText(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  if (Array.isArray(value)) {
    return value.length > 0 ? value.map((item) => (typeof item === "object" ? JSON.stringify(item) : String(item))).join("; ") : "—";
  }

  if (typeof value === "object") {
    return JSON.stringify(value);
  }

  if (MONEY.has(key) && !Number.isNaN(Number(value))) {
    return formatMoney(String(value));
  }

  if (TIMES.has(key) && typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    return formatDateTime(value);
  }

  return key === "stage" ? stateMeta(activityWorkflow, String(value)).label : String(value);
}

/** Reports for one fiscal year: without a year the backend uses the current calendar year. */
const ONE_YEAR = new Set(["ppmp_app_variance", "budget_utilization", "procurement_monitoring"]);

function initialFilters(params: { get: (key: string) => string | null }, code: string): Record<string, string> {
  const filters: Record<string, string> = {};
  const fy = Number(params.get("fy"));

  if (fy > 0) filters.fiscal_year = String(fy);
  else if (ONE_YEAR.has(code)) filters.fiscal_year = String(BUDGET_FY);
  if (params.get("office")) filters.office_code = officeCodeOf(params.get("office") ?? "");
  if (params.get("from")) filters.date_from = params.get("from") ?? "";
  if (params.get("to")) filters.date_to = params.get("to") ?? "";

  return filters;
}

export function ConnectedReportWorkspace({ definition }: { definition: ReportDefinition }) {
  const { user, can } = useSession();
  const params = useSearchParams();
  const toast = useToast();
  const code = REPORT_CODES[definition.slug];
  const [catalog, setCatalog] = useState<CatalogEntry | null | undefined>(undefined);
  const [draft, setDraft] = useState<Record<string, string>>(() => initialFilters(params, code));
  const [applied, setApplied] = useState<{ filters: Record<string, string>; report: BackendReport; at: string } | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const modes = useCollection<{ code: string; label: string }>("procurementModes");

  /** A pick list instead of a typed code: the modes in force, and the stages of a procurement activity. */
  const choicesFor = (key: string): Array<{ value: string; label: string }> | null => {
    if (key === "mode" && modes.length > 0) {
      return modes.map((mode) => ({ value: mode.code, label: mode.label }));
    }

    if (key === "status" && definition.slug === "procurement-pipeline") {
      return Object.entries(activityWorkflow.states).map(([value, state]) => ({ value, label: state.label }));
    }

    return null;
  };

  useEffect(() => {
    let live = true;

    fetchCatalog()
      .then((entries) => live && setCatalog(entries.find((entry) => entry.code === code) ?? null))
      .catch(() => live && setCatalog(null));

    return () => {
      live = false;
    };
  }, [code]);

  const columns = useMemo<Column<Row>[]>(
    () =>
      (applied?.report.columns ?? []).map((column) => ({
        key: column.key,
        header: column.label,
        align: MONEY.has(column.key) ? ("right" as const) : undefined,
        sortValue: (row: Row) => String(row[column.key] ?? ""),
        cell: (row: Row) => <span className={MONEY.has(column.key) ? "tabular-nums" : "block max-w-md break-words"}>{cellText(column.key, row[column.key])}</span>,
      })),
    [applied],
  );

  if (!user) {
    return null;
  }

  const Icon = REPORT_ICONS[definition.slug];
  const allowed = catalog?.filters ?? [];
  const exports = catalog?.exports ?? [];
  const stale = applied !== null && JSON.stringify(applied.filters) !== JSON.stringify(draft);
  const set = (key: string, value: string) => setDraft((previous) => ({ ...previous, [key]: value }));
  const sent = () => Object.fromEntries(Object.entries(draft).filter(([key, value]) => allowed.includes(key) && value.trim() !== ""));

  const run = async () => {
    setRunning(true);
    setError(null);
    const filters = sent();
    const outcome = await runBackendReport(code, filters);
    setRunning(false);

    if (!outcome.ok) {
      setError(outcome.error);
      return;
    }

    setApplied({ filters: draft, report: outcome.value, at: new Date().toISOString() });
    void refreshReportRuns(can("report.run_history.view"));
    const rows = outcome.value.rows.length;
    toast.success(rows === 0 ? "No matching records" : "Report ready", `${rows} row${rows === 1 ? "" : "s"} · the run is recorded.`);
  };

  const download = async (format: "csv" | "xlsx" | "pdf") => {
    const outcome = await exportBackendReport(code, sent(), format);

    if (!outcome.ok) {
      toast.error("The export failed", outcome.error);
      return;
    }

    const now = new Date().toISOString();
    const stamp = `${manilaDate(now)}${manilaTime(now)}`.replace(/[-:]/g, "");
    downloadBlob(outcome.value, `${code}-${stamp}.${format}`);
    void refreshReportRuns(can("report.run_history.view"));
    toast.success(`${format.toUpperCase()} downloaded`, "The export is recorded in the run history and the audit trail.");
  };

  const exportActions = (
    <div className="no-print flex flex-wrap items-center gap-2">
      {exports.includes("csv") ? (
        <Button variant="secondary" icon={Download} disabled={!applied} title={applied ? undefined : "Run the report first"} onClick={() => void download("csv")}>
          CSV
        </Button>
      ) : null}
      {exports.includes("xlsx") ? (
        <Button variant="secondary" icon={FileSpreadsheet} disabled={!applied} title={applied ? undefined : "Run the report first"} onClick={() => void download("xlsx")}>
          XLSX
        </Button>
      ) : null}
      {exports.includes("pdf") ? (
        <Button variant="secondary" icon={Printer} disabled={!applied} title={applied ? undefined : "Run the report first"} onClick={() => void download("pdf")}>
          PDF
        </Button>
      ) : null}
      {catalog && exports.length === 0 ? (
        <Badge icon={Info} title="Exporting needs the permission to export reports">
          View only — your role cannot export
        </Badge>
      ) : null}
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={catalog?.title ?? definition.title}
        description={catalog?.description ?? definition.summary}
        breadcrumbs={[{ label: "Reports", href: routes.reports }, { label: definition.title }]}
        meta={
          <>
            <MetaItem>{categoryLabel(definition.category)}</MetaItem>
            <MetaItem>{definition.requirement}</MetaItem>
          </>
        }
        actions={exportActions}
      />

      {catalog === null ? <Alert tone="warning" title="This report is not available to your account">The backend did not list it for your permissions.</Alert> : null}

      <Card
        title="Filters"
        description="Results only include records within your scope."
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck className="size-3.5 shrink-0 text-slate-400" aria-hidden />
              Your scope: {scopeLabel(user)} · every run and export is recorded in the report run history.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="ghost" icon={RotateCcw} onClick={() => setDraft(ONE_YEAR.has(code) ? { fiscal_year: String(BUDGET_FY) } : {})}>
                Reset
              </Button>
              <Button icon={Play} onClick={() => void run()} loading={running} disabled={!catalog}>
                {applied ? "Run again" : "Run report"}
              </Button>
            </div>
          </div>
        }
      >
        {allowed.length === 0 ? (
          <p className="text-sm text-slate-500">{catalog ? "This report has no filters." : "Loading the report definition…"}</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {allowed.includes("fiscal_year") ? (
              <Field label="Fiscal year" htmlFor="report-fy">
                <Select
                  id="report-fy"
                  value={draft.fiscal_year ?? ""}
                  onChange={(event) => set("fiscal_year", event.target.value)}
                  options={[...(ONE_YEAR.has(code) ? [] : [{ value: "", label: "All years" }]), ...Array.from(new Set([...FISCAL_YEARS, BUDGET_FY])).map((year) => ({ value: String(year), label: `FY ${year}` }))]}
                />
              </Field>
            ) : null}
            {allowed.includes("office_code") ? (
              <Field label="Office" htmlFor="report-office">
                <Select
                  id="report-office"
                  value={draft.office_code ?? ""}
                  onChange={(event) => set("office_code", event.target.value)}
                  options={[{ value: "", label: "Every office in your scope" }, ...officeOptions(user).map((option) => ({ value: officeCodeOf(option.value), label: option.label }))]}
                />
              </Field>
            ) : null}
            {allowed
              .filter((key) => TEXT_FILTERS[key])
              .map((key) => {
                const choices = choicesFor(key);

                return choices ? (
                  <Field key={key} label={key === "mode" ? "Mode" : TEXT_FILTERS[key].label} htmlFor={`report-${key}`}>
                    <Select id={`report-${key}`} value={draft[key] ?? ""} onChange={(event) => set(key, event.target.value)} options={[{ value: "", label: "Any" }, ...choices]} />
                  </Field>
                ) : (
                  <Field key={key} label={TEXT_FILTERS[key].label} htmlFor={`report-${key}`} hint={TEXT_FILTERS[key].hint}>
                    <Input id={`report-${key}`} type={TEXT_FILTERS[key].type ?? "text"} value={draft[key] ?? ""} onChange={(event) => set(key, event.target.value)} />
                  </Field>
                );
              })}
          </div>
        )}
      </Card>

      {error ? (
        <Alert tone="danger" title="The report did not run">
          {error}
        </Alert>
      ) : null}

      {stale ? (
        <Alert
          tone="warning"
          title="Filters changed"
          action={
            <Button size="sm" icon={Play} onClick={() => void run()} loading={running}>
              Run again
            </Button>
          }
        >
          The results below use the earlier filters ({applied ? backendFilterSummary(applied.report.filters) : ""}). Run the report again to apply the new ones.
        </Alert>
      ) : null}

      {!applied ? (
        <Card>
          <EmptyState
            icon={Icon}
            title="Ready to run"
            description={<>Set the filters above and select <strong>Run report</strong>. The run is recorded with your name, the filters and the number of rows.</>}
            action={
              <Button icon={Play} onClick={() => void run()} loading={running} disabled={!catalog}>
                Run report
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          <div className="flex animate-fade-in flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
            <RefCode className="font-medium text-slate-900">{applied.report.run_id}</RefCode>
            <span>{formatDateTime(applied.at)}</span>
            <span>
              {applied.report.rows.length} row{applied.report.rows.length === 1 ? "" : "s"}
            </span>
            <span>{backendFilterSummary(applied.report.filters)}</span>
            {can("report.run_history.view") ? (
              <TextLink href={`${routes.reportHistory}?run=${applied.report.run_id}`} arrow className="ml-auto">
                View in run history
              </TextLink>
            ) : null}
          </div>
          <Card padded={false}>
            <DataTable
              rows={applied.report.rows}
              columns={columns}
              rowKey={(row) => JSON.stringify(row).slice(0, 200) + String(applied.report.rows.indexOf(row))}
              searchText={(row) => Object.values(row).map((value) => (typeof value === "object" ? JSON.stringify(value) : String(value ?? ""))).join(" ")}
              pageSize={25}
              emptyTitle="No matching records"
              emptyDescription="Nothing in your scope matches these filters."
            />
          </Card>
        </>
      )}

      <Card title="About this report">
        <DescriptionList
          columns={2}
          items={[
            { label: "What it shows", value: catalog?.description ?? definition.description, span: 2 },
            { label: "Requirement", value: definition.requirement },
            { label: "Intended for", value: definition.audience },
            { label: "Layout", value: "The official format is pending BRHMC validation.", span: 2 },
          ]}
        />
      </Card>
    </div>
  );
}
