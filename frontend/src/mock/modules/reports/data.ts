import { formatDate } from "@/lib/format";
import { roleName } from "@/mock/access/roles";
import { officeById, userById } from "@/mock/people";
import { historyEntry } from "@/mock/seed-helpers";
import type { AuditEvent, NotificationItem } from "@/mock/types";
import { REPORT_BY_SLUG } from "./definitions";
import type { ReportFilters, ReportOutput, ReportRun, ReportSlug } from "./types";
import { OUTPUT_LABELS } from "./workflows";

/**
 * Seeded report-run history (Aug–Sep 2026): who ran which report, when, with
 * which filters, and what left the system. Row counts reflect the data at the
 * time of each run.
 */

interface RunSeed {
  n: number;
  slug: ReportSlug;
  userId: string;
  output: ReportOutput;
  at: string;
  rows: number;
  filters?: Partial<ReportFilters>;
  purpose?: string;
}

const IP_BY_USER: Record<string, string> = {
  "u-tan": "10.20.9.41",
  "u-lim": "10.20.1.12",
  "u-mercado": "10.20.2.25",
  "u-ramos": "10.20.3.18",
  "u-deguzman": "10.20.4.22",
  "u-bautista": "10.20.4.30",
  "u-castillo": "10.20.5.14",
  "u-banez": "10.20.6.11",
  "u-cruz": "10.20.1.40",
  "u-aquino": "10.20.3.27",
  "u-salvador": "10.20.4.17",
  "u-villanueva": "10.20.5.63",
  "u-mendoza": "10.20.7.19",
};

function scopeOf(userId: string): string {
  const user = userById(userId);
  const office = officeById(user?.officeId);

  switch (user?.scope) {
    case "own_and_descendants":
      return `${office?.shortName ?? "Own office"} and units below`;
    case "own_office":
      return office?.shortName ?? "Own office";
    case "assigned":
      return "Assigned records";
    default:
      return "Agency-wide";
  }
}

function summaryOf(slug: ReportSlug, filters: ReportFilters): string {
  const parts = [`FY ${filters.fiscalYear}`, filters.officeId ? (officeById(filters.officeId)?.shortName ?? "—") : "All offices in scope"];

  if (REPORT_BY_SLUG.get(slug)?.filters.dateRange) {
    parts.push(`${formatDate(filters.dateFrom)} – ${formatDate(filters.dateTo)}`);
  }

  return parts.join(" · ");
}

