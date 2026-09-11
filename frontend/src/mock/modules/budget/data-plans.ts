import { fromCentavos, multiplyAmount, toCentavos } from "@/lib/decimal";
import { documentRef, historyEntry as h } from "@/mock/seed-helpers";
import { SPINE, SPINE_BY_KEY } from "@/mock/spine";
import { FUND_IDS, divisionOf } from "./constants";
import type { AppItem, FinalApp, FinalPpmp, PpmpItem, Quarter } from "./types";

/**
 * FY 2026 Final PPMPs (one per division, with controlled revisions) and the
 * Final Consolidated APP versions. SPINE items keep their fixed ids; the lines
 * the Procurement module raises Purchase Requests from keep the ids, amounts
 * and fund sources that module uses, so PR → PPMP item → APP item links hold.
 *
 * Division totals per fund (version 1): Medical Service MOOE ₱37.43M / CO
 * ₱37.18M / RHI ₱7.44M; Nursing ₱22.95M / ₱12.04M / ₱4.46M; HOPSS ₱13.24M /
 * ₱15.525M / ₱3.3M — all within the confirmed allocations.
 */

export const MODE_CB = "Competitive Bidding";
export const MODE_SVP = "Negotiated — Small Value Procurement";
export const MODE_PSDBM = "Common-Use Supplies — PS-DBM";

type FundKey = keyof typeof FUND_IDS;

function item(id: string, officeId: string, description: string, category: string, unit: string, quantity: number, unitCost: string, fund: FundKey, quarter: Quarter, modeLabel: string): PpmpItem {
  return { id, officeId, description, category, unit, quantity, unitCost, amount: multiplyAmount(unitCost, quantity), fundId: FUND_IDS[fund], quarter, modeLabel };
}

function spineItem(key: string, unit: string, quantity: number, quarter: Quarter, fund: FundKey): PpmpItem {
  const project = SPINE_BY_KEY.get(key);

  if (!project) {
    throw new Error(`Unknown SPINE project ${key}`);
  }

  const unitCost = fromCentavos(toCentavos(project.abc) / BigInt(quantity));

  return {
    id: project.ppmpItemId,
    officeId: project.officeId,
    description: project.title,
    category: project.category,
    unit,
    quantity,
    unitCost,
    amount: project.abc,
    fundId: FUND_IDS[fund],
    quarter,
    modeLabel: project.modeCode === "small_value" ? MODE_SVP : MODE_CB,
    projectKey: key,
  };
}

/* --------------------------------------------------------- Medical Service */

const MS_V1: PpmpItem[] = [
  spineItem("reagents", "lot", 1, "Q1", "mooe"),
  spineItem("ctmaint", "lot", 1, "Q2", "mooe"),
  spineItem("surgical", "lot", 1, "Q2", "mooe"),
  item("fppmp-2026-pharm-03", "off-pharm", "Drugs and Medicines per the Hospital Formulary (January–December 2026)", "Drugs and Medicines", "lot", 1, "25500000.00", "mooe", "Q1", MODE_CB),
  item("fppmp-2026-path-06", "off-path", "Clinical Chemistry Reagents and Consumables (July–December 2026)", "Laboratory Reagents", "lot", 1, "3400000.00", "mooe", "Q2", MODE_CB),
  item("fppmp-2026-path-02", "off-path", "Micropipettes, Laboratory Glassware and Filtered Pipette Tips", "Laboratory Supplies", "lot", 1, "450000.00", "mooe", "Q3", MODE_SVP),
  item("fppmp-2026-surg-03", "off-surg", "Laparoscopic Hand Instrument Sets and Reusable Trocars", "Surgical Instruments", "lot", 1, "780000.00", "mooe", "Q2", MODE_SVP),
  item("fppmp-2026-rad-04", "off-rad", "Lead Aprons, Thyroid Shields and Radiation Protection Accessories", "Radiation Safety Supplies", "lot", 1, "450000.00", "mooe", "Q3", MODE_SVP),
  spineItem("hema", "unit", 1, "Q3", "co"),
  spineItem("dr", "unit", 2, "Q3", "co"),
  spineItem("dialysis", "unit", 3, "Q3", "co"),
  spineItem("coldchain", "unit", 4, "Q3", "co"),
  spineItem("ultrasound", "unit", 1, "Q4", "co"),
  item("fppmp-2026-im-02", "off-im", "12-Lead ECG Machines (3 Units)", "Medical Equipment", "unit", 3, "240000.00", "co", "Q3", MODE_SVP),
  item("fppmp-2026-path-05", "off-path", "Binocular LED Microscopes (6 Units)", "Laboratory Equipment", "unit", 6, "90000.00", "co", "Q4", MODE_SVP),
  item("fppmp-2026-rad-05", "off-rad", "Diagnostic-Grade PACS Reading Monitors (4 Units)", "Imaging Equipment", "unit", 4, "280000.00", "co", "Q4", MODE_CB),
  item("fppmp-2026-surg-04", "off-surg", "Anesthesia Machine with Integrated Ventilator and Patient Monitor", "Medical Equipment", "unit", 1, "3670000.00", "co", "Q3", MODE_CB),
  item("fppmp-2026-im-03", "off-im", "Multi-Parameter Patient Monitors for the Medical Wards", "Medical Equipment", "unit", 7, "400000.00", "co", "Q4", MODE_CB),
  item("fppmp-2026-path-04", "off-path", "Blood Bank Refrigerator (1 Unit)", "Laboratory Equipment", "unit", 1, "950000.00", "rhi", "Q4", MODE_SVP),
  item("fppmp-2026-pharm-02", "off-pharm", "Medication Carts with Locking Drawers (6 Units)", "Medical Equipment", "unit", 6, "65000.00", "rhi", "Q4", MODE_SVP),
  item("fppmp-2026-rad-06", "off-rad", "Radiology Films, Contrast Media and Imaging Consumables", "Medical Supplies", "lot", 1, "2200000.00", "rhi", "Q1", MODE_CB),
  item("fppmp-2026-surg-01", "off-surg", "Sutures, Surgical Drapes and Operating Room Consumables", "Medical Supplies", "lot", 1, "3900000.00", "rhi", "Q2", MODE_CB),
];

