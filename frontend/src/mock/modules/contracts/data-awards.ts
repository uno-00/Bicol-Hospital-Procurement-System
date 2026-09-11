import { documentRef, historyEntry } from "@/mock/seed-helpers";
import type { HistoryEntry } from "@/mock/types";
import { CONFLICT_CHECKLIST } from "./config";
import type { Award, AwardStatus, ConflictCheck, ConflictCheckItem } from "./types";

/**
 * Award seed data. The five FY 2026 SPINE awards use the exact ids and numbers
 * from src/mock/spine.ts; six smaller FY 2026 procurements outside the fifteen
 * tracked projects complete the picture (every award status is represented).
 */

const MOOE = "GAA 2026 — Maintenance and Other Operating Expenses";
const CO = "GAA 2026 — Capital Outlay";
const RHI = "Retained Hospital Income 2026";

const BENEFICIAL_OWNERS: Record<string, string> = {
  "sup-isarog": "Sole proprietorship; the proprietor is the only beneficial owner. No match with BRHMC personnel records.",
  "sup-pacific": "Three beneficial owners declared; none matched BRHMC personnel records.",
  "sup-tabaco": "Two beneficial owners declared; none matched BRHMC personnel records.",
  "sup-albayox": "Beneficial owners declared through the parent company; none matched BRHMC personnel records.",
  "sup-bicoldx": "Four beneficial owners declared; none matched BRHMC personnel records.",
  "sup-mayon": "Two beneficial owners declared; none matched BRHMC personnel records.",
  "sup-legazpilinen": "Partnership; both partners declared. No match with BRHMC personnel records.",
  "sup-bulusan": "Two beneficial owners declared; no match with BRHMC personnel records.",
};

function clearItems(supplierId: string, overrides: Record<string, Omit<ConflictCheckItem, "code">> = {}): ConflictCheckItem[] {
  return CONFLICT_CHECKLIST.map((item) => {
    const override = overrides[item.code];

    if (override) {
      return { code: item.code, ...override };
    }

    return { code: item.code, answer: "clear" as const, note: item.code === "bo_declared" ? BENEFICIAL_OWNERS[supplierId] : undefined };
  });
}

type AwardBase = Omit<
  Award,
  "status" | "history" | "createdAt" | "updatedAt" | "conflictChecks" | "documents" | "approvedAt" | "approvedByName" | "declinedAt" | "declinedByName" | "declineReason" | "noaNo" | "noaIssuedAt" | "noaIssuedByName" | "noaReceivedAt" | "noaReceivedBy" | "contractId" | "philgepsNotice"
>;

interface AwardFlow {
  conflictAt: string;
  conflictItems?: ConflictCheckItem[];
  conflictConclusion?: ConflictCheck["conclusion"];
  conflictRemarks?: string;
  approvedAt?: string;
  decisionNote?: string;
  declinedAt?: string;
  declineReason?: string;
  noaNo?: string;
  noaAt?: string;
  receivedAt?: string;
  receivedBy?: string;
  philgeps?: { reference: string; at: string };
  contractId?: string;
  contractAt?: string;
}

