import { SPINE, type SpineProject } from "@/mock/spine";
import type { PpmpSourceItem } from "./types";

/**
 * Approved Final PPMP 2026 items a purchase request can be raised from. The
 * fifteen SPINE projects keep their shared ids; the rest are additional
 * approved lines so end users can try creating a PR. The Budget module owns
 * the Final PPMP itself — this is the procurement module's read-only view.
 */

export const FUND_SOURCES = {
  mooe: "GAA 2026 — Maintenance and Other Operating Expenses",
  co: "GAA 2026 — Capital Outlay",
  rhi: "Retained Hospital Income 2026",
} as const;

/** Confirmed FY 2026 division allocations (Budget module figures). */
export const DIVISION_ALLOCATIONS: Record<string, string> = {
  "off-medsvc": "88400000.00",
  "off-nursing": "41600000.00",
  "off-hopss": "38200000.00",
  "off-finance": "9800000.00",
  "off-omcc": "6300000.00",
};

const SPINE_FUND: Record<string, string> = {
  hema: FUND_SOURCES.co,
  dr: FUND_SOURCES.co,
  oxygen: FUND_SOURCES.mooe,
  surgical: FUND_SOURCES.mooe,
  ppe: FUND_SOURCES.mooe,
  linen: FUND_SOURCES.mooe,
  dialysis: FUND_SOURCES.co,
  aircon: FUND_SOURCES.co,
  ambulance: FUND_SOURCES.co,
  icubeds: FUND_SOURCES.co,
  reagents: FUND_SOURCES.mooe,
  hisserver: FUND_SOURCES.co,
  coldchain: FUND_SOURCES.co,
  ultrasound: FUND_SOURCES.co,
  ctmaint: FUND_SOURCES.mooe,
};

const SPINE_SCHEDULE: Record<string, string> = {
  hema: "Q3 2026",
  dr: "Q3 2026",
  oxygen: "Q1 2026 (early procurement)",
  surgical: "Q2 2026",
  ppe: "Q3 2026",
  linen: "Q2 2026",
  dialysis: "Q3 2026",
  aircon: "Q3 2026",
  ambulance: "Q3 2026",
  icubeds: "Q2 2026",
  reagents: "Q1 2026 (early procurement)",
  hisserver: "Q3 2026",
  coldchain: "Q3 2026",
  ultrasound: "Q4 2026",
  ctmaint: "Q2 2026",
};

function fromSpine(project: SpineProject): PpmpSourceItem {
  return {
    id: project.ppmpItemId,
    reference: project.ppmpItemId.toUpperCase(),
    title: project.title,
    officeId: project.officeId,
    category: project.category,
    fundSource: SPINE_FUND[project.key] ?? FUND_SOURCES.mooe,
    amount: project.abc,
    appItemId: project.appItemId,
    proposalId: project.proposalId,
    proposalNo: project.proposalNo,
    projectKey: project.key,
    mycaRequired: project.requiresMyca,
    mycaId: project.mycaId,
    schedule: SPINE_SCHEDULE[project.key] ?? "2026",
  };
}

function item(
  id: string,
  title: string,
  officeId: string,
  category: string,
  fundSource: string,
  amount: string,
  appSeq: string,
  proposalSeq: string,
  schedule: string,
): PpmpSourceItem {
  return {
    id,
    reference: id.toUpperCase(),
    title,
    officeId,
    category,
    fundSource,
    amount,
    appItemId: `app-2026-item-${appSeq}`,
    proposalId: `prop-2026-${proposalSeq}`,
    proposalNo: `PROP-2026-${proposalSeq}`,
    schedule,
  };
}