const MS_V2: PpmpItem[] = [
  ...MS_V1,
  item("fppmp-2026-im-04", "off-im", "Portable Transport Ventilators", "Medical Equipment", "unit", 4, "1150000.00", "co", "Q4", MODE_CB),
  item("fppmp-2026-ms-01", "off-medsvc", "Neonatal Incubators (Pediatrics Ward)", "Medical Equipment", "unit", 2, "780000.00", "co", "Q4", MODE_CB),
];

/* --------------------------------------------------------- Nursing Service */

const NS_V1: PpmpItem[] = [
  spineItem("oxygen", "lot", 1, "Q1", "mooe"),
  spineItem("linen", "lot", 1, "Q2", "mooe"),
  spineItem("ppe", "lot", 1, "Q3", "mooe"),
  item("fppmp-2026-nur-07", "off-nursing", "Nebulizers and Portable Suction Machines for the Pediatric Ward", "Medical Equipment", "lot", 1, "640000.00", "mooe", "Q3", MODE_SVP),
  item("fppmp-2026-nur-09", "off-nursing", "Wheelchairs and Patient Transport Stretchers", "Medical Equipment", "lot", 1, "480000.00", "mooe", "Q4", MODE_SVP),
  item("fppmp-2026-nur-10", "off-nursing", "Nursing Consumables — IV Sets, Syringes, Catheters and Gloves", "Medical Supplies", "lot", 1, "9800000.00", "mooe", "Q1", MODE_CB),
  item("fppmp-2026-nur-11", "off-nursing", "Wound Care and Dressing Supplies", "Medical Supplies", "lot", 1, "2100000.00", "mooe", "Q2", MODE_CB),
  item("fppmp-2026-nur-12", "off-nursing", "Infection Prevention and Control Supplies (Disinfectants and Hand Hygiene)", "Medical Supplies", "lot", 1, "1600000.00", "mooe", "Q2", MODE_CB),
  spineItem("icubeds", "unit", 10, "Q2", "co"),
  item("fppmp-2026-nur-05", "off-nursing", "Multi-Parameter Patient Monitors (6 Units) for the Emergency Room", "Medical Equipment", "lot", 1, "1980000.00", "co", "Q3", MODE_CB),
  item("fppmp-2026-nur-08", "off-nursing", "Volumetric Infusion Pumps (8 Units)", "Medical Equipment", "unit", 8, "170000.00", "co", "Q4", MODE_CB),
  item("fppmp-2026-nur-13", "off-nursing", "ICU Bedside Patient Monitors", "Medical Equipment", "unit", 6, "550000.00", "co", "Q3", MODE_CB),
  item("fppmp-2026-nur-06", "off-nursing", "Barcode Patient Wristband Printers and Wristbands", "IT Equipment", "lot", 1, "860000.00", "rhi", "Q3", MODE_SVP),
  item("fppmp-2026-nur-14", "off-nursing", "Patient Comfort Kits and Nursing Uniforms", "Linen & Garments", "lot", 1, "1200000.00", "rhi", "Q2", MODE_CB),
  item("fppmp-2026-nur-15", "off-nursing", "Replacement Hospital Bed Mattresses (Ward Beds)", "Medical Supplies", "piece", 58, "25000.00", "rhi", "Q3", MODE_CB),
  item("fppmp-2026-nur-16", "off-nursing", "Nurse Call System Repair — Medical and Surgical Wards", "Repair Services", "lot", 1, "950000.00", "rhi", "Q4", MODE_SVP),
];

