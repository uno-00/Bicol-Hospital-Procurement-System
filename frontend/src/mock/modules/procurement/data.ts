import { multiplyAmount, sumAmounts } from "@/lib/decimal";
import { descendantOfficeIds, USERS_BY_ID } from "@/mock/people";
import { documentRef, historyEntry } from "@/mock/seed-helpers";
import { SPINE_BY_KEY, type ActivityStage, type SpineProject } from "@/mock/spine";
import type { AuditEvent, DocumentRef, DocumentStatus, HistoryEntry, NotificationItem } from "@/mock/types";
import { MODE_RULE_SET, modeOption, recommendMode } from "./mode-rules";
import { PPMP_ITEMS_BY_ID } from "./ppmp-items";
import { EVENT_TYPES, keyDatesFrom, manilaTimestamp as ts } from "./timeline";
import type {
  BidBulletin,
  CalendarChange,
  CalendarEvent,
  CalendarEventStatus,
  CalendarEventType,
  Clarification,
  MarketQuotation,
  Posting,
  PostingChannel,
  PrLineItem,
  PrStatus,
  ProcurementActivity,
  PurchaseRequest,
  TermsOfReference,
} from "./types";

/**
 * FY 2026 procurement sample data. One purchase request per SPINE project
 * (same ids and numbers), one procurement activity per SPINE project that has
 * reached the activity stage, plus a few extra records so every workflow
 * status can be seen. All people, suppliers and references are fictional.
 */

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

function spine(key: string): SpineProject {
  const project = SPINE_BY_KEY.get(key);

  if (!project) {
    throw new Error(`Unknown SPINE project "${key}"`);
  }

  return project;
}

/** Staff who appear in the storyline without a demo sign-in account. */
const STAFF: Record<string, { name: string; role: string }> = {
  "staff-ong": { name: "Dr. Samuel Ong", role: "End User / Proponent" },
  "staff-arce": { name: "Dr. Felicidad Arce", role: "End User / Proponent" },
  "staff-robles": { name: "Engr. Dante Robles", role: "End User / Proponent" },
  "staff-pascual": { name: "Arnel Pascual", role: "Division Head" },
  "staff-lagman": { name: "Paolo Lagman", role: "End User / Proponent" },
  "staff-tolentino": { name: "Rowena Tolentino, RPh", role: "End User / Proponent" },
};

type HistoryOptions = NonNullable<Parameters<typeof historyEntry>[4]>;

function hist(id: string, at: string, actorId: string, action: string, options: HistoryOptions = {}): HistoryEntry {
  const staff = STAFF[actorId];

  return historyEntry(id, at, actorId, action, staff ? { actorName: staff.name, actorRole: staff.role, ...options } : options);
}

function nameOf(actorId: string): string {
  return USERS_BY_ID.get(actorId)?.name ?? STAFF[actorId]?.name ?? actorId;
}

const SECRETARIAT = "Carmela De Guzman";

// ---------------------------------------------------------------------------
// Purchase requests
// ---------------------------------------------------------------------------

type LineRow = [description: string, specification: string, unit: string, quantity: number, unitCost: string];
type QuoteRow = [supplierName: string, amount: string, quotedOn: string, reference: string, supplierId?: string];

interface PrSeed {
  id: string;
  number: string;
  title: string;
  officeId: string;
  ppmpItemId: string;
  requesterId: string;
  purpose: string;
  lines: LineRow[];
  quotes: QuoteRow[];
  market: { method: string; on: string; notes: string };
  tor: TermsOfReference;
  status: PrStatus;
  created: string;
  submitted?: string;
  endorsed?: string;
  endorserId?: string;
  endorsementNote?: string;
  approved?: string;
  returned?: { at: string; byId: string; reason: string };
  rejected?: { at: string; reason: string };
  caf?: { id?: string; no: string; issuedAt: string };
  activity?: { id: string; referenceNo: string; openedAt: string };
}

type SpinePrDetails = Omit<PrSeed, "id" | "number" | "title" | "officeId" | "ppmpItemId" | "caf" | "activity">;

function fromSpinePr(project: SpineProject, details: SpinePrDetails, activityOpenedAt?: string): PrSeed {
  return {
    ...details,
    id: project.prId,
    number: project.prNo,
    title: project.title,
    officeId: project.officeId,
    ppmpItemId: project.ppmpItemId,
    caf: project.cafNo && project.keyDates.cafIssued ? { id: project.cafId, no: project.cafNo, issuedAt: project.keyDates.cafIssued } : undefined,
    activity:
      project.activityId && project.activityRef && activityOpenedAt ? { id: project.activityId, referenceNo: project.activityRef, openedAt: activityOpenedAt } : undefined,
  };
}

const MARKET_RFQ = "Request for quotations from suppliers";
const MARKET_RFQ_PHILGEPS = "Request for quotations and review of recent government contract prices (PhilGEPS award notices)";
const MARKET_PS_DBM = "Price monitoring against the DBM Procurement Service price list";
const MARKET_PRICE_LISTS = "Canvass of manufacturer and distributor price lists";

function divisionHeadFor(officeId: string): string {
  if (descendantOfficeIds("off-medsvc").includes(officeId)) {
    return "u-castillo";
  }

  if (descendantOfficeIds("off-nursing").includes(officeId)) {
    return "u-banez";
  }

  return "staff-pascual";
}

function documentStatusFor(status: PrStatus): DocumentStatus {
  if (status === "draft") {
    return "draft";
  }

  return status === "approved" ? "approved" : "pending_review";
}

function buildPr(seed: PrSeed): PurchaseRequest {
  const item = PPMP_ITEMS_BY_ID.get(seed.ppmpItemId);

  if (!item) {
    throw new Error(`Unknown PPMP item "${seed.ppmpItemId}"`);
  }

  const code = seed.number.slice(3).toLowerCase();
  const requesterName = nameOf(seed.requesterId);
  const endorserId = seed.endorserId ?? divisionHeadFor(seed.officeId);
  const lineItems: PrLineItem[] = seed.lines.map(([description, specification, unit, quantity, unitCost], index) => ({
    id: `${seed.id}-line-${index + 1}`,
    description,
    specification,
    unit,
    quantity,
    unitCost,
  }));
  const quotations: MarketQuotation[] = seed.quotes.map(([supplierName, amount, quotedOn, reference, supplierId], index) => ({
    id: `${seed.id}-quote-${index + 1}`,
    supplierName,
    amount,
    quotedOn,
    reference,
    supplierId,
  }));

  const history: HistoryEntry[] = [
    hist(`his-pr${code}-1`, seed.created, seed.requesterId, "Created as draft", { code: "create", to: "draft", note: `Created from Final PPMP item ${item.reference}.` }),
  ];

  if (seed.submitted) {
    history.push(hist(`his-pr${code}-2`, seed.submitted, seed.requesterId, "Submit PR", { code: "submit", from: "draft", to: "submitted" }));
  }

  if (seed.endorsed) {
    history.push(hist(`his-pr${code}-3`, seed.endorsed, endorserId, "Endorse PR", { code: "review", from: "submitted", to: "endorsed", note: seed.endorsementNote }));
  }

  if (seed.approved) {
    history.push(hist(`his-pr${code}-4`, seed.approved, "u-salvador", "Approve PR", { code: "approve", from: "endorsed", to: "approved" }));
  }

  if (seed.returned) {
    history.push(hist(`his-pr${code}-5`, seed.returned.at, seed.returned.byId, "Return for correction", { code: "return", from: "submitted", to: "returned", reason: seed.returned.reason }));
  }

  if (seed.rejected) {
    history.push(hist(`his-pr${code}-6`, seed.rejected.at, "u-salvador", "Reject PR", { code: "reject", from: "endorsed", to: "rejected", reason: seed.rejected.reason }));
  }

  if (seed.caf) {
    history.push(
      hist(`his-pr${code}-7`, ts(seed.caf.issuedAt, "15:00"), "u-ramos", `${seed.caf.no} issued by the Budget Section`, {
        code: "caf_issued",
        note: "Certificate of Availability of Funds issued; the certified amount is locked.",
      }),
    );
  }

  if (seed.activity) {
    history.push(
      hist(`his-pr${code}-8`, seed.activity.openedAt, "u-deguzman", `Procurement activity ${seed.activity.referenceNo} opened`, {
        code: "activity_opened",
        note: "Mode decision requested from the BAC Chairperson.",
      }),
    );
  }

  history.sort((a, b) => a.at.localeCompare(b.at));

  const docStatus = documentStatusFor(seed.status);
  const documents: DocumentRef[] = [
    documentRef(`doc-pr${code}-1`, `${seed.number} Purchase Request.pdf`, "Purchase Request form", seed.submitted ?? seed.created, requesterName, { status: docStatus, sizeKb: 186 }),
    documentRef(`doc-pr${code}-2`, `${seed.number} Technical Specifications.docx`, "Terms of Reference / specifications", seed.created, requesterName, { status: docStatus, sizeKb: 244 }),
    documentRef(`doc-pr${code}-3`, `${seed.number} Market Study.xlsx`, "Market study", seed.created, requesterName, { status: docStatus, sizeKb: 98 }),
  ];

  if (seed.status === "approved" && seed.approved) {
    documents.push(documentRef(`doc-pr${code}-4`, `Certificate of PPMP and APP Inclusion — ${seed.number}.pdf`, "Certificate of inclusion", seed.approved, "Liza Mercado", { sizeKb: 132 }));
  }

  return {
    id: seed.id,
    status: seed.status,
    number: seed.number,
    title: seed.title,
    officeId: seed.officeId,
    fiscalYear: 2026,
    category: item.category,
    purpose: seed.purpose,
    ppmpItemId: item.id,
    ppmpItemRef: item.reference,
    appItemId: item.appItemId,
    proposalId: item.proposalId,
    proposalNo: item.proposalNo,
    projectKey: item.projectKey,
    fundSource: item.fundSource,
    requestedById: USERS_BY_ID.has(seed.requesterId) ? seed.requesterId : undefined,
    requestedByName: requesterName,
    lineItems,
    total: sumAmounts(lineItems.map((line) => multiplyAmount(line.unitCost, line.quantity))),
    ppmpAvailable: item.amount,
    marketStudy: { method: seed.market.method, quotations, conductedByName: requesterName, conductedOn: seed.market.on, notes: seed.market.notes },
    tor: seed.tor,
    documents,
    mycaRequired: item.mycaRequired,
    mycaId: item.mycaId,
    submittedAt: seed.submitted,
    endorsedAt: seed.endorsed,
    endorsedByName: seed.endorsed ? nameOf(endorserId) : undefined,
    approvedAt: seed.approved,
    approvedByName: seed.approved ? "Rhea Salvador" : undefined,
    returnReason: seed.returned?.reason,
    rejectReason: seed.rejected?.reason,
    cafId: seed.caf?.id,
    cafNo: seed.caf?.no,
    cafIssuedAt: seed.caf?.issuedAt,
    activityId: seed.activity?.id,
    history,
    createdAt: seed.created,
    updatedAt: history[history.length - 1].at,
  };
}

/** When each activity record was opened (shared by the PR history and the activity history). */
const OPENED = {
  hema: ts("2026-07-08", "10:20"),
  dr: ts("2026-08-05", "09:40"),
  oxygen: ts("2025-11-18", "09:00"),
  surgical: ts("2026-06-02", "10:00"),
  ppe: ts("2026-08-13", "09:00"),
  linen: ts("2026-05-21", "10:00"),
  dialysis: ts("2026-09-08", "10:15"),
  aircon: ts("2026-08-26", "09:30"),
  ambulance: ts("2026-08-12", "09:00"),
  icubeds: ts("2026-05-06", "10:00"),
  reagents: ts("2025-11-12", "09:00"),
  ctmaint: ts("2026-05-13", "10:00"),
  monitors: ts("2026-08-31", "10:00"),
  janitorial: ts("2026-08-06", "09:00"),
  wristbands: ts("2026-08-21", "09:00"),
};

const HOPSS_HEAD_NOTE = "Endorsed at OMCC level because the requesting officer heads HOPSS.";

const hemaPr = fromSpinePr(
  spine("hema"),
  {
    requesterId: "u-villanueva",
    purpose:
      "Replace the Clinical Laboratory's 12-year-old 3-part hematology analyzer, which broke down 14 times in the past year, to keep 24/7 complete blood count services running for about 300 requests a day.",
    lines: [
      ["Automated hematology analyzer, 5-part differential", "Fully automated, closed- and open-tube modes, at least 60 CBC runs per hour, with 3 kVA online UPS", "unit", 1, "4150000.00"],
      ["Reagent starter kit", "Diluent, lyse, cleaner and tri-level controls sufficient for three months at 300 CBC runs per day", "lot", 1, "520000.00"],
      ["Installation, LIS interface and training", "HL7 v2.5 interface to the hospital LIS, training for 12 medical technologists, three-year preventive maintenance", "lot", 1, "180000.00"],
    ],
    quotes: [
      ["Mayon Medical Supplies Corporation", "4920000.00", "2026-05-28", "MMSC-Q-2026-0412", "sup-mayon"],
      ["Bicol Diagnostics Solutions, Inc.", "4835000.00", "2026-05-29", "BDX-Q-2026-118", "sup-bicoldx"],
      ["Tabaco Medical Equipment Center", "4990000.00", "2026-06-02", "TMEC-QT-26-077", "sup-tabaco"],
      ["LabCore Philippines, Inc.", "4875000.00", "2026-06-03", "LCP-2026-0561"],
    ],
    market: {
      method: MARKET_RFQ_PHILGEPS,
      on: "2026-06-05",
      notes: "Four distributors quoted. The ABC is set below the average quotation of ₱4,905,000.00 and within the Final PPMP amount.",
    },
    tor: {
      scope:
        "Supply, delivery, installation and commissioning of one (1) fully automated 5-part differential hematology analyzer with reagent starter kit, LIS interface, operator training and three years of preventive maintenance.",
      specifications:
        "• Fully automated 5-part WBC differential with at least 25 reportable parameters\n• Throughput of at least 60 CBC runs per hour; closed- and open-tube aspiration modes\n• Whole-blood aspiration volume of 20 µL or less\n• Built-in quality control with Levey-Jennings charts; storage of at least 50,000 results\n• Bidirectional HL7 v2.5 interface to the hospital Laboratory Information System\n• 3 kVA online uninterruptible power supply\n• Valid FDA Philippines Certificate of Medical Device Registration",
      deliveryPeriod: "Within 60 calendar days from receipt of the Notice to Proceed",
      deliveryPlace: "Clinical Laboratory, Ground Floor, Main Building, BRHMC",
      warranty: "Three years on parts and labor; on-site response within 24 hours; guaranteed uptime of at least 95%",
      brandNeutral: true,
    },
    status: "approved",
    created: ts("2026-06-18", "09:10"),
    submitted: ts("2026-06-22", "10:05"),
    endorsed: ts("2026-06-25", "14:20"),
    approved: ts("2026-06-30", "11:00"),
  },
  OPENED.hema,
);