const ADDITIONAL_ITEMS: PpmpSourceItem[] = [
  // Lines that already carry a purchase request.
  item("fppmp-2026-path-02", "Micropipettes, Laboratory Glassware and Filtered Pipette Tips", "off-path", "Laboratory Supplies", FUND_SOURCES.mooe, "450000.00", "021", "0025", "Q3 2026"),
  item("fppmp-2026-surg-03", "Laparoscopic Hand Instrument Sets and Reusable Trocars", "off-surg", "Surgical Instruments", FUND_SOURCES.mooe, "780000.00", "022", "0026", "Q2 2026"),
  item("fppmp-2026-nur-06", "Barcode Patient Wristband Printers and Wristbands", "off-nursing", "IT Equipment", FUND_SOURCES.rhi, "860000.00", "023", "0027", "Q3 2026"),
  item("fppmp-2026-hopss-03", "Janitorial and Housekeeping Services (12 Months)", "off-hopss", "General Support Services", FUND_SOURCES.mooe, "3480000.00", "024", "0028", "Q3 2026"),
  item("fppmp-2026-nur-05", "Multi-Parameter Patient Monitors (6 Units) for the Emergency Room", "off-nursing", "Medical Equipment", FUND_SOURCES.co, "1980000.00", "025", "0029", "Q3 2026"),
  item("fppmp-2026-im-02", "12-Lead ECG Machines (3 Units)", "off-im", "Medical Equipment", FUND_SOURCES.co, "720000.00", "026", "0030", "Q3 2026"),
  item("fppmp-2026-nur-07", "Nebulizers and Portable Suction Machines for the Pediatric Ward", "off-nursing", "Medical Equipment", FUND_SOURCES.mooe, "640000.00", "027", "0031", "Q3 2026"),
  item("fppmp-2026-rad-04", "Lead Aprons, Thyroid Shields and Radiation Protection Accessories", "off-rad", "Radiation Safety Supplies", FUND_SOURCES.mooe, "450000.00", "028", "0032", "Q3 2026"),
  // Approved lines with no purchase request yet.
  item("fppmp-2026-path-04", "Blood Bank Refrigerator (1 Unit)", "off-path", "Laboratory Equipment", FUND_SOURCES.rhi, "950000.00", "029", "0033", "Q4 2026"),
  item("fppmp-2026-path-05", "Binocular LED Microscopes (6 Units)", "off-path", "Laboratory Equipment", FUND_SOURCES.co, "540000.00", "030", "0034", "Q4 2026"),
  item("fppmp-2026-rad-05", "Diagnostic-Grade PACS Reading Monitors (4 Units)", "off-rad", "Imaging Equipment", FUND_SOURCES.co, "1120000.00", "031", "0035", "Q4 2026"),
  item("fppmp-2026-nur-08", "Volumetric Infusion Pumps (8 Units)", "off-nursing", "Medical Equipment", FUND_SOURCES.co, "1360000.00", "032", "0036", "Q4 2026"),
  item("fppmp-2026-nur-09", "Wheelchairs and Patient Transport Stretchers", "off-nursing", "Medical Equipment", FUND_SOURCES.mooe, "480000.00", "033", "0037", "Q4 2026"),
  item("fppmp-2026-pharm-02", "Medication Carts with Locking Drawers (6 Units)", "off-pharm", "Medical Equipment", FUND_SOURCES.rhi, "390000.00", "034", "0038", "Q4 2026"),
  item("fppmp-2026-it-02", "Desktop Computers for Nursing Stations (25 Units)", "off-it", "IT Equipment", FUND_SOURCES.co, "1375000.00", "035", "0039", "Q4 2026"),
  item("fppmp-2026-engg-02", "Generator Set Preventive Maintenance (12 Months)", "off-engg", "Maintenance Services", FUND_SOURCES.mooe, "360000.00", "036", "0040", "Q4 2026"),
];

export const PPMP_SOURCE_ITEMS: PpmpSourceItem[] = [...SPINE.filter((project) => project.fiscalYear === 2026).map(fromSpine), ...ADDITIONAL_ITEMS];

export const PPMP_ITEMS_BY_ID = new Map(PPMP_SOURCE_ITEMS.map((entry) => [entry.id, entry]));