const NS_V2: PpmpItem[] = [
  ...NS_V1.map((entry) => (entry.projectKey === "icubeds" ? { ...entry, quarter: "Q4" as Quarter } : entry)),
  item("fppmp-2026-nur-17", "off-nursing", "Personal Protective Equipment — Dengue Season Surge Buffer Stock", "Medical Supplies", "lot", 1, "950000.00", "mooe", "Q4", MODE_SVP),
];

/* ------------------------------------------------------------------- HOPSS */

const HOPSS_V1: PpmpItem[] = [
  item("fppmp-2026-hopss-02", "off-hopss", "Security Services (24/7, 12 Months)", "General Support Services", "lot", 1, "6800000.00", "mooe", "Q1", MODE_CB),
  item("fppmp-2026-hopss-03", "off-hopss", "Janitorial and Housekeeping Services (12 Months)", "General Support Services", "lot", 1, "3480000.00", "mooe", "Q3", MODE_CB),
  item("fppmp-2026-hopss-04", "off-hopss", "Fuel, Oil and Lubricants for Hospital Vehicles and Generators", "Fuel", "lot", 1, "1200000.00", "mooe", "Q1", MODE_CB),
  item("fppmp-2026-supply-01", "off-supply", "Common-Use Office Supplies", "Office Supplies", "lot", 1, "1400000.00", "mooe", "Q1", MODE_PSDBM),
  item("fppmp-2026-engg-02", "off-engg", "Generator Set Preventive Maintenance (12 Months)", "Maintenance Services", "lot", 1, "360000.00", "mooe", "Q4", MODE_SVP),
  spineItem("ambulance", "unit", 1, "Q3", "co"),
  spineItem("aircon", "lot", 1, "Q3", "co"),
  spineItem("hisserver", "lot", 1, "Q3", "co"),
  item("fppmp-2026-hopss-05", "off-hopss", "Industrial Washer-Extractor for the Laundry Section", "Facilities Equipment", "unit", 1, "2900000.00", "co", "Q4", MODE_CB),
  item("fppmp-2026-it-02", "off-it", "Desktop Computers for Nursing Stations (25 Units)", "IT Equipment", "unit", 25, "55000.00", "co", "Q4", MODE_CB),
  item("fppmp-2026-it-03", "off-it", "Managed Network Switches and Wireless Access Points", "IT Equipment", "lot", 1, "1600000.00", "co", "Q4", MODE_CB),
  item("fppmp-2026-engg-03", "off-engg", "Roofing Repair — Outpatient Department Building", "Repair and Maintenance", "lot", 1, "2500000.00", "rhi", "Q2", MODE_CB),
  item("fppmp-2026-engg-04", "off-engg", "Water Tank Cleaning and Plumbing Repairs", "Repair and Maintenance", "lot", 1, "800000.00", "rhi", "Q3", MODE_SVP),
];

const HOPSS_V2: PpmpItem[] = [
  ...HOPSS_V1,
  item("fppmp-2026-engg-05", "off-engg", "Overhaul of the 500 kVA Standby Generator Set", "Repair and Maintenance", "lot", 1, "1200000.00", "rhi", "Q4", MODE_CB),
];

/* --------------------------------------------------------- Finance Service */