const drPr = fromSpinePr(
  spine("dr"),
  {
    requesterId: "u-morales",
    purpose:
      "Replace the two computed radiography units in X-ray Rooms 1 and 2 with direct digital radiography to shorten waiting times, reduce repeat exposures and support teleradiology reading. Delivery and payment span FY 2026–2027 under the Multi-Year Contractual Authority on record.",
    lines: [
      ["Digital radiography system, ceiling-mounted", "Two wireless flat-panel detectors (43 × 43 cm), 50 kW generator, DICOM 3.0", "unit", 2, "5650000.00"],
      ["Radiology workstation with diagnostic-grade monitors", "Dual 3 MP diagnostic monitors, DICOM viewer, PACS connectivity", "unit", 2, "350000.00"],
      ["Site preparation, installation and applications training", "De-installation of two CR units, shielding verification, installation and training for radiologic technologists", "lot", 1, "400000.00"],
    ],
    quotes: [
      ["Tabaco Medical Equipment Center", "12650000.00", "2026-06-24", "TMEC-QT-26-091", "sup-tabaco"],
      ["Mayon Medical Supplies Corporation", "12480000.00", "2026-06-25", "MMSC-Q-2026-0448", "sup-mayon"],
      ["Luzon Imaging Systems Corporation", "12900000.00", "2026-06-29", "LISC-2026-0331"],
    ],
    market: {
      method: MARKET_RFQ,
      on: "2026-07-01",
      notes: "Three imaging suppliers quoted for two complete DR rooms. The ABC excludes optional extended warranties offered by two suppliers.",
    },
    tor: {
      scope:
        "Supply, delivery, installation and commissioning of two (2) ceiling-mounted digital radiography systems with workstations, including de-installation of the existing CR units and applications training.",
      specifications:
        "• Ceiling-mounted tube support with motorised movements and auto-positioning\n• High-frequency generator of at least 50 kW\n• Two wireless flat-panel detectors per system, 43 × 43 cm, cesium iodide scintillator\n• DICOM 3.0 conformance (storage, worklist, print) and PACS connectivity\n• Dose-area product meter with exposure index reporting\n• Valid FDA Philippines registration; compliance with DOH radiation facility requirements",
      deliveryPeriod: "Within 120 calendar days from receipt of the Notice to Proceed",
      deliveryPlace: "X-ray Rooms 1 and 2, Department of Radiology, BRHMC",
      warranty: "Three years on parts and labor, including detectors; preventive maintenance every quarter",
      brandNeutral: true,
    },
    status: "approved",
    created: ts("2026-07-09", "14:00"),
    submitted: ts("2026-07-14", "09:30"),
    endorsed: ts("2026-07-16", "15:00"),
    approved: ts("2026-07-21", "10:40"),
  },
  OPENED.dr,
);

const oxygenPr = fromSpinePr(
  spine("oxygen"),
  {
    requesterId: "u-umali",
    purpose: "Ensure uninterrupted medical oxygen for all wards, ICUs and operating rooms from January to December 2026, based on FY 2025 consumption.",
    lines: [
      ["Liquid medical oxygen, bulk delivery", "USP-grade, delivered to the hospital VIE tank, per cubic metre", "cubic metre", 180000, "25.00"],
      ["Medical oxygen in cylinders, refill", "Flask-type cylinders, 6.8 m³, USP-grade", "cylinder", 4000, "350.00"],
      ["Tank rental and pipeline maintenance", "VIE tank rental and monthly maintenance of the oxygen manifold and pipeline", "month", 12, "25000.00"],
    ],
    quotes: [
      ["Albay Oxygen and Industrial Gases, Inc.", "6310000.00", "2025-10-28", "AOX-2025-Q-2231", "sup-albayox"],
      ["Isarog Biomedical Trading", "6280000.00", "2025-10-30", "IBT-Q-25-0917", "sup-isarog"],
      ["Southern Luzon Industrial Gases Corporation", "6420000.00", "2025-11-03", "SLIG-25-1184"],
    ],
    market: { method: MARKET_RFQ, on: "2025-11-05", notes: "Based on FY 2025 consumption of about 15,000 m³ of liquid oxygen a month. Three suppliers quoted." },
    tor: {
      scope:
        "Supply and delivery of liquid medical oxygen and oxygen cylinder refills for twelve (12) months, including VIE tank rental and maintenance of the oxygen manifold and pipeline.",
      specifications:
        "• USP-grade medical oxygen, at least 99.5% purity, with a certificate of analysis per delivery\n• Liquid oxygen deliveries at least twice a week; tank level never below 30%\n• Cylinder refills within 24 hours of request, including weekends and holidays\n• FDA Philippines License to Operate as a medical gas manufacturer or distributor",
      deliveryPeriod: "Twelve months, January to December 2026, per delivery schedule",
      deliveryPlace: "Oxygen tank farm and Central Supply, BRHMC",
      warranty: "Supplier replaces any non-conforming delivery within 24 hours at no cost",
      brandNeutral: true,
    },
    status: "approved",
    created: ts("2025-11-10", "09:00"),
    submitted: ts("2025-11-12", "10:00"),
    endorsed: ts("2025-11-14", "14:00"),
    approved: ts("2025-11-17", "11:00"),
  },
  OPENED.oxygen,
);

const surgicalPr = fromSpinePr(
  spine("surgical"),
  {
    requesterId: "staff-ong",
    purpose: "Replace worn and incomplete major instrument sets in the Operating Room Complex; eight of the current sets failed the annual instrument integrity check.",
    lines: [
      ["Major laparotomy instrument set", "Surgical-grade stainless steel, 78 pieces per set, with instrument tray", "set", 6, "185000.00"],
      ["Thoracotomy instrument set", "Surgical-grade stainless steel, 64 pieces per set", "set", 2, "240000.00"],
      ["Orthopedic basic instrument set", "Bone-holding forceps, rongeurs, osteotomes and retractors, 52 pieces per set", "set", 2, "230000.00"],
      ["Sterilization container with filters", "Perforated aluminum container, full size, with 1,000 disposable filters", "piece", 10, "10000.00"],
    ],
    quotes: [
      ["Pacific Healthcare Distributors Co.", "2180000.00", "2026-05-06", "PHD-GS-26-0388", "sup-pacific"],
      ["Isarog Biomedical Trading", "2210000.00", "2026-05-07", "IBT-Q-26-0402", "sup-isarog"],
      ["Mayon Medical Supplies Corporation", "2195000.00", "2026-05-08", "MMSC-Q-2026-0297", "sup-mayon"],
    ],
    market: { method: MARKET_PRICE_LISTS, on: "2026-05-11", notes: "Instrument counts follow the OR nursing inventory of 30 April 2026." },
    tor: {
      scope: "Supply and delivery of major surgical instrument sets and sterilization containers for the Operating Room Complex.",
      specifications:
        "• AISI 410/420 surgical-grade stainless steel, satin finish\n• Each set complete per the attached instrument count list, with laser-etched set identification\n• Compatible with steam sterilization at 134 °C\n• Certificate of conformity to a recognised surgical-instrument material standard",
      deliveryPeriod: "Within 45 calendar days from receipt of the Notice to Proceed",
      deliveryPlace: "Central Sterile Supply Department, BRHMC",
      warranty: "Two years against manufacturing defects; replacement within 15 days",
      brandNeutral: true,
    },
    status: "approved",
    created: ts("2026-05-15", "10:00"),
    submitted: ts("2026-05-19", "09:30"),
    endorsed: ts("2026-05-21", "14:00"),
    approved: ts("2026-05-26", "11:00"),
  },
  OPENED.surgical,
);

const ppePr = fromSpinePr(
  spine("ppe"),
  {
    requesterId: "u-umali",
    purpose: "Replenish PPE stocks for Q4 2026; current N95 and isolation gown inventory covers less than four weeks at the present infection-control usage rate.",
    lines: [
      ["N95 particulate respirator", "NIOSH-approved, fluid-resistant, box of 20", "box", 1200, "420.00"],
      ["Surgical face mask, 3-ply", "ASTM Level 2, box of 50", "box", 2000, "95.00"],
      ["Isolation gown, disposable", "AAMI Level 2, fluid-resistant, universal size", "piece", 6500, "32.00"],
      ["Examination gloves, nitrile", "Powder-free, box of 100, assorted sizes", "box", 600, "130.00"],
    ],
    quotes: [
      ["Isarog Biomedical Trading", "975500.00", "2026-07-29", "IBT-Q-26-0733", "sup-isarog"],
      ["Mayon Medical Supplies Corporation", "998000.00", "2026-07-30", "MMSC-Q-2026-0611", "sup-mayon"],
      ["Pacific Healthcare Distributors Co.", "1012000.00", "2026-07-31", "PHD-GS-26-0702", "sup-pacific"],
    ],
    market: { method: MARKET_PS_DBM, on: "2026-08-01", notes: "Items checked against the PS-DBM price list; not available from PS-DBM within the required delivery time." },
    tor: {
      scope: "Supply and delivery of personal protective equipment for the Q4 2026 replenishment of the Nursing Service stockroom.",
      specifications:
        "• N95 respirators: NIOSH-approved, fluid-resistant, individually packed\n• Surgical masks: 3-ply, ASTM F2100 Level 2\n• Isolation gowns: AAMI PB70 Level 2 with knitted cuffs\n• Nitrile gloves: powder-free, at least 240 mm long\n• FDA Philippines notification or registration for each product",
      deliveryPeriod: "Within 15 calendar days from receipt of the Purchase Order",
      deliveryPlace: "Nursing Service Stockroom, BRHMC",
      warranty: "Shelf life of at least 24 months on delivery",
      brandNeutral: true,
    },
    status: "approved",
    created: ts("2026-08-03", "13:00"),
    submitted: ts("2026-08-05", "09:00"),
    endorsed: ts("2026-08-06", "10:30"),
    approved: ts("2026-08-07", "14:00"),
  },
  OPENED.ppe,
);

const linenPr = fromSpinePr(
  spine("linen"),
  {
    requesterId: "u-umali",
    purpose: "Restore linen par levels to three sets per bed; stocks fell to 1.8 sets per bed after worn linen was condemned in March 2026.",
    lines: [
      ["Bed sheet, flat", "Cotton-polyester 50/50, white, 200 thread count, 60 × 108 in", "piece", 2400, "210.00"],
      ["Patient gown", "100% cotton, back-tie, assorted sizes", "piece", 2000, "185.00"],
      ["Pillowcase", "Cotton-polyester, white, 20 × 30 in", "piece", 2400, "65.00"],
      ["Blanket, thermal", "Cotton cellular weave, 60 × 90 in", "piece", 400, "300.00"],
    ],
    quotes: [
      ["Legazpi Hospital Linens and Garments Co.", "1138000.00", "2026-04-24", "LHL-Q-0426", "sup-legazpilinen"],
      ["Isarog Biomedical Trading", "1162500.00", "2026-04-27", "IBT-Q-26-0331", "sup-isarog"],
      ["Mayon Medical Supplies Corporation", "1175000.00", "2026-04-28", "MMSC-Q-2026-0265", "sup-mayon"],
    ],
    market: { method: MARKET_RFQ, on: "2026-04-29", notes: "Quantities based on a par level of three sets per bed for 400 beds." },
    tor: {
      scope: "Supply and delivery of hospital linen and patient gowns for the Nursing Service.",
      specifications:
        "• Fabric composition and weight as stated per line item, with a fabric analysis certificate from an accredited laboratory\n• Colourfast to 75 °C industrial laundering; shrinkage of not more than 3%\n• Hemmed edges with double stitching; BRHMC logo stencilled on each piece",
      deliveryPeriod: "Within 30 calendar days from receipt of the Notice to Proceed",
      deliveryPlace: "Linen and Laundry Section, BRHMC",
      warranty: "Replacement of defective pieces within 15 days",
      brandNeutral: true,
    },
    status: "approved",
    created: ts("2026-05-04", "10:00"),
    submitted: ts("2026-05-06", "09:00"),
    endorsed: ts("2026-05-08", "11:00"),
    approved: ts("2026-05-13", "14:00"),
  },
  OPENED.linen,
);

const dialysisPr = fromSpinePr(
  spine("dialysis"),
  {
    requesterId: "staff-arce",
    purpose: "Expand the Hemodialysis Unit from 8 to 11 stations to shorten the waiting list of 46 chronic kidney disease patients referred by provincial hospitals.",
    lines: [
      ["Hemodialysis machine", "Volumetric ultrafiltration control, online clearance monitoring, bicarbonate dialysis", "unit", 3, "1850000.00"],
      ["Reverse-osmosis water treatment system", "Portable double-pass RO with pre-treatment, dialysis-quality product water", "unit", 1, "1650000.00"],
      ["Installation, water testing and maintenance", "Installation, bacteriological and chemical water testing, staff training, two-year maintenance", "lot", 1, "300000.00"],
    ],
    quotes: [
      ["Mayon Medical Supplies Corporation", "7620000.00", "2026-08-03", "MMSC-Q-2026-0655", "sup-mayon"],
      ["Renalcare Medical Philippines, Inc.", "7480000.00", "2026-08-04", "RMP-2026-0212"],
      ["Pacific Healthcare Distributors Co.", "7710000.00", "2026-08-05", "PHD-GS-26-0741", "sup-pacific"],
      ["Tabaco Medical Equipment Center", "7590000.00", "2026-08-06", "TMEC-QT-26-118", "sup-tabaco"],
    ],
    market: { method: MARKET_RFQ, on: "2026-08-07", notes: "Four suppliers quoted; all have service engineers based in Region V." },
    tor: {
      scope:
        "Supply, delivery, installation and commissioning of three (3) hemodialysis machines with a reverse-osmosis water treatment system, including water quality testing, training and two years of maintenance.",
      specifications:
        "• Volumetric ultrafiltration control with online clearance (Kt/V) monitoring\n• Bicarbonate and acetate dialysis; heat and chemical disinfection\n• Blood pressure monitor and battery backup of at least 15 minutes\n• RO system producing water that meets recognised dialysis water quality standards\n• Valid FDA Philippines Certificate of Medical Device Registration",
      deliveryPeriod: "Within 90 calendar days from receipt of the Notice to Proceed",
      deliveryPlace: "Hemodialysis Unit, 2/F Medical Arts Building, BRHMC",
      warranty: "Three years on parts and labor for the machines; two years for the RO system",
      brandNeutral: true,
    },
    status: "approved",
    created: ts("2026-08-14", "10:00"),
    submitted: ts("2026-08-18", "09:15"),
    endorsed: ts("2026-08-20", "14:00"),
    approved: ts("2026-08-26", "10:30"),
  },
  OPENED.dialysis,
);

const airconPr = fromSpinePr(
  spine("aircon"),
  {
    requesterId: "staff-robles",
    purpose: "Replace 16 failing window-type air-conditioners in the Outpatient Department wing, where consultation rooms exceed 30 °C in the afternoon.",
    lines: [
      ["Split-type inverter air-conditioner, 2.5 HP", "R32 refrigerant, energy efficiency ratio of at least 12.0, with outdoor bracket", "unit", 12, "95000.00"],
      ["Floor-mounted inverter air-conditioner, 5.0 HP", "R32 refrigerant, for waiting areas", "unit", 4, "145000.00"],
      ["Installation materials and electrical works", "Copper piping, dedicated circuit breakers, dismantling and hauling of old window-type units", "lot", 1, "130000.00"],
    ],
    quotes: [
      ["Rinconada Aircon and Refrigeration Services", "1868000.00", "2026-07-22", "RARS-26-0145"],
      ["Legazpi Cooling Solutions Enterprise", "1842500.00", "2026-07-23", "LCSE-Q-2026-078"],
      ["Metro Bicol Appliance Center", "1905000.00", "2026-07-24", "MBAC-0724-26"],
    ],
    market: { method: MARKET_RFQ, on: "2026-07-27", notes: "Heat-load computation attached; units sized for 32 m² consultation rooms and the 180 m² waiting area." },
    tor: {
      scope: "Supply, delivery and installation of inverter air-conditioning units for the Outpatient Department wing, including electrical works and removal of old units.",
      specifications:
        "• Inverter compressor, R32 refrigerant, energy efficiency ratio of at least 12.0\n• Capacities per line item; wall-mounted indoor units for consultation rooms\n• Dedicated circuit breaker and grounding per unit, compliant with the Philippine Electrical Code\n• Philippine Energy Label and product certification",
      deliveryPeriod: "Within 45 calendar days from receipt of the Notice to Proceed",
      deliveryPlace: "Outpatient Department wing, BRHMC",
      warranty: "Five years on the compressor; one year on parts and service",
      brandNeutral: true,
    },
    status: "approved",
    created: ts("2026-07-30", "09:00"),
    submitted: ts("2026-08-03", "10:00"),
    endorsed: ts("2026-08-05", "15:00"),
    approved: ts("2026-08-10", "10:00"),
  },
  OPENED.aircon,
);

