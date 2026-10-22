import type { MockRecord } from "@/mock/types";

/** Registered report definitions (docs/diagrams/05: named reports, never ad-hoc queries). */
export type ReportSlug =
  | "procurement-pipeline"
  | "ppmp-vs-app-variance"
  | "budget-utilization"
  | "supplier-compliance"
  | "red-flags"
  | "audit-trail";

export type ReportCategory = "operational" | "budget" | "compliance" | "audit";

export type ReportOutput = "screen" | "csv" | "xlsx" | "pdf";

export type ReportRunStatus = "completed" | "exported" | "no_results";

/** The whitelisted filters (FR-RPT-001). Each report interprets only the ones that apply to it. */
export interface ReportFilters {
  fiscalYear: number;
  /** Empty string = every office within the user's scope. */
  officeId: string;
  dateFrom: string;
  dateTo: string;
}

/**
 * One execution or export of a report (FR-RPT-005). Report runs are audit
 * evidence, so they are append-only: never edited, never deleted.
 */
export interface ReportRun extends MockRecord {
  status: ReportRunStatus;
  number: string;
  reportSlug: ReportSlug;
  reportTitle: string;
  category: ReportCategory;
  output: ReportOutput;
  runById: string;
  runByName: string;
  runByRole: string;
  /** Office of the person who ran the report (used for history scoping). */
  officeId: string | null;
  scopeLabel: string;
  filters: ReportFilters;
  filterSummary: string;
  rowCount: number;
  fileName?: string;
  runAt: string;
  purpose?: string;
}