const FS_V1: PpmpItem[] = [
  item("fppmp-2026-fin-01", "off-accounting", "Accountable Forms, Ledgers and Accounting Supplies", "Office Supplies", "lot", 1, "480000.00", "mooe", "Q1", MODE_SVP),
  item("fppmp-2026-fin-02", "off-finance", "Armored Car Cash Collection Services (12 Months)", "General Support Services", "lot", 1, "960000.00", "mooe", "Q1", MODE_SVP),
  item("fppmp-2026-fin-03", "off-budget", "Financial Management System Maintenance and Support", "IT Services", "lot", 1, "1100000.00", "mooe", "Q2", MODE_CB),
  item("fppmp-2026-fin-04", "off-accounting", "Records Storage and Archiving Services", "General Support Services", "lot", 1, "620000.00", "mooe", "Q3", MODE_SVP),
  item("fppmp-2026-fin-05", "off-accounting", "Heavy-Duty Document Scanners", "IT Equipment", "unit", 3, "180000.00", "co", "Q2", MODE_SVP),
  item("fppmp-2026-fin-06", "off-finance", "Money Counting Machines and Fireproof Safes", "Office Equipment", "lot", 1, "380000.00", "co", "Q3", MODE_SVP),
  item("fppmp-2026-fin-07", "off-finance", "Renovation of the Cashier Booths", "Repair and Maintenance", "lot", 1, "850000.00", "rhi", "Q3", MODE_SVP),
];

/* -------------------------------------------------------------------- OMCC */

const OMCC_V1: PpmpItem[] = [
  item("fppmp-2026-omcc-01", "off-bacsec", "Publication of Invitations to Bid and Notices in Newspapers", "Advertising", "lot", 1, "850000.00", "mooe", "Q1", MODE_SVP),
  item("fppmp-2026-omcc-02", "off-legal", "Online Legal Research Subscription and Law Books", "Subscriptions", "lot", 1, "350000.00", "mooe", "Q1", MODE_SVP),
  item("fppmp-2026-omcc-03", "off-planning", "Printing of Planning Forms, PPMP/APP Books and the Annual Report", "Printing Services", "lot", 1, "400000.00", "mooe", "Q2", MODE_SVP),
  item("fppmp-2026-omcc-04", "off-omcc", "Office Supplies — OMCC, BAC Secretariat and Planning Unit", "Office Supplies", "lot", 1, "600000.00", "mooe", "Q1", MODE_PSDBM),
  item("fppmp-2026-omcc-05", "off-bac", "Meals and Snacks for BAC Meetings and Bid Openings", "Catering Services", "lot", 1, "360000.00", "mooe", "Q1", MODE_SVP),
  item("fppmp-2026-omcc-06", "off-omcc", "Conference Room Audio-Visual System", "IT Equipment", "lot", 1, "550000.00", "co", "Q3", MODE_SVP),
  item("fppmp-2026-omcc-07", "off-omcc", "Medical Records Digitisation — Pilot", "IT Services", "lot", 1, "350000.00", "rhi", "Q3", MODE_SVP),
];

const OMCC_V2: PpmpItem[] = [
  ...OMCC_V1.map((entry) =>
    entry.id === "fppmp-2026-omcc-07" ? { ...entry, description: "Medical Records Digitisation — Pilot (Inpatient Records)", unitCost: "750000.00", amount: "750000.00" } : entry,
  ),
  item("fppmp-2026-omcc-08", "off-bacsec", "Bid-Opening Video Recording and Livestream Kit", "IT Equipment", "lot", 1, "480000.00", "co", "Q4", MODE_SVP),
];

/* -------------------------------------------------------- Final APP item ids */

/** Final APP item ids the Procurement module's Purchase Requests carry for these Final PPMP lines. */
const PROCUREMENT_APP_ITEMS: Record<string, string> = {
  "fppmp-2026-path-02": "app-2026-item-021",
  "fppmp-2026-surg-03": "app-2026-item-022",
  "fppmp-2026-nur-06": "app-2026-item-023",
  "fppmp-2026-hopss-03": "app-2026-item-024",
  "fppmp-2026-nur-05": "app-2026-item-025",
  "fppmp-2026-im-02": "app-2026-item-026",
  "fppmp-2026-nur-07": "app-2026-item-027",
  "fppmp-2026-rad-04": "app-2026-item-028",
  "fppmp-2026-path-04": "app-2026-item-029",
  "fppmp-2026-path-05": "app-2026-item-030",
  "fppmp-2026-rad-05": "app-2026-item-031",
  "fppmp-2026-nur-08": "app-2026-item-032",
  "fppmp-2026-nur-09": "app-2026-item-033",
  "fppmp-2026-pharm-02": "app-2026-item-034",
  "fppmp-2026-it-02": "app-2026-item-035",
  "fppmp-2026-engg-02": "app-2026-item-036",
};

export function appItemNumber(sequence: number): string {
  return `app-2026-item-${String(sequence).padStart(3, "0")}`;
}

