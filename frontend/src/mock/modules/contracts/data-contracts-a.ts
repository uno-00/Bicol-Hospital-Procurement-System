import { documentRef, historyEntry } from "@/mock/seed-helpers";
import {
  FUND_MOOE,
  PROCUREMENT_STAFF,
  acceptedDelivery,
  milestone,
  monthLabel,
  originalVersion,
  payment,
  signatureLadder,
} from "./seed-builders";
import type { Contract, Delivery, Milestone } from "./types";

/**
 * The two long-running SPINE contracts: medical oxygen (implementing, NTP
 * 2 Feb 2026, 12 monthly milestones, one rejected-and-replaced delivery and a
 * no-cost time extension) and clinical chemistry reagents (closed out).
 */

// ------------------------------------------------------------ Oxygen

const OXY = "ctr-2026-003";
const OXY_RESPONSIBLE = "Albay Oxygen (delivery) · Nursing Service (receiving)";
const OXY_DUE = ["2026-02-10", "2026-03-10", "2026-04-10", "2026-05-10", "2026-06-10", "2026-07-10", "2026-08-10", "2026-09-10", "2026-10-10", "2026-11-10", "2026-12-10", "2027-01-10"];

const oxygenMilestones: Milestone[] = OXY_DUE.map((due, index) => {
  const sequence = index + 1;
  const item = milestone(
    `${OXY}-m${String(sequence).padStart(2, "0")}`,
    sequence,
    `Month ${sequence} — ${monthLabel(due)} supply`,
    "Liquid oxygen tank refill (10,000 L tank) and exchange of up to 120 Size H cylinders, with certificates of analysis",
    due,
    "499000.00",
    OXY_RESPONSIBLE,
  );

  // Variation VO-2026-003-01 moved the June delivery window by seven days.
  return sequence === 5 ? { ...item, dueDate: "2026-06-17", originalDueDate: "2026-06-10" } : item;
});

const oxyFindings = "Quantity verified against the delivery receipt; certificate of analysis on file (purity ≥ 99.5%); cylinder hydrostatic requalification dates and valve outlets checked.";

