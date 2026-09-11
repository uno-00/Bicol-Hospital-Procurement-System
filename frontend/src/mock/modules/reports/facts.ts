import type { ActivityStage } from "@/mock/spine";
import type { DocumentStatus } from "@/mock/types";

/**
 * Sample facts the Reports module reads alongside SPINE. Every figure here is
 * fictional and follows the FY 2026 storyline shared by all modules. Where the
 * owning module's live collection is available, the report prefers it; these
 * facts are the fallback so reports are complete on their own.
 */

// ---------------------------------------------------------------------------
// FY 2026 funds and division allocations (common figures every module uses)
// ---------------------------------------------------------------------------

export type FundCode = "mooe" | "co" | "rhi";

export interface FundFact {
  code: FundCode;
  name: string;
  amount: string;
}

export const FY2026_FUNDS: FundFact[] = [
  { code: "mooe", name: "GAA 2026 — Maintenance and Other Operating Expenses", amount: "96500000.00" },
  { code: "co", name: "GAA 2026 — Capital Outlay", amount: "84000000.00" },
  { code: "rhi", name: "Retained Hospital Income 2026", amount: "22300000.00" },
];

export const FY2026_ALLOCATIONS: Array<{ officeId: string; amount: string }> = [
  { officeId: "off-medsvc", amount: "88400000.00" },
  { officeId: "off-nursing", amount: "41600000.00" },
  { officeId: "off-hopss", amount: "38200000.00" },
  { officeId: "off-finance", amount: "9800000.00" },
  { officeId: "off-omcc", amount: "6300000.00" },
];

export const FY2026_UNALLOCATED_RESERVE = "18500000.00";

/** Fund charged by each FY 2026 project (by SPINE key). */
export const PROJECT_FUND: Record<string, FundCode> = {
  hema: "co",
  dr: "co",
  oxygen: "mooe",
  surgical: "mooe",
  ppe: "rhi",
  linen: "rhi",
  dialysis: "co",
  aircon: "co",
  ambulance: "co",
  icubeds: "co",
  reagents: "mooe",
  hisserver: "co",
  coldchain: "co",
  ultrasound: "co",
  ctmaint: "mooe",
};

/** Payment status recorded by Accounting (tracking only — never a bank disbursement claim). */
export const PAYMENTS_TRACKED: Record<string, { amount: string; note: string }> = {
  reagents: { amount: "3118750.00", note: "All six monthly billings recorded as paid; contract closed out 31 Jul 2026." },
  oxygen: { amount: "2994000.00", note: "Six of seven accepted monthly deliveries recorded as paid; the seventh is in process." },
};

// ---------------------------------------------------------------------------
// Procurement calendar (stage timing)
// ---------------------------------------------------------------------------

/** When a project entered its current stage, where SPINE has no key date for it. */
export const STAGE_ENTERED: Record<string, string> = {
  ultrasound: "2026-09-07",
  linen: "2026-08-28",
  ppe: "2026-09-04",
  icubeds: "2026-08-18",
};

/**
 * Days a project may stay in a stage before it is "behind calendar".
 * Sample values — pending BRHMC confirmation (decision register item 12).
 */
export const STAGE_SLA_DAYS: Partial<Record<ActivityStage, number>> = {
  submitted: 7,
  returned: 7,
  caf_pending: 5,
  method_pending: 7,
  method_approved: 7,
  preparation: 15,
  opened: 2,
  evaluating: 7,
  post_qualifying: 12,
  recommended: 7,
  hope_approved: 3,
  noa_issued: 10,
  contracted: 7,
};

// ---------------------------------------------------------------------------
// Indicative vs Final plan (PPMP vs APP variance)
// ---------------------------------------------------------------------------

/** Indicative APP 2026 amount per SPINE project; null = not in the Indicative APP (added at Final PPMP). */
export const INDICATIVE_2026: Record<string, { amount: string | null; note: string }> = {
  hema: { amount: "5200000.00", note: "ABC revised after market scoping (three quotations)." },
  dr: { amount: "12000000.00", note: "Scope confirmed at two units; multi-year contract authority obtained." },
  oxygen: { amount: "6500000.00", note: "Updated consumption forecast from the Nursing Service." },
  surgical: { amount: "2400000.00", note: "Two instrument sets deferred to FY 2027." },
  ppe: { amount: null, note: "Added at Final PPMP — Q4 infection-control requirement." },
  linen: { amount: "1150000.00", note: "No change." },
  dialysis: { amount: "7500000.00", note: "No change." },
  aircon: { amount: null, note: "Added at Final PPMP — OPD wing cooling; funded from Capital Outlay." },
  ambulance: { amount: "4200000.00", note: "No change." },
  icubeds: { amount: "5000000.00", note: "Pressure-relief mattress specification upgraded." },
  reagents: { amount: "3250000.00", note: "No change." },
  hisserver: { amount: "4100000.00", note: "Storage capacity right-sized after the IT Section assessment." },
  coldchain: { amount: null, note: "Added at Final PPMP — vaccine cold-chain compliance." },
  ultrasound: { amount: "2300000.00", note: "No change." },
  ctmaint: { amount: "1450000.00", note: "No change." },
};

