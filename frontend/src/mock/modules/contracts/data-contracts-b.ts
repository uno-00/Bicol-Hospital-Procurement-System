import { documentRef, historyEntry } from "@/mock/seed-helpers";
import { FUND_CO, FUND_MOOE, FUND_RHI, PROCUREMENT_STAFF, acceptedDelivery, milestone, originalVersion, payment, signatureLadder } from "./seed-builders";
import type { Contract } from "./types";

/**
 * Contracts in the remaining lifecycle states: CT maintenance (signed, NTP
 * pending — the HoPE can issue it live), surgical instruments (legal review,
 * performance security pending validation), and four smaller FY 2026
 * contracts outside the tracked projects (draft, for signature, NTP issued,
 * completed) so every contract status is represented.
 */

const NURSING_HEAD = { name: "Leonora Bañez, RN", title: "Chief Nurse, Nursing Service" };

const EMPTY = {
  deliveries: [],
  payments: [],
  variations: [],
  closeout: null,
  rating: null,
} satisfies Partial<Contract>;

// ------------------------------------------------ CT maintenance (signed)

const CT = "ctr-2026-019";
const CT_DUE = ["2026-10-15", "2026-11-16", "2026-12-15", "2027-01-15", "2027-02-15", "2027-03-15", "2027-04-15", "2027-05-17", "2027-06-15", "2027-07-15", "2027-08-16", "2027-09-15"];

export const CT_CONTRACT: Contract = {
  id: CT,
  status: "signed",
  number: "CTR-2026-019",
  title: "CT Scanner Preventive Maintenance and Repair Services (12 Months)",
  projectKey: "ctmaint",
  awardId: "awd-2026-007",
  noaNo: "NOA-2026-011",
  activityId: "act-2026-007",
  activityRef: "BRHMC-CB-2026-007",
  officeId: "off-rad",
  supplierId: "sup-tabaco",
  category: "Maintenance Services",
  fundSource: FUND_MOOE,
  abc: "1450000.00",
  originalAmount: "1398000.00",
  amount: "1398000.00",
  contractDays: 365,
  completionDate: "2027-09-15",
  deliveryTerms: "Monthly preventive maintenance visit per the manufacturer's checklist, unlimited corrective maintenance calls with four-hour on-site response, and parts replacement (excluding the X-ray tube) for the Department of Radiology's 64-slice CT scanner.",
  warranty: "Replaced parts warranted for six months; guaranteed machine uptime of 95% per month, with service credits for any shortfall.",
  endUserHead: { name: "Dr. Joel Morales", title: "Head, Department of Radiology" },
  signatures: signatureLadder({
    supplier: ["Engr. Victor Balmadrid", "Service Director, Tabaco Medical Equipment Center"],
    head: ["Dr. Joel Morales", "Head, Department of Radiology"],
    supplierAt: "2026-08-28T10:30:00+08:00",
    headAt: "2026-09-01T14:00:00+08:00",
    hopeAt: "2026-09-04T15:00:00+08:00",
  }),
  signedAt: "2026-09-04T15:00:00+08:00",
  legalReview: { clearedAt: "2026-08-24T16:00:00+08:00", clearedByName: "Atty. Benjamin Cruz", notes: "Consistent with the bidding documents; uptime guarantee and service-credit clause confirmed." },
  performanceSecurity: [
    {
      id: `${CT}-ps1`,
      form: "bank_guarantee",
      issuer: "Albay Metro Savings Bank",
      referenceNo: "BG-2026-08-1173",
      amount: "69900.00",
      requiredAmount: "69900.00",
      receivedAt: "2026-08-20",
      validUntil: "2027-10-31",
      status: "validated",
      recordedById: PROCUREMENT_STAFF.id,
      recordedByName: PROCUREMENT_STAFF.name,
      validatedAt: "2026-08-26T11:00:00+08:00",
      validatedByName: "Rhea Salvador",
      validationNote: "Confirmed with the issuing bank's trade services desk (reference TSD-0826-114).",
    },
  ],
  ntp: null,
  milestones: CT_DUE.map((due, index) =>
    milestone(`${CT}-m${String(index + 1).padStart(2, "0")}`, index + 1, `Preventive maintenance visit ${index + 1}`, "Preventive maintenance per the manufacturer's checklist, service report and uptime log", due, "116500.00", "Tabaco Medical Equipment Center (service) · Department of Radiology (acceptance)", "Monthly from the NTP receipt date (estimated)"),
  ),
  ...EMPTY,
  versions: [originalVersion("1398000.00", "2027-09-15", "2026-09-04T15:00:00+08:00")],
  documents: [
    documentRef(`${CT}-doc1`, "CTR-2026-019 — Contract Draft.docx", "Contract draft", "2026-08-14T10:00:00+08:00", "Rhea Salvador", { status: "superseded", sizeKb: 172 }),
    documentRef(`${CT}-doc2`, "Legal Review Memorandum — CTR-2026-019.pdf", "Legal review", "2026-08-24T16:00:00+08:00", "Atty. Benjamin Cruz", { sizeKb: 118 }),
    documentRef(`${CT}-doc3`, "Performance Security — Bank Guarantee BG-2026-08-1173.pdf", "Performance security", "2026-08-20T10:00:00+08:00", "Jonas Rivera", { sizeKb: 488, expiresAt: "2027-10-31" }),
    documentRef(`${CT}-doc4`, "CTR-2026-019 — Signed Contract.pdf", "Signed contract", "2026-09-04T16:00:00+08:00", "Rhea Salvador", { sizeKb: 2105 }),
  ],
  history: [
    historyEntry(`${CT}-h01`, "2026-08-14T10:00:00+08:00", "u-salvador", "Created contract draft from award AWD-2026-007", { code: "create", to: "draft" }),
    historyEntry(`${CT}-h02`, "2026-08-20T10:00:00+08:00", PROCUREMENT_STAFF.id, "Recorded performance security (bank guarantee)", { actorName: PROCUREMENT_STAFF.name, actorRole: "Procurement Unit" }),
    historyEntry(`${CT}-h03`, "2026-08-20T15:00:00+08:00", "u-salvador", "Submit for legal review", { code: "submit_legal", from: "draft", to: "legal_review" }),
    historyEntry(`${CT}-h04`, "2026-08-24T16:00:00+08:00", "u-cruz", "Clear for signature", { code: "clear_legal", from: "legal_review", to: "for_signature" }),
    historyEntry(`${CT}-h05`, "2026-08-26T11:00:00+08:00", "u-salvador", "Validated performance security", { note: "Confirmed with the issuing bank." }),
    historyEntry(`${CT}-h06`, "2026-08-28T10:30:00+08:00", "u-salvador", "Recorded signature — Supplier's authorised representative", { note: "Engr. Victor Balmadrid signed the printed contract." }),
    historyEntry(`${CT}-h07`, "2026-09-01T14:00:00+08:00", "u-salvador", "Recorded signature — End-user head", { note: "Dr. Joel Morales signed the printed contract." }),
    historyEntry(`${CT}-h08`, "2026-09-04T15:00:00+08:00", "u-lim", "Sign as HoPE", { code: "sign_hope", from: "for_signature", to: "signed" }),
  ],
  createdAt: "2026-08-14T10:00:00+08:00",
  updatedAt: "2026-09-04T15:00:00+08:00",
};

