import { sumAmounts } from "@/lib/decimal";
import { documentRef, historyEntry as h } from "@/mock/seed-helpers";
import { FUND_IDS } from "./constants";
import type { Allocation, AllocationLine, Fund } from "./types";

/**
 * FY 2026 funds and division allocations. Figures every module agrees on:
 * funds ₱202,800,000.00; confirmed allocations ₱184,300,000.00; unallocated
 * reserve ₱18,500,000.00. Legal references and allotment identifiers are
 * pending BRHMC (question B3).
 */

/** Fund source charged by each SPINE project (from its Final APP item). */
export const PROJECT_FUND: Record<string, string> = {
  hema: FUND_IDS.co,
  dr: FUND_IDS.co,
  oxygen: FUND_IDS.mooe,
  surgical: FUND_IDS.mooe,
  ppe: FUND_IDS.mooe,
  linen: FUND_IDS.mooe,
  dialysis: FUND_IDS.co,
  aircon: FUND_IDS.co,
  ambulance: FUND_IDS.co,
  icubeds: FUND_IDS.co,
  reagents: FUND_IDS.mooe,
  hisserver: FUND_IDS.co,
  coldchain: FUND_IDS.co,
  ultrasound: FUND_IDS.co,
  ctmaint: FUND_IDS.mooe,
};

const RECORDED = "2025-12-29T10:15:00+08:00";
const ALLOCATED = "2025-12-30T10:40:00+08:00";

function fundHistory(id: string, drafted: string, recorded: string, allocated?: string) {
  return [
    h(`his-${id}-1`, drafted, "u-mercado", "Drafted fund record", { code: "create", to: "draft" }),
    h(`his-${id}-2`, recorded, "u-mercado", "Record fund", { code: "record", from: "draft", to: "recorded" }),
    ...(allocated ? [h(`his-${id}-3`, allocated, "u-mercado", "Mark as allocated", { code: "mark_allocated", from: "recorded", to: "allocated", note: "Division allocations confirmed by the Budget Officer on 30 Dec 2025." })] : []),
  ];
}