/** Indicative APP 2026 items that did not reach the Final APP. */
export const DROPPED_2026: Array<{ ref: string; title: string; officeId: string; amount: string; note: string }> = [
  { ref: "IAPP-2026-005", title: "Mobile Digital X-ray Unit", officeId: "off-rad", amount: "6800000.00", note: "Not funded under GAA 2026; re-proposed for FY 2027." },
  { ref: "IAPP-2026-011", title: "Nurse Call System Replacement — Pavilion B", officeId: "off-nursing", amount: "3450000.00", note: "Deferred; carried into the FY 2027 proposals." },
  { ref: "IAPP-2026-014", title: "Automated Medication Dispensing Cabinet", officeId: "off-pharm", amount: "2900000.00", note: "Dropped at HoPE selection — lower priority." },
  { ref: "IAPP-2026-020", title: "Laboratory Information System Interface Licences", officeId: "off-it", amount: "1200000.00", note: "Merged into the HIS server and storage upgrade scope." },
];

// ---------------------------------------------------------------------------
// Supplier eligibility documents (snapshot as at 11 Sep 2026)
// ---------------------------------------------------------------------------

export interface SupplierDocumentFact {
  id: string;
  supplierId: string;
  name: string;
  expiresAt?: string;
  status: DocumentStatus;
}