// ------------------------------------------ Surgical instruments (legal review)

const SURG = "ctr-2026-021";

export const SURGICAL_CONTRACT: Contract = {
  id: SURG,
  status: "legal_review",
  number: "CTR-2026-021",
  title: "Replenishment of Major Surgical Instrument Sets",
  projectKey: "surgical",
  awardId: "awd-2026-009",
  noaNo: "NOA-2026-014",
  activityId: "act-2026-009",
  activityRef: "BRHMC-CB-2026-009",
  officeId: "off-surg",
  supplierId: "sup-pacific",
  category: "Surgical Instruments",
  fundSource: FUND_MOOE,
  abc: "2150000.00",
  originalAmount: "2087400.00",
  amount: "2087400.00",
  contractDays: 45,
  completionDate: "2026-11-06",
  deliveryTerms: "Delivery of 12 major surgical instrument sets (laparotomy, thyroidectomy, caesarean section and basic orthopaedic sets) in sterilisation containers to the Operating Room Complex within 45 calendar days of NTP receipt.",
  warranty: "Five-year warranty against manufacturing defects; free re-sharpening and alignment service once a year.",
  endUserHead: { name: "Dr. Samuel Ong", title: "Head, Department of Surgery" },
  signatures: signatureLadder({ supplier: ["Angela Dimaculangan", "Government Sales Head, Pacific Healthcare Distributors Co."], head: ["Dr. Samuel Ong", "Head, Department of Surgery"] }),
  performanceSecurity: [
    {
      id: `${SURG}-ps1`,
      form: "bank_guarantee",
      issuer: "Eastbay Commercial Bank",
      referenceNo: "SBLC-2026-0917",
      amount: "104370.00",
      requiredAmount: "104370.00",
      receivedAt: "2026-09-08",
      validUntil: "2027-01-31",
      status: "received",
      recordedById: PROCUREMENT_STAFF.id,
      recordedByName: PROCUREMENT_STAFF.name,
    },
  ],
  ntp: null,
  milestones: [
    milestone(`${SURG}-m01`, 1, "Delivery of 12 instrument sets", "Twelve complete instrument sets with inventory lists, sterilisation containers and certificates of conformity", "2026-11-06", "2087400.00", "Pacific Healthcare Distributors (delivery) · Department of Surgery (acceptance)", "Within 45 calendar days of NTP receipt"),
  ],
  ...EMPTY,
  versions: [],
  documents: [
    documentRef(`${SURG}-doc1`, "CTR-2026-021 — Contract Draft v1.docx", "Contract draft", "2026-09-04T08:30:00+08:00", "Rhea Salvador", { status: "pending_review", sizeKb: 196 }),
    documentRef(`${SURG}-doc2`, "Performance Security — Standby LC SBLC-2026-0917.pdf", "Performance security", "2026-09-08T10:30:00+08:00", "Jonas Rivera", { status: "pending_review", sizeKb: 512, expiresAt: "2027-01-31" }),
  ],
  history: [
    historyEntry(`${SURG}-h01`, "2026-09-04T08:30:00+08:00", "u-salvador", "Created contract draft from award AWD-2026-009", { code: "create", to: "draft" }),
    historyEntry(`${SURG}-h02`, "2026-09-07T14:00:00+08:00", "u-salvador", "Submit for legal review", { code: "submit_legal", from: "draft", to: "legal_review" }),
    historyEntry(`${SURG}-h03`, "2026-09-08T10:30:00+08:00", PROCUREMENT_STAFF.id, "Recorded performance security (standby letter of credit)", { actorName: PROCUREMENT_STAFF.name, actorRole: "Procurement Unit", note: "Received within the period stated in the Notice of Award; validation with the issuing bank pending." }),
  ],
  createdAt: "2026-09-04T08:30:00+08:00",
  updatedAt: "2026-09-08T10:30:00+08:00",
};