function makeAward(base: AwardBase, flow: AwardFlow): Award {
  const id = base.id;
  const status: AwardStatus = flow.declinedAt ? "declined" : flow.noaAt ? "noa_issued" : flow.approvedAt ? "approved" : "recommended";
  const history: HistoryEntry[] = [
    historyEntry(`${id}-h1`, base.recommendedAt, "u-deguzman", "Prepared award recommendation", {
      code: "prepare",
      to: "recommended",
      note: `${base.bacResolutionNo} dated ${base.bacResolutionDate} recorded as the basis of the recommendation.`,
    }),
    historyEntry(`${id}-h2`, flow.conflictAt, "u-cruz", "Recorded conflict-of-interest and beneficial-ownership check", {
      note: flow.conflictConclusion === "conflict_found" ? "Issue found — see the check for details." : "No conflict or ownership issue found.",
    }),
  ];

  if (flow.approvedAt) {
    history.push(historyEntry(`${id}-h3`, flow.approvedAt, "u-lim", "Approve award", { code: "approve", from: "recommended", to: "approved", note: flow.decisionNote }));
  }

  if (flow.declinedAt) {
    history.push(historyEntry(`${id}-h3`, flow.declinedAt, "u-lim", "Decline award", { code: "decline", from: "recommended", to: "declined", reason: flow.declineReason }));
  }

  if (flow.noaAt) {
    history.push(historyEntry(`${id}-h4`, flow.noaAt, "u-lim", "Issue Notice of Award", { code: "issue_noa", from: "approved", to: "noa_issued", note: `${flow.noaNo} issued.` }));
  }

  if (flow.receivedAt) {
    history.push(historyEntry(`${id}-h5`, flow.receivedAt, "u-deguzman", "Recorded supplier's receipt of the Notice of Award", { note: `Conforme signed by ${flow.receivedBy}.` }));
  }

  if (flow.philgeps) {
    history.push(historyEntry(`${id}-h6`, flow.philgeps.at, "u-deguzman", "Recorded PhilGEPS award notice reference", { note: `${flow.philgeps.reference} — recorded by staff, not transmitted by the system.` }));
  }

  if (flow.contractAt) {
    history.push(historyEntry(`${id}-h7`, flow.contractAt, "u-salvador", "Contract prepared from this award", { note: "Contract record created by the Procurement Unit." }));
  }

  const check: ConflictCheck = {
    id: `${id}-coi-1`,
    version: 1,
    recordedAt: flow.conflictAt,
    recordedById: "u-cruz",
    recordedByName: "Atty. Benjamin Cruz",
    items: flow.conflictItems ?? clearItems(base.supplierId),
    conclusion: flow.conflictConclusion ?? "no_conflict",
    remarks: flow.conflictRemarks ?? "Checked against the supplier record, the declared beneficial owners, and the BAC, TWG and Secretariat composition for this procurement.",
  };

  const reference = base.activityRef;
  const documents = [
    documentRef(`${id}-d1`, `${base.bacResolutionNo.replace("BAC Resolution No. ", "BAC Resolution ")} — Recommending Award.pdf`, "BAC resolution", base.recommendedAt, "Carmela De Guzman", { sizeKb: 386 }),
    documentRef(`${id}-d2`, `Abstract of Bids — ${reference}.xlsx`, "Abstract of bids", base.recommendedAt, "Carmela De Guzman", { sizeKb: 74 }),
    documentRef(`${id}-d3`, `Post-Qualification Report — ${reference}.pdf`, "Post-qualification report", `${base.postQualification.completedAt}T16:00:00+08:00`, base.postQualification.leadName, { sizeKb: 1210 }),
    documentRef(`${id}-d4`, `Conflict-of-Interest and Beneficial Ownership Check — ${reference}.pdf`, "Conflict-of-interest check", flow.conflictAt, "Atty. Benjamin Cruz", { sizeKb: 212 }),
  ];

  if (flow.noaAt && flow.noaNo) {
    documents.push(documentRef(`${id}-d5`, `${flow.noaNo} — Notice of Award.pdf`, "Notice of Award", flow.noaAt, "Dr. Victoria Lim", { sizeKb: 148 }));
  }

  if (flow.receivedAt && flow.noaNo) {
    documents.push(documentRef(`${id}-d6`, `${flow.noaNo} — Conforme (signed copy).pdf`, "NOA conforme", flow.receivedAt, "Carmela De Guzman", { sizeKb: 522 }));
  }

  const timestamps = history.map((entry) => entry.at).sort();

  return {
    ...base,
    status,
    conflictChecks: [check],
    approvedAt: flow.approvedAt,
    approvedByName: flow.approvedAt ? "Dr. Victoria Lim" : undefined,
    decisionNote: flow.decisionNote,
    declinedAt: flow.declinedAt,
    declinedByName: flow.declinedAt ? "Dr. Victoria Lim" : undefined,
    declineReason: flow.declineReason,
    noaNo: flow.noaNo,
    noaIssuedAt: flow.noaAt,
    noaIssuedByName: flow.noaAt ? "Dr. Victoria Lim" : undefined,
    noaReceivedAt: flow.receivedAt,
    noaReceivedBy: flow.receivedBy,
    philgepsNotice: flow.philgeps ? { reference: flow.philgeps.reference, recordedAt: flow.philgeps.at, recordedByName: "Carmela De Guzman" } : undefined,
    contractId: flow.contractId,
    documents,
    history,
    createdAt: base.recommendedAt,
    updatedAt: timestamps[timestamps.length - 1],
  };
}