const ambulancePr = fromSpinePr(
  spine("ambulance"),
  {
    requesterId: "staff-pascual",
    purpose: "Replace the hospital's 2011 ambulance, which failed its last roadworthiness inspection, to maintain inter-facility patient transfers across Albay and neighbouring provinces.",
    lines: [
      ["Type II patient transport ambulance", "Diesel, 4x2, high-roof van with DOH-compliant conversion and air-conditioned patient compartment", "unit", 1, "3780000.00"],
      ["Ambulance medical equipment package", "Auto-loading stretcher, oxygen system, portable suction, spine board and scoop stretcher", "lot", 1, "320000.00"],
      ["Registration, insurance and driver orientation", "LTO registration, first-year comprehensive insurance and orientation for four drivers", "lot", 1, "100000.00"],
    ],
    quotes: [
      ["Legazpi Auto Supply and Coachworks, Inc.", "4250000.00", "2026-07-08", "LASC-Q-26-0310"],
      ["Naga Fleet and Specialty Vehicles Corporation", "4180000.00", "2026-07-09", "NFSV-2026-0592"],
      ["Southern Tagalog Motor Conversions", "4320000.00", "2026-07-10", "STMC-26-0077"],
    ],
    market: { method: MARKET_PRICE_LISTS, on: "2026-07-13", notes: "Prices include DOH-compliant conversion; two dealers can deliver a locally converted unit." },
    tor: {
      scope: "Supply and delivery of one (1) Type II patient transport ambulance with medical equipment, registration and insurance.",
      specifications:
        "• Diesel engine of at least 2.4 L; high-roof van body\n• Patient compartment conversion compliant with DOH ambulance standards\n• Separate air-conditioning for the patient compartment; LED emergency lights and siren\n• Oxygen system with two cylinders and flowmeters; portable suction unit\n• Auto-loading stretcher and spine board with head immobiliser",
      deliveryPeriod: "Within 60 calendar days from receipt of the Notice to Proceed",
      deliveryPlace: "Motor Pool, BRHMC",
      warranty: "Three years or 100,000 km on the vehicle; one year on the conversion and equipment",
      brandNeutral: true,
    },
    status: "approved",
    created: ts("2026-07-16", "09:00"),
    submitted: ts("2026-07-20", "10:30"),
    endorsed: ts("2026-07-22", "16:00"),
    endorserId: "u-lim",
    endorsementNote: HOPSS_HEAD_NOTE,
    approved: ts("2026-07-27", "10:00"),
  },
  OPENED.ambulance,
);

const icubedsPr = fromSpinePr(
  spine("icubeds"),
  {
    requesterId: "u-umali",
    purpose: "Replace ten manual ICU beds that can no longer be raised or tilted safely, and reduce pressure injuries among long-stay ICU patients.",
    lines: [
      ["ICU bed, electric", "Five-function, central locking castors, CPR quick release, integrated scale", "unit", 10, "480000.00"],
      ["Alternating pressure-relief air mattress", "Dynamic air cells with low-air-loss mode, for patients up to 180 kg", "unit", 10, "60000.00"],
    ],
    quotes: [
      ["Mayon Medical Supplies Corporation", "5460000.00", "2026-04-08", "MMSC-Q-2026-0203", "sup-mayon"],
      ["Pacific Healthcare Distributors Co.", "5520000.00", "2026-04-09", "PHD-GS-26-0291", "sup-pacific"],
      ["Isarog Biomedical Trading", "5380000.00", "2026-04-10", "IBT-Q-26-0284", "sup-isarog"],
    ],
    market: { method: MARKET_RFQ, on: "2026-04-13", notes: "Three suppliers quoted for complete bed-and-mattress units." },
    tor: {
      scope: "Supply and delivery of ten (10) electric ICU beds with alternating pressure-relief mattresses.",
      specifications:
        "• Electric five-function bed: height, backrest, knee break, Trendelenburg and reverse Trendelenburg\n• Safe working load of at least 220 kg; integrated weighing scale\n• Split side rails with integrated controls; CPR quick release\n• Alternating pressure mattress with low-air-loss mode and alarm",
      deliveryPeriod: "Within 60 calendar days from receipt of the Notice to Proceed",
      deliveryPlace: "Intensive Care Unit, 3/F Main Building, BRHMC",
      warranty: "Three years on the bed frame and motors; two years on the mattress pump",
      brandNeutral: true,
    },
    status: "approved",
    created: ts("2026-04-16", "10:00"),
    submitted: ts("2026-04-20", "09:00"),
    endorsed: ts("2026-04-22", "14:00"),
    approved: ts("2026-04-27", "11:00"),
  },
  OPENED.icubeds,
);

const reagentsPr = fromSpinePr(
  spine("reagents"),
  {
    requesterId: "u-villanueva",
    purpose: "Secure clinical chemistry reagents and consumables for January to June 2026 so routine and emergency chemistry services continue without interruption.",
    lines: [
      ["Clinical chemistry reagent kits", "Glucose, lipid profile, renal and liver panels, electrolytes — quantities per Annex A", "lot", 1, "2450000.00"],
      ["Calibrators and quality control materials", "Multi-analyte calibrators and tri-level controls for six months", "lot", 1, "520000.00"],
      ["Reaction cups, cuvettes and consumables", "Compatible with the laboratory's clinical chemistry analyzer", "lot", 1, "280000.00"],
    ],
    quotes: [
      ["Bicol Diagnostics Solutions, Inc.", "3280000.00", "2025-10-20", "BDX-Q-2025-311", "sup-bicoldx"],
      ["Mayon Medical Supplies Corporation", "3310000.00", "2025-10-21", "MMSC-Q-2025-0877", "sup-mayon"],
      ["LabCore Philippines, Inc.", "3265000.00", "2025-10-23", "LCP-2025-1140"],
    ],
    market: { method: MARKET_RFQ_PHILGEPS, on: "2025-10-27", notes: "Workload volumes taken from the January–June 2025 laboratory census." },
    tor: {
      scope:
        "Supply and delivery of clinical chemistry reagents, calibrators, controls and consumables for January to June 2026, with scheduled monthly deliveries.",
      specifications:
        "• Reagents compatible with the laboratory's existing open-channel clinical chemistry analyzer\n• Shelf life of at least 12 months on delivery; cold chain kept at 2–8 °C\n• Certificate of analysis for every lot delivered\n• Valid FDA Philippines registration for in-vitro diagnostic reagents",
      deliveryPeriod: "Monthly deliveries from January to June 2026",
      deliveryPlace: "Clinical Laboratory, Ground Floor, Main Building, BRHMC",
      warranty: "Replacement of expired, damaged or non-conforming lots within 7 days",
      brandNeutral: true,
    },
    status: "approved",
    created: ts("2025-11-03", "09:00"),
    submitted: ts("2025-11-05", "10:00"),
    endorsed: ts("2025-11-06", "15:00"),
    approved: ts("2025-11-10", "11:00"),
  },
  OPENED.reagents,
);

const hisserverPr = fromSpinePr(spine("hisserver"), {
  requesterId: "staff-lagman",
  purpose: "Replace the seven-year-old HIS servers and storage, which reached end of support in June 2026, to keep the Hospital Information System available around the clock.",
  lines: [
    ["Rack server, 2-socket", "Two 16-core processors, 512 GB RAM, redundant power supplies, for virtualisation", "unit", 3, "780000.00"],
    ["Unified storage array", "60 TB usable, SSD cache, snapshots and replication", "unit", 1, "960000.00"],
    ["10 GbE core switch", "48-port, stackable, with transceivers", "unit", 2, "110000.00"],
    ["Installation, migration and support", "Rack installation, HIS database migration and three-year support", "lot", 1, "80000.00"],
  ],
  quotes: [
    ["Virac Office and IT Solutions", "3640000.00", "2026-08-10", "VOIT-Q-26-0092", "sup-virac"],
    ["Bicol Datacenter Systems, Inc.", "3585000.00", "2026-08-11", "BDSI-2026-0418"],
    ["Pacific Rim Computer Distributors", "3690000.00", "2026-08-12", "PRCD-26-2201"],
  ],
  market: { method: MARKET_RFQ, on: "2026-08-14", notes: "Sizing based on the HIS vendor's hardware requirements for 600 concurrent users." },
  tor: {
    scope: "Supply, delivery, installation and configuration of servers, storage and core switches for the Hospital Information System, including data migration and three years of support.",
    specifications:
      "• Rack servers: two processors with at least 16 cores each, 512 GB RAM, redundant power\n• Storage: at least 60 TB usable, SSD caching, snapshots and asynchronous replication\n• Core switches: 48 × 10 GbE ports, stackable, with redundant power\n• Compatible with the hospital's existing virtualisation platform",
    deliveryPeriod: "Within 60 calendar days from receipt of the Notice to Proceed",
    deliveryPlace: "Data Center, IT Section, 2/F Administrative Building, BRHMC",
    warranty: "Three years on parts and labor, with next-business-day on-site support",
    brandNeutral: true,
  },
  status: "approved",
  created: ts("2026-08-21", "10:00"),
  submitted: ts("2026-08-25", "09:40"),
  endorsed: ts("2026-08-28", "14:00"),
  approved: ts("2026-09-08", "14:35"),
});

const coldchainPr = fromSpinePr(spine("coldchain"), {
  requesterId: "staff-tolentino",
  purpose: "Replace household-type refrigerators in the Pharmacy with vaccine-grade units that meet cold-chain requirements for vaccines, insulin and biologics.",
  lines: [
    ["Vaccine-grade pharmacy refrigerator, 700 L", "+2 °C to +8 °C, forced-air cooling, glass door, alarm and data logger", "unit", 4, "305000.00"],
    ["Remote temperature monitoring with SMS alerts", "Wireless probe per unit, online dashboard, three-year subscription", "unit", 4, "15000.00"],
  ],
  quotes: [
    ["Bulusan Pharma Trading", "1295000.00", "2026-08-27", "BPT-Q-26-0144", "sup-bulusan"],
    ["Mayon Medical Supplies Corporation", "1312000.00", "2026-08-28", "MMSC-Q-2026-0702", "sup-mayon"],
    ["Coldchain Medical Systems Philippines", "1268000.00", "2026-08-31", "CMSP-26-0381"],
  ],
  market: { method: MARKET_RFQ, on: "2026-09-02", notes: "Capacity based on the current vaccine and insulin inventory plus a 30% allowance." },
  tor: {
    scope: "Supply, delivery and installation of four (4) vaccine-grade pharmacy refrigerators with remote temperature monitoring.",
    specifications:
      "• Net capacity of at least 700 L; +2 °C to +8 °C with uniformity within ±1 °C\n• Forced-air circulation, auto-defrost, lockable glass door\n• Audible and visual alarms; built-in data logger with USB export\n• Remote monitoring with SMS alerts to at least three phone numbers",
    deliveryPeriod: "Within 45 calendar days from receipt of the Notice to Proceed",
    deliveryPlace: "Pharmacy Section, Ground Floor, Main Building, BRHMC",
    warranty: "Three years on parts and labor; five years on the compressor",
    brandNeutral: true,
  },
  status: "submitted",
  created: ts("2026-09-07", "11:00"),
  submitted: ts("2026-09-10", "15:20"),
});

const ultrasoundPr = fromSpinePr(spine("ultrasound"), {
  requesterId: "u-morales",
  purpose: "Provide a portable ultrasound machine for bedside assessment in the Emergency Room and ICU, reducing transfers of critically ill patients to Radiology.",
  lines: [
    ["Portable point-of-care ultrasound machine", "Laptop-type console with convex, linear and phased-array transducers", "unit", 1, "2150000.00"],
    ["Mobile cart, printer and UPS", "Height-adjustable cart, thermal printer, 1 kVA UPS", "lot", 1, "150000.00"],
  ],
  quotes: [
    ["Tabaco Medical Equipment Center", "2340000.00", "2026-09-03", "TMEC-QT-26-131", "sup-tabaco"],
    ["Mayon Medical Supplies Corporation", "2295000.00", "2026-09-04", "MMSC-Q-2026-0719", "sup-mayon"],
  ],
  market: { method: MARKET_RFQ, on: "2026-09-07", notes: "A third quotation was requested from a Manila-based distributor; reply awaited." },
  tor: {
    scope: "Supply and delivery of one (1) portable point-of-care ultrasound machine with three transducers, cart, printer and UPS.",
    specifications:
      "• Three transducers: convex (2–5 MHz), linear (4–12 MHz) and phased array (1–5 MHz)\n• Battery operation of at least 60 minutes\n• Still to be completed: image storage, DICOM connectivity and cart requirements",
    deliveryPeriod: "Within 45 calendar days from receipt of the Notice to Proceed",
    deliveryPlace: "Department of Radiology, BRHMC",
    warranty: "",
    brandNeutral: false,
  },
  status: "draft",
  created: ts("2026-09-08", "16:10"),
});

const ctmaintPr = fromSpinePr(
  spine("ctmaint"),
  {
    requesterId: "u-morales",
    purpose: "Keep the hospital's only CT scanner running with at least 95% uptime through a 12-month preventive and corrective maintenance contract.",
    lines: [
      ["Preventive maintenance visit, 128-slice CT scanner", "Quarterly visit following the manufacturer's maintenance protocol, with service report", "visit", 4, "187500.00"],
      ["Corrective maintenance and parts coverage", "Unlimited corrective calls; parts covered except the X-ray tube", "month", 12, "50000.00"],
      ["Annual detector and tube calibration", "Calibration with dosimetry report", "lot", 1, "100000.00"],
    ],
    quotes: [
      ["Tabaco Medical Equipment Center", "1470000.00", "2026-04-14", "TMEC-QT-26-052", "sup-tabaco"],
      ["Mayon Medical Supplies Corporation", "1485000.00", "2026-04-15", "MMSC-Q-2026-0231", "sup-mayon"],
      ["Manila Imaging Service Partners", "1440000.00", "2026-04-17", "MISP-26-0098"],
    ],
    market: { method: MARKET_RFQ, on: "2026-04-20", notes: "Two service providers based in Bicol have engineers trained on the installed CT model." },
    tor: {
      scope: "Preventive and corrective maintenance of the 128-slice CT scanner for twelve (12) months, including parts except the X-ray tube and annual calibration.",
      specifications:
        "• Quarterly preventive maintenance by manufacturer-trained engineers, with service reports\n• On-site response within 8 hours for corrective calls; 95% guaranteed uptime\n• Genuine or equivalent-grade replacement parts\n• Annual calibration with dosimetry report",
      deliveryPeriod: "Twelve months from the Notice to Proceed",
      deliveryPlace: "CT Suite, Department of Radiology, BRHMC",
      warranty: "Repeat failures within 30 days are repaired at no cost",
      brandNeutral: true,
    },
    status: "approved",
    created: ts("2026-04-24", "10:00"),
    submitted: ts("2026-04-28", "09:00"),
    endorsed: ts("2026-04-30", "15:00"),
    approved: ts("2026-05-05", "10:00"),
  },
  OPENED.ctmaint,
);

// Purchase requests outside the SPINE storyline (every PR status is represented).