// ------------------------------------------------ Isolation gowns (completed)

const GOWN = "ctr-2026-008";
const GOWN_FINDINGS = "Quantities verified against the delivery receipt; representative gowns and respirators from each lot checked against the specifications; FDA registrations and lot numbers recorded.";

export const GOWNS_CONTRACT: Contract = {
  id: GOWN,
  status: "completed",
  number: "CTR-2026-008",
  title: "Isolation Gowns (Level 2) and N95 Respirators, April–August 2026",
  projectKey: null,
  awardId: "awd-2026-005",
  noaNo: "NOA-2026-006",
  activityId: "act-2026-005",
  activityRef: "BRHMC-CB-2026-005",
  officeId: "off-nursing",
  supplierId: "sup-isarog",
  category: "Medical Supplies",
  fundSource: FUND_MOOE,
  abc: "1480000.00",
  originalAmount: "1436250.00",
  amount: "1436250.00",
  contractDays: 126,
  startDate: "2026-04-27",
  completionDate: "2026-08-31",
  deliveryTerms: "Three scheduled deliveries (May, July and August 2026), each of 6,000 Level 2 isolation gowns and 4,500 N95 respirators, to the Central Supply Room.",
  warranty: "Minimum remaining shelf life of three years; defective lots replaced within five days of notice.",
  endUserHead: NURSING_HEAD,
  signatures: signatureLadder({
    supplier: ["Maricel Obien", "Proprietor, Isarog Biomedical Trading"],
    head: [NURSING_HEAD.name, NURSING_HEAD.title],
    supplierAt: "2026-04-20T10:00:00+08:00",
    headAt: "2026-04-21T09:30:00+08:00",
    hopeAt: "2026-04-22T15:00:00+08:00",
  }),
  signedAt: "2026-04-22T15:00:00+08:00",
  legalReview: { clearedAt: "2026-04-17T16:00:00+08:00", clearedByName: "Atty. Benjamin Cruz", notes: "Consistent with the bidding documents, the winning bid and the Notice of Award." },
  performanceSecurity: [
    {
      id: `${GOWN}-ps1`,
      form: "cash",
      issuer: "Camarines Rural Bank (manager's check)",
      referenceNo: "MC-2026-004412",
      amount: "71812.50",
      requiredAmount: "71812.50",
      receivedAt: "2026-04-16",
      validUntil: "2026-11-30",
      status: "validated",
      recordedById: PROCUREMENT_STAFF.id,
      recordedByName: PROCUREMENT_STAFF.name,
      validatedAt: "2026-04-17T10:00:00+08:00",
      validatedByName: "Rhea Salvador",
      validationNote: "Manager's check cleared with the issuing bank.",
    },
  ],
  ntp: { number: "NTP-2026-005", issuedAt: "2026-04-27T09:00:00+08:00", issuedByName: "Dr. Victoria Lim", contractDays: 126, receivedAt: "2026-04-27T15:00:00+08:00", receivedBy: "Maricel Obien, Proprietor", receiptRecordedByName: "Rhea Salvador" },
  milestones: [
    milestone(`${GOWN}-m01`, 1, "Delivery 1 — May 2026", "6,000 isolation gowns and 4,500 N95 respirators", "2026-05-15", "478750.00", "Isarog Biomedical (delivery) · Central Supply Room (receiving)"),
    milestone(`${GOWN}-m02`, 2, "Delivery 2 — July 2026", "6,000 isolation gowns and 4,500 N95 respirators", "2026-07-15", "478750.00", "Isarog Biomedical (delivery) · Central Supply Room (receiving)"),
    milestone(`${GOWN}-m03`, 3, "Delivery 3 — August 2026", "6,000 isolation gowns and 4,500 N95 respirators", "2026-08-28", "478750.00", "Isarog Biomedical (delivery) · Central Supply Room (receiving)"),
  ],
  deliveries: [
    acceptedDelivery({ id: `${GOWN}-d01`, milestoneId: `${GOWN}-m01`, drNo: "IBT-DR-26-0512", deliveredAt: "2026-05-12T09:00:00+08:00", description: "First scheduled delivery", quantity: "6,000 gowns · 4,500 N95 respirators", receivedByName: "Grace Umali, RN", iarNo: "IAR-2026-0121", inspectedAt: "2026-05-12T14:00:00+08:00", acceptedAt: "2026-05-13T09:00:00+08:00", findings: GOWN_FINDINGS }),
    acceptedDelivery({ id: `${GOWN}-d02`, milestoneId: `${GOWN}-m02`, drNo: "IBT-DR-26-0713", deliveredAt: "2026-07-13T09:15:00+08:00", description: "Second scheduled delivery", quantity: "6,000 gowns · 4,500 N95 respirators", receivedByName: "Grace Umali, RN", iarNo: "IAR-2026-0181", inspectedAt: "2026-07-13T14:30:00+08:00", acceptedAt: "2026-07-14T08:45:00+08:00", findings: GOWN_FINDINGS }),
    acceptedDelivery({ id: `${GOWN}-d03`, milestoneId: `${GOWN}-m03`, drNo: "IBT-DR-26-0827", deliveredAt: "2026-08-27T08:50:00+08:00", description: "Third and final scheduled delivery", quantity: "6,000 gowns · 4,500 N95 respirators", receivedByName: "Grace Umali, RN", iarNo: "IAR-2026-0229", inspectedAt: "2026-08-27T13:40:00+08:00", acceptedAt: "2026-08-28T09:20:00+08:00", findings: GOWN_FINDINGS }),
  ],
  payments: [
    payment({ id: `${GOWN}-p01`, deliveryId: `${GOWN}-d01`, billingRef: "IBT-SI-26-0151", amount: "478750.00", status: "paid_recorded", processingAt: "2026-05-15T10:00:00+08:00", voucherAt: "2026-05-26T14:00:00+08:00", paidAt: "2026-06-04T10:00:00+08:00", dvNo: "DV-2026-05-1011", paidRef: "LDDAP-ADA 2026-06-0077" }),
    payment({ id: `${GOWN}-p02`, deliveryId: `${GOWN}-d02`, billingRef: "IBT-SI-26-0233", amount: "478750.00", status: "paid_recorded", processingAt: "2026-07-16T10:00:00+08:00", voucherAt: "2026-07-27T15:00:00+08:00", paidAt: "2026-08-05T10:30:00+08:00", dvNo: "DV-2026-07-1455", paidRef: "LDDAP-ADA 2026-08-0065" }),
    payment({ id: `${GOWN}-p03`, deliveryId: `${GOWN}-d03`, billingRef: "IBT-SI-26-0298", amount: "478750.00", status: "voucher_prepared", processingAt: "2026-09-01T09:30:00+08:00", voucherAt: "2026-09-08T11:00:00+08:00", dvNo: "DV-2026-09-1702" }),
  ],
  versions: [originalVersion("1436250.00", "2026-08-31", "2026-04-22T15:00:00+08:00")],
  variations: [],
  completedAt: "2026-09-01T10:00:00+08:00",
  closeout: null,
  rating: null,
  philgepsNotice: { reference: "PhilGEPS contract and NTP posting ref. 2026-04-0290", recordedAt: "2026-04-29T09:00:00+08:00", recordedByName: "Carmela De Guzman" },
  documents: [
    documentRef(`${GOWN}-doc1`, "CTR-2026-008 — Signed Contract.pdf", "Signed contract", "2026-04-22T16:00:00+08:00", "Rhea Salvador", { sizeKb: 1640 }),
    documentRef(`${GOWN}-doc2`, "NTP-2026-005 — Notice to Proceed (received).pdf", "Notice to Proceed", "2026-04-27T16:00:00+08:00", "Rhea Salvador", { sizeKb: 149 }),
    documentRef(`${GOWN}-doc3`, "IAR-2026-0229 — Final Delivery.pdf", "Inspection and Acceptance Report", "2026-08-28T09:30:00+08:00", "Rolando Mendoza", { sizeKb: 372 }),
  ],
  history: [
    historyEntry(`${GOWN}-h01`, "2026-04-15T14:00:00+08:00", "u-salvador", "Created contract draft from award AWD-2026-005", { code: "create", to: "draft" }),
    historyEntry(`${GOWN}-h02`, "2026-04-16T15:00:00+08:00", "u-salvador", "Submit for legal review", { code: "submit_legal", from: "draft", to: "legal_review" }),
    historyEntry(`${GOWN}-h03`, "2026-04-17T16:00:00+08:00", "u-cruz", "Clear for signature", { code: "clear_legal", from: "legal_review", to: "for_signature" }),
    historyEntry(`${GOWN}-h04`, "2026-04-22T15:00:00+08:00", "u-lim", "Sign as HoPE", { code: "sign_hope", from: "for_signature", to: "signed" }),
    historyEntry(`${GOWN}-h05`, "2026-04-27T09:00:00+08:00", "u-lim", "Issue Notice to Proceed", { code: "issue_ntp", from: "signed", to: "ntp_issued", note: "NTP-2026-005 issued." }),
    historyEntry(`${GOWN}-h06`, "2026-04-28T08:30:00+08:00", "u-salvador", "Start implementation", { code: "start_implementation", from: "ntp_issued", to: "implementing" }),
    historyEntry(`${GOWN}-h07`, "2026-09-01T10:00:00+08:00", "u-salvador", "Record completion", { code: "record_completion", from: "implementing", to: "completed" }),
  ],
  createdAt: "2026-04-15T14:00:00+08:00",
  updatedAt: "2026-09-08T11:00:00+08:00",
};