const SEEDS: RunSeed[] = [
  { n: 87, slug: "audit-trail", userId: "u-tan", output: "csv", at: "2026-08-03T08:52:00+08:00", rows: 64, filters: { dateFrom: "2026-07-01", dateTo: "2026-07-31" }, purpose: "Monthly audit extract — July 2026" },
  { n: 88, slug: "audit-trail", userId: "u-tan", output: "pdf", at: "2026-08-03T09:10:00+08:00", rows: 64, filters: { dateFrom: "2026-07-01", dateTo: "2026-07-31" }, purpose: "Monthly audit extract — July 2026" },
  { n: 89, slug: "ppmp-vs-app-variance", userId: "u-mercado", output: "screen", at: "2026-08-04T14:20:00+08:00", rows: 19 },
  { n: 90, slug: "ppmp-vs-app-variance", userId: "u-mercado", output: "csv", at: "2026-08-04T14:26:00+08:00", rows: 19, purpose: "Working file for the APP reconciliation" },
  { n: 91, slug: "budget-utilization", userId: "u-ramos", output: "screen", at: "2026-08-05T10:05:00+08:00", rows: 15 },
  { n: 92, slug: "budget-utilization", userId: "u-ramos", output: "pdf", at: "2026-08-05T10:12:00+08:00", rows: 15, purpose: "July utilisation for the Finance Service" },
  { n: 93, slug: "procurement-pipeline", userId: "u-deguzman", output: "screen", at: "2026-08-07T16:40:00+08:00", rows: 15 },
  { n: 94, slug: "procurement-pipeline", userId: "u-lim", output: "pdf", at: "2026-08-10T09:15:00+08:00", rows: 15, purpose: "Management Committee briefing" },
  { n: 95, slug: "budget-utilization", userId: "u-castillo", output: "screen", at: "2026-08-12T11:30:00+08:00", rows: 8, filters: { officeId: "off-medsvc" } },
  { n: 96, slug: "supplier-compliance", userId: "u-cruz", output: "screen", at: "2026-08-14T15:02:00+08:00", rows: 10 },
  { n: 97, slug: "supplier-compliance", userId: "u-deguzman", output: "csv", at: "2026-08-17T08:40:00+08:00", rows: 45, purpose: "Follow-up list for document renewals" },
  { n: 98, slug: "red-flags", userId: "u-bautista", output: "screen", at: "2026-08-18T10:45:00+08:00", rows: 6 },
  { n: 99, slug: "budget-utilization", userId: "u-aquino", output: "csv", at: "2026-08-19T13:10:00+08:00", rows: 15 },
  { n: 100, slug: "budget-utilization", userId: "u-banez", output: "screen", at: "2026-08-20T09:25:00+08:00", rows: 4, filters: { officeId: "off-nursing" } },
  { n: 101, slug: "procurement-pipeline", userId: "u-salvador", output: "csv", at: "2026-08-21T10:00:00+08:00", rows: 15 },
  { n: 102, slug: "procurement-pipeline", userId: "u-villanueva", output: "screen", at: "2026-08-24T14:35:00+08:00", rows: 2 },
  { n: 103, slug: "budget-utilization", userId: "u-mercado", output: "screen", at: "2026-08-25T11:05:00+08:00", rows: 0, filters: { fiscalYear: 2027, dateFrom: "2027-01-01", dateTo: "2027-12-31" } },
  { n: 104, slug: "red-flags", userId: "u-tan", output: "screen", at: "2026-08-26T16:15:00+08:00", rows: 8 },
  { n: 105, slug: "supplier-compliance", userId: "u-tan", output: "pdf", at: "2026-08-27T09:00:00+08:00", rows: 10, purpose: "Supporting schedule for the COA audit observation memorandum" },
  { n: 106, slug: "budget-utilization", userId: "u-lim", output: "screen", at: "2026-08-28T15:20:00+08:00", rows: 15 },
  { n: 107, slug: "procurement-pipeline", userId: "u-deguzman", output: "pdf", at: "2026-08-31T17:05:00+08:00", rows: 15, purpose: "Agenda attachment for the BAC meeting of 1 Sep 2026" },
  { n: 108, slug: "audit-trail", userId: "u-tan", output: "csv", at: "2026-09-01T08:30:00+08:00", rows: 87, filters: { dateFrom: "2026-08-01", dateTo: "2026-08-31" }, purpose: "Monthly audit extract — August 2026" },
  { n: 109, slug: "audit-trail", userId: "u-tan", output: "pdf", at: "2026-09-01T08:41:00+08:00", rows: 87, filters: { dateFrom: "2026-08-01", dateTo: "2026-08-31" }, purpose: "Monthly audit extract — August 2026" },
  { n: 110, slug: "red-flags", userId: "u-cruz", output: "screen", at: "2026-09-02T10:10:00+08:00", rows: 0, filters: { officeId: "off-legal" } },
  { n: 111, slug: "procurement-pipeline", userId: "u-castillo", output: "screen", at: "2026-09-03T13:45:00+08:00", rows: 8, filters: { officeId: "off-medsvc" } },
  { n: 112, slug: "ppmp-vs-app-variance", userId: "u-castillo", output: "screen", at: "2026-09-03T14:02:00+08:00", rows: 10, filters: { officeId: "off-medsvc" } },
  { n: 113, slug: "ppmp-vs-app-variance", userId: "u-mercado", output: "pdf", at: "2026-09-04T09:20:00+08:00", rows: 19, purpose: "Annex to the Supplemental APP discussion" },
  { n: 114, slug: "budget-utilization", userId: "u-ramos", output: "csv", at: "2026-09-07T10:30:00+08:00", rows: 15, purpose: "Management Committee — August utilisation" },
  { n: 115, slug: "red-flags", userId: "u-lim", output: "screen", at: "2026-09-08T11:15:00+08:00", rows: 10 },
  { n: 116, slug: "red-flags", userId: "u-lim", output: "pdf", at: "2026-09-08T11:22:00+08:00", rows: 10, purpose: "Weekly exceptions review" },
  { n: 117, slug: "procurement-pipeline", userId: "u-bautista", output: "screen", at: "2026-09-09T15:40:00+08:00", rows: 15 },
  { n: 118, slug: "red-flags", userId: "u-deguzman", output: "csv", at: "2026-09-09T16:05:00+08:00", rows: 10, purpose: "Assignment list for Secretariat follow-up" },
  { n: 119, slug: "procurement-pipeline", userId: "u-tan", output: "screen", at: "2026-09-10T08:55:00+08:00", rows: 15 },
  { n: 120, slug: "procurement-pipeline", userId: "u-mendoza", output: "screen", at: "2026-09-10T09:30:00+08:00", rows: 15 },
  { n: 121, slug: "budget-utilization", userId: "u-aquino", output: "screen", at: "2026-09-10T14:12:00+08:00", rows: 4, filters: { dateFrom: "2026-09-01", dateTo: "2026-09-10" } },
  { n: 122, slug: "procurement-pipeline", userId: "u-lim", output: "screen", at: "2026-09-11T07:58:00+08:00", rows: 15 },
  { n: 123, slug: "budget-utilization", userId: "u-mercado", output: "screen", at: "2026-09-11T08:20:00+08:00", rows: 15 },
  { n: 124, slug: "ppmp-vs-app-variance", userId: "u-ramos", output: "screen", at: "2026-09-11T08:44:00+08:00", rows: 19 },
  { n: 125, slug: "red-flags", userId: "u-tan", output: "csv", at: "2026-09-11T09:05:00+08:00", rows: 10, purpose: "Exceptions schedule for the audit working papers" },
];