const laparoscopicPr: PrSeed = {
  id: "pr-2026-0039",
  number: "PR-2026-0039",
  title: "Laparoscopic Hand Instrument Sets and Reusable Trocars",
  officeId: "off-surg",
  ppmpItemId: "fppmp-2026-surg-03",
  requesterId: "staff-ong",
  purpose: "Equip the Department of Surgery with reusable laparoscopic hand instruments for minimally invasive procedures.",
  lines: [
    ["Laparoscopic hand instrument set", "5 mm reusable graspers, dissectors, scissors and needle holders, 14 pieces per set", "set", 3, "220000.00"],
    ["Reusable trocar set", "5 mm and 10 mm trocars with reducers", "lot", 1, "120000.00"],
  ],
  quotes: [
    ["Pacific Healthcare Distributors Co.", "790000.00", "2026-05-18", "PHD-GS-26-0411", "sup-pacific"],
    ["Isarog Biomedical Trading", "802000.00", "2026-05-19", "IBT-Q-26-0437", "sup-isarog"],
    ["Mayon Medical Supplies Corporation", "785000.00", "2026-05-20", "MMSC-Q-2026-0312", "sup-mayon"],
  ],
  market: { method: MARKET_PRICE_LISTS, on: "2026-05-21", notes: "Quotations cover reusable instruments only; single-use consumables are planned separately." },
  tor: {
    scope: "Supply and delivery of three (3) laparoscopic hand instrument sets and reusable trocars for the Department of Surgery.",
    specifications:
      "• Reusable 5 mm instruments with rotating insulated shafts, 330 mm working length\n• Detachable handles, inserts and shafts for cleaning\n• Compatible with steam sterilization at 134 °C",
    deliveryPeriod: "Within 45 calendar days from receipt of the Notice to Proceed",
    deliveryPlace: "Central Sterile Supply Department, BRHMC",
    warranty: "Two years against manufacturing defects",
    brandNeutral: true,
  },
  status: "rejected",
  created: ts("2026-05-25", "09:00"),
  submitted: ts("2026-05-27", "10:00"),
  endorsed: ts("2026-05-29", "14:00"),
  rejected: {
    at: ts("2026-06-02", "10:20"),
    reason:
      "The laparoscopic video tower these instruments need is only in the FY 2027 plan, so the instruments would sit unused for at least a year. Re-plan this requirement in the FY 2027 PPMP together with the tower.",
  },
};

const wristbandsPr: PrSeed = {
  id: "pr-2026-0040",
  number: "PR-2026-0040",
  title: "Barcode Patient Wristband Printers and Wristbands",
  officeId: "off-nursing",
  ppmpItemId: "fppmp-2026-nur-06",
  requesterId: "u-umali",
  purpose: "Introduce barcode patient identification at admission to reduce identification errors in medication administration and blood collection.",
  lines: [
    ["Barcode wristband printer, thermal", "Direct thermal, 300 dpi, USB and network, with driver for the HIS", "unit", 12, "45000.00"],
    ["Barcode patient wristband", "Adult and pediatric, water-resistant, roll of 200", "roll", 800, "400.00"],
  ],
  quotes: [
    ["Isarog Biomedical Trading", "872000.00", "2026-08-03", "IBT-Q-26-0751", "sup-isarog"],
    ["Barcode Solutions Bicol", "858500.00", "2026-08-04", "BSB-26-0233"],
    ["Datamax Label and Print Center", "880000.00", "2026-08-05", "DLPC-Q-0805"],
  ],
  market: { method: MARKET_RFQ, on: "2026-08-06", notes: "Twelve admission and nursing stations; wristband quantity covers about 160,000 admissions." },
  tor: {
    scope: "Supply and delivery of twelve (12) barcode wristband printers and a one-year supply of barcode patient wristbands.",
    specifications:
      "• Direct thermal printing at 300 dpi; USB and Ethernet interfaces\n• Printer driver compatible with the Hospital Information System\n• Wristbands water- and alcohol-resistant, legible for at least 14 days",
    deliveryPeriod: "Within 30 calendar days from receipt of the Purchase Order",
    deliveryPlace: "Nursing Service Office, BRHMC",
    warranty: "One year on the printers",
    brandNeutral: true,
  },
  status: "approved",
  created: ts("2026-08-10", "09:00"),
  submitted: ts("2026-08-11", "10:00"),
  endorsed: ts("2026-08-12", "14:00"),
  approved: ts("2026-08-14", "11:00"),
  caf: { no: "CAF-2026-0037", issuedAt: "2026-08-20" },
  activity: { id: "act-2026-032", referenceNo: "BRHMC-SVP-2026-032", openedAt: OPENED.wristbands },
};

const janitorialPr: PrSeed = {
  id: "pr-2026-0042",
  number: "PR-2026-0042",
  title: "Janitorial and Housekeeping Services (12 Months)",
  officeId: "off-hopss",
  ppmpItemId: "fppmp-2026-hopss-03",
  requesterId: "staff-pascual",
  purpose: "Continue janitorial and housekeeping services for all hospital buildings when the current service contract ends on 31 October 2026.",
  lines: [
    ["Janitorial and housekeeping services", "24 janitors and 2 supervisors on three shifts, all hospital buildings", "month", 12, "275000.00"],
    ["Cleaning supplies and consumables", "Hospital-grade disinfectants, trash liners and cleaning tools per Annex B", "month", 12, "15000.00"],
  ],
  quotes: [
    ["Albay Integrated Facility Services, Inc.", "3510000.00", "2026-07-06", "AIFS-26-0415"],
    ["Mayon Maintenance and Manpower Cooperative", "3462000.00", "2026-07-07", "MMMC-Q-0707"],
    ["Bicolandia Janitorial Services Corporation", "3540000.00", "2026-07-08", "BJSC-2026-0188"],
  ],
  market: { method: MARKET_RFQ, on: "2026-07-10", notes: "Labor cost computed at the prevailing regional minimum wage plus mandatory benefits." },
  tor: {
    scope: "Janitorial and housekeeping services for twelve (12) months covering all BRHMC buildings, including cleaning supplies.",
    specifications:
      "• 24 janitors and 2 supervisors on three shifts, seven days a week\n• Terminal cleaning of isolation rooms following the Infection Prevention and Control manual\n• Compliance with labor laws, including the prevailing regional minimum wage\n• ISO 9001:2015 certification of the service provider",
    deliveryPeriod: "1 November 2026 to 31 October 2027",
    deliveryPlace: "All BRHMC buildings and grounds",
    warranty: "Performance security and monthly service-level evaluation by the Housekeeping Section",
    brandNeutral: true,
  },
  status: "approved",
  created: ts("2026-07-20", "09:00"),
  submitted: ts("2026-07-22", "10:00"),
  endorsed: ts("2026-07-23", "15:00"),
  endorserId: "u-lim",
  endorsementNote: HOPSS_HEAD_NOTE,
  approved: ts("2026-07-27", "14:00"),
  caf: { no: "CAF-2026-0034", issuedAt: "2026-07-30" },
  activity: { id: "act-2026-020", referenceNo: "BRHMC-CB-2026-020", openedAt: OPENED.janitorial },
};

const monitorsPr: PrSeed = {
  id: "pr-2026-0045",
  number: "PR-2026-0045",
  title: "Multi-Parameter Patient Monitors (6 Units) for the Emergency Room",
  officeId: "off-nursing",
  ppmpItemId: "fppmp-2026-nur-05",
  requesterId: "u-umali",
  purpose: "Equip six Emergency Room resuscitation bays with patient monitors linked to a central station so nurses can watch critical patients continuously.",
  lines: [
    ["Multi-parameter patient monitor", "ECG, SpO₂, NIBP, temperature and EtCO₂; 12-inch touchscreen", "unit", 6, "310000.00"],
    ["Central monitoring station", "Displays up to 8 beds, with alarm management and 72-hour trend storage", "unit", 1, "120000.00"],
  ],
  quotes: [
    ["Mayon Medical Supplies Corporation", "2010000.00", "2026-08-06", "MMSC-Q-2026-0668", "sup-mayon"],
    ["Pacific Healthcare Distributors Co.", "1995000.00", "2026-08-07", "PHD-GS-26-0756", "sup-pacific"],
    ["Tabaco Medical Equipment Center", "2040000.00", "2026-08-10", "TMEC-QT-26-121", "sup-tabaco"],
  ],
  market: { method: MARKET_RFQ, on: "2026-08-11", notes: "All three suppliers include installation of the central station and staff training." },
  tor: {
    scope: "Supply, delivery and installation of six (6) multi-parameter patient monitors with a central monitoring station for the Emergency Room.",
    specifications:
      "• ECG (3/5-lead), SpO₂, NIBP, temperature and sidestream EtCO₂\n• 12-inch colour touchscreen; at least 4 hours of battery operation\n• Wired or wireless connection to the central station; 72-hour trend storage\n• Valid FDA Philippines Certificate of Medical Device Registration",
    deliveryPeriod: "Within 45 calendar days from receipt of the Notice to Proceed",
    deliveryPlace: "Emergency Room, Ground Floor, Main Building, BRHMC",
    warranty: "Three years on parts and labor; loan unit during repairs longer than 72 hours",
    brandNeutral: true,
  },
  status: "approved",
  created: ts("2026-08-17", "09:00"),
  submitted: ts("2026-08-18", "10:00"),
  endorsed: ts("2026-08-19", "14:00"),
  approved: ts("2026-08-21", "11:00"),
  caf: { no: "CAF-2026-0040", issuedAt: "2026-08-28" },
  activity: { id: "act-2026-019", referenceNo: "BRHMC-CB-2026-019", openedAt: OPENED.monitors },
};

const ecgPr: PrSeed = {
  id: "pr-2026-0048",
  number: "PR-2026-0048",
  title: "12-Lead ECG Machines (3 Units)",
  officeId: "off-im",
  ppmpItemId: "fppmp-2026-im-02",
  requesterId: "staff-arce",
  purpose: "Provide ECG machines for the Internal Medicine wards and the chest pain clinic, where the single shared unit delays cardiac assessment.",
  lines: [
    ["12-lead ECG machine with interpretation", "Simultaneous 12-channel acquisition, thermal printer, rechargeable battery", "unit", 3, "210000.00"],
    ["ECG trolley and accessories", "Trolley, reusable limb clamps, chest electrodes and patient cables", "set", 3, "20000.00"],
  ],
  quotes: [
    ["Mayon Medical Supplies Corporation", "702000.00", "2026-08-11", "MMSC-Q-2026-0674", "sup-mayon"],
    ["Pacific Healthcare Distributors Co.", "689000.00", "2026-08-12", "PHD-GS-26-0762", "sup-pacific"],
    ["Cardiotech Medical Trading", "715000.00", "2026-08-13", "CMT-26-0419"],
  ],
  market: { method: MARKET_RFQ, on: "2026-08-14", notes: "The Final PPMP line of ₱720,000.00 leaves ₱30,000.00 for ECG paper and electrodes." },
  tor: {
    scope: "Supply and delivery of three (3) 12-lead ECG machines with trolleys and accessories.",
    specifications:
      "• Simultaneous 12-lead acquisition with automatic interpretation\n• Built-in thermal printer (A4 or 210 mm paper) and 7-inch display\n• Battery operation for at least 100 ECGs; export to PDF and the HIS\n• Valid FDA Philippines Certificate of Medical Device Registration",
    deliveryPeriod: "Within 30 calendar days from receipt of the Purchase Order",
    deliveryPlace: "Department of Internal Medicine, BRHMC",
    warranty: "Two years on parts and labor",
    brandNeutral: true,
  },
  status: "approved",
  created: ts("2026-08-20", "10:00"),
  submitted: ts("2026-08-21", "09:00"),
  endorsed: ts("2026-08-24", "14:00"),
  approved: ts("2026-08-27", "11:30"),
  caf: { no: "CAF-2026-0042", issuedAt: "2026-09-10" },
};

const nebulizersPr: PrSeed = {
  id: "pr-2026-0051",
  number: "PR-2026-0051",
  title: "Nebulizers and Portable Suction Machines for the Pediatric Ward",
  officeId: "off-nursing",
  ppmpItemId: "fppmp-2026-nur-07",
  requesterId: "u-umali",
  purpose: "Replace nebulizers and suction machines in the Pediatric Ward, where half of the current units are out of service during the rainy-season rise in respiratory cases.",
  lines: [
    ["Compressor nebulizer, pediatric", "Piston compressor with pediatric mask kit", "unit", 20, "8500.00"],
    ["Portable suction machine, 2-jar", "Adjustable vacuum up to 600 mmHg, two 1,000 mL jars", "unit", 10, "42000.00"],
    ["Suction catheters and nebulizer kits", "Starter stock for three months", "lot", 1, "50000.00"],
  ],
  quotes: [
    ["Isarog Biomedical Trading", "652000.00", "2026-08-18", "IBT-Q-26-0788", "sup-isarog"],
    ["Mayon Medical Supplies Corporation", "645500.00", "2026-08-19", "MMSC-Q-2026-0690", "sup-mayon"],
    ["Pacific Healthcare Distributors Co.", "660000.00", "2026-08-20", "PHD-GS-26-0771", "sup-pacific"],
  ],
  market: { method: MARKET_RFQ, on: "2026-08-21", notes: "Quantities based on 40 pediatric beds and two treatment rooms." },
  tor: {
    scope: "Supply and delivery of pediatric compressor nebulizers, portable suction machines and starter consumables for the Pediatric Ward.",
    specifications:
      "• Nebulizer: piston compressor, particle size of 5 µm or less, noise below 60 dB\n• Suction machine: vacuum adjustable to 600 mmHg, overflow protection, two 1,000 mL jars\n• FDA Philippines notification or registration for each product",
    deliveryPeriod: "Within 30 calendar days from receipt of the Purchase Order",
    deliveryPlace: "Pediatric Ward, 2/F Main Building, BRHMC",
    warranty: "One year on parts and labor",
    brandNeutral: true,
  },
  status: "endorsed",
  created: ts("2026-08-26", "09:00"),
  submitted: ts("2026-08-28", "10:00"),
  endorsed: ts("2026-09-09", "16:05"),
};

const glasswarePr: PrSeed = {
  id: "pr-2026-0054",
  number: "PR-2026-0054",
  title: "Micropipettes, Laboratory Glassware and Filtered Pipette Tips",
  officeId: "off-path",
  ppmpItemId: "fppmp-2026-path-02",
  requesterId: "u-villanueva",
  purpose: "Replace micropipettes that failed their annual calibration and restock glassware and filtered tips for the molecular and serology sections.",
  lines: [
    ["Micropipette, adjustable", "VoluPro Series 3 or equivalent; 0.5–10 µL, 10–100 µL and 100–1,000 µL", "piece", 12, "14500.00"],
    ["Borosilicate laboratory glassware", "Beakers, volumetric flasks and graduated cylinders, assorted per Annex A", "lot", 1, "96000.00"],
    ["Filtered pipette tips", "Sterile, low-retention, rack of 96", "rack", 500, "230.00"],
  ],
  quotes: [
    ["Bicol Diagnostics Solutions, Inc.", "392000.00", "2026-09-02", "BDX-Q-2026-205", "sup-bicoldx"],
    ["Mayon Medical Supplies Corporation", "388500.00", "2026-09-03", "MMSC-Q-2026-0714", "sup-mayon"],
    ["LabCore Philippines, Inc.", "399000.00", "2026-09-04", "LCP-2026-0902"],
  ],
  market: { method: MARKET_RFQ, on: "2026-09-05", notes: "Calibration failure report of 28 August 2026 attached." },
  tor: {
    scope: "Supply and delivery of adjustable micropipettes, borosilicate glassware and filtered pipette tips for the Clinical Laboratory.",
    specifications:
      "• Micropipettes: VoluPro Series 3 or equivalent, with calibration certificates\n• Glassware: borosilicate 3.3, Class A for volumetric items\n• Pipette tips: sterile, filtered, low-retention, compatible with the micropipettes supplied",
    deliveryPeriod: "Within 30 calendar days from receipt of the Purchase Order",
    deliveryPlace: "Clinical Laboratory, Ground Floor, Main Building, BRHMC",
    warranty: "One year on micropipettes, including one recalibration",
    brandNeutral: true,
  },
  status: "returned",
  created: ts("2026-09-08", "13:30"),
  submitted: ts("2026-09-09", "09:40"),
  returned: {
    at: ts("2026-09-10", "11:30"),
    byId: "u-castillo",
    reason:
      "Line 1 and the specifications name a single brand (\"VoluPro Series 3 or equivalent\"). Rewrite them as generic, performance-based specifications — volume ranges, accuracy and precision limits — then resubmit.",
  },
};