// ------------------------------------------------- Infusion pumps (NTP issued)

const PUMP = "ctr-2026-018";

export const PUMPS_CONTRACT: Contract = {
  id: PUMP,
  status: "ntp_issued",
  number: "CTR-2026-018",
  title: "Volumetric Infusion Pumps (8 Units)",
  projectKey: null,
  awardId: "awd-2026-011",
  noaNo: "NOA-2026-012",
  activityId: "act-2026-011",
  activityRef: "BRHMC-CB-2026-011",
  officeId: "off-nursing",
  supplierId: "sup-mayon",
  category: "Medical Equipment",
  fundSource: FUND_CO,
  abc: "1920000.00",
  originalAmount: "1856000.00",
  amount: "1856000.00",
  contractDays: 45,
  completionDate: "2026-10-24",
  deliveryTerms: "Delivery of eight volumetric infusion pumps with pole clamps to the Intensive Care Unit within 30 calendar days of NTP receipt; installation, calibration and user training for ICU nurses within 45 calendar days.",
  warranty: "Two-year parts and labour warranty with preventive maintenance every six months during the warranty period.",
  endUserHead: NURSING_HEAD,
  signatures: signatureLadder({
    supplier: ["Ricardo Llanes", "Sales Manager, Mayon Medical Supplies Corporation"],
    head: [NURSING_HEAD.name, NURSING_HEAD.title],
    supplierAt: "2026-08-26T10:00:00+08:00",
    headAt: "2026-08-28T15:00:00+08:00",
    hopeAt: "2026-09-01T14:00:00+08:00",
  }),
  signedAt: "2026-09-01T14:00:00+08:00",
  legalReview: { clearedAt: "2026-08-24T11:00:00+08:00", clearedByName: "Atty. Benjamin Cruz", notes: "Consistent with the bidding documents; warranty and training clauses confirmed." },
  performanceSecurity: [
    {
      id: `${PUMP}-ps1`,
      form: "bank_guarantee",
      issuer: "Albay Metro Savings Bank",
      referenceNo: "BG-2026-08-1149",
      amount: "92800.00",
      requiredAmount: "92800.00",
      receivedAt: "2026-08-19",
      validUntil: "2027-01-31",
      status: "validated",
      recordedById: PROCUREMENT_STAFF.id,
      recordedByName: PROCUREMENT_STAFF.name,
      validatedAt: "2026-08-27T10:30:00+08:00",
      validatedByName: "Rhea Salvador",
      validationNote: "Confirmed with the issuing bank's trade services desk (reference TSD-0827-121).",
    },
  ],
  ntp: { number: "NTP-2026-009", issuedAt: "2026-09-08T10:30:00+08:00", issuedByName: "Dr. Victoria Lim", contractDays: 45, receivedAt: "2026-09-09T11:00:00+08:00", receivedBy: "Ricardo Llanes, Sales Manager", receiptRecordedByName: "Rhea Salvador" },
  milestones: [
    milestone(`${PUMP}-m01`, 1, "Delivery of 8 infusion pumps", "Eight pumps with pole clamps, operator manuals and certificates of calibration", "2026-10-09", "1670400.00", "Mayon Medical (delivery) · Intensive Care Unit (receiving)"),
    milestone(`${PUMP}-m02`, 2, "Installation, calibration and user training", "Installation report, calibration certificates and training attendance for ICU nurses", "2026-10-24", "185600.00", "Mayon Medical (service) · Biomedical Engineering (acceptance)"),
  ],
  ...EMPTY,
  versions: [originalVersion("1856000.00", "2026-10-24", "2026-09-01T14:00:00+08:00")],
  documents: [
    documentRef(`${PUMP}-doc1`, "CTR-2026-018 — Signed Contract.pdf", "Signed contract", "2026-09-01T15:00:00+08:00", "Rhea Salvador", { sizeKb: 1712 }),
    documentRef(`${PUMP}-doc2`, "Performance Security — Bank Guarantee BG-2026-08-1149.pdf", "Performance security", "2026-08-19T10:00:00+08:00", "Jonas Rivera", { sizeKb: 470, expiresAt: "2027-01-31" }),
    documentRef(`${PUMP}-doc3`, "NTP-2026-009 — Notice to Proceed (received).pdf", "Notice to Proceed", "2026-09-09T11:30:00+08:00", "Rhea Salvador", { sizeKb: 152 }),
  ],
  history: [
    historyEntry(`${PUMP}-h01`, "2026-08-13T15:00:00+08:00", "u-salvador", "Created contract draft from award AWD-2026-011", { code: "create", to: "draft" }),
    historyEntry(`${PUMP}-h02`, "2026-08-19T10:00:00+08:00", PROCUREMENT_STAFF.id, "Recorded performance security (bank guarantee)", { actorName: PROCUREMENT_STAFF.name, actorRole: "Procurement Unit" }),
    historyEntry(`${PUMP}-h03`, "2026-08-20T09:30:00+08:00", "u-salvador", "Submit for legal review", { code: "submit_legal", from: "draft", to: "legal_review" }),
    historyEntry(`${PUMP}-h04`, "2026-08-24T11:00:00+08:00", "u-cruz", "Clear for signature", { code: "clear_legal", from: "legal_review", to: "for_signature" }),
    historyEntry(`${PUMP}-h05`, "2026-08-27T10:30:00+08:00", "u-salvador", "Validated performance security"),
    historyEntry(`${PUMP}-h06`, "2026-08-28T15:00:00+08:00", "u-salvador", "Recorded signatures — Supplier's authorised representative and End-user head"),
    historyEntry(`${PUMP}-h07`, "2026-09-01T14:00:00+08:00", "u-lim", "Sign as HoPE", { code: "sign_hope", from: "for_signature", to: "signed" }),
    historyEntry(`${PUMP}-h08`, "2026-09-08T10:30:00+08:00", "u-lim", "Issue Notice to Proceed", { code: "issue_ntp", from: "signed", to: "ntp_issued", note: "NTP-2026-009 issued." }),
    historyEntry(`${PUMP}-h09`, "2026-09-09T11:00:00+08:00", "u-salvador", "Recorded supplier's receipt of the NTP", { note: "Received by Ricardo Llanes; contract time starts 9 Sep 2026." }),
  ],
  createdAt: "2026-08-13T15:00:00+08:00",
  updatedAt: "2026-09-09T11:00:00+08:00",
};

