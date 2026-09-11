import { historyEntry } from "@/mock/seed-helpers";
import { SAMPLE_CALENDAR_LABEL } from "./constants";
import type { Holiday, HolidayType, NumberingScheme, ReferenceItem, ReferenceList } from "./types";

/**
 * Controlled lists, numbering schemes and the working calendar. Lists are
 * effective-dated: an item is end-dated, never deleted, so historical records
 * keep their meaning.
 */

const LOADED_AT = "2026-06-01T09:10:00+08:00";
const PILOT_START = "2026-06-01";

function item(code: string, label: string, meta?: Record<string, string>, options: Partial<ReferenceItem> = {}): ReferenceItem {
  return { code, label, effectiveFrom: options.effectiveFrom ?? PILOT_START, effectiveTo: options.effectiveTo ?? null, meta, ...options };
}

function list(seed: Omit<ReferenceList, "status" | "officeId" | "history" | "createdAt" | "updatedAt"> & { changes?: Array<{ at: string; action: string; note?: string }> }): ReferenceList {
  const { changes = [], ...rest } = seed;
  const history = [
    historyEntry(`his-${seed.id}-1`, LOADED_AT, "u-dizon", "List loaded", { note: `${seed.items.length} ${seed.itemNoun}s loaded for the BPMS pilot.` }),
    ...changes.map((change, index) => historyEntry(`his-${seed.id}-${index + 2}`, change.at, "u-dizon", change.action, { note: change.note })),
  ];

  return { ...rest, status: "active", officeId: null, history, createdAt: LOADED_AT, updatedAt: history[history.length - 1].at };
}