const NONE = { status: "none" as const };

export const AWARDS: Award[] = [
  makeAward(
    {
      id: "awd-2026-031", number: "AWD-2026-031", title: "Personal Protective Equipment (Q4 Replenishment)", projectKey: "ppe",
      activityId: "act-2026-031", activityRef: "BRHMC-SVP-2026-031", prNo: "PR-2026-0047", officeId: "off-nursing", category: "Medical Supplies",
      modeLabel: "Negotiated — Small Value Procurement", fundSource: MOOE, abc: "980000.00", amount: "912500.00", supplierId: "sup-isarog",
      openingDate: "2026-08-27T14:00:00+08:00",
      bids: [
        { supplierId: "sup-isarog", bidAmount: "912500.00", calculatedAmount: "912500.00", rank: 1, outcome: "recommended" },
        { supplierId: "sup-mayon", bidAmount: "948000.00", calculatedAmount: "948000.00", rank: 2, outcome: "responsive" },
        { supplierId: "sup-pacific", bidAmount: "969750.00", calculatedAmount: "967250.00", rank: 3, outcome: "responsive", note: "Arithmetic correction on item 4 (unit price × quantity) applied per the bidding rules." },
      ],
      postQualification: { completedAt: "2026-09-01", leadName: "Mark Anthony Reyes", summary: "Passed. Legal, technical and financial documents verified; the N95 respirators and isolation gowns submitted for verification conformed to the specifications; FDA product registrations confirmed." },
      bacResolutionNo: "BAC Resolution No. 2026-118", bacResolutionDate: "2026-09-02",
      recommendation: "The BAC recommends award of the contract to Isarog Biomedical Trading, the bidder with the Lowest Calculated and Responsive Quotation, at ₱912,500.00 — ₱67,500.00 (6.9%) below the ABC. Delivery within 15 calendar days of the NTP to the Central Supply Room.",
      recommendedAt: "2026-09-03T09:30:00+08:00", recommendedByName: "Carmela De Guzman", protest: NONE,
    },
    { conflictAt: "2026-09-09T10:40:00+08:00" },
  ),
  makeAward(
    {
      id: "awd-2026-009", number: "AWD-2026-009", title: "Replenishment of Major Surgical Instrument Sets", projectKey: "surgical",
      activityId: "act-2026-009", activityRef: "BRHMC-CB-2026-009", prNo: "PR-2026-0038", officeId: "off-surg", category: "Surgical Instruments",
      modeLabel: "Competitive Bidding", fundSource: MOOE, abc: "2150000.00", amount: "2087400.00", supplierId: "sup-pacific",
      openingDate: "2026-07-07T10:30:00+08:00",
      bids: [
        { supplierId: "sup-pacific", bidAmount: "2087400.00", calculatedAmount: "2087400.00", rank: 1, outcome: "recommended" },
        { supplierId: "sup-isarog", bidAmount: "2112000.00", calculatedAmount: "2112000.00", rank: 2, outcome: "responsive" },
        { supplierId: "sup-mayon", bidAmount: "2139500.00", calculatedAmount: "2139500.00", rank: 3, outcome: "responsive" },
      ],
      postQualification: { completedAt: "2026-08-12", leadName: "Mark Anthony Reyes", summary: "Passed. Instruments submitted for verification were inspected by the Department of Surgery and found compliant (surgical-grade stainless steel, ISO 13485 certified manufacturer)." },
      bacResolutionNo: "BAC Resolution No. 2026-108", bacResolutionDate: "2026-08-18",
      recommendation: "The BAC recommends award to Pacific Healthcare Distributors Co., the Lowest Calculated and Responsive Bid, at ₱2,087,400.00 — ₱62,600.00 (2.9%) below the ABC.",
      recommendedAt: "2026-08-19T09:30:00+08:00", recommendedByName: "Carmela De Guzman", protest: NONE,
    },
    {
      conflictAt: "2026-08-25T11:15:00+08:00", approvedAt: "2026-08-28T09:40:00+08:00", noaNo: "NOA-2026-014", noaAt: "2026-09-02T10:00:00+08:00",
      receivedAt: "2026-09-03T14:20:00+08:00", receivedBy: "Angela Dimaculangan, Government Sales Head",
      philgeps: { reference: "PhilGEPS award notice ref. 2026-09-0457", at: "2026-09-04T09:00:00+08:00" }, contractId: "ctr-2026-021", contractAt: "2026-09-04T08:30:00+08:00",
    },
  ),
  makeAward(
    {
      id: "awd-2026-007", number: "AWD-2026-007", title: "CT Scanner Preventive Maintenance and Repair Services (12 Months)", projectKey: "ctmaint",
      activityId: "act-2026-007", activityRef: "BRHMC-CB-2026-007", prNo: "PR-2026-0033", officeId: "off-rad", category: "Maintenance Services",
      modeLabel: "Competitive Bidding", fundSource: MOOE, abc: "1450000.00", amount: "1398000.00", supplierId: "sup-tabaco",
      openingDate: "2026-06-16T10:30:00+08:00",
      bids: [
        { supplierId: "sup-tabaco", bidAmount: "1398000.00", calculatedAmount: "1398000.00", rank: 1, outcome: "recommended" },
        { supplierId: "sup-mayon", bidAmount: "1436000.00", calculatedAmount: "1436000.00", rank: 2, outcome: "responsive" },
      ],
      postQualification: { completedAt: "2026-07-24", leadName: "Mark Anthony Reyes", summary: "Passed. Manufacturer-trained service engineers and authorised parts supply for the installed CT scanner confirmed." },
      bacResolutionNo: "BAC Resolution No. 2026-104", bacResolutionDate: "2026-07-30",
      recommendation: "The BAC recommends award to Tabaco Medical Equipment Center at ₱1,398,000.00 for twelve months of preventive maintenance and repair, ₱52,000.00 (3.6%) below the ABC.",
      recommendedAt: "2026-07-31T10:30:00+08:00", recommendedByName: "Carmela De Guzman", protest: NONE,
    },
    {
      conflictAt: "2026-08-04T10:05:00+08:00", approvedAt: "2026-08-05T14:30:00+08:00", noaNo: "NOA-2026-011", noaAt: "2026-08-10T09:15:00+08:00",
      receivedAt: "2026-08-11T11:00:00+08:00", receivedBy: "Engr. Victor Balmadrid, Service Director",
      philgeps: { reference: "PhilGEPS award notice ref. 2026-08-0712", at: "2026-08-12T09:30:00+08:00" }, contractId: "ctr-2026-019", contractAt: "2026-08-14T10:00:00+08:00",
    },
  ),
  makeAward(
    {
      id: "awd-2026-001", number: "AWD-2026-001", title: "Supply and Delivery of Medical Oxygen (Liquid and Cylinders), 12 Months", projectKey: "oxygen",
      activityId: "act-2026-001", activityRef: "BRHMC-CB-2026-001", prNo: "PR-2026-0003", officeId: "off-nursing", category: "Medical Gases",
      modeLabel: "Competitive Bidding", fundSource: MOOE, abc: "6200000.00", amount: "5988000.00", supplierId: "sup-albayox",
      openingDate: "2025-12-15T10:30:00+08:00",
      bids: [
        { supplierId: "sup-albayox", bidAmount: "5988000.00", calculatedAmount: "5988000.00", rank: 1, outcome: "recommended" },
        { supplierId: "sup-isarog", bidAmount: "6145200.00", calculatedAmount: "6145200.00", rank: 2, outcome: "responsive" },
      ],
      postQualification: { completedAt: "2026-01-06", leadName: "Mark Anthony Reyes", summary: "Passed. FDA License to Operate as a medical gas manufacturer, bulk tank capacity and 24-hour delivery capability verified at the supplier's Daraga plant." },
      bacResolutionNo: "BAC Resolution No. 2026-003", bacResolutionDate: "2026-01-09",
      recommendation: "The BAC recommends award to Albay Oxygen and Industrial Gases, Inc. at ₱5,988,000.00 for twelve months of liquid and cylinder oxygen supply, ₱212,000.00 (3.4%) below the ABC.",
      recommendedAt: "2026-01-09T14:00:00+08:00", recommendedByName: "Carmela De Guzman", protest: NONE,
    },
    {
      conflictAt: "2026-01-12T09:30:00+08:00", approvedAt: "2026-01-13T10:00:00+08:00", noaNo: "NOA-2026-001", noaAt: "2026-01-14T09:00:00+08:00",
      receivedAt: "2026-01-15T10:30:00+08:00", receivedBy: "Rodel Magdaraog, Operations Manager",
      philgeps: { reference: "PhilGEPS award notice ref. 2026-01-0118", at: "2026-01-16T09:00:00+08:00" }, contractId: "ctr-2026-003", contractAt: "2026-01-19T09:00:00+08:00",
    },
  ),
  makeAward(
    {
      id: "awd-2026-002", number: "AWD-2026-002", title: "Clinical Chemistry Reagents and Consumables (January–June 2026)", projectKey: "reagents",
      activityId: "act-2026-002", activityRef: "BRHMC-CB-2026-002", prNo: "PR-2026-0001", officeId: "off-path", category: "Laboratory Reagents",
      modeLabel: "Competitive Bidding", fundSource: MOOE, abc: "3250000.00", amount: "3118750.00", supplierId: "sup-bicoldx",
      openingDate: "2025-12-09T10:30:00+08:00",
      bids: [
        { supplierId: "sup-bicoldx", bidAmount: "3118750.00", calculatedAmount: "3118750.00", rank: 1, outcome: "recommended" },
        { supplierId: "sup-mayon", bidAmount: "3204000.00", calculatedAmount: "3204000.00", rank: 2, outcome: "responsive" },
      ],
      postQualification: { completedAt: "2026-01-05", leadName: "Mark Anthony Reyes", summary: "Passed. Reagents confirmed compatible with the laboratory's installed clinical chemistry analyzer; cold-chain delivery capability verified." },
      bacResolutionNo: "BAC Resolution No. 2026-002", bacResolutionDate: "2026-01-07",
      recommendation: "The BAC recommends award to Bicol Diagnostics Solutions, Inc. at ₱3,118,750.00, ₱131,250.00 (4.0%) below the ABC.",
      recommendedAt: "2026-01-07T15:00:00+08:00", recommendedByName: "Carmela De Guzman", protest: NONE,
    },
    {
      conflictAt: "2026-01-08T11:00:00+08:00", approvedAt: "2026-01-09T15:00:00+08:00", noaNo: "NOA-2026-002", noaAt: "2026-01-12T09:30:00+08:00",
      receivedAt: "2026-01-12T16:00:00+08:00", receivedBy: "Jerome Sy, Key Accounts Manager",
      philgeps: { reference: "PhilGEPS award notice ref. 2026-01-0097", at: "2026-01-13T09:00:00+08:00" }, contractId: "ctr-2026-002", contractAt: "2026-01-13T10:00:00+08:00",
    },
  ),
  makeAward(
    {
      id: "awd-2026-029", number: "AWD-2026-029", title: "Laboratory Glassware, Pipette Tips and Collection Containers (Replenishment)", projectKey: null,
      activityId: "act-2026-029", activityRef: "BRHMC-SVP-2026-029", prNo: "PR-2026-0045", officeId: "off-path", category: "Laboratory Supplies",
      modeLabel: "Negotiated — Small Value Procurement", fundSource: MOOE, abc: "385000.00", amount: "372960.00", supplierId: "sup-bicoldx",
      openingDate: "2026-08-24T14:00:00+08:00",
      bids: [
        { supplierId: "sup-bicoldx", bidAmount: "372960.00", calculatedAmount: "372960.00", rank: 1, outcome: "recommended" },
        { supplierId: "sup-mayon", bidAmount: "379500.00", calculatedAmount: "379500.00", rank: 2, outcome: "responsive" },
      ],
      postQualification: { completedAt: "2026-09-01", leadName: "Mark Anthony Reyes", summary: "Passed. Product brochures and certificates of analysis verified against the specifications." },
      bacResolutionNo: "BAC Resolution No. 2026-120", bacResolutionDate: "2026-09-07",
      recommendation: "The BAC recommends award to Bicol Diagnostics Solutions, Inc., the Lowest Calculated and Responsive Quotation, at ₱372,960.00 — ₱12,040.00 (3.1%) below the ABC.",
      recommendedAt: "2026-09-07T11:20:00+08:00", recommendedByName: "Carmela De Guzman", protest: NONE,
    },
    { conflictAt: "2026-09-08T14:10:00+08:00", approvedAt: "2026-09-10T16:20:00+08:00", decisionNote: "Approved as recommended." },
  ),
  makeAward(
    {
      id: "awd-2026-026", number: "AWD-2026-026", title: "Pharmacy Cold-Chain Transport Boxes and Temperature Data Loggers", projectKey: null,
      activityId: "act-2026-026", activityRef: "BRHMC-SVP-2026-026", prNo: "PR-2026-0039", officeId: "off-pharm", category: "Medical Equipment",
      modeLabel: "Negotiated — Small Value Procurement", fundSource: MOOE, abc: "268000.00", amount: "259400.00", supplierId: "sup-bulusan",
      openingDate: "2026-08-04T14:00:00+08:00",
      bids: [
        { supplierId: "sup-bulusan", bidAmount: "259400.00", calculatedAmount: "259400.00", rank: 1, outcome: "recommended" },
        { supplierId: "sup-mayon", bidAmount: "266850.00", calculatedAmount: "266850.00", rank: 2, outcome: "responsive" },
      ],
      postQualification: { completedAt: "2026-08-10", leadName: "Mark Anthony Reyes", summary: "Passed on the documents submitted at the time of post-qualification." },
      bacResolutionNo: "BAC Resolution No. 2026-106", bacResolutionDate: "2026-08-12",
      recommendation: "The BAC recommends award to Bulusan Pharma Trading at ₱259,400.00, ₱8,600.00 (3.2%) below the ABC.",
      recommendedAt: "2026-08-12T15:45:00+08:00", recommendedByName: "Carmela De Guzman", protest: NONE,
    },
    {
      conflictAt: "2026-08-17T09:50:00+08:00",
      conflictItems: clearItems("sup-bulusan", { blacklist: { answer: "flagged", note: "Supplier registration suspended on 14 Aug 2026 pending verification of its FDA License to Operate." } }),
      conflictConclusion: "conflict_found",
      conflictRemarks: "No conflict of interest found, but the supplier's registration is suspended. The award should not proceed while the suspension stands.",
      declinedAt: "2026-08-20T11:00:00+08:00",
      declineReason: "The recommended supplier's registration was suspended on 14 August 2026 pending verification of its FDA License to Operate. The BAC is requested to re-evaluate the next responsive quotation and submit a new recommendation.",
    },
  ),
  makeAward(
    {
      id: "awd-2026-005", number: "AWD-2026-005", title: "Isolation Gowns (Level 2) and N95 Respirators, April–August 2026", projectKey: null,
      activityId: "act-2026-005", activityRef: "BRHMC-CB-2026-005", prNo: "PR-2026-0012", officeId: "off-nursing", category: "Medical Supplies",
      modeLabel: "Competitive Bidding", fundSource: MOOE, abc: "1480000.00", amount: "1436250.00", supplierId: "sup-isarog",
      openingDate: "2026-03-17T10:30:00+08:00",
      bids: [
        { supplierId: "sup-isarog", bidAmount: "1436250.00", calculatedAmount: "1436250.00", rank: 1, outcome: "recommended" },
        { supplierId: "sup-mayon", bidAmount: "1455900.00", calculatedAmount: "1455900.00", rank: null, outcome: "non_responsive", note: "No FDA Certificate of Product Registration submitted for the N95 respirators." },
        { supplierId: "sup-legazpilinen", bidAmount: "1462000.00", calculatedAmount: "1462000.00", rank: 2, outcome: "responsive" },
      ],
      postQualification: { completedAt: "2026-04-01", leadName: "Mark Anthony Reyes", summary: "Passed. Submitted products and FDA registrations verified." },
      bacResolutionNo: "BAC Resolution No. 2026-041", bacResolutionDate: "2026-04-06",
      recommendation: "The BAC recommends award to Isarog Biomedical Trading at ₱1,436,250.00 for three scheduled deliveries, ₱43,750.00 (3.0%) below the ABC.",
      recommendedAt: "2026-04-06T14:30:00+08:00", recommendedByName: "Carmela De Guzman", protest: NONE,
    },
    {
      conflictAt: "2026-04-07T10:00:00+08:00", approvedAt: "2026-04-08T09:30:00+08:00", noaNo: "NOA-2026-006", noaAt: "2026-04-13T09:00:00+08:00",
      receivedAt: "2026-04-14T10:15:00+08:00", receivedBy: "Maricel Obien, Proprietor",
      philgeps: { reference: "PhilGEPS award notice ref. 2026-04-0233", at: "2026-04-15T09:00:00+08:00" }, contractId: "ctr-2026-008", contractAt: "2026-04-15T14:00:00+08:00",
    },
  ),
  makeAward(
    {
      id: "awd-2026-011", number: "AWD-2026-011", title: "Volumetric Infusion Pumps (8 Units)", projectKey: null,
      activityId: "act-2026-011", activityRef: "BRHMC-CB-2026-011", prNo: "PR-2026-0021", officeId: "off-nursing", category: "Medical Equipment",
      modeLabel: "Competitive Bidding", fundSource: CO, abc: "1920000.00", amount: "1856000.00", supplierId: "sup-mayon",
      openingDate: "2026-06-02T10:30:00+08:00",
      bids: [
        { supplierId: "sup-mayon", bidAmount: "1856000.00", calculatedAmount: "1856000.00", rank: 1, outcome: "recommended" },
        { supplierId: "sup-pacific", bidAmount: "1899000.00", calculatedAmount: "1899000.00", rank: 2, outcome: "responsive" },
      ],
      postQualification: { completedAt: "2026-07-28", leadName: "Mark Anthony Reyes", summary: "Passed. The unit presented for evaluation was assessed by the Biomedical Engineering Section; local service centre and two-year warranty confirmed." },
      bacResolutionNo: "BAC Resolution No. 2026-105", bacResolutionDate: "2026-08-06",
      recommendation: "The BAC recommends award to Mayon Medical Supplies Corporation at ₱1,856,000.00 including installation and user training, ₱64,000.00 (3.3%) below the ABC.",
      recommendedAt: "2026-08-06T15:00:00+08:00", recommendedByName: "Carmela De Guzman", protest: NONE,
    },
    {
      conflictAt: "2026-08-07T11:30:00+08:00", approvedAt: "2026-08-10T11:30:00+08:00", noaNo: "NOA-2026-012", noaAt: "2026-08-12T09:00:00+08:00",
      receivedAt: "2026-08-13T09:45:00+08:00", receivedBy: "Ricardo Llanes, Sales Manager",
      philgeps: { reference: "PhilGEPS award notice ref. 2026-08-0744", at: "2026-08-14T09:00:00+08:00" }, contractId: "ctr-2026-018", contractAt: "2026-08-13T15:00:00+08:00",
    },
  ),
  makeAward(
    {
      id: "awd-2026-014", number: "AWD-2026-014", title: "Preventive Maintenance and Calibration of Patient Monitors (12 Months)", projectKey: null,
      activityId: "act-2026-014", activityRef: "BRHMC-CB-2026-014", prNo: "PR-2026-0026", officeId: "off-engg", category: "Maintenance Services",
      modeLabel: "Competitive Bidding", fundSource: RHI, abc: "860000.00", amount: "834000.00", supplierId: "sup-mayon",
      openingDate: "2026-07-21T10:30:00+08:00",
      bids: [
        { supplierId: "sup-mayon", bidAmount: "834000.00", calculatedAmount: "834000.00", rank: 1, outcome: "recommended" },
        { supplierId: "sup-tabaco", bidAmount: "851400.00", calculatedAmount: "851400.00", rank: 2, outcome: "responsive" },
      ],
      postQualification: { completedAt: "2026-08-07", leadName: "Mark Anthony Reyes", summary: "Passed. Calibration equipment certificates and technician training records verified." },
      bacResolutionNo: "BAC Resolution No. 2026-107", bacResolutionDate: "2026-08-14",
      recommendation: "The BAC recommends award to Mayon Medical Supplies Corporation at ₱834,000.00 for four quarterly preventive maintenance and calibration visits covering 64 patient monitors.",
      recommendedAt: "2026-08-14T14:00:00+08:00", recommendedByName: "Carmela De Guzman", protest: NONE,
    },
    {
      conflictAt: "2026-08-17T15:20:00+08:00", approvedAt: "2026-08-18T10:10:00+08:00", noaNo: "NOA-2026-013", noaAt: "2026-08-20T09:30:00+08:00",
      receivedAt: "2026-08-21T10:00:00+08:00", receivedBy: "Ricardo Llanes, Sales Manager",
      philgeps: { reference: "PhilGEPS award notice ref. 2026-08-0801", at: "2026-08-21T15:00:00+08:00" }, contractId: "ctr-2026-020", contractAt: "2026-08-25T09:00:00+08:00",
    },
  ),
  makeAward(
    {
      id: "awd-2026-024", number: "AWD-2026-024", title: "Nursing Service Duty Uniforms (450 Sets)", projectKey: null,
      activityId: "act-2026-024", activityRef: "BRHMC-SVP-2026-024", prNo: "PR-2026-0034", officeId: "off-nursing", category: "Linen & Garments",
      modeLabel: "Negotiated — Small Value Procurement", fundSource: MOOE, abc: "780000.00", amount: "742500.00", supplierId: "sup-legazpilinen",
      openingDate: "2026-08-12T14:00:00+08:00",
      bids: [
        { supplierId: "sup-legazpilinen", bidAmount: "742500.00", calculatedAmount: "742500.00", rank: 1, outcome: "recommended" },
        { supplierId: "sup-isarog", bidAmount: "768000.00", calculatedAmount: "768000.00", rank: 2, outcome: "responsive" },
      ],
      postQualification: { completedAt: "2026-08-26", leadName: "Mark Anthony Reyes", summary: "Passed. Fabric swatches and pre-production sets approved by the Nursing Service." },
      bacResolutionNo: "BAC Resolution No. 2026-116", bacResolutionDate: "2026-08-31",
      recommendation: "The BAC recommends award to Legazpi Hospital Linens and Garments Co. at ₱742,500.00 for 450 sets of duty uniforms, ₱37,500.00 (4.8%) below the ABC.",
      recommendedAt: "2026-08-31T15:30:00+08:00", recommendedByName: "Carmela De Guzman", protest: NONE,
    },
    {
      conflictAt: "2026-09-02T10:20:00+08:00", approvedAt: "2026-09-05T09:15:00+08:00", noaNo: "NOA-2026-015", noaAt: "2026-09-08T10:00:00+08:00",
      receivedAt: "2026-09-09T09:30:00+08:00", receivedBy: "Luzviminda Ranola, General Manager", contractId: "ctr-2026-022", contractAt: "2026-09-10T14:00:00+08:00",
    },
  ),
];