function buildRun(seed: RunSeed): ReportRun {
  const definition = REPORT_BY_SLUG.get(seed.slug);
  const user = userById(seed.userId);
  const fiscalYear = seed.filters?.fiscalYear ?? 2026;
  const filters: ReportFilters = {
    fiscalYear,
    officeId: seed.filters?.officeId ?? "",
    dateFrom: seed.filters?.dateFrom ?? `${fiscalYear}-01-01`,
    dateTo: seed.filters?.dateTo ?? `${fiscalYear}-12-31`,
  };
  const number = `RUN-2026-${String(seed.n).padStart(4, "0")}`;
  const id = `run-2026-${String(seed.n).padStart(4, "0")}`;
  const status = seed.output !== "screen" ? "exported" : seed.rows === 0 ? "no_results" : "completed";
  const fileName = seed.output === "screen" ? undefined : `BRHMC-${seed.slug}-FY${fiscalYear}-${number}.${seed.output}`;
  const filterSummary = summaryOf(seed.slug, filters);

  return {
    id,
    number,
    status,
    reportSlug: seed.slug,
    reportTitle: definition?.title ?? seed.slug,
    category: definition?.category ?? "operational",
    output: seed.output,
    runById: seed.userId,
    runByName: user?.name ?? seed.userId,
    runByRole: user ? roleName(user.roleCodes[0]) : "",
    officeId: user?.officeId ?? null,
    scopeLabel: scopeOf(seed.userId),
    filters,
    filterSummary,
    rowCount: seed.rows,
    fileName,
    runAt: seed.at,
    purpose: seed.purpose,
    history: [
      historyEntry(`his-${id}`, seed.at, seed.userId, seed.output === "screen" ? "Ran the report on screen" : `Exported the report — ${OUTPUT_LABELS[seed.output]}`, {
        code: seed.output === "screen" ? "run" : "export",
        note: `${seed.rows} row${seed.rows === 1 ? "" : "s"} · ${filterSummary}`,
      }),
    ],
    createdAt: seed.at,
    updatedAt: seed.at,
  };
}