const oxygenDeliveries: Delivery[] = [
  acceptedDelivery({ id: `${OXY}-d01`, milestoneId: `${OXY}-m01`, drNo: "AOX-DR-26-0211", deliveredAt: "2026-02-09T08:30:00+08:00", description: "February supply — tank refill and cylinder exchange", quantity: "8,200 L liquid oxygen · 118 cylinders", receivedByName: "Grace Umali, RN", iarNo: "IAR-2026-0034", inspectedAt: "2026-02-09T14:00:00+08:00", acceptedAt: "2026-02-10T09:00:00+08:00", findings: oxyFindings }),
  acceptedDelivery({ id: `${OXY}-d02`, milestoneId: `${OXY}-m02`, drNo: "AOX-DR-26-0348", deliveredAt: "2026-03-09T08:15:00+08:00", description: "March supply — tank refill and cylinder exchange", quantity: "8,450 L liquid oxygen · 120 cylinders", receivedByName: "Grace Umali, RN", iarNo: "IAR-2026-0061", inspectedAt: "2026-03-09T13:30:00+08:00", acceptedAt: "2026-03-10T08:45:00+08:00", findings: oxyFindings }),
  {
    id: `${OXY}-d03`,
    milestoneId: `${OXY}-m03`,
    drNo: "AOX-DR-26-0467",
    deliveredAt: "2026-04-08T08:40:00+08:00",
    description: "April supply — tank refill and cylinder exchange",
    quantity: "8,100 L liquid oxygen · 120 cylinders",
    receivedByName: "Grace Umali, RN",
    recordedByName: "Rolando Mendoza",
    inspection: {
      iarNo: "IAR-2026-0088",
      inspectedAt: "2026-04-08T13:10:00+08:00",
      inspectorName: "Rolando Mendoza",
      result: "deficient",
      findings: "22 of 120 cylinders carried hydrostatic requalification stamps older than five years; 6 cylinders had valve outlets that do not fit the pin-index manifold.",
    },
    acceptance: {
      decision: "rejected",
      decidedAt: "2026-04-08T16:00:00+08:00",
      decidedByName: "Rolando Mendoza",
      reason: "Cylinder lot not compliant (lapsed hydrostatic requalification and non-matching valve outlets). Supplier instructed to replace the full April lot within three days under the replacement clause.",
    },
  },
  acceptedDelivery({ id: `${OXY}-d04`, milestoneId: `${OXY}-m03`, drNo: "AOX-DR-26-0481", deliveredAt: "2026-04-11T09:00:00+08:00", description: "April supply — replacement cylinder lot and re-verified tank refill", quantity: "8,100 L liquid oxygen · 120 cylinders (replacement lot)", receivedByName: "Grace Umali, RN", iarNo: "IAR-2026-0092", inspectedAt: "2026-04-11T14:00:00+08:00", acceptedAt: "2026-04-13T09:10:00+08:00", findings: "Replacement lot inspected cylinder by cylinder: all requalification dates within five years and all valve outlets compatible.", replacesDeliveryId: `${OXY}-d03` }),
  acceptedDelivery({ id: `${OXY}-d05`, milestoneId: `${OXY}-m04`, drNo: "AOX-DR-26-0590", deliveredAt: "2026-05-08T08:20:00+08:00", description: "May supply — tank refill and cylinder exchange", quantity: "8,300 L liquid oxygen · 120 cylinders", receivedByName: "Grace Umali, RN", iarNo: "IAR-2026-0117", inspectedAt: "2026-05-08T13:45:00+08:00", acceptedAt: "2026-05-11T08:30:00+08:00", findings: oxyFindings }),
  acceptedDelivery({ id: `${OXY}-d06`, milestoneId: `${OXY}-m05`, drNo: "AOX-DR-26-0712", deliveredAt: "2026-06-16T08:10:00+08:00", description: "June supply — delivered within the extended window (VO-2026-003-01)", quantity: "8,050 L liquid oxygen · 116 cylinders", receivedByName: "Grace Umali, RN", iarNo: "IAR-2026-0149", inspectedAt: "2026-06-16T14:20:00+08:00", acceptedAt: "2026-06-17T09:00:00+08:00", findings: oxyFindings }),
  acceptedDelivery({ id: `${OXY}-d07`, milestoneId: `${OXY}-m06`, drNo: "AOX-DR-26-0833", deliveredAt: "2026-07-09T08:30:00+08:00", description: "July supply — tank refill and cylinder exchange", quantity: "8,600 L liquid oxygen · 120 cylinders", receivedByName: "Grace Umali, RN", iarNo: "IAR-2026-0178", inspectedAt: "2026-07-09T13:30:00+08:00", acceptedAt: "2026-07-10T08:40:00+08:00", findings: oxyFindings }),
  acceptedDelivery({ id: `${OXY}-d08`, milestoneId: `${OXY}-m07`, drNo: "AOX-DR-26-0951", deliveredAt: "2026-08-07T08:25:00+08:00", description: "August supply — tank refill and cylinder exchange", quantity: "8,400 L liquid oxygen · 120 cylinders", receivedByName: "Grace Umali, RN", iarNo: "IAR-2026-0204", inspectedAt: "2026-08-07T14:00:00+08:00", acceptedAt: "2026-08-10T09:15:00+08:00", findings: oxyFindings }),
  {
    id: `${OXY}-d09`,
    milestoneId: `${OXY}-m08`,
    drNo: "AOX-DR-26-1069",
    deliveredAt: "2026-09-09T08:35:00+08:00",
    description: "September supply — tank refill and cylinder exchange",
    quantity: "8,350 L liquid oxygen · 120 cylinders",
    receivedByName: "Grace Umali, RN",
    recordedByName: "Rolando Mendoza",
    inspection: null,
    acceptance: null,
  },
];