/** Final APP item ids: SPINE and Procurement lines keep theirs; the rest take the free numbers in consolidation order. */
export const APP_ITEM_IDS: Record<string, string> = (() => {
  const map: Record<string, string> = { ...PROCUREMENT_APP_ITEMS };

  for (const project of SPINE) {
    map[project.ppmpItemId] = project.appItemId;
  }

  const used = new Set(Object.values(map));
  let sequence = 1;

  for (const entry of [...MS_V1, ...NS_V1, ...HOPSS_V1, ...FS_V1, ...OMCC_V2, ...MS_V2, ...NS_V2, ...HOPSS_V2]) {
    if (map[entry.id]) {
      continue;
    }

    while (used.has(appItemNumber(sequence))) {
      sequence += 1;
    }

    map[entry.id] = appItemNumber(sequence);
    used.add(map[entry.id]);
  }

  return map;
})();

/* ------------------------------------------------------------ Final PPMPs */

const PREP = {
  castillo: { id: "u-castillo", name: "Dr. Ramon Castillo" },
  banez: { id: "u-banez", name: "Leonora Bañez, RN" },
  pascual: { id: "staff-pascual", name: "Arnel Pascual" },
  fajardo: { id: "staff-fajardo", name: "Marites Fajardo, CPA" },
  olaguer: { id: "staff-olaguer", name: "Ma. Theresa Olaguer" },
};

type Preparer = (typeof PREP)[keyof typeof PREP];

function preparerOptions(preparer: Preparer, role: string) {
  return preparer.id.startsWith("staff-") ? { actorName: preparer.name, actorRole: role } : {};
}

function approvedPpmp(id: string, number: string, divisionId: string, divisionName: string, version: number, items: PpmpItem[], preparer: Preparer, role: string, dates: { created: string; submitted: string; approved: string }, extra: Partial<FinalPpmp> = {}): FinalPpmp {
  return {
    id,
    number,
    title: `Final PPMP and WFP FY 2026 — ${divisionName}${version > 1 ? ` (Revision ${version})` : ""}`,
    fiscalYear: 2026,
    version,
    items,
    preparedById: preparer.id,
    preparedByName: preparer.name,
    approvedById: "u-ramos",
    approvedAt: dates.approved,
    status: "approved",
    officeId: divisionId,
    documents: [
      documentRef(`doc-${id}-1`, `${number} — signed PPMP.pdf`, "Signed Final PPMP", dates.submitted, preparer.name, { sizeKb: 520 }),
      documentRef(`doc-${id}-2`, `${number} — WFP.xlsx`, "Work and Financial Plan", dates.submitted, preparer.name, { sizeKb: 96 }),
    ],
    history: [
      h(`his-${id}-1`, dates.created, preparer.id, "Prepared Final PPMP and WFP", { code: "create", to: "draft", ...preparerOptions(preparer, role) }),
      h(`his-${id}-2`, dates.submitted, preparer.id, "Submit for budget approval", { code: "submit", from: "draft", to: "submitted", ...preparerOptions(preparer, role) }),
      h(`his-${id}-3`, dates.approved, "u-ramos", "Approve Final PPMP", { code: "approve", from: "submitted", to: "approved", note: "Totals checked against the confirmed allocation for every fund." }),
    ],
    createdAt: dates.created,
    updatedAt: dates.approved,
    ...extra,
  };
}

const JAN = { created: "2026-01-02T09:00:00+08:00", submitted: "2026-01-02T15:30:00+08:00", approved: "2026-01-05T09:10:00+08:00" };