// ------------------------------------------- Patient monitor PM (for signature)

const PM = "ctr-2026-020";
const ENGG_HEAD = { name: "Engr. Dante Robles", title: "Head, Engineering and Facilities Management Section" };

export const MONITORS_CONTRACT: Contract = {
  id: PM,
  status: "for_signature",
  number: "CTR-2026-020",
  title: "Preventive Maintenance and Calibration of Patient Monitors (12 Months)",
  projectKey: null,
  awardId: "awd-2026-014",
  noaNo: "NOA-2026-013",
  activityId: "act-2026-014",
  activityRef: "BRHMC-CB-2026-014",
  officeId: "off-engg",
  supplierId: "sup-mayon",
  category: "Maintenance Services",
  fundSource: FUND_RHI,
  abc: "860000.00",
  originalAmount: "834000.00",
  amount: "834000.00",
  contractDays: 365,
  completionDate: "2027-09-30",
  deliveryTerms: "Four quarterly preventive maintenance and calibration visits covering 64 bedside and transport patient monitors, with a calibration certificate per unit and corrective repair within 48 hours of a service call.",
  warranty: "Calibration traceable to national measurement standards; repaired parts warranted for 90 days.",
  endUserHead: ENGG_HEAD,
  signatures: signatureLadder({
    supplier: ["Ricardo Llanes", "Sales Manager, Mayon Medical Supplies Corporation"],
    head: [ENGG_HEAD.name, ENGG_HEAD.title],
    supplierAt: "2026-09-09T14:00:00+08:00",
  }),
  legalReview: { clearedAt: "2026-09-03T15:30:00+08:00", clearedByName: "Atty. Benjamin Cruz", notes: "Revised draft v2 addresses the liquidated damages clause and attaches the calibration schedule as Annex B." },
  performanceSecurity: [
    {
      id: `${PM}-ps1`,
      form: "bank_guarantee",
      issuer: "Albay Metro Savings Bank",
      referenceNo: "BG-2026-09-1201",
      amount: "41700.00",
      requiredAmount: "41700.00",
      receivedAt: "2026-09-04",
      validUntil: "2027-11-30",
      status: "validated",
      recordedById: PROCUREMENT_STAFF.id,
      recordedByName: PROCUREMENT_STAFF.name,
      validatedAt: "2026-09-05T09:45:00+08:00",
      validatedByName: "Rhea Salvador",
      validationNote: "Confirmed with the issuing bank's trade services desk (reference TSD-0905-017).",
    },
  ],
  ntp: null,
  milestones: ["2026-12-15", "2027-03-15", "2027-06-15", "2027-09-15"].map((due, index) =>
    milestone(`${PM}-m0${index + 1}`, index + 1, `Quarterly PM and calibration visit ${index + 1}`, "Preventive maintenance of 64 monitors, calibration certificates and a service report", due, "208500.00", "Mayon Medical (service) · Biomedical Engineering (acceptance)", "Quarterly from the NTP receipt date (estimated)"),
  ),
  ...EMPTY,
  versions: [],
  documents: [
    documentRef(`${PM}-doc1`, "CTR-2026-020 — Contract Draft v1.docx", "Contract draft", "2026-08-25T09:00:00+08:00", "Rhea Salvador", { status: "superseded", sizeKb: 181 }),
    documentRef(`${PM}-doc2`, "CTR-2026-020 — Contract Draft v2 (for signature).pdf", "Contract draft", "2026-09-02T10:00:00+08:00", "Rhea Salvador", { version: 2, sizeKb: 206 }),
    documentRef(`${PM}-doc3`, "Performance Security — Bank Guarantee BG-2026-09-1201.pdf", "Performance security", "2026-09-04T11:00:00+08:00", "Jonas Rivera", { sizeKb: 455, expiresAt: "2027-11-30" }),
  ],
  history: [
    historyEntry(`${PM}-h01`, "2026-08-25T09:00:00+08:00", "u-salvador", "Created contract draft from award AWD-2026-014", { code: "create", to: "draft" }),
    historyEntry(`${PM}-h02`, "2026-08-27T10:00:00+08:00", "u-salvador", "Submit for legal review", { code: "submit_legal", from: "draft", to: "legal_review" }),
    historyEntry(`${PM}-h03`, "2026-08-31T14:20:00+08:00", "u-cruz", "Return for revision", {
      code: "return_draft",
      from: "legal_review",
      to: "draft",
      reason: "Clause 7 must use the liquidated damages rate stated in the bidding documents, and the quarterly calibration schedule should be attached as Annex B.",
    }),
    historyEntry(`${PM}-h04`, "2026-09-02T10:00:00+08:00", "u-salvador", "Submit for legal review", { code: "submit_legal", from: "draft", to: "legal_review", note: "Revised draft v2 attached." }),
    historyEntry(`${PM}-h05`, "2026-09-03T15:30:00+08:00", "u-cruz", "Clear for signature", { code: "clear_legal", from: "legal_review", to: "for_signature" }),
    historyEntry(`${PM}-h06`, "2026-09-04T11:00:00+08:00", PROCUREMENT_STAFF.id, "Recorded performance security (bank guarantee)", { actorName: PROCUREMENT_STAFF.name, actorRole: "Procurement Unit" }),
    historyEntry(`${PM}-h07`, "2026-09-05T09:45:00+08:00", "u-salvador", "Validated performance security"),
    historyEntry(`${PM}-h08`, "2026-09-09T14:00:00+08:00", "u-salvador", "Recorded signature — Supplier's authorised representative", { note: "Ricardo Llanes signed the printed contract." }),
  ],
  createdAt: "2026-08-25T09:00:00+08:00",
  updatedAt: "2026-09-09T14:00:00+08:00",
};