export const OXYGEN_CONTRACT: Contract = {
  id: OXY,
  status: "implementing",
  number: "CTR-2026-003",
  title: "Supply and Delivery of Medical Oxygen (Liquid and Cylinders), 12 Months",
  projectKey: "oxygen",
  awardId: "awd-2026-001",
  noaNo: "NOA-2026-001",
  activityId: "act-2026-001",
  activityRef: "BRHMC-CB-2026-001",
  officeId: "off-nursing",
  supplierId: "sup-albayox",
  category: "Medical Gases",
  fundSource: FUND_MOOE,
  abc: "6200000.00",
  originalAmount: "5988000.00",
  amount: "5988000.00",
  contractDays: 365,
  startDate: "2026-02-02",
  completionDate: "2027-01-31",
  deliveryTerms: "Monthly refill of the 10,000-litre liquid oxygen tank and exchange of up to 120 Size H cylinders at the Central Oxygen Manifold and Central Supply Room on or before the 10th of each month; emergency cylinder deliveries within four hours of a call.",
  warranty: "Purity of at least 99.5% with a certificate of analysis per delivery; cylinders hydrostatically requalified within the last five years; non-compliant lots replaced within three days.",
  endUserHead: { name: "Leonora Bañez, RN", title: "Chief Nurse, Nursing Service" },
  signatures: signatureLadder({
    supplier: ["Rodel Magdaraog", "Operations Manager, Albay Oxygen and Industrial Gases, Inc."],
    head: ["Leonora Bañez, RN", "Chief Nurse, Nursing Service"],
    supplierAt: "2026-01-22T10:00:00+08:00",
    headAt: "2026-01-23T14:30:00+08:00",
    hopeAt: "2026-01-26T16:00:00+08:00",
  }),
  signedAt: "2026-01-26T16:00:00+08:00",
  legalReview: { clearedAt: "2026-01-21T15:00:00+08:00", clearedByName: "Atty. Benjamin Cruz", notes: "Consistent with the bidding documents, the winning bid and the Notice of Award." },
  performanceSecurity: [
    {
      id: `${OXY}-ps1`,
      form: "surety_bond",
      issuer: "Bicolandia Surety and Insurance Corporation",
      referenceNo: "PSB-26-004417",
      amount: "1796400.00",
      requiredAmount: "1796400.00",
      receivedAt: "2026-01-20",
      validUntil: "2027-03-31",
      status: "validated",
      recordedById: PROCUREMENT_STAFF.id,
      recordedByName: PROCUREMENT_STAFF.name,
      validatedAt: "2026-01-21T10:00:00+08:00",
      validatedByName: "Rhea Salvador",
      validationNote: "Authenticity confirmed with the issuing surety's Legazpi branch (confirmation letter BSIC-LGP-2026-0031).",
    },
  ],
  ntp: { number: "NTP-2026-002", issuedAt: "2026-02-02T09:00:00+08:00", issuedByName: "Dr. Victoria Lim", contractDays: 365, receivedAt: "2026-02-02T15:30:00+08:00", receivedBy: "Rodel Magdaraog, Operations Manager", receiptRecordedByName: "Rhea Salvador" },
  milestones: oxygenMilestones,
  deliveries: oxygenDeliveries,
  payments: [
    payment({ id: `${OXY}-p01`, deliveryId: `${OXY}-d01`, billingRef: "AOX-SI-26-0211", amount: "499000.00", status: "paid_recorded", processingAt: "2026-02-12T10:00:00+08:00", voucherAt: "2026-02-20T15:00:00+08:00", paidAt: "2026-03-02T11:00:00+08:00", dvNo: "DV-2026-02-0418", paidRef: "LDDAP-ADA 2026-03-0112" }),
    payment({ id: `${OXY}-p02`, deliveryId: `${OXY}-d02`, billingRef: "AOX-SI-26-0348", amount: "499000.00", status: "paid_recorded", processingAt: "2026-03-12T10:00:00+08:00", voucherAt: "2026-03-23T14:00:00+08:00", paidAt: "2026-04-01T10:30:00+08:00", dvNo: "DV-2026-03-0611", paidRef: "LDDAP-ADA 2026-04-0087" }),
    payment({ id: `${OXY}-p03`, deliveryId: `${OXY}-d04`, billingRef: "AOX-SI-26-0481", amount: "499000.00", status: "paid_recorded", processingAt: "2026-04-15T09:30:00+08:00", voucherAt: "2026-04-24T15:30:00+08:00", paidAt: "2026-05-05T10:00:00+08:00", dvNo: "DV-2026-04-0795", paidRef: "LDDAP-ADA 2026-05-0103" }),
    payment({ id: `${OXY}-p04`, deliveryId: `${OXY}-d05`, billingRef: "AOX-SI-26-0590", amount: "499000.00", status: "paid_recorded", processingAt: "2026-05-13T10:00:00+08:00", voucherAt: "2026-05-22T14:30:00+08:00", paidAt: "2026-06-02T11:15:00+08:00", dvNo: "DV-2026-05-0962", paidRef: "LDDAP-ADA 2026-06-0121" }),
    payment({ id: `${OXY}-p05`, deliveryId: `${OXY}-d06`, billingRef: "AOX-SI-26-0712", amount: "499000.00", status: "paid_recorded", processingAt: "2026-06-19T09:45:00+08:00", voucherAt: "2026-06-29T15:00:00+08:00", paidAt: "2026-07-07T10:20:00+08:00", dvNo: "DV-2026-06-1188", paidRef: "LDDAP-ADA 2026-07-0098" }),
    payment({ id: `${OXY}-p06`, deliveryId: `${OXY}-d07`, billingRef: "AOX-SI-26-0833", amount: "499000.00", status: "voucher_prepared", processingAt: "2026-07-13T10:10:00+08:00", voucherAt: "2026-08-28T14:00:00+08:00", dvNo: "DV-2026-08-1402" }),
    payment({ id: `${OXY}-p07`, deliveryId: `${OXY}-d08`, billingRef: "AOX-SI-26-0951", amount: "499000.00", status: "processing", processingAt: "2026-08-14T09:30:00+08:00" }),
  ],
  versions: [
    originalVersion("5988000.00", "2027-01-31", "2026-01-26T16:00:00+08:00", false),
    { version: 2, basis: "Variation VO-2026-003-01 — no-cost time extension of the June 2026 delivery", amount: "5988000.00", completionDate: "2027-01-31", effectiveAt: "2026-05-29T10:00:00+08:00", recordedByName: "Rhea Salvador", current: true },
  ],
  variations: [
    {
      id: `${OXY}-vo1`,
      number: "VO-2026-003-01",
      version: 2,
      type: "time_extension",
      title: "No-cost extension of the June 2026 delivery window by seven days",
      reason: "The supplier's air separation plant was shut down from 1 to 12 June 2026 for its statutory annual safety inspection. Emergency cylinder deliveries continued from the supplier's Naga depot throughout the shutdown.",
      costImpact: "0.00",
      timeImpactDays: 7,
      milestoneIds: [`${OXY}-m05`],
      extendsCompletion: false,
      authorityRef: "HoPE approval on Procurement Unit memorandum PU-MEMO-2026-0118",
      approvedAt: "2026-05-28",
      approvedByName: "Dr. Victoria Lim",
      recordedAt: "2026-05-29T10:00:00+08:00",
      recordedByName: "Rhea Salvador",
    },
  ],
  closeout: null,
  rating: null,
  philgepsNotice: { reference: "PhilGEPS contract and NTP posting ref. 2026-02-0064", recordedAt: "2026-02-04T09:00:00+08:00", recordedByName: "Carmela De Guzman" },
  documents: [
    documentRef(`${OXY}-doc1`, "CTR-2026-003 — Contract Draft.docx", "Contract draft", "2026-01-19T09:00:00+08:00", "Rhea Salvador", { status: "superseded", sizeKb: 188 }),
    documentRef(`${OXY}-doc2`, "CTR-2026-003 — Signed Contract.pdf", "Signed contract", "2026-01-26T17:00:00+08:00", "Rhea Salvador", { sizeKb: 2240 }),
    documentRef(`${OXY}-doc3`, "Performance Security — Surety Bond PSB-26-004417.pdf", "Performance security", "2026-01-20T11:00:00+08:00", "Jonas Rivera", { sizeKb: 640, expiresAt: "2027-03-31" }),
    documentRef(`${OXY}-doc4`, "NTP-2026-002 — Notice to Proceed (received).pdf", "Notice to Proceed", "2026-02-02T16:00:00+08:00", "Rhea Salvador", { sizeKb: 156 }),
    documentRef(`${OXY}-doc5`, "VO-2026-003-01 — Approved Time Extension.pdf", "Variation", "2026-05-29T10:00:00+08:00", "Rhea Salvador", { sizeKb: 302 }),
    documentRef(`${OXY}-doc6`, "IAR-2026-0088 — Rejected April Lot.pdf", "Inspection and Acceptance Report", "2026-04-08T16:00:00+08:00", "Rolando Mendoza", { sizeKb: 410 }),
  ],
  history: [
    historyEntry(`${OXY}-h01`, "2026-01-19T09:00:00+08:00", "u-salvador", "Created contract draft from award AWD-2026-001", { code: "create", to: "draft" }),
    historyEntry(`${OXY}-h02`, "2026-01-20T11:00:00+08:00", PROCUREMENT_STAFF.id, "Recorded performance security (surety bond)", { actorName: PROCUREMENT_STAFF.name, actorRole: "Procurement Unit", note: "Surety bond PSB-26-004417 for ₱1,796,400.00." }),
    historyEntry(`${OXY}-h03`, "2026-01-20T15:00:00+08:00", "u-salvador", "Submit for legal review", { code: "submit_legal", from: "draft", to: "legal_review" }),
    historyEntry(`${OXY}-h04`, "2026-01-21T10:00:00+08:00", "u-salvador", "Validated performance security", { note: "Confirmed with the issuing surety." }),
    historyEntry(`${OXY}-h05`, "2026-01-21T15:00:00+08:00", "u-cruz", "Clear for signature", { code: "clear_legal", from: "legal_review", to: "for_signature" }),
    historyEntry(`${OXY}-h06`, "2026-01-22T10:00:00+08:00", "u-salvador", "Recorded signature — Supplier's authorised representative", { note: "Rodel Magdaraog signed the printed contract." }),
    historyEntry(`${OXY}-h07`, "2026-01-23T14:30:00+08:00", "u-salvador", "Recorded signature — End-user head", { note: "Leonora Bañez, RN signed the printed contract." }),
    historyEntry(`${OXY}-h08`, "2026-01-26T16:00:00+08:00", "u-lim", "Sign as HoPE", { code: "sign_hope", from: "for_signature", to: "signed" }),
    historyEntry(`${OXY}-h09`, "2026-02-02T09:00:00+08:00", "u-lim", "Issue Notice to Proceed", { code: "issue_ntp", from: "signed", to: "ntp_issued", note: "NTP-2026-002 issued." }),
    historyEntry(`${OXY}-h10`, "2026-02-02T15:30:00+08:00", "u-salvador", "Recorded supplier's receipt of the NTP", { note: "Received by Rodel Magdaraog; contract time starts 2 Feb 2026." }),
    historyEntry(`${OXY}-h11`, "2026-02-03T08:00:00+08:00", "u-salvador", "Start implementation", { code: "start_implementation", from: "ntp_issued", to: "implementing" }),
    historyEntry(`${OXY}-h12`, "2026-04-08T16:00:00+08:00", "u-mendoza", "Rejected delivery AOX-DR-26-0467", { reason: "Cylinder lot not compliant (lapsed hydrostatic requalification and non-matching valve outlets)." }),
    historyEntry(`${OXY}-h13`, "2026-04-13T09:10:00+08:00", "u-mendoza", "Accepted replacement delivery AOX-DR-26-0481", { note: "IAR-2026-0092." }),
    historyEntry(`${OXY}-h14`, "2026-05-29T10:00:00+08:00", "u-salvador", "Recorded variation VO-2026-003-01 (contract version 2)", { note: "No-cost seven-day extension of the June delivery. Version 1 preserved." }),
    historyEntry(`${OXY}-h15`, "2026-09-09T10:15:00+08:00", "u-mendoza", "Recorded delivery AOX-DR-26-1069", { note: "September supply awaiting inspection." }),
  ],
  createdAt: "2026-01-19T09:00:00+08:00",
  updatedAt: "2026-09-09T10:15:00+08:00",
};