export const FUNDS: Fund[] = [
  {
    id: FUND_IDS.mooe,
    number: "FUND-2026-01",
    title: "GAA 2026 — Maintenance and Other Operating Expenses",
    fiscalYear: 2026,
    source: "General Appropriations Act",
    classification: "Maintenance and Other Operating Expenses (MOOE)",
    classCode: "MOOE",
    legalBasis: "GAA FY 2026 — Department of Health, Bicol Regional Hospital and Medical Center",
    allotmentRef: "GAAAO-2026-DOH-BRHMC-MOOE",
    amount: "96500000.00",
    awaitingEnactment: false,
    description: "Regular MOOE appropriation for hospital operations: drugs and medicines, medical and laboratory supplies, utilities, general support services and repairs.",
    recordedById: "u-mercado",
    recordedAt: RECORDED,
    status: "allocated",
    officeId: null,
    documents: [
      documentRef("doc-fund-mooe-1", "GAA FY 2026 — BRHMC appropriation extract.pdf", "Appropriation extract", "2025-12-29T09:55:00+08:00", "Liza Mercado", { sizeKb: 812 }),
      documentRef("doc-fund-mooe-2", "Allotment release — MOOE 2026.pdf", "Allotment document", "2025-12-29T10:05:00+08:00", "Liza Mercado", { sizeKb: 244 }),
    ],
    history: fundHistory("fund-2026-mooe", "2025-12-29T09:40:00+08:00", RECORDED, ALLOCATED),
    createdAt: "2025-12-29T09:40:00+08:00",
    updatedAt: ALLOCATED,
  },
  {
    id: FUND_IDS.co,
    number: "FUND-2026-02",
    title: "GAA 2026 — Capital Outlay",
    fiscalYear: 2026,
    source: "General Appropriations Act",
    classification: "Capital Outlay (CO)",
    classCode: "CO",
    legalBasis: "GAA FY 2026 — Department of Health, Bicol Regional Hospital and Medical Center",
    allotmentRef: "GAAAO-2026-DOH-BRHMC-CO",
    amount: "84000000.00",
    awaitingEnactment: false,
    description: "Capital Outlay for medical, imaging, ICT, transport and facilities equipment approved in the FY 2026 Final APP.",
    recordedById: "u-mercado",
    recordedAt: "2025-12-29T10:25:00+08:00",
    status: "allocated",
    officeId: null,
    documents: [
      documentRef("doc-fund-co-1", "GAA FY 2026 — BRHMC appropriation extract.pdf", "Appropriation extract", "2025-12-29T09:55:00+08:00", "Liza Mercado", { sizeKb: 812 }),
      documentRef("doc-fund-co-2", "Allotment release — Capital Outlay 2026.pdf", "Allotment document", "2025-12-29T10:20:00+08:00", "Liza Mercado", { sizeKb: 231 }),
    ],
    history: fundHistory("fund-2026-co", "2025-12-29T09:45:00+08:00", "2025-12-29T10:25:00+08:00", ALLOCATED),
    createdAt: "2025-12-29T09:45:00+08:00",
    updatedAt: ALLOCATED,
  },
  {
    id: FUND_IDS.rhi,
    number: "FUND-2026-03",
    title: "Retained Hospital Income 2026",
    fiscalYear: 2026,
    source: "Retained Hospital Income",
    classification: "Retained Income — Special Provision",
    classCode: "RHI",
    legalBasis: "Special provision on the use of hospital income, GAA FY 2026 (DOH hospitals)",
    allotmentRef: "RHI-2026-BRHMC-BOT-003",
    amount: "22300000.00",
    awaitingEnactment: false,
    description: "Projected FY 2026 hospital income authorised for retention, approved by the Board of Trustees for supplies, repairs and minor equipment.",
    recordedById: "u-mercado",
    recordedAt: "2025-12-29T10:35:00+08:00",
    status: "allocated",
    officeId: null,
    documents: [
      documentRef("doc-fund-rhi-1", "Board Resolution — FY 2026 Retained Income Budget.pdf", "Authority to use income", "2025-12-29T10:30:00+08:00", "Liza Mercado", { sizeKb: 356 }),
    ],
    history: fundHistory("fund-2026-rhi", "2025-12-29T09:50:00+08:00", "2025-12-29T10:35:00+08:00", ALLOCATED),
    createdAt: "2025-12-29T09:50:00+08:00",
    updatedAt: ALLOCATED,
  },
  {
    id: "fund-2025-co-cont",
    number: "FUND-2025-04",
    title: "Continuing Appropriations 2025 — Capital Outlay",
    fiscalYear: 2025,
    source: "Continuing Appropriations",
    classification: "Capital Outlay (CO)",
    classCode: "CO",
    legalBasis: "GAA FY 2025 — unobligated Capital Outlay balance (continuing appropriation)",
    allotmentRef: "GAAAO-2025-DOH-BRHMC-CO-CONT",
    amount: "6750000.00",
    awaitingEnactment: false,
    availableUntil: "2026-12-31",
    description: "Unobligated FY 2025 Capital Outlay for the operating room surgical lights re-bid, available for obligation until 31 December 2026. Not yet distributed pending the re-bid decision.",
    recordedById: "u-mercado",
    recordedAt: "2026-01-06T14:10:00+08:00",
    status: "recorded",
    officeId: null,
    documents: [
      documentRef("doc-fund-cont-1", "Statement of Continuing Appropriations FY 2025.pdf", "Appropriation extract", "2026-01-06T14:00:00+08:00", "Liza Mercado", { sizeKb: 198 }),
    ],
    history: fundHistory("fund-2025-co-cont", "2026-01-06T13:30:00+08:00", "2026-01-06T14:10:00+08:00"),
    createdAt: "2026-01-06T13:30:00+08:00",
    updatedAt: "2026-01-06T14:10:00+08:00",
  },
  {
    id: "fund-2027-mooe",
    number: "FUND-2027-01",
    title: "GAA 2027 — Maintenance and Other Operating Expenses",
    fiscalYear: 2027,
    source: "General Appropriations Act",
    classification: "Maintenance and Other Operating Expenses (MOOE)",
    classCode: "MOOE",
    legalBasis: "FY 2027 GAA — awaiting enactment (amount per the National Expenditure Program)",
    allotmentRef: "—",
    amount: "101200000.00",
    awaitingEnactment: true,
    description: "Prepared in advance from the National Expenditure Program. It cannot be recorded until GAA 2027 is enacted and the allotment is released.",
    status: "draft",
    officeId: null,
    documents: [
      documentRef("doc-fund-2027-mooe-1", "NEP FY 2027 — BRHMC extract.pdf", "Budget proposal reference", "2026-09-01T10:20:00+08:00", "Liza Mercado", { sizeKb: 640, status: "draft" }),
    ],
    history: [h("his-fund-2027-mooe-1", "2026-09-01T10:25:00+08:00", "u-mercado", "Drafted fund record", { code: "create", to: "draft", note: "Awaiting enactment of GAA 2027." })],
    createdAt: "2026-09-01T10:25:00+08:00",
    updatedAt: "2026-09-01T10:25:00+08:00",
  },
  {
    id: "fund-2027-co",
    number: "FUND-2027-02",
    title: "GAA 2027 — Capital Outlay",
    fiscalYear: 2027,
    source: "General Appropriations Act",
    classification: "Capital Outlay (CO)",
    classCode: "CO",
    legalBasis: "FY 2027 GAA — awaiting enactment (amount per the National Expenditure Program)",
    allotmentRef: "—",
    amount: "88500000.00",
    awaitingEnactment: true,
    description: "Capital Outlay for the projects in the locked Indicative APP 2027. Recording waits for GAA 2027.",
    status: "draft",
    officeId: null,
    documents: [],
    history: [h("his-fund-2027-co-1", "2026-09-01T10:32:00+08:00", "u-mercado", "Drafted fund record", { code: "create", to: "draft", note: "Awaiting enactment of GAA 2027." })],
    createdAt: "2026-09-01T10:32:00+08:00",
    updatedAt: "2026-09-01T10:32:00+08:00",
  },
];

