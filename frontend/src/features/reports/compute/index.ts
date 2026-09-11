import type { ReportSlug } from "@/mock/modules/reports/types";
import { STAGES } from "@/mock/spine";
import { buildCsv, type CsvColumn } from "../csv";
import { computeAuditTrail, summariseAudit, AUDIT_SOURCES, type AuditResult, type AuditRow } from "./audit";
import { computeBudget, type BudgetProjectRow, type BudgetResult } from "./budget";
import type { ReportContext } from "./context";
import { CALENDAR_STATUS, computePipeline, type PipelineResult, type PipelineRow } from "./pipeline";
import { computeRedFlags, type RedFlag, type RedFlagResult } from "./red-flags";
import { COMPLIANCE_STATUS, computeSupplierCompliance, DOCUMENT_VALIDITY, REGISTRATION_STATUS, type SupplierComplianceResult, type SupplierDocumentRow } from "./suppliers";
import { CHANGE_TYPES, computeVariance, type VarianceResult, type VarianceRow } from "./variance";

export type ReportResult =
  | { slug: "procurement-pipeline"; data: PipelineResult }
  | { slug: "ppmp-vs-app-variance"; data: VarianceResult }
  | { slug: "budget-utilization"; data: BudgetResult }
  | { slug: "supplier-compliance"; data: SupplierComplianceResult }
  | { slug: "red-flags"; data: RedFlagResult }
  | { slug: "audit-trail"; data: AuditResult };

export function runReport(slug: ReportSlug, context: ReportContext): ReportResult {
  switch (slug) {
    case "procurement-pipeline":
      return { slug, data: computePipeline(context) };
    case "ppmp-vs-app-variance":
      return { slug, data: computeVariance(context) };
    case "budget-utilization":
      return { slug, data: computeBudget(context) };
    case "supplier-compliance":
      return { slug, data: computeSupplierCompliance(context) };
    case "red-flags":
      return { slug, data: computeRedFlags(context) };
    case "audit-trail":
      return { slug, data: summariseAudit(computeAuditTrail(context), context.filters) };
  }
}

/** Rows in the report's main table — recorded with every run. */
export function rowCountOf(result: ReportResult): number {
  switch (result.slug) {
    case "procurement-pipeline":
    case "ppmp-vs-app-variance":
    case "budget-utilization":
    case "supplier-compliance":
    case "audit-trail":
      return result.data.rows.length;
    case "red-flags":
      return result.data.flags.length;
  }
}

const PIPELINE_COLUMNS: CsvColumn<PipelineRow>[] = [
  { header: "Reference", value: (row) => row.reference },
  { header: "Project", value: (row) => row.title },
  { header: "Office", value: (row) => row.officeLabel },
  { header: "Division", value: (row) => row.divisionLabel },
  { header: "Mode", value: (row) => row.modeLabel },
  { header: "ABC (PHP)", value: (row) => row.abc },
  { header: "Contract amount (PHP)", value: (row) => row.contractAmount },
  { header: "Stage", value: (row) => STAGES[row.stage].label },
  { header: "Lifecycle phase", value: (row) => row.phaseLabel },
  { header: "Stage entered", value: (row) => row.stageEnteredAt },
  { header: "Days in stage", value: (row) => row.daysInStage },
  { header: "Calendar target (days)", value: (row) => row.slaDays },
  { header: "Calendar status", value: (row) => CALENDAR_STATUS[row.calendar].label },
  { header: "Calendar note", value: (row) => row.calendarNote },
  { header: "Next actor", value: (row) => row.nextActor },
];

const VARIANCE_COLUMNS: CsvColumn<VarianceRow>[] = [
  { header: "Final APP item", value: (row) => row.appRef },
  { header: "PPMP / Indicative item", value: (row) => row.ppmpRef },
  { header: "Item", value: (row) => row.title },
  { header: "Office", value: (row) => row.officeLabel },
  { header: "Division", value: (row) => row.divisionLabel },
  { header: "Indicative APP (PHP)", value: (row) => row.indicative },
  { header: "Final PPMP (PHP)", value: (row) => row.finalPpmp },
  { header: "Final APP (PHP)", value: (row) => row.finalApp },
  { header: "Change vs indicative (PHP)", value: (row) => row.change },
  { header: "Change type", value: (row) => CHANGE_TYPES[row.changeType].label },
  { header: "PPMP and APP agree", value: (row) => (row.finalApp === null ? "n/a" : row.reconciled ? "Yes" : "No") },
  { header: "Note", value: (row) => row.note },
];

