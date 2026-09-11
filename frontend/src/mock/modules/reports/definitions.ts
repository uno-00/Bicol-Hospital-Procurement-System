import type { ReportCategory, ReportSlug } from "./types";

/**
 * The report registry (docs/diagrams/05): each report is a named, registered
 * definition with its own permission and the filters it understands.
 */
export interface ReportDefinition {
  slug: ReportSlug;
  title: string;
  summary: string;
  description: string;
  category: ReportCategory;
  /** Holding any one of these lets the user run the report. */
  runPermissions: string[];
  requirement: string;
  audience: string;
  sources: string[];
  /** What each filter applies to in this report; null = not applicable (FR-RPT-001). */
  filters: { fiscalYear: string; office: string; dateRange: string | null };
  /** Extra permission needed to export, on top of report.export.* (audit exports). */
  exportPermissionsExtra?: string[];
  /** Exports ask the user to re-confirm their identity (docs/10 §3). */
  stepUpExport?: boolean;
}

export const REPORT_CATEGORIES: Array<{ id: ReportCategory; label: string; description: string }> = [
  { id: "operational", label: "Operational", description: "Day-to-day status of plans and procurements." },
  { id: "budget", label: "Budget", description: "Funds, allocations and utilisation." },
  { id: "compliance", label: "Compliance", description: "Supplier validity and exception monitoring." },
  { id: "audit", label: "Audit", description: "Evidence for the Commission on Audit." },
];

export const REPORT_DEFINITIONS: ReportDefinition[] = [
  {
    slug: "procurement-pipeline",
    title: "Procurement pipeline",
    summary: "Where every procurement stands against its calendar.",
    description:
      "Current stage of every procurement in your scope, time spent in that stage against the calendar, and the value moving through each lifecycle phase.",
    category: "operational",
    runPermissions: ["report.operational.run"],
    requirement: "FR-RPT-006",
    audience: "BAC Secretariat, Procurement Unit, HoPE, division heads",
    sources: ["Purchase requests", "Procurement activities", "Calendar of Activities"],
    filters: { fiscalYear: "Fiscal year of the APP item", office: "Requesting office and the units below it", dateRange: "Date the project entered its current stage" },
  },
  {
    slug: "ppmp-vs-app-variance",
    title: "PPMP vs APP variance",
    summary: "What changed between the indicative and final plans.",
    description:
      "Compares the Indicative APP with the Final PPMP and Final APP item by item — added, dropped, increased and decreased amounts — and checks that the Final PPMP and Final APP agree.",
    category: "operational",
    runPermissions: ["report.operational.run", "report.budget.run"],
    requirement: "FR-RPT-007",
    audience: "Planning Unit, Budget Section, HoPE",
    sources: ["Indicative APP", "Final PPMP", "Final APP"],
    filters: { fiscalYear: "Plan year compared", office: "Office that owns the plan item", dateRange: null },
  },
  {
    slug: "budget-utilization",
    title: "Budget utilisation",
    summary: "Allocations, commitments and payments tracked.",
    description:
      "Appropriations and division allocations against CAF-certified amounts, signed contracts and payment status recorded by Accounting. It shows what the system has evidence for and never claims a bank disbursement.",
    category: "budget",
    runPermissions: ["report.budget.run"],
    requirement: "FR-RPT-008",
    audience: "Budget Section, Accounting, Planning Unit, division heads, HoPE",
    sources: ["Funds and GAA", "Division allocations", "CAFs", "Contracts", "Payment tracking"],
    filters: { fiscalYear: "Appropriation year", office: "Division — department projects roll up to their service", dateRange: "CAF issue date (projects without a CAF are always listed)" },
  },
  {
    slug: "supplier-compliance",
    title: "Supplier compliance",
    summary: "Registration status and document validity.",
    description:
      "Eligibility documents of every supplier — valid, expiring and expired — with registration status and participation, so the Secretariat can follow up before a document lapses.",
    category: "compliance",
    runPermissions: ["report.compliance.run"],
    requirement: "FR-RPT-009",
    audience: "BAC Secretariat, Legal Unit, HoPE, COA",
    sources: ["Supplier register", "Supplier documents", "Bid participation"],
    filters: { fiscalYear: "Participation year", office: "Suppliers who bid on this office's procurements", dateRange: "Bid opening date of the participations counted" },
  },
  {
    slug: "red-flags",
    title: "Red flags",
    summary: "Exceptions that need a human decision.",
    description:
      "Procurements, suppliers and contracts that meet a configured exception rule, for review by the responsible person. The system flags conditions; people decide whether anything is wrong.",
    category: "compliance",
    runPermissions: ["report.compliance.run"],
    requirement: "FR-RPT-011",
    audience: "HoPE, COA, BAC Chairperson, BAC Secretariat, Legal Unit",
    sources: ["Procurement activities", "Bid submissions", "Supplier documents", "Contract implementation"],
    filters: { fiscalYear: "Fiscal year of the procurement", office: "Office of the flagged record", dateRange: "Period during which the exception was open" },
  },
  {
    slug: "audit-trail",
    title: "Audit trail (COA)",
    summary: "Evidence of who did what, and when.",
    description:
      "The audit trail and decision history for a period — actors, actions, records, reasons and source addresses — in a COA-oriented export. Every export of this report is itself recorded.",
    category: "audit",
    runPermissions: ["report.audit.run"],
    requirement: "FR-RPT-010",
    audience: "COA Audit Team",
    sources: ["Audit trail", "Workflow history", "Procurement milestones"],
    filters: { fiscalYear: "Fiscal year of the records", office: "Office of the record acted on", dateRange: "Event timestamp" },
    exportPermissionsExtra: ["audit.trail.export"],
    stepUpExport: true,
  },
];

export const REPORT_BY_SLUG = new Map(REPORT_DEFINITIONS.map((definition) => [definition.slug, definition]));

export function reportDefinition(slug: string | null | undefined): ReportDefinition | undefined {
  return slug ? REPORT_BY_SLUG.get(slug as ReportSlug) : undefined;
}

export function categoryLabel(category: ReportCategory): string {
  return REPORT_CATEGORIES.find((item) => item.id === category)?.label ?? category;
}