const leadApronsPr: PrSeed = {
  id: "pr-2026-0055",
  number: "PR-2026-0055",
  title: "Lead Aprons, Thyroid Shields and Radiation Protection Accessories",
  officeId: "off-rad",
  ppmpItemId: "fppmp-2026-rad-04",
  requesterId: "u-morales",
  purpose: "Replace lead aprons that failed the annual integrity screening and provide thyroid shields and eyewear for staff in fluoroscopy and interventional procedures.",
  lines: [
    ["Lead apron, wrap-around", "0.5 mm Pb equivalent front, 0.25 mm back, lead-free composite", "piece", 12, "22000.00"],
    ["Thyroid shield", "0.5 mm Pb equivalent", "piece", 12, "4500.00"],
    ["Radiation protection eyewear", "0.75 mm Pb equivalent, wrap-around", "pair", 6, "12000.00"],
    ["Apron hanger rack", "Wall-mounted, holds six aprons", "unit", 3, "10000.00"],
  ],
  quotes: [
    ["Tabaco Medical Equipment Center", "428000.00", "2026-09-03", "TMEC-QT-26-133", "sup-tabaco"],
    ["Mayon Medical Supplies Corporation", "425500.00", "2026-09-04", "MMSC-Q-2026-0721", "sup-mayon"],
    ["Radshield Safety Products Trading", "433000.00", "2026-09-07", "RSPT-26-0164"],
  ],
  market: { method: MARKET_RFQ, on: "2026-09-08", notes: "Sizes follow the staff list of the fluoroscopy and interventional rooms." },
  tor: {
    scope: "Supply and delivery of lead aprons, thyroid shields, protective eyewear and hanger racks for the Department of Radiology.",
    specifications:
      "• Aprons: wrap-around, 0.5 mm Pb equivalent front and 0.25 mm back, lead-free composite, sizes S to XL\n• Thyroid shields and eyewear: Pb equivalence as stated per line item\n• Certificate of attenuation for each lot",
    deliveryPeriod: "Within 30 calendar days from receipt of the Purchase Order",
    deliveryPlace: "Department of Radiology, BRHMC",
    warranty: "Two years against cracks and seam failure",
    brandNeutral: true,
  },
  status: "submitted",
  created: ts("2026-09-10", "17:05"),
  submitted: ts("2026-09-11", "08:40"),
};

const PR_SEEDS: PrSeed[] = [
  reagentsPr,
  oxygenPr,
  icubedsPr,
  ctmaintPr,
  linenPr,
  surgicalPr,
  laparoscopicPr,
  wristbandsPr,
  hemaPr,
  janitorialPr,
  ambulancePr,
  drPr,
  monitorsPr,
  airconPr,
  ppePr,
  ecgPr,
  dialysisPr,
  hisserverPr,
  nebulizersPr,
  coldchainPr,
  ultrasoundPr,
  glasswarePr,
  leadApronsPr,
];

export const PURCHASE_REQUESTS: PurchaseRequest[] = PR_SEEDS.map(buildPr);

// ---------------------------------------------------------------------------
// Procurement activities
// ---------------------------------------------------------------------------

type EventDraft = Omit<CalendarEvent, "id" | "changes"> & { changes?: Array<Omit<CalendarChange, "id">> };

interface EventOptions {
  label?: string;
  /** true = held on the planned date; a string = actual date. */
  done?: true | string;
  status?: CalendarEventStatus;
  note?: string;
  venue?: string;
  responsible?: string;
  changes?: Array<Omit<CalendarChange, "id">>;
}

function ev(type: CalendarEventType, plannedAt: string, options: EventOptions = {}): EventDraft {
  const meta = EVENT_TYPES[type];
  const actualAt = options.done === true ? plannedAt : options.done;

  return {
    type,
    label: options.label ?? meta.label,
    plannedAt,
    actualAt,
    venue: options.venue ?? meta.venue,
    responsible: options.responsible ?? meta.responsible,
    status: options.status ?? (actualAt ? "done" : "scheduled"),
    note: options.note,
    changes: options.changes,
  };
}

function calendar(prefix: string, drafts: EventDraft[]): CalendarEvent[] {
  return drafts.map((draft, index) => {
    const id = `cal-${prefix}-${String(index + 1).padStart(2, "0")}`;

    return { ...draft, id, changes: (draft.changes ?? []).map((change, position) => ({ ...change, id: `${id}-chg-${position + 1}` })) };
  });
}

function change(at: string, from: string, to: string, reason: string, bulletinId?: string): Omit<CalendarChange, "id"> {
  return { at, byName: SECRETARIAT, from, to, reason, bulletinId };
}

function postings(prefix: string, postedOn: string, philgepsRef: string, others: PostingChannel[] = ["website", "bulletin_board"]): Posting[] {
  const recordedAt = ts(postedOn, "09:10");

  return [
    { id: `pst-${prefix}-1`, channel: "philgeps", reference: philgepsRef, postedOn, recordedByName: SECRETARIAT, recordedAt },
    ...others.map((channel, index) => ({ id: `pst-${prefix}-${index + 2}`, channel, postedOn, recordedByName: SECRETARIAT, recordedAt })),
  ];
}

function question(
  id: string,
  askedAt: string,
  askedByName: string,
  channel: string,
  text: string,
  answer?: { at: string; text: string; bulletin?: string },
  supplierId?: string,
): Clarification {
  return {
    id,
    question: text,
    askedByName,
    supplierId,
    channel,
    askedAt,
    status: answer ? "answered" : "pending",
    answer: answer?.text,
    answeredAt: answer?.at,
    answeredByName: answer ? SECRETARIAT : undefined,
    bulletinNumber: answer?.bulletin,
  };
}

interface DocumentPlan {
  mode?: string;
  preproc?: string;
  biddingDocs?: string;
  biddingDocsStatus?: DocumentStatus;
  posted?: string;
  prebid?: string;
  bulletins?: string[];
  smallValue?: boolean;
}

function activityDocuments(prefix: string, ref: string, plan: DocumentPlan): DocumentRef[] {
  const documents: DocumentRef[] = [];
  const add = (name: string, kind: string, date: string, options: NonNullable<Parameters<typeof documentRef>[5]> = {}) => {
    documents.push(documentRef(`doc-${prefix}-${documents.length + 1}`, name, kind, ts(date, "16:00"), SECRETARIAT, options));
  };

  if (plan.mode) {
    add(`BAC Resolution on the Mode of Procurement — ${ref}.pdf`, "BAC resolution", plan.mode, { sizeKb: 212 });
  }

  if (plan.preproc) {
    add("Minutes — Pre-procurement Conference.pdf", "Minutes", plan.preproc, { sizeKb: 164 });
  }

  if (plan.biddingDocs) {
    const pending = plan.biddingDocsStatus === "pending_review";

    add(
      plan.smallValue ? `Request for Quotation — ${ref}.pdf` : `Philippine Bidding Documents — ${ref}.pdf`,
      plan.smallValue ? "Request for Quotation" : "Bidding documents",
      plan.biddingDocs,
      { sizeKb: plan.smallValue ? 318 : 2480, status: plan.biddingDocsStatus ?? "approved", version: pending ? 2 : 1 },
    );
  }

  if (plan.posted) {
    if (!plan.smallValue) {
      add(`Invitation to Bid — ${ref}.pdf`, "Invitation to Bid", plan.posted, { sizeKb: 146 });
    }

    add(`PhilGEPS Posting Screenshot — ${ref}.png`, "Posting evidence (recorded by staff)", plan.posted, { sizeKb: 388 });
  }

  if (plan.prebid) {
    add("Minutes — Pre-bid Conference.pdf", "Minutes", plan.prebid, { sizeKb: 204 });
  }

  (plan.bulletins ?? []).forEach((date, index) => add(`Bid Bulletin No. ${index + 1} — ${ref}.pdf`, "Bid bulletin", date, { sizeKb: 118 }));

  return documents;
}

interface Step {
  at: string;
  by: string;
  action: string;
  code?: string;
  from?: ActivityStage;
  to?: ActivityStage;
  reason?: string;
  note?: string;
}

const step = {
  open: (at: string, note: string): Step => ({ at, by: "u-deguzman", action: "Opened activity record and requested mode decision", code: "open", to: "method_pending", note }),
  mode: (at: string, justification: string): Step => ({
    at,
    by: "u-bautista",
    action: "Approve procurement mode",
    code: "approve_mode",
    from: "method_pending",
    to: "method_approved",
    reason: justification,
  }),
  prep: (at: string): Step => ({ at, by: "u-deguzman", action: "Start preparation", code: "start_preparation", from: "method_approved", to: "preparation", note: "Calendar of Activities drafted." }),
  calendarNote: (at: string, action: string): Step => ({ at, by: "u-deguzman", action, code: "calendar" }),
  publish: (at: string, ref: string): Step => ({
    at,
    by: "u-deguzman",
    action: "Publish opportunity",
    code: "publish",
    from: "preparation",
    to: "posted",
    note: `PhilGEPS reference ${ref} recorded by staff — not transmitted by BPMS.`,
  }),
  intake: (at: string, note?: string): Step => ({ at, by: "u-deguzman", action: "Open bid intake", code: "open_intake", from: "posted", to: "receiving", note }),
  bulletin: (at: string, action: string): Step => ({ at, by: "u-deguzman", action, code: "bulletin" }),
  opening: (at: string, note: string): Step => ({ at, by: "u-bautista", action: "Bid opening executed", code: "execute_opening", from: "receiving", to: "opened", note }),
  evaluation: (at: string): Step => ({ at, by: "u-reyes", action: "Evaluation started", code: "start_evaluation", from: "opened", to: "evaluating", note: "Recorded in Bidding & Evaluation." }),
  postqual: (at: string): Step => ({
    at,
    by: "u-reyes",
    action: "Post-qualification started",
    code: "start_postqual",
    from: "evaluating",
    to: "post_qualifying",
    note: "Ranking recorded in Bidding & Evaluation.",
  }),
  recommend: (at: string, note: string): Step => ({ at, by: "u-bautista", action: "Award recommended", code: "recommend_award", from: "post_qualifying", to: "recommended", note }),
  approveAward: (at: string, note?: string): Step => ({ at, by: "u-lim", action: "Award approved", code: "approve_award", from: "recommended", to: "hope_approved", note }),
  noa: (at: string, noaNo: string): Step => ({ at, by: "u-lim", action: `Notice of Award issued (${noaNo})`, code: "issue_noa", from: "hope_approved", to: "noa_issued" }),
  sign: (at: string, contractNo: string): Step => ({ at, by: "u-lim", action: `Contract signed (${contractNo})`, code: "sign_contract", from: "noa_issued", to: "contracted" }),
  ntp: (at: string): Step => ({ at, by: "u-lim", action: "Notice to Proceed issued", code: "issue_ntp", from: "contracted", to: "ntp_issued" }),
};

function historyFrom(prefix: string, steps: Step[]): HistoryEntry[] {
  return steps.map((entry, index) =>
    hist(`his-${prefix}-${String(index + 1).padStart(2, "0")}`, entry.at, entry.by, entry.action, {
      code: entry.code,
      from: entry.from,
      to: entry.to,
      reason: entry.reason,
      note: entry.note,
    }),
  );
}

interface ActivityDetails {
  status?: ActivityStage;
  decided?: { at: string; justification: string; code?: string };
  calendar: CalendarEvent[];
  postings?: Posting[];
  bulletins?: BidBulletin[];
  clarifications?: Clarification[];
  documents: DocumentRef[];
  steps: Step[];
  extra?: Partial<ProcurementActivity>;
}

interface ActivitySeed extends ActivityDetails {
  id: string;
  referenceNo: string;
  title: string;
  officeId: string;
  prIds: string[];
  prNos: string[];
  abc: string;
  modeCode?: string;
  modeLabel?: string;
  status: ActivityStage;
  category: string;
  projectKey?: string;
  cafId?: string;
  cafNo?: string;
  mycaId?: string;
  pr: PrSeed;
}

function buildActivity(seed: ActivitySeed): ProcurementActivity {
  const recommendation = recommendMode(seed.abc, seed.pr.quotes.length);
  const decided = seed.decided ? modeOption(seed.decided.code ?? seed.modeCode) : undefined;
  const history = historyFrom(seed.id.replace("act-2026-", "act"), seed.steps);
  const philgeps = (seed.postings ?? []).filter((posting) => posting.channel === "philgeps");
  const latestPhilgeps = philgeps[philgeps.length - 1];
  const requestedAt = seed.steps[0]?.at ?? seed.pr.created;

  return {
    id: seed.id,
    status: seed.status,
    referenceNo: seed.referenceNo,
    title: seed.title,
    officeId: seed.officeId,
    prIds: seed.prIds,
    prNos: seed.prNos,
    abc: seed.abc,
    modeCode: seed.modeCode,
    modeLabel: seed.modeLabel,
    fiscalYear: 2026,
    category: seed.category,
    projectKey: seed.projectKey,
    cafId: seed.cafId,
    cafNo: seed.cafNo,
    mycaId: seed.mycaId,
    description: seed.pr.purpose,
    deliveryPeriod: seed.pr.tor.deliveryPeriod,
    endUserName: nameOf(seed.pr.requesterId),
    mode: {
      recommendation: { ...recommendation, ruleSet: MODE_RULE_SET, generatedAt: requestedAt },
      requestedAt,
      requestedByName: SECRETARIAT,
      selectedCode: decided?.code,
      decidedCode: decided?.code,
      decidedLabel: decided?.label,
      justification: seed.decided?.justification,
      decidedAt: seed.decided?.at,
      decidedById: seed.decided ? "u-bautista" : undefined,
      decidedByName: seed.decided ? "Dr. Eduardo Bautista" : undefined,
    },
    calendar: seed.calendar,
    postings: seed.postings ?? [],
    bulletins: seed.bulletins ?? [],
    clarifications: seed.clarifications ?? [],
    documents: seed.documents,
    ...keyDatesFrom(seed.calendar),
    postedAt: latestPhilgeps?.postedOn,
    philgepsRef: latestPhilgeps?.reference,
    history,
    createdAt: history[0].at,
    updatedAt: history[history.length - 1].at,
    ...seed.extra,
  };
}

function spineActivity(key: string, pr: PrSeed, details: ActivityDetails): ProcurementActivity {
  const project = spine(key);

  if (!project.activityId || !project.activityRef) {
    throw new Error(`SPINE project "${key}" has no procurement activity`);
  }

  return buildActivity({
    ...details,
    id: project.activityId,
    referenceNo: project.activityRef,
    title: project.title,
    officeId: project.officeId,
    prIds: [project.prId],
    prNos: [project.prNo],
    abc: project.abc,
    modeCode: project.modeCode,
    modeLabel: project.modeLabel,
    status: details.status ?? project.stage,
    category: project.category,
    projectKey: project.key,
    cafId: project.cafId,
    cafNo: project.cafNo,
    mycaId: project.mycaId,
    pr,
  });
}