const BUDGET_COLUMNS: CsvColumn<BudgetProjectRow>[] = [
  { header: "PR / reference", value: (row) => row.reference },
  { header: "Project", value: (row) => row.title },
  { header: "Office", value: (row) => row.officeLabel },
  { header: "Division", value: (row) => row.divisionLabel },
  { header: "Fund", value: (row) => row.fundLabel },
  { header: "ABC (PHP)", value: (row) => row.abc },
  { header: "CAF No.", value: (row) => row.cafNo },
  { header: "CAF date", value: (row) => row.cafDate },
  { header: "Commitment basis", value: (row) => (row.basis === "contract" ? "Signed contract" : row.basis === "caf" ? "CAF certified" : "Programmed — no CAF") },
  { header: "Committed (PHP)", value: (row) => row.committed },
  { header: "Contracted (PHP)", value: (row) => row.contracted },
  { header: "Payments tracked by Accounting (PHP, not a disbursement)", value: (row) => row.payments },
  { header: "Stage", value: (row) => row.stageLabel },
];

const RED_FLAG_COLUMNS: CsvColumn<RedFlag>[] = [
  { header: "Flag", value: (row) => row.id },
  { header: "Rule", value: (row) => row.ruleTitle },
  { header: "Severity", value: (row) => (row.severity === "high" ? "High" : "Medium") },
  { header: "Status", value: (row) => (row.status === "open" ? "Open" : "Resolved") },
  { header: "Record", value: (row) => row.title },
  { header: "Reference", value: (row) => row.reference },
  { header: "Office", value: (row) => row.officeLabel },
  { header: "Detail", value: (row) => row.detail },
  { header: "Condition started", value: (row) => row.triggeredAt },
  { header: "Resolved", value: (row) => row.resolvedAt },
  { header: "Days open", value: (row) => row.daysOpen },
  { header: "Responsible", value: (row) => row.responsible },
];

const AUDIT_COLUMNS: CsvColumn<AuditRow>[] = [
  { header: "Timestamp", value: (row) => row.at },
  { header: "Source", value: (row) => AUDIT_SOURCES[row.source] },
  { header: "Module", value: (row) => row.module },
  { header: "Actor", value: (row) => row.actorName },
  { header: "Role", value: (row) => row.actorRole },
  { header: "Action code", value: (row) => row.action },
  { header: "Action", value: (row) => row.actionLabel },
  { header: "Record", value: (row) => row.entityLabel },
  { header: "Office", value: (row) => row.officeLabel },
  { header: "Summary", value: (row) => row.summary },
  { header: "Reason", value: (row) => row.reason },
  { header: "Source address", value: (row) => row.ipAddress },
];

/** The CSV export of a result, and how many data rows it holds. */
export function csvOf(result: ReportResult): { csv: string; rows: number } {
  switch (result.slug) {
    case "procurement-pipeline":
      return { csv: buildCsv(PIPELINE_COLUMNS, result.data.rows), rows: result.data.rows.length };
    case "ppmp-vs-app-variance":
      return { csv: buildCsv(VARIANCE_COLUMNS, result.data.rows), rows: result.data.rows.length };
    case "budget-utilization":
      return { csv: buildCsv(BUDGET_COLUMNS, result.data.rows), rows: result.data.rows.length };
    case "supplier-compliance": {
      const suppliers = new Map(result.data.rows.map((row) => [row.id, row]));
      const columns: CsvColumn<SupplierDocumentRow>[] = [
        { header: "Supplier", value: (row) => row.supplierName },
        { header: "PhilGEPS reference", value: (row) => suppliers.get(row.supplierId)?.philgepsRef },
        { header: "Registration status", value: (row) => REGISTRATION_STATUS[suppliers.get(row.supplierId)?.registration ?? "approved"].label },
        { header: "Compliance status", value: (row) => COMPLIANCE_STATUS[suppliers.get(row.supplierId)?.compliance ?? "compliant"].label },
        { header: "Document", value: (row) => row.name },
        { header: "Expires", value: (row) => row.expiresAt ?? "No expiry" },
        { header: "Days to expiry", value: (row) => row.daysLeft },
        { header: "Validity", value: (row) => DOCUMENT_VALIDITY[row.validity].label },
      ];

      return { csv: buildCsv(columns, result.data.documents), rows: result.data.documents.length };
    }
    case "red-flags":
      return { csv: buildCsv(RED_FLAG_COLUMNS, result.data.flags), rows: result.data.flags.length };
    case "audit-trail":
      return { csv: buildCsv(AUDIT_COLUMNS, result.data.rows), rows: result.data.rows.length };
  }
}
