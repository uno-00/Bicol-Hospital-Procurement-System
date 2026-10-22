"use client";

import { useEffect } from "react";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { apiDownload, apiGet, errorMessage } from "@/lib/api/client";
import { userIdOf } from "@/lib/api/planning-sync";
import { REPORT_DEFINITIONS } from "@/mock/modules/reports/definitions";
import type { ReportRun, ReportSlug } from "@/mock/modules/reports/types";
import { OFFICES, USERS } from "@/mock/people";
import { setMockState } from "@/mock/store";
import type { AnyRecord } from "@/mock/types";

/**
 * Reports in connected mode (Phase 5). The backend runs every report against
 * the authoritative records, applies the user's office scope, records the
 * run and audits it; exports are produced by the backend too. The screens
 * read the run history from the "reportRuns" collection.
 */

type Row = Record<string, unknown>;

/** Backend report code ↔ the screens' report slug. */
export const REPORT_CODES: Record<ReportSlug, string> = {
  "procurement-pipeline": "procurement_pipeline",
  "ppmp-vs-app-variance": "ppmp_app_variance",
  "budget-utilization": "budget_utilization",
  "supplier-compliance": "supplier_compliance",
  "red-flags": "red_flags",
  "audit-trail": "audit_trail",
};

const SLUGS = Object.fromEntries(Object.entries(REPORT_CODES).map(([slug, code]) => [code, slug])) as Record<string, ReportSlug>;

export interface CatalogEntry {
  code: string;
  title: string;
  description: string;
  filters: string[];
  columns: Array<{ key: string; label: string }>;
  exports: string[];
}

export interface BackendReport {
  run_id: string;
  code: string;
  title: string;
  columns: Array<{ key: string; label: string }>;
  rows: Row[];
  filters: Record<string, unknown>;
}

export const officeCodeOf = (officeId: string) => OFFICES.find((office) => office.id === officeId)?.code ?? officeId;
const officeIdOf = (code: unknown) => OFFICES.find((office) => office.code === code)?.id ?? "";

/** "fiscal_year 2027 · office_code RAD" in words the screens use. */
export function backendFilterSummary(filters: Record<string, unknown>): string {
  const labels: Record<string, string> = {
    fiscal_year: "FY",
    office_code: "Office",
    category: "Category",
    mode: "Mode",
    status: "Status",
    within_days: "Expiring within (days)",
    date_from: "From",
    date_to: "To",
    entity_type: "Record type",
    entity_id: "Record",
    action: "Action",
  };
  const parts = Object.entries(filters ?? {})
    .filter(([, value]) => value !== null && value !== "")
    .map(([key, value]) => `${labels[key] ?? key} ${String(value)}`);

  return parts.length > 0 ? parts.join(" · ") : "No filters";
}

function mapRun(run: Row): ReportRun {
  const slug = SLUGS[String(run.report)] ?? "procurement-pipeline";
  const definition = REPORT_DEFINITIONS.find((item) => item.slug === slug);
  const userId = userIdOf(run.run_by);
  const user = USERS.find((item) => item.id === userId);
  const filters = (run.filters ?? {}) as Record<string, unknown>;
  const rows = Number(run.rows ?? 0);
  const format = String(run.format);
  const output = format === "json" ? "screen" : (format as ReportRun["output"]);

  return {
    id: String(run.id),
    status: rows === 0 ? "no_results" : output === "screen" ? "completed" : "exported",
    officeId: user?.officeId ?? null,
    history: [],
    createdAt: String(run.run_at),
    updatedAt: String(run.run_at),
    number: String(run.id),
    reportSlug: slug,
    reportTitle: definition?.title ?? String(run.report),
    category: definition?.category ?? "operational",
    output,
    runById: userId,
    runByName: user?.name ?? String(run.run_by ?? ""),
    runByRole: user?.title ?? "",
    scopeLabel: "",
    filters: {
      fiscalYear: Number(filters.fiscal_year ?? 0),
      officeId: officeIdOf(filters.office_code),
      dateFrom: String(filters.date_from ?? ""),
      dateTo: String(filters.date_to ?? ""),
    },
    filterSummary: backendFilterSummary(filters),
    rowCount: rows,
    runAt: String(run.run_at),
  } as ReportRun;
}

/** Loads the run history when the user may see it (report.run_history.view). */
export async function refreshReportRuns(canSeeHistory: boolean): Promise<void> {
  if (!PROCUREMENT_FROM_API || !canSeeHistory) {
    return;
  }

  try {
    const runs = (await apiGet<{ runs: Row[] }>("/reports/runs")).runs ?? [];
    setMockState((current) => ({ ...current, collections: { ...current.collections, reportRuns: runs.map(mapRun) as unknown as AnyRecord[] } }));
  } catch {
    // The history stays as it was; the report screens show their own errors.
  }
}

export function useReportRunsBackend(canSeeHistory: boolean): void {
  useEffect(() => {
    void refreshReportRuns(canSeeHistory);
  }, [canSeeHistory]);
}

const query = (filters: Record<string, string>, format?: string) => {
  const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value.trim() !== ""));

  if (format) {
    params.set("format", format);
  }

  const text = params.toString();

  return text ? `?${text}` : "";
};

export async function fetchCatalog(): Promise<CatalogEntry[]> {
  return (await apiGet<{ reports: CatalogEntry[] }>("/reports")).reports ?? [];
}

export async function runBackendReport(code: string, filters: Record<string, string>): Promise<{ ok: true; value: BackendReport } | { ok: false; error: string }> {
  try {
    return { ok: true, value: await apiGet<BackendReport>(`/reports/${code}${query(filters)}`) };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

/** The backend produces the file and records the export as a run of its own. */
export async function exportBackendReport(code: string, filters: Record<string, string>, format: "csv" | "xlsx" | "pdf"): Promise<{ ok: true; value: Blob } | { ok: false; error: string }> {
  try {
    return { ok: true, value: await apiDownload(`/reports/${code}${query(filters, format)}`) };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}