/** Written justifications recorded by the BAC Chairperson with each mode decision. */
const JUSTIFICATION = {
  hema: "The ABC of ₱4,850,000.00 is above the small value ceiling, and hematology analyzers are sold by several distributors in the region (four quotations in the market study). Competitive bidding is the default mode; no condition for an alternative mode applies.",
  dr: "Imaging equipment with an ABC of ₱12,400,000.00 and several manufacturers with local service partners. The multi-year obligation is covered by the MYCA on record. Competitive bidding applies.",
  oxygen:
    "Early procurement activity for a 12-month recurring requirement of ₱6,200,000.00 with at least two qualified regional suppliers. Competitive bidding; the award will be made only after the GAA 2026 takes effect and the CAF is issued.",
  surgical: "The ABC of ₱2,150,000.00 exceeds the small value ceiling, and instrument sets are available from several PhilGEPS-registered distributors. Competitive bidding.",
  ppe: "The ABC of ₱980,000.00 is within the small value ceiling and Q4 stock levels are critical. Small Value Procurement with at least three quotations from PhilGEPS-registered suppliers; the RFQ is posted on PhilGEPS.",
  linen:
    "Although the ABC of ₱1,150,000.00 is within the small value ceiling, linen is a recurring requirement with many suppliers. The BAC chose competitive bidding to widen participation and obtain better prices.",
  aircon:
    "The requirement includes installation and electrical works with warranty obligations, and several contractors in Albay can supply it. The BAC chose competitive bidding over small value procurement for wider competition and a pre-bid conference.",
  ambulance: "Vehicle procurement with an ABC of ₱4,200,000.00; several dealers and converters can supply a DOH-compliant Type II ambulance. Competitive bidding.",
  icubeds: "Specifications were revised in June to add pressure-relief mattresses. With an ABC of ₱5,400,000.00 and at least three capable suppliers, competitive bidding applies.",
  reagents: "Early procurement activity for reagents worth ₱3,250,000.00 needed from January 2026, with several distributors. Competitive bidding; award after the GAA 2026 and CAF.",
  ctmaint:
    "The service needs manufacturer-trained engineers, but at least two authorised service providers operate in Bicol. The BAC chose competitive bidding rather than small value procurement or direct contracting.",
  monitors:
    "The ABC of ₱1,980,000.00 is just under the small value ceiling, but the monitors need installation, a central station and service support. Competitive bidding with a pre-bid conference gives bidders a clearer basis for their offers.",
  janitorial: "Twelve-month janitorial service with an ABC of ₱3,480,000.00; many service contractors operate in Albay. Competitive bidding.",
  wristbands: "The ABC of ₱860,000.00 is within the small value ceiling and the items are standard. Small Value Procurement with at least three quotations.",
};

const hemaActivity = spineActivity("hema", hemaPr, {
  decided: { at: ts("2026-07-15", "15:40"), justification: JUSTIFICATION.hema },
  calendar: calendar("012", [
    ev("pre_procurement", ts("2026-07-24", "09:00"), { done: true }),
    ev("posting", "2026-08-10", { done: true }),
    ev("prebid", ts("2026-08-18", "09:00"), { done: true }),
    ev("deadline", ts("2026-09-03", "10:00"), { done: true }),
    ev("opening", ts("2026-09-03", "10:30"), { done: true, note: "Three sealed bids opened with quorum." }),
    ev("evaluation", "2026-09-15", { note: "Technical evaluation under way by the TWG." }),
    ev("postqual", "2026-09-22"),
    ev("resolution", "2026-09-28"),
    ev("award", "2026-10-02"),
    ev("contract", "2026-10-14"),
    ev("ntp", "2026-10-19"),
  ]),
  postings: postings("012", "2026-08-10", "11845217"),
  bulletins: [
    {
      id: "bb-012-1",
      sequence: 1,
      number: "BB-2026-012-01",
      subject: "Clarifications on the reagent starter kit and LIS interface",
      content:
        "1. The reagent starter kit must cover three months of operation at 300 CBC runs per day.\n2. Interfacing with the hospital Laboratory Information System (HL7 v2.5, bidirectional) is part of the scope and must be completed before acceptance.\n3. There is no change to the deadline for submission and opening of bids.",
      material: false,
      issuedAt: ts("2026-08-25", "16:00"),
      issuedByName: SECRETARIAT,
    },
  ],
  clarifications: [
    question(
      "clr-012-1",
      ts("2026-08-18", "09:40"),
      "Mayon Medical Supplies Corporation",
      "Pre-bid conference",
      "Is interfacing with the hospital's Laboratory Information System part of the scope, or will the hospital's LIS provider handle it?",
      {
        at: ts("2026-08-25", "16:00"),
        text: "Interfacing is part of the scope. The winning bidder must deliver a bidirectional HL7 v2.5 interface and complete it before acceptance. See Bid Bulletin No. 1.",
        bulletin: "BB-2026-012-01",
      },
      "sup-mayon",
    ),
    question(
      "clr-012-2",
      ts("2026-08-19", "14:15"),
      "Bicol Diagnostics Solutions, Inc.",
      "Supplier portal",
      "May bidders offer a reagent starter kit sized for two months, with the balance delivered within 30 days?",
      { at: ts("2026-08-25", "16:05"), text: "No. The starter kit must cover three months at 300 CBC runs per day, as clarified in Bid Bulletin No. 1.", bulletin: "BB-2026-012-01" },
      "sup-bicoldx",
    ),
  ],
  documents: activityDocuments("act012", "BRHMC-CB-2026-012", {
    mode: "2026-07-15",
    preproc: "2026-07-24",
    biddingDocs: "2026-08-07",
    posted: "2026-08-10",
    prebid: "2026-08-18",
    bulletins: ["2026-08-25"],
  }),
  steps: [
    step.open(OPENED.hema, "CAF-2026-0033 verified; system recommendation generated."),
    step.mode(ts("2026-07-15", "15:40"), JUSTIFICATION.hema),
    step.prep(ts("2026-07-20", "09:15")),
    step.publish(ts("2026-08-10", "08:30"), "11845217"),
    step.intake(ts("2026-08-18", "13:00"), "Opened after the pre-bid conference."),
    step.bulletin(ts("2026-08-25", "16:00"), "Issued Bid Bulletin No. 1 (not a material amendment; deadline unchanged)"),
    step.opening(ts("2026-09-03", "10:48"), "Three sealed bids opened with quorum; recorded in Bidding & Evaluation."),
    step.evaluation(ts("2026-09-03", "15:10")),
  ],
});

const drActivity = spineActivity("dr", drPr, {
  decided: { at: ts("2026-08-12", "14:10"), justification: JUSTIFICATION.dr },
  calendar: calendar("015", [
    ev("pre_procurement", ts("2026-08-20", "09:00"), { done: true }),
    ev("posting", "2026-08-28", { done: true }),
    ev("prebid", ts("2026-09-04", "09:00"), { done: true }),
    ev("deadline", ts("2026-09-22", "10:00"), {
      changes: [
        change(ts("2026-09-08", "15:00"), ts("2026-09-18", "10:00"), ts("2026-09-22", "10:00"), "Bid Bulletin No. 1 — material amendment to the technical specifications", "bb-015-1"),
      ],
    }),
    ev("opening", ts("2026-09-22", "10:30"), {
      changes: [
        change(ts("2026-09-08", "15:00"), ts("2026-09-18", "10:30"), ts("2026-09-22", "10:30"), "Bid Bulletin No. 1 — material amendment to the technical specifications", "bb-015-1"),
      ],
    }),
    ev("evaluation", "2026-09-29"),
    ev("postqual", "2026-10-06"),
    ev("resolution", "2026-10-12"),
    ev("award", "2026-10-16"),
    ev("contract", "2026-10-28"),
    ev("ntp", "2026-11-03"),
  ]),
  postings: postings("015", "2026-08-28", "11873390"),
  bulletins: [
    {
      id: "bb-015-1",
      sequence: 1,
      number: "BB-2026-015-01",
      subject: "Amendment to the technical specifications and extension of the bid deadline",
      content:
        "1. Section VII, item 3: wireless flat-panel detectors shall be 43 × 43 cm (previously 35 × 43 cm).\n2. Bidders shall submit a DICOM 3.0 conformance statement with the technical proposal.\n3. Site preparation includes radiation shielding verification of X-ray Rooms 1 and 2 in line with DOH requirements.\n4. The deadline for submission of bids is moved to 22 September 2026, 10:00 AM. Bids will be opened at 10:30 AM on the same day.",
      material: true,
      previousDeadline: ts("2026-09-18", "10:00"),
      newDeadline: ts("2026-09-22", "10:00"),
      previousOpening: ts("2026-09-18", "10:30"),
      newOpening: ts("2026-09-22", "10:30"),
      deadlineReason: "Material change to the detector size; bidders need time to revise their technical and financial proposals.",
      issuedAt: ts("2026-09-08", "15:00"),
      issuedByName: SECRETARIAT,
    },
  ],
  clarifications: [
    question(
      "clr-015-1",
      ts("2026-09-04", "10:10"),
      "Tabaco Medical Equipment Center",
      "Pre-bid conference",
      "Section VII specifies 35 × 43 cm detectors, but chest imaging needs 43 × 43 cm. Which size will be evaluated?",
      { at: ts("2026-09-08", "15:00"), text: "43 × 43 cm. The specification is amended by Bid Bulletin No. 1, and the deadline is extended to 22 September 2026.", bulletin: "BB-2026-015-01" },
      "sup-tabaco",
    ),
    question(
      "clr-015-2",
      ts("2026-09-05", "11:25"),
      "Mayon Medical Supplies Corporation",
      "Supplier portal",
      "Is de-installation and disposal of the two existing CR units included in the scope?",
      {
        at: ts("2026-09-08", "15:05"),
        text: "De-installation and hauling of the existing CR units to the hospital's property storage are included. Disposal follows government property rules and is not part of this contract.",
      },
      "sup-mayon",
    ),
    question(
      "clr-015-3",
      ts("2026-09-09", "08:50"),
      "Mayon Medical Supplies Corporation",
      "Supplier portal",
      "With the new deadline, must the bid security be valid from the new date?",
      { at: ts("2026-09-10", "10:20"), text: "Yes. Bid securities must remain valid for 120 calendar days from the new deadline of 22 September 2026." },
      "sup-mayon",
    ),
  ],
  documents: activityDocuments("act015", "BRHMC-CB-2026-015", {
    mode: "2026-08-12",
    preproc: "2026-08-20",
    biddingDocs: "2026-08-26",
    posted: "2026-08-28",
    prebid: "2026-09-04",
    bulletins: ["2026-09-08"],
  }),
  steps: [
    step.open(OPENED.dr, "CAF-2026-0036 and the Multi-Year Contractual Authority verified."),
    step.mode(ts("2026-08-12", "14:10"), JUSTIFICATION.dr),
    step.prep(ts("2026-08-14", "10:00")),
    step.publish(ts("2026-08-28", "08:45"), "11873390"),
    step.intake(ts("2026-09-04", "14:30"), "Opened after the pre-bid conference."),
    step.bulletin(ts("2026-09-08", "15:00"), "Issued Bid Bulletin No. 1 — material amendment; bid deadline moved from 18 Sep to 22 Sep 2026"),
  ],
});

const oxygenActivity = spineActivity("oxygen", oxygenPr, {
  decided: { at: ts("2025-11-19", "16:20"), justification: JUSTIFICATION.oxygen },
  calendar: calendar("001", [
    ev("pre_procurement", ts("2025-11-20", "09:00"), { done: true }),
    ev("posting", "2025-11-24", { done: true }),
    ev("prebid", ts("2025-12-02", "09:00"), { done: true }),
    ev("deadline", ts("2025-12-15", "10:00"), { done: true }),
    ev("opening", ts("2025-12-15", "10:30"), { done: true }),
    ev("evaluation", "2025-12-19", { done: true }),
    ev("postqual", "2026-01-06", {
      done: true,
      changes: [change(ts("2025-12-22", "10:00"), "2025-12-29", "2026-01-06", "Holiday break; site inspection of the supplier's refilling plant moved to January.")],
    }),
    ev("resolution", "2026-01-09", { done: true }),
    ev("award", "2026-01-14", { done: true, note: "Awarded after CAF-2026-0002 was issued on 8 Jan 2026." }),
    ev("contract", "2026-01-26", { done: true }),
    ev("ntp", "2026-02-02", { done: true }),
  ]),
  postings: postings("001", "2025-11-24", "11498872"),
  clarifications: [
    question(
      "clr-001-1",
      ts("2025-12-02", "10:00"),
      "Isarog Biomedical Trading",
      "Pre-bid conference",
      "How often must liquid oxygen be delivered, and what is the minimum tank level?",
      { at: ts("2025-12-04", "14:00"), text: "At least twice a week, and the tank level must never fall below 30%. Emergency cylinder refills must be delivered within 24 hours." },
      "sup-isarog",
    ),
  ],
  documents: activityDocuments("act001", "BRHMC-CB-2026-001", {
    mode: "2025-11-19",
    preproc: "2025-11-20",
    biddingDocs: "2025-11-21",
    posted: "2025-11-24",
    prebid: "2025-12-02",
  }),
  steps: [
    step.open(OPENED.oxygen, "Early procurement activity: posted before the GAA 2026; award only after the CAF is issued."),
    step.mode(ts("2025-11-19", "16:20"), JUSTIFICATION.oxygen),
    step.prep(ts("2025-11-20", "11:00")),
    step.publish(ts("2025-11-24", "08:30"), "11498872"),
    step.intake(ts("2025-12-02", "14:00")),
    step.opening(ts("2025-12-15", "10:45"), "Two sealed bids opened with quorum."),
    step.evaluation(ts("2025-12-15", "15:00")),
    step.postqual(ts("2025-12-22", "10:00")),
    step.recommend(ts("2026-01-09", "14:00"), "BAC resolution recommends award to Albay Oxygen and Industrial Gases, Inc."),
    step.approveAward(ts("2026-01-13", "10:30"), "Approved after CAF-2026-0002 was issued on 8 Jan 2026."),
    step.noa(ts("2026-01-14", "09:00"), "NOA-2026-001"),
    step.sign(ts("2026-01-26", "15:30"), "CTR-2026-003"),
    step.ntp(ts("2026-02-02", "09:00")),
  ],
});

const surgicalActivity = spineActivity("surgical", surgicalPr, {
  decided: { at: ts("2026-06-08", "15:00"), justification: JUSTIFICATION.surgical },
  calendar: calendar("009", [
    ev("pre_procurement", ts("2026-06-10", "09:00"), { done: true }),
    ev("posting", "2026-06-15", { done: true }),
    ev("prebid", ts("2026-06-23", "09:00"), { done: true }),
    ev("deadline", ts("2026-07-07", "10:00"), { done: true }),
    ev("opening", ts("2026-07-07", "10:30"), { done: true }),
    ev("evaluation", "2026-07-21", {
      done: true,
      changes: [change(ts("2026-07-13", "16:00"), "2026-07-14", "2026-07-21", "The TWG requested clarification from two bidders on instrument material certificates.")],
    }),
    ev("postqual", "2026-07-28", { done: "2026-08-12" }),
    ev("resolution", "2026-08-18", { done: true }),
    ev("award", "2026-09-02", {
      done: true,
      changes: [change(ts("2026-08-19", "11:00"), "2026-08-20", "2026-09-02", "Award approval scheduled after the conflict-of-interest and beneficial-ownership check.")],
    }),
    ev("contract", "2026-09-16", { note: "Contract under legal review; performance security received." }),
    ev("ntp", "2026-09-23"),
  ]),
  postings: postings("009", "2026-06-15", "11761054"),
  documents: activityDocuments("act009", "BRHMC-CB-2026-009", {
    mode: "2026-06-08",
    preproc: "2026-06-10",
    biddingDocs: "2026-06-12",
    posted: "2026-06-15",
    prebid: "2026-06-23",
  }),
  steps: [
    step.open(OPENED.surgical, "CAF-2026-0029 verified; system recommendation generated."),
    step.mode(ts("2026-06-08", "15:00"), JUSTIFICATION.surgical),
    step.prep(ts("2026-06-09", "09:30")),
    step.publish(ts("2026-06-15", "08:30"), "11761054"),
    step.intake(ts("2026-06-23", "14:00")),
    step.opening(ts("2026-07-07", "10:50"), "Three sealed bids opened with quorum."),
    step.evaluation(ts("2026-07-07", "15:00")),
    step.postqual(ts("2026-07-21", "11:00")),
    step.recommend(ts("2026-08-18", "14:00"), "BAC resolution recommends award to Pacific Healthcare Distributors Co."),
    step.approveAward(ts("2026-08-28", "10:00")),
    step.noa(ts("2026-09-02", "09:00"), "NOA-2026-014"),
  ],
});