export const FINAL_PPMPS: FinalPpmp[] = [
  approvedPpmp("fppmp-2026-ms-v1", "FPPMP-2026-MS-01", "off-medsvc", "Medical Service", 1, MS_V1, PREP.castillo, "Division Head", JAN),
  {
    id: "fppmp-2026-ms-v2",
    number: "FPPMP-2026-MS-02",
    title: "Final PPMP and WFP FY 2026 — Medical Service (Revision 2)",
    fiscalYear: 2026,
    version: 2,
    revisionNote: "Adds four portable transport ventilators and two neonatal incubators after the Q3 equipment audit.",
    items: MS_V2,
    preparedById: "u-castillo",
    preparedByName: "Dr. Ramon Castillo",
    supersedesId: "fppmp-2026-ms-v1",
    status: "returned",
    officeId: "off-medsvc",
    documents: [documentRef("doc-fppmp-ms-v2-1", "FPPMP-2026-MS-02 — equipment audit memo.pdf", "Justification", "2026-09-02T10:00:00+08:00", "Dr. Ramon Castillo", { sizeKb: 210, status: "pending_review" })],
    history: [
      h("his-fppmp-ms-v2-1", "2026-09-01T14:10:00+08:00", "u-castillo", "Prepared Final PPMP and WFP", { code: "create", to: "draft", note: "Controlled revision of FPPMP-2026-MS-01." }),
      h("his-fppmp-ms-v2-2", "2026-09-02T10:05:00+08:00", "u-castillo", "Submit for budget approval", { code: "submit", from: "draft", to: "submitted" }),
      h("his-fppmp-ms-v2-3", "2026-09-04T14:15:00+08:00", "u-ramos", "Return for correction", {
        code: "return",
        from: "submitted",
        to: "returned",
        reason: "Capital Outlay items total ₱43,340,000.00, above the Medical Service Capital Outlay allocation of ₱42,000,000.00 by ₱1,340,000.00. Re-phase the neonatal incubators to FY 2027 or wait for the augmentation being prepared by the Planning Unit.",
      }),
    ],
    createdAt: "2026-09-01T14:10:00+08:00",
    updatedAt: "2026-09-04T14:15:00+08:00",
  },
  approvedPpmp("fppmp-2026-ns-v1", "FPPMP-2026-NS-01", "off-nursing", "Nursing Service", 1, NS_V1, PREP.banez, "Division Head", JAN),
  {
    id: "fppmp-2026-ns-v2",
    number: "FPPMP-2026-NS-02",
    title: "Final PPMP and WFP FY 2026 — Nursing Service (Revision 2)",
    fiscalYear: 2026,
    version: 2,
    revisionNote: "Moves the ICU beds re-bid to Q4 after the failed bidding and adds PPE buffer stock for the dengue season.",
    items: NS_V2,
    preparedById: "u-banez",
    preparedByName: "Leonora Bañez, RN",
    supersedesId: "fppmp-2026-ns-v1",
    status: "submitted",
    officeId: "off-nursing",
    documents: [
      documentRef("doc-fppmp-ns-v2-1", "FPPMP-2026-NS-02 — revised WFP.xlsx", "Work and Financial Plan", "2026-09-09T10:50:00+08:00", "Leonora Bañez, RN", { sizeKb: 88, status: "pending_review" }),
    ],
    history: [
      h("his-fppmp-ns-v2-1", "2026-08-28T09:20:00+08:00", "u-banez", "Prepared Final PPMP and WFP", { code: "create", to: "draft", note: "Controlled revision of FPPMP-2026-NS-01." }),
      h("his-fppmp-ns-v2-2", "2026-09-09T11:00:00+08:00", "u-banez", "Submit for budget approval", { code: "submit", from: "draft", to: "submitted" }),
    ],
    createdAt: "2026-08-28T09:20:00+08:00",
    updatedAt: "2026-09-09T11:00:00+08:00",
  },
  approvedPpmp("fppmp-2026-hopss-v1", "FPPMP-2026-HOPSS-01", "off-hopss", "HOPSS", 1, HOPSS_V1, PREP.pascual, "Division Head (HOPSS)", JAN),
  {
    id: "fppmp-2026-hopss-v2",
    number: "FPPMP-2026-HOPSS-02",
    title: "Final PPMP and WFP FY 2026 — HOPSS (Revision 2)",
    fiscalYear: 2026,
    version: 2,
    revisionNote: "Adds the overhaul of the 500 kVA standby generator within the existing Retained Income line.",
    items: HOPSS_V2,
    preparedById: PREP.pascual.id,
    preparedByName: PREP.pascual.name,
    supersedesId: "fppmp-2026-hopss-v1",
    status: "draft",
    officeId: "off-hopss",
    documents: [],
    history: [h("his-fppmp-hopss-v2-1", "2026-09-07T13:40:00+08:00", PREP.pascual.id, "Prepared Final PPMP and WFP", { code: "create", to: "draft", actorName: PREP.pascual.name, actorRole: "Division Head (HOPSS)" })],
    createdAt: "2026-09-07T13:40:00+08:00",
    updatedAt: "2026-09-07T13:40:00+08:00",
  },
  approvedPpmp("fppmp-2026-fs-v1", "FPPMP-2026-FS-01", "off-finance", "Finance Service", 1, FS_V1, PREP.fajardo, "Division Head (Finance)", JAN),
  approvedPpmp("fppmp-2026-omcc-v1", "FPPMP-2026-OMCC-01", "off-omcc", "Office of the Medical Center Chief", 1, OMCC_V1, PREP.olaguer, "Administrative Officer V (OMCC)", JAN, {
    supersededById: "fppmp-2026-omcc-v2",
  }),
  approvedPpmp(
    "fppmp-2026-omcc-v2",
    "FPPMP-2026-OMCC-02",
    "off-omcc",
    "Office of the Medical Center Chief",
    2,
    OMCC_V2,
    PREP.olaguer,
    "Administrative Officer V (OMCC)",
    { created: "2026-08-18T10:00:00+08:00", submitted: "2026-08-19T09:30:00+08:00", approved: "2026-08-21T15:45:00+08:00" },
    {
      supersedesId: "fppmp-2026-omcc-v1",
      revisionNote:
        "Raises the Medical Records digitisation pilot to ₱750,000.00 under augmentation ALLOC-2026-OMCC-02 and adds a video recording and livestream kit so bid openings can be recorded (decision register item 6).",
    },
  ),
];