// ---------------------------------------------------------- Reagents

const REA = "ctr-2026-002";
const REA_RESPONSIBLE = "Bicol Diagnostics (delivery) · Clinical Laboratory (receiving)";
const REA_PLAN: Array<[string, string, string, string, string]> = [
  ["2026-01-29", "519800.00", "2026-01-28T09:00:00+08:00", "IAR-2026-0012", "2026-01-29T10:00:00+08:00"],
  ["2026-02-06", "519800.00", "2026-02-05T09:30:00+08:00", "IAR-2026-0029", "2026-02-06T09:30:00+08:00"],
  ["2026-03-06", "519800.00", "2026-03-06T08:45:00+08:00", "IAR-2026-0055", "2026-03-09T09:00:00+08:00"],
  ["2026-04-08", "519800.00", "2026-04-07T09:15:00+08:00", "IAR-2026-0086", "2026-04-08T10:00:00+08:00"],
  ["2026-05-08", "519800.00", "2026-05-08T08:30:00+08:00", "IAR-2026-0114", "2026-05-11T09:30:00+08:00"],
  ["2026-06-05", "519750.00", "2026-06-04T09:00:00+08:00", "IAR-2026-0141", "2026-06-05T10:00:00+08:00"],
];

const reagentMilestones = REA_PLAN.map(([due, amount], index) =>
  milestone(`${REA}-m0${index + 1}`, index + 1, `${monthLabel(due)} delivery`, "Clinical chemistry reagents, calibrators, controls and consumables per the monthly requisition", due, amount, REA_RESPONSIBLE),
);