function lines(mooe: string, co: string, rhi: string): AllocationLine[] {
  return [
    { fundId: FUND_IDS.mooe, amount: mooe },
    { fundId: FUND_IDS.co, amount: co },
    { fundId: FUND_IDS.rhi, amount: rhi },
  ].filter((line) => line.amount !== "0.00");
}

function annual(code: string, divisionId: string, divisionName: string, allocationLines: AllocationLine[], requested: string, purpose: string): Allocation {
  const amount = sumAmounts(allocationLines.map((line) => line.amount));
  const id = `alloc-2026-${code.toLowerCase()}`;

  return {
    id,
    number: `ALLOC-2026-${code}-01`,
    title: `FY 2026 annual allocation — ${divisionName}`,
    fiscalYear: 2026,
    kind: "annual",
    purpose,
    requestedAmount: requested,
    lines: allocationLines,
    amount,
    confirmedLines: allocationLines,
    confirmedAmount: amount,
    preparedById: "u-mercado",
    confirmedById: "u-ramos",
    confirmedAt: ALLOCATED,
    status: "confirmed",
    officeId: divisionId,
    history: [
      h(`his-${id}-1`, "2025-12-29T14:00:00+08:00", "u-mercado", "Created allocation draft", { code: "create", to: "draft", note: `Requested per the FY 2026 BP202: ${requested}.` }),
      h(`his-${id}-2`, "2025-12-29T16:30:00+08:00", "u-mercado", "Submit for confirmation", { code: "submit", from: "draft", to: "for_confirmation" }),
      h(`his-${id}-3`, ALLOCATED, "u-ramos", "Confirm allocation", { code: "confirm", from: "for_confirmation", to: "confirmed", note: "Available balance checked for every fund line; division notified." }),
    ],
    createdAt: "2025-12-29T14:00:00+08:00",
    updatedAt: ALLOCATED,
  };
}

const OMCC_AUG_LINES: AllocationLine[] = [{ fundId: FUND_IDS.rhi, amount: "400000.00" }];