/* -------------------------------------------------------------- Final APPs */

/** Final APP lines built from Final PPMP items (the APP never edits a PPMP line; it consolidates it). */
export function appItemsFrom(sources: FinalPpmp[], quarterOverrides: Record<string, Quarter> = {}, ids: Record<string, string> = APP_ITEM_IDS): AppItem[] {
  return sources.flatMap((ppmp) =>
    ppmp.items.map((entry) => ({
      id: ids[entry.id] ?? `app-2026-${entry.id}`,
      ppmpItemId: entry.id,
      finalPpmpId: ppmp.id,
      divisionId: divisionOf(entry.officeId),
      officeId: entry.officeId,
      description: entry.description,
      category: entry.category,
      modeLabel: entry.modeLabel,
      abc: entry.amount,
      quarter: quarterOverrides[entry.id] ?? entry.quarter,
      fundId: entry.fundId,
      projectKey: entry.projectKey,
    })),
  );
}

const ppmp = (id: string) => {
  const found = FINAL_PPMPS.find((entry) => entry.id === id);

  if (!found) {
    throw new Error(`Unknown Final PPMP ${id}`);
  }

  return found;
};

const V2_SOURCES = ["fppmp-2026-ms-v1", "fppmp-2026-ns-v1", "fppmp-2026-hopss-v1", "fppmp-2026-fs-v1", "fppmp-2026-omcc-v1"];
const V3_SOURCES = ["fppmp-2026-ms-v1", "fppmp-2026-ns-v1", "fppmp-2026-hopss-v1", "fppmp-2026-fs-v1", "fppmp-2026-omcc-v2"];