export const REFERENCE_LISTS: ReferenceList[] = [
  list({
    id: "ref-modes",
    code: "procurement.modes",
    name: "Procurement modes",
    description: "Modes offered when the mode decision is recorded. Conditions for each mode are in the procurement mode policy.",
    itemNoun: "mode",
    metaColumns: [{ key: "prefix", label: "Reference prefix" }],
    sourceNote: "Modes and their conditions pending BRHMC confirmation (A4)",
    openDecision: "A4",
    items: [
      item("competitive_bidding", "Competitive Bidding", { prefix: "CB" }),
      item("limited_source_bidding", "Limited Source Bidding", { prefix: "LSB" }),
      item("direct_contracting", "Direct Contracting", { prefix: "DC" }),
      item("direct_acquisition", "Direct Acquisition", { prefix: "DA" }),
      item("repeat_order", "Repeat Order", { prefix: "RO" }),
      item("small_value", "Negotiated — Small Value Procurement", { prefix: "SVP" }),
      item("negotiated_emergency", "Negotiated — Emergency Procurement", { prefix: "NEP" }),
      item("negotiated_two_failed", "Negotiated — After Two Failed Biddings", { prefix: "NTF" }),
      item("negotiated_agency", "Negotiated — Agency-to-Agency", { prefix: "AAA" }),
      item("direct_sales", "Direct Sales", { prefix: "DS" }),
      item("svp_legacy", "Small Value Procurement (legacy code)", { prefix: "SV" }, {
        effectiveFrom: "2026-01-01",
        effectiveTo: "2026-05-31",
        description: "Replaced by “small_value” when the pilot started. Kept so earlier records still resolve.",
      }),
    ],
  }),
  list({
    id: "ref-funds",
    code: "budget.fund_sources",
    name: "Fund sources",
    description: "Fund source classifications used on allocations, CAFs and reports. Amounts are recorded in the Budget module.",
    itemNoun: "fund source",
    metaColumns: [
      { key: "fiscalYear", label: "Fiscal year" },
      { key: "allotment", label: "Allotment class" },
    ],
    sourceNote: "Classifications as recorded by the Budget Section; identifiers pending BRHMC (B3)",
    openDecision: null,
    items: [
      item("GAA-2026-MOOE", "GAA 2026 — Maintenance and Other Operating Expenses", { fiscalYear: "2026", allotment: "MOOE" }, { effectiveFrom: "2026-01-01", effectiveTo: "2026-12-31" }),
      item("GAA-2026-CO", "GAA 2026 — Capital Outlay", { fiscalYear: "2026", allotment: "CO" }, { effectiveFrom: "2026-01-01", effectiveTo: "2026-12-31" }),
      item("RHI-2026", "Retained Hospital Income 2026", { fiscalYear: "2026", allotment: "Retained income" }, { effectiveFrom: "2026-01-01", effectiveTo: "2026-12-31" }),
      item("GAA-2025-MOOE", "GAA 2025 — Maintenance and Other Operating Expenses", { fiscalYear: "2025", allotment: "MOOE" }, { effectiveFrom: "2025-01-01", effectiveTo: "2025-12-31" }),
      item("GAA-2025-CO", "GAA 2025 — Capital Outlay", { fiscalYear: "2025", allotment: "CO" }, { effectiveFrom: "2025-01-01", effectiveTo: "2025-12-31" }),
      item("RHI-2025", "Retained Hospital Income 2025", { fiscalYear: "2025", allotment: "Retained income" }, { effectiveFrom: "2025-01-01", effectiveTo: "2025-12-31" }),
    ],
  }),
  list({
    id: "ref-doctypes",
    code: "document.types",
    name: "Document types",
    description: "Document kinds that can be attached, with the stage they belong to and their confidentiality class (docs/07 §10).",
    itemNoun: "document type",
    metaColumns: [
      { key: "stage", label: "Stage" },
      { key: "classification", label: "Classification" },
    ],
    sourceNote: "Required documents per stage pending BRHMC confirmation (A5)",
    openDecision: "A5",
    items: [
      item("PR", "Purchase Request", { stage: "Request", classification: "Internal" }),
      item("TOR", "Terms of Reference", { stage: "Request", classification: "Internal" }),
      item("TECHSPEC", "Technical Specifications", { stage: "Request", classification: "Internal" }),
      item("MKTSTUDY", "Market Study / Price Survey", { stage: "Request", classification: "Internal" }),
      item("CAF", "Certificate of Availability of Funds", { stage: "Funding", classification: "Internal" }),
      item("PBD", "Philippine Bidding Documents", { stage: "Posting", classification: "Public" }),
      item("BULLETIN", "Bid Bulletin", { stage: "Posting", classification: "Public" }),
      item("BID-TECH", "Technical bid envelope", { stage: "Bidding", classification: "Restricted — sealed until opening" }),
      item("BID-FIN", "Financial bid envelope", { stage: "Bidding", classification: "Restricted — sealed until opening" }),
      item("ABSTRACT", "Abstract of Bids", { stage: "Evaluation", classification: "Public once approved" }),
      item("PQ-REPORT", "Post-Qualification Report", { stage: "Evaluation", classification: "Confidential" }),
      item("BAC-RES", "BAC Resolution", { stage: "Award", classification: "Internal" }),
      item("NOA", "Notice of Award", { stage: "Award", classification: "Public" }),
      item("CONTRACT", "Contract or Purchase Order", { stage: "Contract", classification: "Confidential" }),
      item("PERF-SEC", "Performance Security", { stage: "Contract", classification: "Confidential" }),
      item("NTP", "Notice to Proceed", { stage: "Contract", classification: "Public" }),
      item("IAR", "Inspection and Acceptance Report", { stage: "Implementation", classification: "Internal" }),
      item("PHILGEPS-CERT", "PhilGEPS Certificate of Registration", { stage: "Supplier", classification: "Confidential" }),
      item("BUS-PERMIT", "Mayor’s or Business Permit", { stage: "Supplier", classification: "Confidential" }),
      item("TAX-CLR", "Tax Clearance", { stage: "Supplier", classification: "Confidential" }),
      item("AFS", "Audited Financial Statements", { stage: "Supplier", classification: "Confidential" }),
      item("OSS", "Omnibus Sworn Statement", { stage: "Bidding", classification: "Confidential" }),
      item("BSD", "Bid-Securing Declaration", { stage: "Bidding", classification: "Confidential" }),
      item("BO-DECL", "Beneficial Ownership Declaration", { stage: "Supplier", classification: "Restricted" }),
    ],
  }),
  list({
    id: "ref-uom",
    code: "reference.units_of_measure",
    name: "Units of measure",
    description: "Units used on PPMP items, purchase requests, deliveries and inspection reports.",
    itemNoun: "unit",
    metaColumns: [
      { key: "abbreviation", label: "Abbreviation" },
      { key: "kind", label: "Kind" },
    ],
    sourceNote: "Loaded from the Supply and Property Management Unit’s item catalogue",
    openDecision: null,
    changes: [{ at: "2026-09-07T10:20:00+08:00", action: "Item added: determination", note: "Requested by the Department of Pathology for reagent kits priced per determination." }],
    items: [
      item("piece", "Piece", { abbreviation: "pc", kind: "Count" }),
      item("unit", "Unit", { abbreviation: "unit", kind: "Count" }),
      item("set", "Set", { abbreviation: "set", kind: "Count" }),
      item("box", "Box", { abbreviation: "box", kind: "Package" }),
      item("pack", "Pack", { abbreviation: "pack", kind: "Package" }),
      item("bottle", "Bottle", { abbreviation: "btl", kind: "Package" }),
      item("vial", "Vial", { abbreviation: "vial", kind: "Package" }),
      item("ampule", "Ampule", { abbreviation: "amp", kind: "Package" }),
      item("tube", "Tube", { abbreviation: "tube", kind: "Package" }),
      item("ream", "Ream", { abbreviation: "ream", kind: "Package" }),
      item("roll", "Roll", { abbreviation: "roll", kind: "Package" }),
      item("pair", "Pair", { abbreviation: "pr", kind: "Count" }),
      item("kit", "Kit", { abbreviation: "kit", kind: "Package" }),
      item("determination", "Determination", { abbreviation: "det", kind: "Laboratory" }, { effectiveFrom: "2026-09-07" }),
      item("liter", "Liter", { abbreviation: "L", kind: "Volume" }),
      item("kilogram", "Kilogram", { abbreviation: "kg", kind: "Mass" }),
      item("cylinder", "Cylinder", { abbreviation: "cyl", kind: "Medical gas" }),
      item("cubic_meter", "Cubic meter", { abbreviation: "m³", kind: "Medical gas" }),
      item("lot", "Lot", { abbreviation: "lot", kind: "Grouping" }),
      item("month", "Month of service", { abbreviation: "mo", kind: "Service" }),
      item("dozen", "Dozen", { abbreviation: "doz", kind: "Count" }, {
        effectiveTo: "2026-07-31",
        description: "Retired — quantities are recorded in pieces to match the item catalogue.",
      }),
    ],
  }),
  list({
    id: "ref-categories",
    code: "procurement.categories",
    name: "Procurement categories",
    description: "Categories used to group projects on the APP, procurement activities and reports.",
    itemNoun: "category",
    metaColumns: [{ key: "class", label: "Class" }],
    sourceNote: "Hospital categories used in FY 2026 planning",
    openDecision: null,
    items: [
      item("medical_equipment", "Medical Equipment", { class: "Goods" }),
      item("imaging_equipment", "Imaging Equipment", { class: "Goods" }),
      item("laboratory_reagents", "Laboratory Reagents", { class: "Goods" }),
      item("medical_supplies", "Medical Supplies", { class: "Goods" }),
      item("medical_gases", "Medical Gases", { class: "Goods" }),
      item("surgical_instruments", "Surgical Instruments", { class: "Goods" }),
      item("linen_garments", "Linen & Garments", { class: "Goods" }),
      item("it_equipment", "IT Equipment", { class: "Goods" }),
      item("facilities_equipment", "Facilities Equipment", { class: "Goods" }),
      item("transport_equipment", "Transport Equipment", { class: "Goods" }),
      item("maintenance_services", "Maintenance Services", { class: "General support services" }),
      item("infrastructure", "Infrastructure Projects", { class: "Infrastructure" }),
      item("consulting", "Consulting Services", { class: "Consulting" }),
    ],
  }),
];