const ppeActivity = spineActivity("ppe", ppePr, {
  decided: { at: ts("2026-08-14", "11:30"), justification: JUSTIFICATION.ppe },
  calendar: calendar("031", [
    ev("posting", "2026-08-17", { done: true, label: "Posting of the Request for Quotation" }),
    ev("deadline", ts("2026-08-27", "13:30"), { done: true, label: "Deadline for submission of quotations" }),
    ev("opening", ts("2026-08-27", "14:00"), { done: true, label: "Opening of quotations" }),
    ev("evaluation", "2026-08-28", { done: true, label: "Abstract of quotations" }),
    ev("postqual", "2026-09-01", { done: true }),
    ev("resolution", "2026-09-04", { done: true, note: "BAC Resolution No. 2026-118." }),
    ev("award", "2026-09-14", { label: "Award approval and Notice of Award" }),
    ev("contract", "2026-09-16", { label: "Purchase order signing" }),
    ev("ntp", "2026-09-18"),
  ]),
  postings: postings("031", "2026-08-17", "11881427", ["website"]),
  documents: activityDocuments("act031", "BRHMC-SVP-2026-031", {
    mode: "2026-08-14",
    biddingDocs: "2026-08-15",
    posted: "2026-08-17",
    smallValue: true,
  }),
  steps: [
    step.open(OPENED.ppe, "CAF-2026-0039 verified; system recommendation generated."),
    step.mode(ts("2026-08-14", "11:30"), JUSTIFICATION.ppe),
    step.prep(ts("2026-08-14", "15:00")),
    step.publish(ts("2026-08-17", "08:30"), "11881427"),
    step.intake(ts("2026-08-17", "08:35"), "Quotations accepted from posting until the deadline (Small Value Procurement)."),
    step.opening(ts("2026-08-27", "14:15"), "Three quotations opened."),
    step.evaluation(ts("2026-08-27", "16:00")),
    step.postqual(ts("2026-08-28", "14:00")),
    step.recommend(ts("2026-09-04", "15:30"), "BAC Resolution No. 2026-118 recommends award to Isarog Biomedical Trading."),
  ],
});

const linenActivity = spineActivity("linen", linenPr, {
  decided: { at: ts("2026-05-27", "14:30"), justification: JUSTIFICATION.linen },
  calendar: calendar("008", [
    ev("pre_procurement", ts("2026-05-29", "09:00"), { done: true }),
    ev("posting", "2026-06-02", { done: true }),
    ev("prebid", ts("2026-06-09", "09:00"), { done: true }),
    ev("deadline", ts("2026-06-23", "10:00"), { done: true }),
    ev("opening", ts("2026-06-23", "10:30"), { done: true }),
    ev("evaluation", "2026-07-08", {
      done: true,
      changes: [change(ts("2026-06-29", "15:00"), "2026-06-30", "2026-07-08", "Additional time to verify the fabric swatches submitted by the three bidders.")],
    }),
    ev("postqual", "2026-07-15", { label: "Post-qualification — first-ranked bidder", done: "2026-07-24", note: "Failed: business permit had expired." }),
    ev("postqual", "2026-09-15", { label: "Post-qualification — second-ranked bidder", note: "Second-ranked bidder under post-qualification." }),
    ev("resolution", "2026-09-21"),
    ev("award", "2026-09-25"),
    ev("contract", "2026-10-06"),
    ev("ntp", "2026-10-12"),
  ]),
  postings: postings("008", "2026-06-02", "11748203"),
  documents: activityDocuments("act008", "BRHMC-CB-2026-008", {
    mode: "2026-05-27",
    preproc: "2026-05-29",
    biddingDocs: "2026-05-30",
    posted: "2026-06-02",
    prebid: "2026-06-09",
  }),
  steps: [
    step.open(OPENED.linen, "CAF-2026-0027 verified; system recommendation generated."),
    step.mode(ts("2026-05-27", "14:30"), JUSTIFICATION.linen),
    step.prep(ts("2026-05-28", "09:00")),
    step.publish(ts("2026-06-02", "08:30"), "11748203"),
    step.intake(ts("2026-06-09", "14:00")),
    step.opening(ts("2026-06-23", "10:50"), "Three sealed bids opened with quorum."),
    step.evaluation(ts("2026-06-23", "15:00")),
    step.postqual(ts("2026-07-08", "11:00")),
  ],
});

const dialysisActivity = spineActivity("dialysis", dialysisPr, {
  calendar: [],
  documents: [],
  steps: [step.open(OPENED.dialysis, "CAF-2026-0041 verified; system recommendation generated.")],
});

const airconActivity = spineActivity("aircon", airconPr, {
  decided: { at: ts("2026-09-01", "14:00"), justification: JUSTIFICATION.aircon },
  calendar: calendar("017", [
    ev("pre_procurement", ts("2026-09-09", "09:00"), { done: true }),
    ev("posting", "2026-09-16", { note: "Target posting date." }),
    ev("prebid", ts("2026-09-23", "09:00")),
  ]),
  documents: activityDocuments("act017", "BRHMC-CB-2026-017", {
    mode: "2026-09-01",
    preproc: "2026-09-09",
    biddingDocs: "2026-09-10",
    biddingDocsStatus: "pending_review",
  }),
  steps: [
    step.open(OPENED.aircon, "CAF-2026-0038 verified; system recommendation generated."),
    step.mode(ts("2026-09-01", "14:00"), JUSTIFICATION.aircon),
    step.prep(ts("2026-09-02", "10:00")),
    step.calendarNote(ts("2026-09-09", "16:30"), "Recorded Pre-procurement conference as held on 9 Sep 2026"),
  ],
});

const ambulanceActivity = spineActivity("ambulance", ambulancePr, {
  decided: { at: ts("2026-08-19", "15:10"), justification: JUSTIFICATION.ambulance },
  calendar: calendar("016", [
    ev("pre_procurement", ts("2026-09-02", "09:00"), { done: true }),
    ev("posting", "2026-09-09", { done: true }),
    ev("prebid", ts("2026-09-17", "09:00")),
    ev("deadline", ts("2026-09-30", "10:00")),
    ev("opening", ts("2026-09-30", "10:30")),
    ev("evaluation", "2026-10-07"),
    ev("postqual", "2026-10-14"),
    ev("resolution", "2026-10-19"),
    ev("award", "2026-10-23"),
    ev("contract", "2026-11-04"),
    ev("ntp", "2026-11-09"),
  ]),
  postings: postings("016", "2026-09-09", "11902864"),
  clarifications: [
    question(
      "clr-016-1",
      ts("2026-09-09", "15:30"),
      "Legazpi Auto Supply and Coachworks, Inc.",
      "Letter / e-mail",
      "Is a locally converted high-roof van acceptable, or must the ambulance be factory-built?",
      {
        at: ts("2026-09-10", "11:00"),
        text: "A locally converted unit is acceptable if the conversion complies with DOH ambulance standards and the converter gives a one-year warranty on the conversion.",
      },
    ),
    question(
      "clr-016-2",
      ts("2026-09-10", "16:40"),
      "Naga Fleet and Specialty Vehicles Corporation",
      "Letter / e-mail",
      "Section VI requires delivery within 60 calendar days. Given the lead time for imported chassis, will the BAC consider 90 calendar days?",
    ),
  ],
  documents: activityDocuments("act016", "BRHMC-CB-2026-016", {
    mode: "2026-08-19",
    preproc: "2026-09-02",
    biddingDocs: "2026-09-07",
    posted: "2026-09-09",
  }),
  steps: [
    step.open(OPENED.ambulance, "CAF-2026-0035 verified; system recommendation generated."),
    step.mode(ts("2026-08-19", "15:10"), JUSTIFICATION.ambulance),
    step.prep(ts("2026-08-21", "10:00")),
    step.calendarNote(ts("2026-09-02", "11:30"), "Recorded Pre-procurement conference as held on 2 Sep 2026"),
    step.publish(ts("2026-09-09", "08:40"), "11902864"),
  ],
});

const icubedsActivity = spineActivity("icubeds", icubedsPr, {
  decided: { at: ts("2026-07-14", "14:00"), justification: JUSTIFICATION.icubeds },
  calendar: calendar("010", [
    ev("pre_procurement", ts("2026-07-20", "09:00"), { done: true }),
    ev("posting", "2026-07-27", { done: true }),
    ev("prebid", ts("2026-08-04", "09:00"), { done: true }),
    ev("deadline", ts("2026-08-18", "10:00"), { done: true, note: "No bids received by the deadline." }),
    ev("opening", ts("2026-08-18", "10:30"), { status: "cancelled", note: "No bids to open; failure of bidding declared." }),
    ev("evaluation", "2026-08-25", { status: "cancelled" }),
    ev("postqual", "2026-09-01", { status: "cancelled" }),
    ev("award", "2026-09-11", { status: "cancelled" }),
    ev("contract", "2026-09-21", { status: "cancelled" }),
    ev("ntp", "2026-09-28", { status: "cancelled" }),
  ]),
  postings: postings("010", "2026-07-27", "11812460"),
  documents: activityDocuments("act010", "BRHMC-CB-2026-010", {
    mode: "2026-07-14",
    preproc: "2026-07-20",
    biddingDocs: "2026-07-23",
    posted: "2026-07-27",
    prebid: "2026-08-04",
  }),
  steps: [
    step.open(OPENED.icubeds, "CAF-2026-0022 verified; mode decision deferred while the specifications were revised."),
    step.mode(ts("2026-07-14", "14:00"), JUSTIFICATION.icubeds),
    step.prep(ts("2026-07-16", "09:00")),
    step.publish(ts("2026-07-27", "08:30"), "11812460"),
    step.intake(ts("2026-08-04", "14:00")),
    {
      at: ts("2026-08-18", "11:05"),
      by: "u-bautista",
      action: "Failure of bidding declared",
      code: "declare_failed",
      from: "receiving",
      to: "failed",
      reason: "No bids were received by the 10:00 AM deadline on 18 August 2026.",
      note: "Recorded in Bidding & Evaluation. Re-bidding is being prepared.",
    },
  ],
  extra: { failedFrom: "receiving" },
});

const reagentsActivity = spineActivity("reagents", reagentsPr, {
  decided: { at: ts("2025-11-14", "14:00"), justification: JUSTIFICATION.reagents },
  calendar: calendar("002", [
    ev("pre_procurement", ts("2025-11-14", "09:00"), { done: true }),
    ev("posting", "2025-11-17", { done: true }),
    ev("prebid", ts("2025-11-25", "09:00"), { done: true }),
    ev("deadline", ts("2025-12-09", "10:00"), { done: true }),
    ev("opening", ts("2025-12-09", "10:30"), { done: true }),
    ev("evaluation", "2025-12-16", { done: true }),
    ev("postqual", "2025-12-23", { done: true }),
    ev("resolution", "2026-01-08", { done: true }),
    ev("award", "2026-01-12", { done: true }),
    ev("contract", "2026-01-15", { done: true }),
    ev("ntp", "2026-01-19", { done: true }),
  ]),
  postings: postings("002", "2025-11-17", "11492215"),
  documents: activityDocuments("act002", "BRHMC-CB-2026-002", {
    mode: "2025-11-14",
    preproc: "2025-11-14",
    biddingDocs: "2025-11-15",
    posted: "2025-11-17",
    prebid: "2025-11-25",
  }),
  steps: [
    step.open(OPENED.reagents, "Early procurement activity: posted before the GAA 2026; award only after the CAF is issued."),
    step.mode(ts("2025-11-14", "14:00"), JUSTIFICATION.reagents),
    step.prep(ts("2025-11-14", "16:00")),
    step.publish(ts("2025-11-17", "08:30"), "11492215"),
    step.intake(ts("2025-11-25", "14:00")),
    step.opening(ts("2025-12-09", "10:45"), "Two sealed bids opened with quorum."),
    step.evaluation(ts("2025-12-09", "15:00")),
    step.postqual(ts("2025-12-16", "10:00")),
    step.recommend(ts("2026-01-08", "14:00"), "BAC resolution recommends award to Bicol Diagnostics Solutions, Inc."),
    step.approveAward(ts("2026-01-09", "10:00"), "Approved after CAF-2026-0001 was issued on 6 Jan 2026."),
    step.noa(ts("2026-01-12", "09:00"), "NOA-2026-002"),
    step.sign(ts("2026-01-15", "15:00"), "CTR-2026-002"),
    step.ntp(ts("2026-01-19", "09:00")),
    {
      at: ts("2026-07-31", "16:00"),
      by: "u-salvador",
      action: "Contract closed out",
      code: "close",
      from: "ntp_issued",
      to: "closed",
      note: "All deliveries accepted; supplier performance rated 4.6 / 5. Recorded in Contracts.",
    },
  ],
});

const ctmaintActivity = spineActivity("ctmaint", ctmaintPr, {
  decided: { at: ts("2026-05-19", "14:30"), justification: JUSTIFICATION.ctmaint },
  calendar: calendar("007", [
    ev("pre_procurement", ts("2026-05-21", "09:00"), { done: true }),
    ev("posting", "2026-05-25", { done: true }),
    ev("prebid", ts("2026-06-02", "09:00"), { done: true }),
    ev("deadline", ts("2026-06-16", "10:00"), { done: true }),
    ev("opening", ts("2026-06-16", "10:30"), { done: true }),
    ev("evaluation", "2026-06-23", { done: "2026-06-26" }),
    ev("postqual", "2026-06-30", { done: "2026-07-15" }),
    ev("resolution", "2026-07-24", { done: true }),
    ev("award", "2026-08-10", {
      done: true,
      changes: [change(ts("2026-07-27", "10:00"), "2026-07-31", "2026-08-10", "HoPE approval rescheduled; the bid abstract was returned once for correction.")],
    }),
    ev("contract", "2026-09-04", { done: true }),
    ev("ntp", "2026-09-14", { note: "Notice to Proceed awaiting the HoPE." }),
  ]),
  postings: postings("007", "2026-05-25", "11724981"),
  documents: activityDocuments("act007", "BRHMC-CB-2026-007", {
    mode: "2026-05-19",
    preproc: "2026-05-21",
    biddingDocs: "2026-05-22",
    posted: "2026-05-25",
    prebid: "2026-06-02",
  }),
  steps: [
    step.open(OPENED.ctmaint, "CAF-2026-0025 verified; system recommendation generated."),
    step.mode(ts("2026-05-19", "14:30"), JUSTIFICATION.ctmaint),
    step.prep(ts("2026-05-20", "09:00")),
    step.publish(ts("2026-05-25", "08:30"), "11724981"),
    step.intake(ts("2026-06-02", "14:00")),
    step.opening(ts("2026-06-16", "10:50"), "Two sealed bids opened with quorum."),
    step.evaluation(ts("2026-06-16", "15:00")),
    step.postqual(ts("2026-06-26", "10:00")),
    step.recommend(ts("2026-07-24", "14:00"), "BAC resolution recommends award to Tabaco Medical Equipment Center."),
    step.approveAward(ts("2026-08-06", "10:00")),
    step.noa(ts("2026-08-10", "09:00"), "NOA-2026-011"),
    step.sign(ts("2026-09-04", "15:00"), "CTR-2026-019"),
  ],
});

// Activities outside the SPINE storyline: one per status this module controls
// that no SPINE project is in (mode approved, suspended, cancelled).