const reagentDeliveries = REA_PLAN.map(([due, , deliveredAt, iarNo, acceptedAt], index) =>
  acceptedDelivery({
    id: `${REA}-d0${index + 1}`,
    milestoneId: `${REA}-m0${index + 1}`,
    drNo: `BDX-DR-2026-${String(41 + index * 37).padStart(4, "0")}`,
    deliveredAt,
    description: `${monthLabel(due)} reagent lot, cold chain maintained`,
    quantity: `${118 + index * 3} line items`,
    receivedByName: "Dr. Andrea Villanueva",
    iarNo,
    inspectedAt: deliveredAt.replace(/T\d{2}:\d{2}/, "T14:00"),
    acceptedAt,
    findings: "Quantities and lot numbers verified; data-logger readings within 2–8 °C throughout transport; remaining shelf life above nine months.",
  }),
);

/** [processing, voucher prepared, paid per Accounting records, DV no., LDDAP-ADA ref.] per monthly lot. */
const REA_PAYMENTS: Array<[string, string, string, string, string]> = [
  ["2026-02-02", "2026-02-11", "2026-02-19", "DV-2026-02-0304", "LDDAP-ADA 2026-02-0041"],
  ["2026-02-09", "2026-02-18", "2026-03-03", "DV-2026-02-0361", "LDDAP-ADA 2026-03-0048"],
  ["2026-03-11", "2026-03-20", "2026-04-02", "DV-2026-03-0418", "LDDAP-ADA 2026-04-0055"],
  ["2026-04-13", "2026-04-22", "2026-05-04", "DV-2026-04-0475", "LDDAP-ADA 2026-05-0062"],
  ["2026-05-13", "2026-05-22", "2026-06-03", "DV-2026-05-0532", "LDDAP-ADA 2026-06-0069"],
  ["2026-06-09", "2026-06-18", "2026-07-02", "DV-2026-06-0589", "LDDAP-ADA 2026-07-0076"],
];

