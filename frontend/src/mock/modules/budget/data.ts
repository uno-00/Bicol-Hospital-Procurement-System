import { routes } from "@/config/routes";
import { sumAmounts } from "@/lib/decimal";
import { formatMoney } from "@/lib/format";
import type { AuditEvent, NotificationItem } from "@/mock/types";
import { ICU_RELEASE_ENTRY, SUPERSEDE_REASON_0028 } from "./data-cafs";
import { FINAL_APPS, FINAL_PPMPS } from "./data-plans";
import { allocationHref } from "./links";

/** Budget notifications and audit events seeded into the shared store. */

function ppmpTotal(id: string): string {
  return sumAmounts((FINAL_PPMPS.find((ppmp) => ppmp.id === id)?.items ?? []).map((entry) => entry.amount));
}

function appTotal(id: string): string {
  return sumAmounts((FINAL_APPS.find((app) => app.id === id)?.items ?? []).map((entry) => entry.abc));
}

export const BUDGET_NOTIFICATIONS: NotificationItem[] = [
  {
    id: "ntf-bud-01",
    at: "2026-09-09T15:25:00+08:00",
    title: "CAF awaiting issue — PR-2026-0050",
    body: "Hospital Information System Server and Storage Upgrade (₱3,600,000.00): the CAF is prepared and ready for your review and issue.",
    href: routes.caf("caf-2026-p0050"),
    tone: "warning",
    module: "budget",
    recipientRoleCodes: ["budget_officer"],
    readBy: [],
  },
  {
    id: "ntf-bud-02",
    at: "2026-09-09T11:05:00+08:00",
    title: "Final PPMP revision awaiting approval",
    body: `Nursing Service submitted FPPMP-2026-NS-02 (${formatMoney(ppmpTotal("fppmp-2026-ns-v2"))}) for budget approval.`,
    href: routes.finalPpmpDetail("fppmp-2026-ns-v2"),
    tone: "brand",
    module: "budget",
    recipientRoleCodes: ["budget_officer"],
    readBy: [],
  },
  {
    id: "ntf-bud-03",
    at: "2026-09-09T10:40:00+08:00",
    title: "Allocation awaiting confirmation",
    body: "ALLOC-2026-NS-02: ₱850,000.00 augmentation for Nursing Service from Retained Hospital Income 2026.",
    href: allocationHref("alloc-2026-ns-aug1"),
    tone: "brand",
    module: "budget",
    recipientRoleCodes: ["budget_officer"],
    readBy: [],
  },
  {
    id: "ntf-bud-04",
    at: "2026-09-08T16:00:00+08:00",
    title: "Final APP FY 2026 v3 awaiting your approval",
    body: `The BAC Secretariat consolidated OMCC Final PPMP Revision 2 into FAPP-2026-V3 (${formatMoney(appTotal("fapp-2026-v3"))} total ABC).`,
    href: routes.finalAppDetail("fapp-2026-v3"),
    tone: "brand",
    module: "budget",
    recipientRoleCodes: ["hope"],
    readBy: [],
  },
  {
    id: "ntf-bud-05",
    at: "2026-09-07T10:00:00+08:00",
    title: "CAF-2026-0041 issued",
    body: "Hemodialysis Machines with Water Treatment System: ₱7,500,000.00 certified. The procurement mode decision may proceed.",
    href: routes.activity("act-2026-018"),
    tone: "success",
    module: "budget",
    recipientRoleCodes: ["bac_secretariat", "procurement_officer", "bac_chair"],
    readBy: [],
  },
  {
    id: "ntf-bud-06",
    at: "2026-09-04T14:20:00+08:00",
    title: "Final PPMP returned for correction",
    body: "Medical Service Revision 2 exceeds the Capital Outlay allocation by ₱1,340,000.00. The reason is recorded on the Final PPMP.",
    href: routes.finalPpmpDetail("fppmp-2026-ms-v2"),
    tone: "warning",
    module: "budget",
    recipientUserIds: ["u-castillo"],
    readBy: [],
  },
  {
    id: "ntf-bud-07",
    at: "2026-09-04T16:15:00+08:00",
    title: "Commitment release requested — CAF-2026-0037",
    body: "BRHMC-SVP-2026-032 (Barcode Patient Wristband Printers and Wristbands) was cancelled. Release the ₱860,000.00 commitment to the Nursing Service balance.",
    href: routes.caf("caf-2026-0037"),
    tone: "warning",
    module: "budget",
    recipientRoleCodes: ["budget_officer"],
    readBy: [],
  },
  {
    id: "ntf-bud-08",
    at: "2026-09-03T11:30:00+08:00",
    title: "Allocation opened for revision",
    body: "ALLOC-2026-OMCC-02 (Medical Records digitisation pilot) was opened for revision by the Budget Officer.",
    href: allocationHref("alloc-2026-omcc-aug1"),
    tone: "warning",
    module: "budget",
    recipientRoleCodes: ["planning_officer"],
    readBy: [],
  },
  {
    id: "ntf-bud-09",
    at: "2026-08-20T11:15:00+08:00",
    title: "Commitment released — ICU beds",
    body: "₱5,400,000.00 returned to the Nursing Service Capital Outlay balance after the failed bidding of BRHMC-CB-2026-010.",
    href: routes.ledger,
    tone: "info",
    module: "budget",
    recipientRoleCodes: ["planning_officer"],
    recipientUserIds: ["u-banez"],
    readBy: [],
  },
];