const monitorsActivity = buildActivity({
  id: "act-2026-019",
  referenceNo: "BRHMC-CB-2026-019",
  title: monitorsPr.title,
  officeId: monitorsPr.officeId,
  prIds: [monitorsPr.id],
  prNos: [monitorsPr.number],
  abc: "1980000.00",
  modeCode: "competitive_bidding",
  modeLabel: "Competitive Bidding",
  status: "method_approved",
  category: "Medical Equipment",
  cafNo: "CAF-2026-0040",
  pr: monitorsPr,
  decided: { at: ts("2026-09-09", "10:40"), justification: JUSTIFICATION.monitors, code: "competitive_bidding" },
  calendar: [],
  documents: activityDocuments("act019", "BRHMC-CB-2026-019", { mode: "2026-09-09" }),
  steps: [step.open(OPENED.monitors, "CAF-2026-0040 verified; system recommendation generated."), step.mode(ts("2026-09-09", "10:40"), JUSTIFICATION.monitors)],
});

const JANITORIAL_SUSPENSION =
  "Suspended pending the BAC's review of a written request to reconsider the ISO 9001:2015 certification requirement, which may unduly restrict competition. Bid intake resumes after the BAC decides and a bid bulletin announces the outcome and any new deadline.";

const janitorialActivity = buildActivity({
  id: "act-2026-020",
  referenceNo: "BRHMC-CB-2026-020",
  title: janitorialPr.title,
  officeId: janitorialPr.officeId,
  prIds: [janitorialPr.id],
  prNos: [janitorialPr.number],
  abc: "3480000.00",
  modeCode: "competitive_bidding",
  modeLabel: "Competitive Bidding",
  status: "suspended",
  category: "General Support Services",
  cafNo: "CAF-2026-0034",
  pr: janitorialPr,
  decided: { at: ts("2026-08-12", "14:00"), justification: JUSTIFICATION.janitorial, code: "competitive_bidding" },
  calendar: calendar("020", [
    ev("pre_procurement", ts("2026-08-18", "09:00"), { done: true }),
    ev("posting", "2026-08-24", { done: true }),
    ev("prebid", ts("2026-09-01", "09:00"), { done: true }),
    ev("deadline", ts("2026-09-14", "10:00"), { note: "On hold while the activity is suspended." }),
    ev("opening", ts("2026-09-14", "10:30"), { note: "On hold while the activity is suspended." }),
    ev("evaluation", "2026-09-21"),
    ev("postqual", "2026-09-28"),
    ev("resolution", "2026-10-02"),
    ev("award", "2026-10-07"),
    ev("contract", "2026-10-16"),
    ev("ntp", "2026-10-26", { note: "Services start on 1 November 2026." }),
  ]),
  postings: postings("020", "2026-08-24", "11867745"),
  clarifications: [
    question(
      "clr-020-1",
      ts("2026-09-02", "14:00"),
      "Albay Integrated Facility Services, Inc.",
      "Letter / e-mail",
      "The technical specifications require ISO 9001:2015 certification. Most local janitorial contractors are not certified. Will the BAC reconsider this requirement?",
      {
        at: ts("2026-09-08", "09:30"),
        text: "The BAC is reviewing the requirement. The activity is suspended until the BAC decides; a bid bulletin will announce the outcome and any new deadline.",
      },
    ),
  ],
  documents: activityDocuments("act020", "BRHMC-CB-2026-020", {
    mode: "2026-08-12",
    preproc: "2026-08-18",
    biddingDocs: "2026-08-20",
    posted: "2026-08-24",
    prebid: "2026-09-01",
  }),
  steps: [
    step.open(OPENED.janitorial, "CAF-2026-0034 verified; system recommendation generated."),
    step.mode(ts("2026-08-12", "14:00"), JUSTIFICATION.janitorial),
    step.prep(ts("2026-08-13", "09:30")),
    step.publish(ts("2026-08-24", "08:30"), "11867745"),
    step.intake(ts("2026-09-01", "14:00"), "Opened after the pre-bid conference."),
    { at: ts("2026-09-08", "09:20"), by: "u-deguzman", action: "Suspend activity", code: "suspend", from: "receiving", to: "suspended", reason: JANITORIAL_SUSPENSION },
  ],
  extra: { suspendedFrom: "receiving", suspendReason: JANITORIAL_SUSPENSION, suspendedAt: ts("2026-09-08", "09:20") },
});

const WRISTBAND_CANCELLATION =
  "The Department of Health will deliver barcode wristband printers and a two-year supply of wristbands to BRHMC under a national patient-safety program, so this requirement is no longer needed. The Budget Section is asked to revert CAF-2026-0037.";

const wristbandsActivity = buildActivity({
  id: "act-2026-032",
  referenceNo: "BRHMC-SVP-2026-032",
  title: wristbandsPr.title,
  officeId: wristbandsPr.officeId,
  prIds: [wristbandsPr.id],
  prNos: [wristbandsPr.number],
  abc: "860000.00",
  modeCode: "small_value",
  modeLabel: "Negotiated — Small Value Procurement",
  status: "cancelled",
  category: "IT Equipment",
  cafNo: "CAF-2026-0037",
  pr: wristbandsPr,
  decided: { at: ts("2026-08-25", "11:00"), justification: JUSTIFICATION.wristbands, code: "small_value" },
  calendar: calendar("032", [
    ev("posting", "2026-09-07", { label: "Posting of the Request for Quotation", status: "cancelled" }),
    ev("deadline", ts("2026-09-11", "13:30"), { label: "Deadline for submission of quotations", status: "cancelled" }),
    ev("opening", ts("2026-09-11", "14:00"), { label: "Opening of quotations", status: "cancelled" }),
    ev("evaluation", "2026-09-14", { label: "Abstract of quotations", status: "cancelled" }),
  ]),
  documents: activityDocuments("act032", "BRHMC-SVP-2026-032", { mode: "2026-08-25", biddingDocs: "2026-08-28", smallValue: true }),
  steps: [
    step.open(OPENED.wristbands, "CAF-2026-0037 verified; system recommendation generated."),
    step.mode(ts("2026-08-25", "11:00"), JUSTIFICATION.wristbands),
    step.prep(ts("2026-08-26", "10:00")),
    { at: ts("2026-09-04", "16:10"), by: "u-bautista", action: "Cancel activity", code: "cancel", from: "preparation", to: "cancelled", reason: WRISTBAND_CANCELLATION },
  ],
  extra: { cancelledFrom: "preparation", cancelReason: WRISTBAND_CANCELLATION, cancelledAt: ts("2026-09-04", "16:10") },
});

export const PROCUREMENT_ACTIVITIES: ProcurementActivity[] = [
  dialysisActivity,
  monitorsActivity,
  airconActivity,
  ambulanceActivity,
  drActivity,
  janitorialActivity,
  hemaActivity,
  linenActivity,
  ppeActivity,
  surgicalActivity,
  ctmaintActivity,
  oxygenActivity,
  reagentsActivity,
  icubedsActivity,
  wristbandsActivity,
];

// ---------------------------------------------------------------------------
// Notifications and audit events
// ---------------------------------------------------------------------------

export const PROCUREMENT_NOTIFICATIONS: NotificationItem[] = [
  {
    id: "ntf-proc-001",
    at: ts("2026-09-11", "08:40"),
    title: "Purchase request awaiting your review",
    body: "PR-2026-0055 — Lead Aprons, Thyroid Shields and Radiation Protection Accessories, submitted by Dr. Joel Morales (Radiology).",
    href: "/procurement/purchase-requests/pr-2026-0055",
    tone: "info",
    module: "procurement",
    recipientRoleCodes: ["division_head"],
    readBy: [],
  },
  {
    id: "ntf-proc-002",
    at: ts("2026-09-10", "15:20"),
    title: "Purchase request awaiting your review",
    body: "PR-2026-0052 — Vaccine-Grade Pharmacy Refrigerators (4 Units), submitted by Rowena Tolentino, RPh (Pharmacy).",
    href: "/procurement/purchase-requests/pr-2026-0052",
    tone: "info",
    module: "procurement",
    recipientRoleCodes: ["division_head"],
    readBy: [],
  },
  {
    id: "ntf-proc-003",
    at: ts("2026-09-09", "16:05"),
    title: "PR endorsed — awaiting Procurement Unit approval",
    body: "PR-2026-0051 — Nebulizers and Portable Suction Machines for the Pediatric Ward was endorsed by Leonora Bañez, RN.",
    href: "/procurement/purchase-requests/pr-2026-0051",
    tone: "brand",
    module: "procurement",
    recipientRoleCodes: ["procurement_officer"],
    readBy: [],
  },
  {
    id: "ntf-proc-004",
    at: ts("2026-09-10", "11:30"),
    title: "Purchase request returned for correction",
    body: "PR-2026-0054 was returned by Dr. Ramon Castillo: rewrite the micropipette specifications without a brand name, then resubmit.",
    href: "/procurement/purchase-requests/pr-2026-0054",
    tone: "warning",
    module: "procurement",
    recipientRoleCodes: ["end_user"],
    recipientUserIds: ["u-villanueva"],
    readBy: [],
  },
  {
    id: "ntf-proc-005",
    at: ts("2026-09-08", "14:35"),
    title: "PR approved — CAF requested",
    body: "PR-2026-0050 — Hospital Information System Server and Storage Upgrade (₱3,600,000.00) is approved and awaits the Certificate of Availability of Funds.",
    href: "/procurement/purchase-requests/pr-2026-0050",
    tone: "brand",
    module: "procurement",
    recipientRoleCodes: ["budget_officer"],
    readBy: [],
  },
  {
    id: "ntf-proc-006",
    at: ts("2026-09-08", "10:15"),
    title: "Procurement mode decision requested",
    body: "BRHMC-CB-2026-018 — Hemodialysis Machines with Water Treatment System. System recommendation: Competitive Bidding (recommendation only).",
    href: "/procurement/activities/act-2026-018",
    tone: "warning",
    module: "procurement",
    recipientRoleCodes: ["bac_chair"],
    readBy: [],
  },
  {
    id: "ntf-proc-007",
    at: ts("2026-09-10", "16:40"),
    title: "New clarification question",
    body: "BRHMC-CB-2026-016 — Type II Patient Transport Ambulance: a prospective bidder asks for a 90-day delivery period.",
    href: "/procurement/activities/act-2026-016",
    tone: "info",
    module: "procurement",
    recipientRoleCodes: ["bac_secretariat"],
    readBy: [],
  },
  {
    id: "ntf-proc-008",
    at: ts("2026-09-08", "15:00"),
    title: "Bid Bulletin No. 1 issued — deadline extended",
    body: "BRHMC-CB-2026-015 — Digital Radiography System Upgrade: material amendment; the bid deadline moved from 18 Sep to 22 Sep 2026, 10:00 AM.",
    href: "/procurement/activities/act-2026-015",
    tone: "warning",
    module: "procurement",
    recipientRoleCodes: ["bac_chair", "bac_member", "twg_evaluator"],
    readBy: [],
  },
  {
    id: "ntf-proc-009",
    at: ts("2026-09-10", "15:10"),
    title: "Ready to open a procurement activity",
    body: "PR-2026-0048 — 12-Lead ECG Machines (3 Units) now has CAF-2026-0042. Open the activity record and request a mode decision.",
    href: "/procurement/purchase-requests/pr-2026-0048",
    tone: "brand",
    module: "procurement",
    recipientRoleCodes: ["bac_secretariat"],
    readBy: [],
  },
  {
    id: "ntf-proc-010",
    at: ts("2026-09-08", "09:20"),
    title: "Procurement activity suspended",
    body: "BRHMC-CB-2026-020 — Janitorial and Housekeeping Services was suspended while the BAC reviews the ISO 9001 requirement.",
    href: "/procurement/activities/act-2026-020",
    tone: "danger",
    module: "procurement",
    recipientRoleCodes: ["bac_chair", "hope"],
    readBy: [],
  },
  {
    id: "ntf-proc-011",
    at: ts("2026-09-09", "10:40"),
    title: "Procurement mode approved — set the Calendar of Activities",
    body: "BRHMC-CB-2026-019 — Multi-Parameter Patient Monitors: Competitive Bidding approved by the BAC Chairperson.",
    href: "/procurement/activities/act-2026-019",
    tone: "success",
    module: "procurement",
    recipientRoleCodes: ["bac_secretariat", "procurement_officer"],
    readBy: [],
  },
];

function audit(
  id: string,
  at: string,
  actorId: string,
  action: string,
  entityType: "purchaseRequests" | "procurementActivities",
  entityId: string,
  entityLabel: string,
  summary: string,
  officeId: string,
  reason?: string,
): AuditEvent {
  return { id, at, actorId, actorName: nameOf(actorId), action, entityType, entityId, entityLabel, summary, officeId, reason, ipAddress: "10.20.4.17" };
}

export const PROCUREMENT_AUDIT: AuditEvent[] = [
  audit("aud-proc-001", ts("2026-09-11", "08:40"), "u-morales", "procurement.pr.submit", "purchaseRequests", "pr-2026-0055", "PR-2026-0055", "Submit PR: PR-2026-0055", "off-rad"),
  audit(
    "aud-proc-002",
    ts("2026-09-10", "11:30"),
    "u-castillo",
    "procurement.pr.return",
    "purchaseRequests",
    "pr-2026-0054",
    "PR-2026-0054",
    "Return for correction: PR-2026-0054",
    "off-path",
    "Specifications name a single brand for the micropipettes.",
  ),
  audit("aud-proc-003", ts("2026-09-09", "16:05"), "u-banez", "procurement.pr.review", "purchaseRequests", "pr-2026-0051", "PR-2026-0051", "Endorse PR: PR-2026-0051", "off-nursing"),
  audit("aud-proc-004", ts("2026-09-08", "14:35"), "u-salvador", "procurement.pr.approve", "purchaseRequests", "pr-2026-0050", "PR-2026-0050", "Approve PR: PR-2026-0050", "off-it"),
  audit(
    "aud-proc-005",
    ts("2026-09-09", "10:40"),
    "u-bautista",
    "procurement.activity.approve_mode",
    "procurementActivities",
    "act-2026-019",
    "BRHMC-CB-2026-019",
    "Approve procurement mode: Competitive Bidding for BRHMC-CB-2026-019 (system recommended Small Value Procurement)",
    "off-nursing",
  ),
  audit(
    "aud-proc-006",
    ts("2026-09-08", "15:00"),
    "u-deguzman",
    "procurement.bulletin.extend_deadline",
    "procurementActivities",
    "act-2026-015",
    "BRHMC-CB-2026-015",
    "Issued Bid Bulletin No. 1 for BRHMC-CB-2026-015; bid deadline moved to 22 Sep 2026",
    "off-rad",
    "Material change to the detector size in the technical specifications.",
  ),
  audit(
    "aud-proc-007",
    ts("2026-09-09", "08:40"),
    "u-deguzman",
    "procurement.activity.publish",
    "procurementActivities",
    "act-2026-016",
    "BRHMC-CB-2026-016",
    "Publish opportunity: BRHMC-CB-2026-016 (PhilGEPS reference 11902864 recorded by staff — not transmitted)",
    "off-hopss",
  ),
  audit(
    "aud-proc-008",
    ts("2026-09-08", "09:20"),
    "u-deguzman",
    "procurement.activity.suspend",
    "procurementActivities",
    "act-2026-020",
    "BRHMC-CB-2026-020",
    "Suspend activity: BRHMC-CB-2026-020",
    "off-hopss",
    JANITORIAL_SUSPENSION,
  ),
  audit(
    "aud-proc-009",
    ts("2026-09-04", "16:10"),
    "u-bautista",
    "procurement.activity.cancel",
    "procurementActivities",
    "act-2026-032",
    "BRHMC-SVP-2026-032",
    "Cancel activity: BRHMC-SVP-2026-032",
    "off-nursing",
    WRISTBAND_CANCELLATION,
  ),
  audit(
    "aud-proc-010",
    ts("2026-09-08", "10:15"),
    "u-deguzman",
    "procurementActivities.created",
    "procurementActivities",
    "act-2026-018",
    "BRHMC-CB-2026-018",
    "Opened BRHMC-CB-2026-018 and requested a mode decision",
    "off-im",
  ),
];