/* ------------------------------------------------------------------ */
/* Numbering schemes                                                   */
/* ------------------------------------------------------------------ */

function scheme(seed: Omit<NumberingScheme, "officeId" | "history" | "createdAt" | "updatedAt" | "status"> & { status?: NumberingScheme["status"]; changes?: Array<{ at: string; action: string; reason?: string; note?: string }> }): NumberingScheme {
  const { changes = [], status = "active", ...rest } = seed;
  const history = [
    historyEntry(`his-${seed.id}-1`, LOADED_AT, "u-dizon", "Scheme configured", { note: `Format ${seed.formatTemplate}.` }),
    ...changes.map((change, index) => historyEntry(`his-${seed.id}-${index + 2}`, change.at, "u-dizon", change.action, { reason: change.reason, note: change.note })),
  ];

  return { ...rest, status, officeId: null, history, createdAt: LOADED_AT, updatedAt: history[history.length - 1].at };
}

export const NUMBERING_SCHEMES: NumberingScheme[] = [
  scheme({
    id: "num-proposal",
    code: "planning.proposal",
    name: "Project proposal number",
    moduleLabel: "Planning",
    formatTemplate: "{prefix}-{fiscal_year}-{sequence:4}",
    prefix: "PROP",
    resetPeriod: "fiscal_year",
    sampleTokens: {},
    counters: [
      { scopeKey: "2026", currentValue: 24, lastIssuedAt: "2025-09-19T15:40:00+08:00" },
      { scopeKey: "2027", currentValue: 42, lastIssuedAt: "2026-02-27T16:55:00+08:00" },
      { scopeKey: "2028", currentValue: 30, lastIssuedAt: "2026-09-10T14:18:00+08:00" },
    ],
    note: "Numbered by the fiscal year the proposal is for, not the year it was written.",
  }),
  scheme({
    id: "num-pr",
    code: "procurement.pr",
    name: "Purchase Request number",
    moduleLabel: "Procurement",
    formatTemplate: "{prefix}-{fiscal_year}-{sequence:4}",
    prefix: "PR",
    resetPeriod: "fiscal_year",
    sampleTokens: {},
    counters: [{ scopeKey: "2026", currentValue: 53, lastIssuedAt: "2026-09-10T09:05:00+08:00" }],
  }),
  scheme({
    id: "num-caf",
    code: "budget.caf",
    name: "Certificate of Availability of Funds number",
    moduleLabel: "Budget",
    formatTemplate: "{prefix}-{fiscal_year}-{sequence:4}",
    prefix: "CAF",
    resetPeriod: "fiscal_year",
    sampleTokens: {},
    counters: [{ scopeKey: "2026", currentValue: 41, lastIssuedAt: "2026-09-07T15:13:00+08:00" }],
    note: "Format and yearly reset pending BRHMC confirmation (B1).",
  }),
  scheme({
    id: "num-activity",
    code: "procurement.activity",
    name: "Procurement activity reference",
    moduleLabel: "Procurement",
    formatTemplate: "{agency}-{mode_code}-{fiscal_year}-{sequence:3}",
    prefix: "BRHMC",
    resetPeriod: "fiscal_year",
    sampleTokens: { agency: "BRHMC", mode_code: "CB" },
    counters: [{ scopeKey: "2026", currentValue: 31, lastIssuedAt: "2026-08-14T10:30:00+08:00" }],
    note: "One sequence per fiscal year shared by every mode; the mode prefix comes from the procurement modes list.",
  }),
  scheme({
    id: "num-resolution",
    code: "bac.resolution",
    name: "BAC resolution number",
    moduleLabel: "BAC",
    formatTemplate: "{fiscal_year}-{sequence:3}",
    prefix: "BAC Resolution No.",
    resetPeriod: "fiscal_year",
    sampleTokens: {},
    counters: [{ scopeKey: "2026", currentValue: 118, lastIssuedAt: "2026-09-04T16:10:00+08:00" }],
  }),
  scheme({
    id: "num-bulletin",
    code: "procurement.bulletin",
    name: "Bid bulletin number",
    moduleLabel: "Procurement",
    formatTemplate: "Bid Bulletin No. {sequence}",
    prefix: "",
    resetPeriod: "activity",
    sampleTokens: {},
    counters: [{ scopeKey: "BRHMC-CB-2026-015", currentValue: 1, lastIssuedAt: "2026-09-04T11:00:00+08:00" }],
    changes: [
      {
        at: "2026-09-04T09:15:00+08:00",
        action: "Format changed",
        reason: "Match the heading on the BAC Secretariat’s bulletin form (A11).",
        note: "Bulletin {sequence} → Bid Bulletin No. {sequence}",
      },
    ],
  }),
  scheme({
    id: "num-noa",
    code: "award.noa",
    name: "Notice of Award number",
    moduleLabel: "Award",
    formatTemplate: "{prefix}-{fiscal_year}-{sequence:3}",
    prefix: "NOA",
    resetPeriod: "fiscal_year",
    sampleTokens: {},
    counters: [{ scopeKey: "2026", currentValue: 14, lastIssuedAt: "2026-09-02T14:30:00+08:00" }],
  }),
  scheme({
    id: "num-contract",
    code: "contract.record",
    name: "Contract number",
    moduleLabel: "Contracts",
    formatTemplate: "{prefix}-{fiscal_year}-{sequence:3}",
    prefix: "CTR",
    resetPeriod: "fiscal_year",
    sampleTokens: {},
    counters: [{ scopeKey: "2026", currentValue: 21, lastIssuedAt: "2026-09-03T10:05:00+08:00" }],
  }),
  scheme({
    id: "num-myca",
    code: "myca.request",
    name: "Multi-Year Contract Authority request number",
    moduleLabel: "MYCA",
    formatTemplate: "{prefix}-{fiscal_year}-{sequence:3}",
    prefix: "MYCA",
    resetPeriod: "fiscal_year",
    sampleTokens: {},
    counters: [{ scopeKey: "2026", currentValue: 2, lastIssuedAt: "2026-07-10T09:40:00+08:00" }],
  }),
  scheme({
    id: "num-iar",
    code: "contract.iar",
    name: "Inspection and Acceptance Report number",
    moduleLabel: "Contracts",
    formatTemplate: "{prefix}-{fiscal_year}-{sequence:4}",
    prefix: "IAR",
    resetPeriod: "fiscal_year",
    sampleTokens: {},
    counters: [{ scopeKey: "2026", currentValue: 37, lastIssuedAt: "2026-09-01T11:20:00+08:00" }],
  }),
  scheme({
    id: "num-supplemental-app",
    code: "budget.supplemental_app",
    name: "Supplemental APP number",
    moduleLabel: "Budget",
    formatTemplate: "{prefix}-{fiscal_year}-{sequence:2}",
    prefix: "SAPP",
    resetPeriod: "fiscal_year",
    sampleTokens: {},
    counters: [],
    status: "suspended",
    note: "Not in use — Supplemental APP rules have not been provided yet (B5).",
  }),
];