export const ALLOCATIONS: Allocation[] = [
  annual("MS", "off-medsvc", "Medical Service", lines("38000000.00", "42000000.00", "8400000.00"), "97250000.00", "Clinical departments, pharmacy and laboratory: drugs and medicines, reagents, imaging and medical equipment."),
  annual("NS", "off-nursing", "Nursing Service", lines("24000000.00", "12600000.00", "5000000.00"), "46800000.00", "Ward and ICU operations: medical oxygen, nursing consumables, PPE, linen and ward equipment."),
  annual("HOPSS", "off-hopss", "HOPSS", lines("16500000.00", "17200000.00", "4500000.00"), "44100000.00", "General support services, engineering, IT, supply and transport."),
  annual("FS", "off-finance", "Finance Service", lines("6800000.00", "2000000.00", "1000000.00"), "10400000.00", "Budget, accounting and cashiering operations and equipment."),
  annual("OMCC", "off-omcc", "Office of the Medical Center Chief", lines("4200000.00", "1100000.00", "600000.00"), "7150000.00", "OMCC, Planning Unit, BAC Secretariat, BAC and Legal Unit operations."),
  {
    id: "alloc-2026-omcc-aug1",
    number: "ALLOC-2026-OMCC-02",
    title: "Augmentation — Medical Records digitisation pilot (OMCC)",
    fiscalYear: 2026,
    kind: "augmentation",
    purpose: "Pilot digitisation of inpatient medical records, charged to Retained Hospital Income.",
    requestedAmount: "400000.00",
    lines: OMCC_AUG_LINES,
    amount: "400000.00",
    confirmedLines: OMCC_AUG_LINES,
    confirmedAmount: "400000.00",
    preparedById: "u-mercado",
    confirmedById: "u-ramos",
    confirmedAt: "2026-04-15T11:20:00+08:00",
    status: "revision",
    officeId: "off-omcc",
    history: [
      h("his-alloc-omcc-aug1-1", "2026-04-08T09:30:00+08:00", "u-mercado", "Created allocation draft", { code: "create", to: "draft" }),
      h("his-alloc-omcc-aug1-2", "2026-04-08T10:15:00+08:00", "u-mercado", "Submit for confirmation", { code: "submit", from: "draft", to: "for_confirmation" }),
      h("his-alloc-omcc-aug1-3", "2026-04-15T11:20:00+08:00", "u-ramos", "Confirm allocation", { code: "confirm", from: "for_confirmation", to: "confirmed" }),
      h("his-alloc-omcc-aug1-4", "2026-09-03T11:25:00+08:00", "u-ramos", "Open revision", {
        code: "revise",
        from: "confirmed",
        to: "revision",
        reason: "Pilot scope reduced after the Records Unit's assessment. Reduce the augmentation to ₱250,000.00 and return ₱150,000.00 to the unallocated reserve.",
      }),
    ],
    createdAt: "2026-04-08T09:30:00+08:00",
    updatedAt: "2026-09-03T11:25:00+08:00",
  },
  {
    id: "alloc-2026-ns-aug1",
    number: "ALLOC-2026-NS-02",
    title: "Augmentation — ICU beds re-bid price adjustment (Nursing Service)",
    fiscalYear: 2026,
    kind: "augmentation",
    purpose: "Updated market study for the ICU beds re-bid shows higher prices; augmentation from the Retained Hospital Income reserve.",
    requestedAmount: "850000.00",
    lines: [{ fundId: FUND_IDS.rhi, amount: "850000.00" }],
    amount: "850000.00",
    confirmedLines: null,
    confirmedAmount: null,
    preparedById: "u-mercado",
    status: "for_confirmation",
    officeId: "off-nursing",
    history: [
      h("his-alloc-ns-aug1-1", "2026-09-09T10:10:00+08:00", "u-mercado", "Created allocation draft", { code: "create", to: "draft" }),
      h("his-alloc-ns-aug1-2", "2026-09-09T10:40:00+08:00", "u-mercado", "Submit for confirmation", { code: "submit", from: "draft", to: "for_confirmation" }),
    ],
    createdAt: "2026-09-09T10:10:00+08:00",
    updatedAt: "2026-09-09T10:40:00+08:00",
  },
  {
    id: "alloc-2026-ms-aug1",
    number: "ALLOC-2026-MS-02",
    title: "Augmentation — Neonatal incubators (Medical Service)",
    fiscalYear: 2026,
    kind: "augmentation",
    purpose: "Capital Outlay headroom for two neonatal incubators proposed in Medical Service Final PPMP Revision 2.",
    requestedAmount: "1560000.00",
    lines: [{ fundId: FUND_IDS.co, amount: "1560000.00" }],
    amount: "1560000.00",
    confirmedLines: null,
    confirmedAmount: null,
    preparedById: "u-mercado",
    status: "draft",
    officeId: "off-medsvc",
    history: [h("his-alloc-ms-aug1-1", "2026-09-10T15:00:00+08:00", "u-mercado", "Created allocation draft", { code: "create", to: "draft", note: "Prepared after the Budget Officer returned Medical Service Final PPMP Revision 2." })],
    createdAt: "2026-09-10T15:00:00+08:00",
    updatedAt: "2026-09-10T15:00:00+08:00",
  },
];