// ------------------------------------------------------ Duty uniforms (draft)

const UNI = "ctr-2026-022";

export const UNIFORMS_CONTRACT: Contract = {
  id: UNI,
  status: "draft",
  number: "CTR-2026-022",
  title: "Nursing Service Duty Uniforms (450 Sets)",
  projectKey: null,
  awardId: "awd-2026-024",
  noaNo: "NOA-2026-015",
  activityId: "act-2026-024",
  activityRef: "BRHMC-SVP-2026-024",
  officeId: "off-nursing",
  supplierId: "sup-legazpilinen",
  category: "Linen & Garments",
  fundSource: FUND_MOOE,
  abc: "780000.00",
  originalAmount: "742500.00",
  amount: "742500.00",
  contractDays: 60,
  completionDate: "2026-11-30",
  deliveryTerms: "Delivery of 450 sets of duty uniforms (top and trousers) in the sizes on the Nursing Service's size list, individually packed and labelled per ward, within 60 calendar days of NTP receipt.",
  warranty: "Sets with defects in stitching, fabric or colour-fastness replaced within ten days of notice.",
  endUserHead: NURSING_HEAD,
  signatures: signatureLadder({ supplier: ["Luzviminda Ranola", "General Manager, Legazpi Hospital Linens and Garments Co."], head: [NURSING_HEAD.name, NURSING_HEAD.title] }),
  performanceSecurity: [],
  ntp: null,
  milestones: [
    milestone(`${UNI}-m01`, 1, "Delivery of 450 uniform sets", "450 sets packed and labelled per ward, with the size distribution report", "2026-11-30", "742500.00", "Legazpi Hospital Linens (delivery) · Nursing Service (acceptance)", "Within 60 calendar days of NTP receipt"),
  ],
  ...EMPTY,
  versions: [],
  documents: [],
  history: [
    historyEntry(`${UNI}-h01`, "2026-09-10T14:00:00+08:00", "u-salvador", "Created contract draft from award AWD-2026-024", { code: "create", to: "draft", note: "Contract draft document still to be attached." }),
  ],
  createdAt: "2026-09-10T14:00:00+08:00",
  updatedAt: "2026-09-10T14:00:00+08:00",
};