export const REPORT_RUNS: ReportRun[] = SEEDS.map(buildRun).sort((a, b) => b.runAt.localeCompare(a.runAt));

export const REPORT_AUDIT: AuditEvent[] = REPORT_RUNS.map((run) => ({
  id: `aud-${run.id}`,
  at: run.runAt,
  actorId: run.runById,
  actorName: run.runByName,
  action: "reportRuns.created",
  entityType: "reportRuns",
  entityId: run.id,
  entityLabel: run.number,
  officeId: run.officeId,
  summary: `${run.output === "screen" ? "Ran" : "Exported"} ${run.reportTitle}${run.output === "screen" ? "" : ` as ${OUTPUT_LABELS[run.output]}`} — ${run.rowCount} row${run.rowCount === 1 ? "" : "s"} (${run.number})`,
  ipAddress: IP_BY_USER[run.runById] ?? "10.20.4.17",
}));

export const REPORT_NOTIFICATIONS: NotificationItem[] = [
  {
    id: "ntf-rpt-001",
    at: "2026-09-11T07:15:00+08:00",
    title: "Red-flag digest: 6 open exceptions",
    body: "Under the exception rules: a failed procurement (ICU beds), an overdue oxygen delivery and four supplier documents expired or expiring. Please review and assign follow-up.",
    href: "/reports/red-flags",
    tone: "warning",
    module: "reports",
    recipientRoleCodes: ["hope", "auditor", "bac_chair"],
    readBy: [],
  },
  {
    id: "ntf-rpt-002",
    at: "2026-09-10T16:30:00+08:00",
    title: "Procurement pipeline: 2 projects behind calendar",
    body: "The hematology analyzer evaluation and the hospital linen post-qualification have passed their calendar targets.",
    href: "/reports/procurement-pipeline",
    tone: "warning",
    module: "reports",
    recipientRoleCodes: ["bac_secretariat", "bac_chair", "procurement_officer"],
    readBy: [],
  },
  {
    id: "ntf-rpt-003",
    at: "2026-09-09T09:00:00+08:00",
    title: "Supplier documents expiring within 30 days",
    body: "Mayon Medical (tax clearance, 23 Sep), BicolDx (PhilGEPS certificate, 5 Oct) and Pacific Healthcare (tax clearance, 8 Oct). Remind the suppliers to upload renewals.",
    href: "/reports/supplier-compliance",
    tone: "warning",
    module: "reports",
    recipientRoleCodes: ["bac_secretariat", "legal_officer"],
    readBy: [],
  },
  {
    id: "ntf-rpt-004",
    at: "2026-09-07T11:00:00+08:00",
    title: "FY 2026 budget utilisation report exported",
    body: "The Budget Section exported the utilisation report for the Management Committee (RUN-2026-0114). Division heads can run it for their own division at any time.",
    href: "/reports/budget-utilization",
    tone: "neutral",
    module: "reports",
    recipientRoleCodes: ["division_head", "planning_officer", "accountant"],
    readBy: [],
  },
  {
    id: "ntf-rpt-005",
    at: "2026-09-01T08:45:00+08:00",
    title: "Audit trail export recorded",
    body: "Gloria Tan (COA) exported the audit trail for 1–31 Aug 2026 as CSV and PDF (RUN-2026-0108, RUN-2026-0109).",
    href: "/reports/history?run=run-2026-0108",
    tone: "neutral",
    module: "reports",
    recipientRoleCodes: ["system_admin"],
    readBy: [],
  },
];