function audit(id: string, at: string, actorId: string, actorName: string, action: string, entityType: string, entityId: string, entityLabel: string, officeId: string | null, summary: string, reason?: string): AuditEvent {
  return { id, at, actorId, actorName, action, entityType, entityId, entityLabel, officeId, summary, reason, ipAddress: "10.20.4.31" };
}

export const BUDGET_AUDIT: AuditEvent[] = [
  audit("aud-bud-01", "2025-12-29T10:15:00+08:00", "u-mercado", "Liza Mercado", "budget.fund.record", "funds", "fund-2026-mooe", "FUND-2026-01", null, "Record fund: GAA 2026 — Maintenance and Other Operating Expenses (₱96,500,000.00)"),
  audit("aud-bud-02", "2025-12-30T10:40:00+08:00", "u-ramos", "Joselito Ramos", "budget.allocation.confirm", "allocations", "alloc-2026-ms", "ALLOC-2026-MS-01", "off-medsvc", "Confirm allocation: Medical Service ₱88,400,000.00"),
  audit("aud-bud-03", "2026-06-18T10:30:00+08:00", "u-deguzman", "Carmela De Guzman", "budget.final_app.lock", "finalApps", "fapp-2026-v2", "FAPP-2026-V2", null, "Lock version: Final Consolidated APP FY 2026 version 2"),
  audit(
    "aud-bud-04",
    ICU_RELEASE_ENTRY.postedAt,
    "u-ramos",
    "Joselito Ramos",
    "ledgerEntries.created",
    "ledgerEntries",
    ICU_RELEASE_ENTRY.id,
    ICU_RELEASE_ENTRY.entryNo,
    "off-nursing",
    "Released ₱5,400,000.00 commitment on CAF-2026-0022 (ICU beds, failed procurement)",
  ),
  audit(
    "aud-bud-05",
    "2026-09-03T11:25:00+08:00",
    "u-ramos",
    "Joselito Ramos",
    "budget.allocation.revise",
    "allocations",
    "alloc-2026-omcc-aug1",
    "ALLOC-2026-OMCC-02",
    "off-omcc",
    "Open revision: ALLOC-2026-OMCC-02",
    "Pilot scope reduced after the Records Unit's assessment. Reduce the augmentation to ₱250,000.00 and return ₱150,000.00 to the unallocated reserve.",
  ),
  audit(
    "aud-bud-06",
    "2026-09-04T14:15:00+08:00",
    "u-ramos",
    "Joselito Ramos",
    "budget.final_ppmp.return",
    "finalPpmps",
    "fppmp-2026-ms-v2",
    "FPPMP-2026-MS-02",
    "off-medsvc",
    "Return for correction: FPPMP-2026-MS-02",
    "Capital Outlay items exceed the Medical Service Capital Outlay allocation by ₱1,340,000.00.",
  ),
  audit("aud-bud-07", "2026-05-29T15:20:00+08:00", "u-ramos", "Joselito Ramos", "budget.caf.supersede", "cafs", "caf-2026-0028", "CAF-2026-0028", "off-surg", "Supersede CAF: CAF-2026-0028", SUPERSEDE_REASON_0028),
  audit("aud-bud-08", "2026-09-07T09:55:00+08:00", "u-ramos", "Joselito Ramos", "budget.caf.issue", "cafs", "caf-2026-0041", "CAF-2026-0041", "off-im", "Issue CAF: CAF-2026-0041 — ₱7,500,000.00 locked"),
  audit("aud-bud-09", "2026-09-09T15:20:00+08:00", "staff-perena", "Anna Liza Pereña", "budget.caf.prepare", "cafs", "caf-2026-p0050", "PR-2026-0050", "off-it", "Prepared CAF from PR-2026-0050 (₱3,600,000.00)"),
  audit("aud-bud-10", "2026-09-10T14:50:00+08:00", "u-ramos", "Joselito Ramos", "budget.caf.issue", "cafs", "caf-2026-0042", "CAF-2026-0042", "off-im", "Issue CAF: CAF-2026-0042 — ₱690,000.00 locked"),
];