export const SUPPLIER_DOCUMENT_SNAPSHOT: SupplierDocumentFact[] = [
  { id: "sdoc-mayon-1", supplierId: "sup-mayon", name: "PhilGEPS Certificate of Registration (Platinum)", expiresAt: "2027-03-31", status: "approved" },
  { id: "sdoc-mayon-2", supplierId: "sup-mayon", name: "Mayor's Permit 2026 — Legazpi City", expiresAt: "2026-12-31", status: "approved" },
  { id: "sdoc-mayon-3", supplierId: "sup-mayon", name: "BIR Tax Clearance", expiresAt: "2026-09-23", status: "approved" },
  { id: "sdoc-mayon-4", supplierId: "sup-mayon", name: "Audited Financial Statements 2025", status: "approved" },
  { id: "sdoc-mayon-5", supplierId: "sup-mayon", name: "FDA License to Operate — Medical Device Distributor", expiresAt: "2027-08-14", status: "approved" },

  { id: "sdoc-isarog-1", supplierId: "sup-isarog", name: "PhilGEPS Certificate of Registration (Platinum)", expiresAt: "2027-01-15", status: "approved" },
  { id: "sdoc-isarog-2", supplierId: "sup-isarog", name: "Mayor's Permit 2026 — Naga City", expiresAt: "2026-12-31", status: "approved" },
  { id: "sdoc-isarog-3", supplierId: "sup-isarog", name: "BIR Tax Clearance", expiresAt: "2027-02-20", status: "approved" },
  { id: "sdoc-isarog-4", supplierId: "sup-isarog", name: "Audited Financial Statements 2025", status: "approved" },
  { id: "sdoc-isarog-5", supplierId: "sup-isarog", name: "FDA License to Operate — Medical Device Distributor", expiresAt: "2027-03-14", status: "approved" },

  { id: "sdoc-bicoldx-1", supplierId: "sup-bicoldx", name: "PhilGEPS Certificate of Registration (Platinum)", expiresAt: "2026-10-05", status: "approved" },
  { id: "sdoc-bicoldx-2", supplierId: "sup-bicoldx", name: "Mayor's Permit 2026 — Naga City", expiresAt: "2026-12-31", status: "approved" },
  { id: "sdoc-bicoldx-3", supplierId: "sup-bicoldx", name: "BIR Tax Clearance", expiresAt: "2027-01-09", status: "approved" },
  { id: "sdoc-bicoldx-4", supplierId: "sup-bicoldx", name: "Audited Financial Statements 2025", status: "approved" },
  { id: "sdoc-bicoldx-5", supplierId: "sup-bicoldx", name: "FDA License to Operate — In-Vitro Diagnostics Distributor", expiresAt: "2028-02-28", status: "approved" },

  { id: "sdoc-pacific-1", supplierId: "sup-pacific", name: "PhilGEPS Certificate of Registration (Platinum)", expiresAt: "2027-06-30", status: "approved" },
  { id: "sdoc-pacific-2", supplierId: "sup-pacific", name: "Mayor's Permit 2026 — Pasig City", expiresAt: "2026-12-31", status: "approved" },
  { id: "sdoc-pacific-3", supplierId: "sup-pacific", name: "BIR Tax Clearance", expiresAt: "2026-10-08", status: "approved" },
  { id: "sdoc-pacific-4", supplierId: "sup-pacific", name: "Audited Financial Statements 2025", status: "approved" },
  { id: "sdoc-pacific-5", supplierId: "sup-pacific", name: "FDA License to Operate — Medical Device Distributor", expiresAt: "2027-11-30", status: "approved" },

  { id: "sdoc-albayox-1", supplierId: "sup-albayox", name: "PhilGEPS Certificate of Registration (Platinum)", expiresAt: "2027-04-30", status: "approved" },
  { id: "sdoc-albayox-2", supplierId: "sup-albayox", name: "Mayor's Permit 2026 — Daraga", expiresAt: "2026-12-31", status: "approved" },
  { id: "sdoc-albayox-3", supplierId: "sup-albayox", name: "BIR Tax Clearance", expiresAt: "2027-03-02", status: "approved" },
  { id: "sdoc-albayox-4", supplierId: "sup-albayox", name: "Audited Financial Statements 2025", status: "approved" },
  { id: "sdoc-albayox-5", supplierId: "sup-albayox", name: "FDA License to Operate — Medical Gas Manufacturer", expiresAt: "2027-05-20", status: "approved" },

  { id: "sdoc-tabaco-1", supplierId: "sup-tabaco", name: "PhilGEPS Certificate of Registration (Platinum)", expiresAt: "2027-02-28", status: "approved" },
  { id: "sdoc-tabaco-2", supplierId: "sup-tabaco", name: "Mayor's Permit 2026 — Tabaco City", expiresAt: "2026-12-31", status: "approved" },
  { id: "sdoc-tabaco-3", supplierId: "sup-tabaco", name: "BIR Tax Clearance", expiresAt: "2027-02-11", status: "approved" },
  { id: "sdoc-tabaco-4", supplierId: "sup-tabaco", name: "Audited Financial Statements 2025", status: "approved" },
  { id: "sdoc-tabaco-5", supplierId: "sup-tabaco", name: "Radiation Facility Service Provider Accreditation", expiresAt: "2027-07-31", status: "approved" },

  { id: "sdoc-lhl-1", supplierId: "sup-legazpilinen", name: "PhilGEPS Certificate of Registration (Platinum)", expiresAt: "2027-01-31", status: "approved" },
  { id: "sdoc-lhl-2", supplierId: "sup-legazpilinen", name: "Mayor's Permit 2026 — Legazpi City", expiresAt: "2026-06-30", status: "approved" },
  { id: "sdoc-lhl-3", supplierId: "sup-legazpilinen", name: "BIR Tax Clearance", expiresAt: "2026-12-15", status: "approved" },
  { id: "sdoc-lhl-4", supplierId: "sup-legazpilinen", name: "Audited Financial Statements 2025", status: "approved" },

  { id: "sdoc-caramoan-1", supplierId: "sup-caramoan", name: "PhilGEPS Certificate of Registration", expiresAt: "2027-09-01", status: "pending_review" },
  { id: "sdoc-caramoan-2", supplierId: "sup-caramoan", name: "Mayor's Permit 2026 — Iriga City", expiresAt: "2026-12-31", status: "pending_review" },
  { id: "sdoc-caramoan-3", supplierId: "sup-caramoan", name: "BIR Tax Clearance", expiresAt: "2027-08-20", status: "pending_review" },
  { id: "sdoc-caramoan-4", supplierId: "sup-caramoan", name: "DTI Business Name Registration", expiresAt: "2031-08-05", status: "pending_review" },

  { id: "sdoc-virac-1", supplierId: "sup-virac", name: "DTI Business Name Registration", expiresAt: "2030-04-11", status: "approved" },
  { id: "sdoc-virac-2", supplierId: "sup-virac", name: "Mayor's Permit 2026 — Virac", expiresAt: "2026-12-31", status: "pending_review" },
  { id: "sdoc-virac-3", supplierId: "sup-virac", name: "BIR Tax Clearance", status: "rejected" },

  { id: "sdoc-bulusan-1", supplierId: "sup-bulusan", name: "PhilGEPS Certificate of Registration (Platinum)", expiresAt: "2026-11-30", status: "approved" },
  { id: "sdoc-bulusan-2", supplierId: "sup-bulusan", name: "Mayor's Permit 2026 — Sorsogon City", expiresAt: "2026-12-31", status: "approved" },
  { id: "sdoc-bulusan-3", supplierId: "sup-bulusan", name: "BIR Tax Clearance", expiresAt: "2026-05-31", status: "approved" },
  { id: "sdoc-bulusan-4", supplierId: "sup-bulusan", name: "FDA License to Operate — Drug Distributor", expiresAt: "2026-07-31", status: "approved" },
];