export const FINAL_APPS: FinalApp[] = [
  {
    id: "fapp-2026-v1",
    number: "FAPP-2026-V1",
    title: "Final Consolidated APP FY 2026",
    fiscalYear: 2026,
    version: 1,
    items: appItemsFrom(V2_SOURCES.map(ppmp), { "fppmp-2026-rad-01": "Q2", "fppmp-2026-im-01": "Q2", "fppmp-2026-it-01": "Q2" }),
    sourcePpmpIds: V2_SOURCES,
    preparedById: "u-deguzman",
    approvedById: "u-lim",
    approvedAt: "2026-01-05T14:20:00+08:00",
    lockedById: "u-deguzman",
    lockedAt: "2026-01-05T16:45:00+08:00",
    supersededById: "fapp-2026-v2",
    status: "locked",
    officeId: null,
    documents: [documentRef("doc-fapp-v1-1", "Final APP FY 2026 v1 — approved.pdf", "Approved APP", "2026-01-05T16:40:00+08:00", "Carmela De Guzman", { sizeKb: 1340, status: "superseded" })],
    history: [
      h("his-fapp-v1-1", "2026-01-05T09:30:00+08:00", "u-deguzman", "Consolidated Final APP from approved Final PPMPs", { code: "create", to: "draft" }),
      h("his-fapp-v1-2", "2026-01-05T11:00:00+08:00", "u-deguzman", "Submit for HoPE approval", { code: "submit", from: "draft", to: "for_approval", note: "Reviewed by the BAC on 5 Jan 2026." }),
      h("his-fapp-v1-3", "2026-01-05T14:20:00+08:00", "u-lim", "Approve Final APP", { code: "approve", from: "for_approval", to: "approved" }),
      h("his-fapp-v1-4", "2026-01-05T16:45:00+08:00", "u-deguzman", "Lock version", { code: "lock", from: "approved", to: "locked" }),
      h("his-fapp-v1-5", "2026-06-18T10:30:00+08:00", "u-deguzman", "Superseded by FAPP-2026-V2", { note: "Kept unchanged for the record." }),
    ],
    createdAt: "2026-01-05T09:30:00+08:00",
    updatedAt: "2026-06-18T10:30:00+08:00",
  },
  {
    id: "fapp-2026-v2",
    number: "FAPP-2026-V2",
    title: "Final Consolidated APP FY 2026",
    fiscalYear: 2026,
    version: 2,
    items: appItemsFrom(V2_SOURCES.map(ppmp)),
    sourcePpmpIds: V2_SOURCES,
    revisionNote:
      "Mid-year schedule realignment approved after the BAC review: Digital Radiography System Upgrade, Hemodialysis Machines and the HIS Server and Storage Upgrade moved from Q2 to Q3. No change to amounts or modes.",
    preparedById: "u-deguzman",
    approvedById: "u-lim",
    approvedAt: "2026-06-17T15:10:00+08:00",
    lockedById: "u-deguzman",
    lockedAt: "2026-06-18T10:30:00+08:00",
    supersedesId: "fapp-2026-v1",
    status: "locked",
    officeId: null,
    documents: [
      documentRef("doc-fapp-v2-1", "Final APP FY 2026 v2 — approved.pdf", "Approved APP", "2026-06-18T10:20:00+08:00", "Carmela De Guzman", { sizeKb: 1365 }),
      documentRef("doc-fapp-v2-2", "BAC Resolution No. 2026-061 — mid-year APP revision.pdf", "BAC resolution", "2026-06-12T16:00:00+08:00", "Carmela De Guzman", { sizeKb: 402 }),
    ],
    history: [
      h("his-fapp-v2-1", "2026-06-10T09:15:00+08:00", "u-deguzman", "Consolidated Final APP from approved Final PPMPs", { code: "create", to: "draft", note: "Controlled revision of FAPP-2026-V1." }),
      h("his-fapp-v2-2", "2026-06-12T16:10:00+08:00", "u-deguzman", "Submit for HoPE approval", { code: "submit", from: "draft", to: "for_approval", note: "BAC Resolution No. 2026-061 recommends the revision." }),
      h("his-fapp-v2-3", "2026-06-17T15:10:00+08:00", "u-lim", "Approve Final APP", { code: "approve", from: "for_approval", to: "approved" }),
      h("his-fapp-v2-4", "2026-06-18T10:30:00+08:00", "u-deguzman", "Lock version", { code: "lock", from: "approved", to: "locked", note: "Version 2 is now the version of record; version 1 is kept unchanged." }),
    ],
    createdAt: "2026-06-10T09:15:00+08:00",
    updatedAt: "2026-06-18T10:30:00+08:00",
  },
  {
    id: "fapp-2026-v3",
    number: "FAPP-2026-V3",
    title: "Final Consolidated APP FY 2026",
    fiscalYear: 2026,
    version: 3,
    items: appItemsFrom(V3_SOURCES.map(ppmp)),
    sourcePpmpIds: V3_SOURCES,
    revisionNote:
      "Consolidates the approved OMCC Final PPMP Revision 2: bid-opening video recording and livestream kit (₱480,000.00, Capital Outlay) and the enlarged Medical Records digitisation pilot (₱750,000.00, Retained Hospital Income).",
    preparedById: "u-deguzman",
    supersedesId: "fapp-2026-v2",
    status: "for_approval",
    officeId: null,
    documents: [documentRef("doc-fapp-v3-1", "Final APP FY 2026 v3 — for approval.xlsx", "Draft APP", "2026-09-08T15:50:00+08:00", "Carmela De Guzman", { sizeKb: 142, status: "pending_review" })],
    history: [
      h("his-fapp-v3-1", "2026-09-07T10:05:00+08:00", "u-deguzman", "Consolidated Final APP from approved Final PPMPs", { code: "create", to: "draft", note: "Controlled revision of FAPP-2026-V2." }),
      h("his-fapp-v3-2", "2026-09-08T15:55:00+08:00", "u-deguzman", "Submit for HoPE approval", { code: "submit", from: "draft", to: "for_approval", note: "Reviewed by the BAC on 8 Sep 2026." }),
    ],
    createdAt: "2026-09-07T10:05:00+08:00",
    updatedAt: "2026-09-08T15:55:00+08:00",
  },
];