const reagentPayments = REA_PLAN.map(([, amount], index) => {
  const [processing, voucher, paid, dvNo, paidRef] = REA_PAYMENTS[index];

  return payment({
    id: `${REA}-p0${index + 1}`,
    deliveryId: `${REA}-d0${index + 1}`,
    billingRef: `BDX-SI-2026-${String(212 + index * 41).padStart(4, "0")}`,
    amount,
    status: "paid_recorded",
    processingAt: `${processing}T10:00:00+08:00`,
    voucherAt: `${voucher}T14:00:00+08:00`,
    paidAt: `${paid}T10:30:00+08:00`,
    dvNo,
    paidRef,
  });
});

export const REAGENTS_CONTRACT: Contract = {
  id: REA,
  status: "closed",
  number: "CTR-2026-002",
  title: "Clinical Chemistry Reagents and Consumables (January–June 2026)",
  projectKey: "reagents",
  awardId: "awd-2026-002",
  noaNo: "NOA-2026-002",
  activityId: "act-2026-002",
  activityRef: "BRHMC-CB-2026-002",
  officeId: "off-path",
  supplierId: "sup-bicoldx",
  category: "Laboratory Reagents",
  fundSource: FUND_MOOE,
  abc: "3250000.00",
  originalAmount: "3118750.00",
  amount: "3118750.00",
  contractDays: 163,
  startDate: "2026-01-19",
  completionDate: "2026-06-30",
  deliveryTerms: "Monthly deliveries of clinical chemistry reagents, calibrators, controls and consumables to the Clinical Laboratory with the cold chain maintained at 2–8 °C, on or before the 5th working day of each month.",
  warranty: "Minimum remaining shelf life of nine months on delivery; any lot failing internal quality control replaced within 48 hours.",
  endUserHead: { name: "Dr. Andrea Villanueva", title: "Head, Department of Pathology and Laboratory Medicine" },
  signatures: signatureLadder({
    supplier: ["Jerome Sy", "Key Accounts Manager, Bicol Diagnostics Solutions, Inc."],
    head: ["Dr. Andrea Villanueva", "Head, Department of Pathology and Laboratory Medicine"],
    supplierAt: "2026-01-14T10:00:00+08:00",
    headAt: "2026-01-14T15:00:00+08:00",
    hopeAt: "2026-01-15T11:00:00+08:00",
  }),
  signedAt: "2026-01-15T11:00:00+08:00",
  legalReview: { clearedAt: "2026-01-13T16:30:00+08:00", clearedByName: "Atty. Benjamin Cruz", notes: "Consistent with the bidding documents, the winning bid and the Notice of Award." },
  performanceSecurity: [
    {
      id: `${REA}-ps1`,
      form: "cash",
      issuer: "Bicol Development Savings Bank (manager's check)",
      referenceNo: "MC-0048812",
      amount: "155937.50",
      requiredAmount: "155937.50",
      receivedAt: "2026-01-13",
      validUntil: "2026-09-30",
      status: "released",
      recordedById: PROCUREMENT_STAFF.id,
      recordedByName: PROCUREMENT_STAFF.name,
      validatedAt: "2026-01-14T09:30:00+08:00",
      validatedByName: "Rhea Salvador",
      validationNote: "Manager's check cleared with the issuing bank.",
      releasedAt: "2026-07-31T10:00:00+08:00",
      releasedByName: "Rhea Salvador",
    },
  ],
  ntp: { number: "NTP-2026-001", issuedAt: "2026-01-19T09:00:00+08:00", issuedByName: "Dr. Victoria Lim", contractDays: 163, receivedAt: "2026-01-19T14:00:00+08:00", receivedBy: "Jerome Sy, Key Accounts Manager", receiptRecordedByName: "Rhea Salvador" },
  milestones: reagentMilestones,
  deliveries: reagentDeliveries,
  payments: reagentPayments,
  versions: [originalVersion("3118750.00", "2026-06-30", "2026-01-15T11:00:00+08:00")],
  variations: [],
  completedAt: "2026-06-30T16:00:00+08:00",
  closeout: {
    confirmed: ["final_iar", "security_release", "warranty", "records"],
    remarks: "All six monthly deliveries accepted without deficiencies. The manager's check performance security was released on 31 July 2026 after the supplier's warranty undertaking for the June lot was received.",
    preparedAt: "2026-07-29T15:00:00+08:00",
    preparedByName: "Rhea Salvador",
  },
  closedAt: "2026-07-31T11:00:00+08:00",
  rating: {
    scores: { quality: 5, timeliness: 4, compliance: 5, responsiveness: 4 },
    overall: "4.60",
    comments: "Consistently good reagent quality with no quality-control failures. Two deliveries arrived a day late because of typhoon-related road closures; the supplier informed the laboratory in advance both times.",
    ratedAt: "2026-07-20T10:30:00+08:00",
    ratedById: "u-villanueva",
    ratedByName: "Dr. Andrea Villanueva",
  },
  philgepsNotice: { reference: "PhilGEPS contract and NTP posting ref. 2026-01-0151", recordedAt: "2026-01-21T09:00:00+08:00", recordedByName: "Carmela De Guzman" },
  documents: [
    documentRef(`${REA}-doc1`, "CTR-2026-002 — Signed Contract.pdf", "Signed contract", "2026-01-15T12:00:00+08:00", "Rhea Salvador", { sizeKb: 1980 }),
    documentRef(`${REA}-doc2`, "NTP-2026-001 — Notice to Proceed (received).pdf", "Notice to Proceed", "2026-01-19T15:00:00+08:00", "Rhea Salvador", { sizeKb: 150 }),
    documentRef(`${REA}-doc3`, "Final IAR — June 2026 Lot (IAR-2026-0141).pdf", "Inspection and Acceptance Report", "2026-06-05T11:00:00+08:00", "Rolando Mendoza", { sizeKb: 388 }),
    documentRef(`${REA}-doc4`, "Certificate of Completion — CTR-2026-002.pdf", "Completion evidence", "2026-06-30T16:00:00+08:00", "Rhea Salvador", { sizeKb: 204 }),
    documentRef(`${REA}-doc5`, "Close-out Report — CTR-2026-002.pdf", "Close-out report", "2026-07-31T11:00:00+08:00", "Rhea Salvador", { sizeKb: 356 }),
  ],
  history: [
    historyEntry(`${REA}-h01`, "2026-01-13T10:00:00+08:00", "u-salvador", "Created contract draft from award AWD-2026-002", { code: "create", to: "draft" }),
    historyEntry(`${REA}-h02`, "2026-01-13T11:00:00+08:00", "u-salvador", "Submit for legal review", { code: "submit_legal", from: "draft", to: "legal_review" }),
    historyEntry(`${REA}-h03`, "2026-01-13T16:30:00+08:00", "u-cruz", "Clear for signature", { code: "clear_legal", from: "legal_review", to: "for_signature" }),
    historyEntry(`${REA}-h04`, "2026-01-14T15:00:00+08:00", "u-salvador", "Recorded signatures — Supplier's authorised representative and End-user head", { note: "Signed copies received the same day." }),
    historyEntry(`${REA}-h05`, "2026-01-15T11:00:00+08:00", "u-lim", "Sign as HoPE", { code: "sign_hope", from: "for_signature", to: "signed" }),
    historyEntry(`${REA}-h06`, "2026-01-19T09:00:00+08:00", "u-lim", "Issue Notice to Proceed", { code: "issue_ntp", from: "signed", to: "ntp_issued", note: "NTP-2026-001 issued." }),
    historyEntry(`${REA}-h07`, "2026-01-19T16:00:00+08:00", "u-salvador", "Start implementation", { code: "start_implementation", from: "ntp_issued", to: "implementing" }),
    historyEntry(`${REA}-h08`, "2026-06-30T16:00:00+08:00", "u-salvador", "Record completion", { code: "record_completion", from: "implementing", to: "completed" }),
    historyEntry(`${REA}-h09`, "2026-07-20T10:30:00+08:00", "u-villanueva", "Recorded supplier performance rating (4.60 / 5)"),
    historyEntry(`${REA}-h10`, "2026-07-29T15:00:00+08:00", "u-salvador", "Prepared close-out checklist"),
    historyEntry(`${REA}-h11`, "2026-07-31T10:00:00+08:00", "u-salvador", "Released performance security MC-0048812"),
    historyEntry(`${REA}-h12`, "2026-07-31T11:00:00+08:00", "u-salvador", "Record close-out", { code: "close_out", from: "completed", to: "closed" }),
  ],
  createdAt: "2026-01-13T10:00:00+08:00",
  updatedAt: "2026-07-31T11:00:00+08:00",
};