// ---------------------------------------------------------------------------
// Contract delivery schedules (for the overdue-delivery rule)
// ---------------------------------------------------------------------------

export const DELIVERY_SCHEDULES: Array<{ projectKey: string; firstDue: string; total: number; accepted: number; label: string }> = [
  { projectKey: "oxygen", firstDue: "2026-02-05", total: 12, accepted: 7, label: "Monthly medical oxygen delivery" },
];

// ---------------------------------------------------------------------------
// Red-flag rules — Sample rules, pending BRHMC (decision register item 12)
// ---------------------------------------------------------------------------

export type RedFlagRuleCode =
  | "low_participation"
  | "caf_not_posted"
  | "failed_procurement"
  | "open_protest"
  | "supplier_documents"
  | "delivery_overdue"
  | "contract_closeout";

export type FlagSeverity = "high" | "medium";

export const RED_FLAG_THRESHOLDS = {
  bidDeadlineWindowDays: 7,
  minimumParticipants: 2,
  cafToPostingDays: 30,
  documentExpiryWindowDays: 30,
  contractEndWindowDays: 30,
};

export interface RedFlagRule {
  code: RedFlagRuleCode;
  title: string;
  condition: string;
  threshold: string;
  severity: FlagSeverity;
  responsible: string;
}

export const RED_FLAG_RULES: RedFlagRule[] = [
  { code: "low_participation", title: "Low participation near the bid deadline", condition: "Bid submission deadline is near and fewer than the minimum number of suppliers have submitted.", threshold: `Deadline within ${RED_FLAG_THRESHOLDS.bidDeadlineWindowDays} days and fewer than ${RED_FLAG_THRESHOLDS.minimumParticipants} submissions`, severity: "medium", responsible: "BAC Secretariat" },
  { code: "caf_not_posted", title: "CAF issued but opportunity not posted", condition: "Funds were certified but the opportunity has not been posted.", threshold: `More than ${RED_FLAG_THRESHOLDS.cafToPostingDays} days after CAF issuance`, severity: "medium", responsible: "BAC Secretariat" },
  { code: "failed_procurement", title: "Failed procurement", condition: "The procurement was declared failed and the next procedure has not started.", threshold: "Any failure declaration", severity: "high", responsible: "BAC Chairperson" },
  { code: "open_protest", title: "Open protest or suspension", condition: "A protest or motion for reconsideration is unresolved, or the activity is suspended.", threshold: "Any unresolved protest", severity: "high", responsible: "BAC Chairperson / Legal" },
  { code: "supplier_documents", title: "Supplier documents expired or expiring", condition: "An approved supplier's eligibility document has expired or will expire soon.", threshold: `Expired, or expiring within ${RED_FLAG_THRESHOLDS.documentExpiryWindowDays} days`, severity: "medium", responsible: "BAC Secretariat" },
  { code: "delivery_overdue", title: "Delivery overdue", condition: "A scheduled contract delivery has not been recorded by its due date.", threshold: "Past the scheduled due date", severity: "high", responsible: "Procurement Unit / Inspection" },
  { code: "contract_closeout", title: "Contract ending without close-out", condition: "A contract is near or past its completion date and close-out is not recorded.", threshold: `Within ${RED_FLAG_THRESHOLDS.contractEndWindowDays} days of completion`, severity: "medium", responsible: "Procurement Unit" },
];