/* ------------------------------------------------------------------ */
/* Holiday calendar                                                    */
/* ------------------------------------------------------------------ */

function holiday(date: string, name: string, type: HolidayType, note?: string, withdrawn?: { at: string; reason: string }): Holiday {
  const id = `hol-${date}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24)}`;
  const history = [historyEntry(`his-${id}-1`, LOADED_AT, "u-dizon", "Calendar entry added", { note: SAMPLE_CALENDAR_LABEL })];

  if (withdrawn) {
    history.push(historyEntry(`his-${id}-2`, withdrawn.at, "u-dizon", "Calendar entry withdrawn", { reason: withdrawn.reason }));
  }

  return {
    id,
    status: withdrawn ? "withdrawn" : "active",
    officeId: null,
    date,
    name,
    type,
    source: SAMPLE_CALENDAR_LABEL,
    note,
    withdrawnReason: withdrawn?.reason,
    history,
    createdAt: LOADED_AT,
    updatedAt: history[history.length - 1].at,
  };
}

export const HOLIDAYS: Holiday[] = [
  holiday("2026-01-01", "New Year’s Day", "regular"),
  holiday("2026-02-17", "Chinese New Year", "special_non_working"),
  holiday("2026-02-25", "EDSA People Power Revolution Anniversary", "special_working", "Offices open; counted as a working day."),
  holiday("2026-03-20", "Eid’l Fitr", "regular", "Date follows the yearly proclamation."),
  holiday("2026-04-02", "Maundy Thursday", "regular"),
  holiday("2026-04-03", "Good Friday", "regular"),
  holiday("2026-04-04", "Black Saturday", "special_non_working"),
  holiday("2026-04-09", "Araw ng Kagitingan", "regular"),
  holiday("2026-05-01", "Labor Day", "regular"),
  holiday("2026-05-27", "Eid’l Adha", "regular", "Date follows the yearly proclamation."),
  holiday("2026-06-12", "Independence Day", "regular"),
  holiday("2026-07-17", "Local special day — Legazpi City", "local", "City-level non-working day; confirm against the city proclamation."),
  holiday("2026-08-21", "Ninoy Aquino Day", "special_non_working"),
  holiday("2026-08-31", "National Heroes Day", "regular"),
  holiday("2026-09-18", "Regional special day (proposed)", "special_non_working", undefined, {
    at: "2026-08-24T10:40:00+08:00",
    reason: "Not proclaimed — it had been entered from an unofficial announcement.",
  }),
  holiday("2026-10-31", "All Saints’ Day Eve", "special_non_working"),
  holiday("2026-11-01", "All Saints’ Day", "special_non_working"),
  holiday("2026-11-30", "Bonifacio Day", "regular"),
  holiday("2026-12-08", "Feast of the Immaculate Conception of Mary", "special_non_working"),
  holiday("2026-12-24", "Christmas Eve", "special_non_working"),
  holiday("2026-12-25", "Christmas Day", "regular"),
  holiday("2026-12-30", "Rizal Day", "regular"),
  holiday("2026-12-31", "Last Day of the Year", "special_non_working"),
];
