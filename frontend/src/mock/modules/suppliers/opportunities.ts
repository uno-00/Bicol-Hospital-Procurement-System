/**
 * Published opportunity details the portal and public pages show, keyed by
 * SPINE project key. Key dates (posting, deadline, opening) come from SPINE;
 * this adds the published scope, pre-bid conference, bulletins and the
 * procurement-specific requirements from the bidding documents.
 */

export interface BidBulletin {
  id: string;
  /** Display name, e.g. "Bid Bulletin No. 1". */
  number: string;
  /** Reference number issued by the BAC Secretariat, e.g. "BB-2026-015-01". */
  reference?: string;
  issuedAt: string;
  title: string;
  summary: string;
  changes: string[];
  deadlineChange?: { from: string; to: string };
}

export interface BidDocumentSlot {
  code: string;
  label: string;
  required: boolean;
  hint?: string;
}

/** An answered clarification as published to every prospective bidder — never with the name of whoever asked. */
export interface PublishedClarification {
  id: string;
  question: string;
  answer: string;
  bulletinRef?: string;
  answeredAt?: string;
}

export interface OpportunityDetail {
  key: string;
  scope: string;
  preBid?: string;
  deliveryPeriod: string;
  deliveryPlace: string;
  lot: string;
  eligibility: string[];
  eligibilityDocs: BidDocumentSlot[];
  technicalDocs: BidDocumentSlot[];
  bulletins: BidBulletin[];
  publishedClarifications: PublishedClarification[];
}

export const BAC_SECRETARIAT_CONTACT = {
  name: "Carmela De Guzman",
  position: "Head, BAC Secretariat",
  email: "bacsec@brhmc.example",
  phone: "+63 52 555 0100 local 214",
  office: "BAC Secretariat, Office of the Medical Center Chief, BRHMC",
};

/** Financial proposal documents, common to every opportunity (Philippine Bidding Documents, Section VIII). */
export const FINANCIAL_PROPOSAL_DOCS: BidDocumentSlot[] = [
  { code: "bid_form", label: "Financial bid form, signed by the authorised signatory", required: true },
  { code: "price_schedule", label: "Schedule of prices", required: true },
];

const STANDARD_ELIGIBILITY_DOCS: BidDocumentSlot[] = [
  { code: "ongoing", label: "Statement of all ongoing government and private contracts", required: true },
  { code: "slcc", label: "Statement of the single largest completed contract similar to the project", required: true, hint: "Value at least 50% of the ABC (percentage pending validation)." },
  { code: "nfcc", label: "NFCC computation or committed line of credit", required: true },
  { code: "oss", label: "Omnibus sworn statement for this bid (notarised)", required: true },
  { code: "authority", label: "Authority of the signatory (Secretary's certificate or special power of attorney)", required: true },
  { code: "jva", label: "Joint venture agreement", required: false, hint: "Only if bidding as a joint venture." },
];

const STANDARD_ELIGIBILITY = [
  "Valid PhilGEPS Certificate of Registration (Platinum) — on file in your supplier registration.",
  "Mayor's permit, tax clearance and audited financial statements — current versions on file.",
  "Statement of all ongoing government and private contracts.",
  "Statement of the single largest completed contract similar to the project, worth at least 50% of the ABC (percentage pending validation).",
  "Net Financial Contracting Capacity at least equal to the ABC, or a committed line of credit.",
  "Bid security in the form and amount required, and a bid-specific omnibus sworn statement.",
];

export const OPPORTUNITY_DETAILS: Record<string, OpportunityDetail> = {
  dr: {
    key: "dr",
    scope:
      "Supply, delivery, installation, testing and commissioning of two (2) digital radiography systems with wireless flat-panel detectors, including DICOM integration with the existing PACS, operator and service training, and a three-year comprehensive warranty. Implementation spans FY 2026–2027.",
    preBid: "2026-09-04T10:00:00+08:00",
    deliveryPeriod: "90 calendar days from receipt of the Notice to Proceed",
    deliveryPlace: "Department of Radiology, BRHMC",
    lot: "Single lot",
    eligibility: [
      ...STANDARD_ELIGIBILITY,
      "FDA License to Operate as a medical device distributor, and registration or notification of the offered model.",
      "Manufacturer's authorization for the offered digital radiography system.",
      "At least two service engineers trained by the manufacturer and based in Region V.",
    ],
    eligibilityDocs: [...STANDARD_ELIGIBILITY_DOCS, { code: "maf", label: "Manufacturer's authorization", required: true }],
    technicalDocs: [
      { code: "compliance", label: "Statement of compliance with the technical specifications (Section VII)", required: true },
      { code: "brochure", label: "Product brochures and technical data sheets", required: true },
      { code: "fda_product", label: "FDA registration or notification of the offered model", required: true },
      { code: "service", label: "After-sales service plan and service engineer certificates", required: true },
      { code: "warranty", label: "Three-year comprehensive warranty certificate", required: true },
      { code: "schedule", label: "Delivery, installation and commissioning schedule", required: true },
      { code: "training", label: "Operator training plan", required: false },
    ],
    bulletins: [
      {
        id: "bb-dr-1",
        number: "Bid Bulletin No. 1",
        reference: "BB-2026-015-01",
        issuedAt: "2026-09-08T15:00:00+08:00",
        title: "Amendment to the technical specifications and extension of the bid deadline",
        summary: "Material amendment. Responds to clarification requests raised at the pre-bid conference and moves the deadline for the submission and opening of bids.",
        changes: [
          "Section VII, item 3: wireless flat-panel detectors shall be 43 × 43 cm (previously 35 × 43 cm).",
          "Bidders shall submit a DICOM 3.0 conformance statement with the technical proposal.",
          "Site preparation includes radiation shielding verification of X-ray Rooms 1 and 2 in line with DOH requirements.",
          "The deadline for submission of bids is moved to 22 September 2026, 10:00 AM. Bids will be opened at 10:30 AM on the same day.",
        ],
        deadlineChange: { from: "2026-09-18T10:00:00+08:00", to: "2026-09-22T10:00:00+08:00" },
      },
    ],
    publishedClarifications: [
      {
        id: "pc-dr-1",
        question: "Section VII specifies 35 × 43 cm detectors, but chest imaging needs 43 × 43 cm. Which size will be evaluated?",
        answer: "43 × 43 cm. The specification is amended by Bid Bulletin No. 1, and the deadline is extended to 22 September 2026.",
        bulletinRef: "BB-2026-015-01",
        answeredAt: "2026-09-08T15:00:00+08:00",
      },
      {
        id: "pc-dr-2",
        question: "Is de-installation and disposal of the two existing CR units included in the scope?",
        answer: "De-installation and hauling of the existing CR units to the hospital's property storage are included. Disposal follows government property rules and is not part of this contract.",
        answeredAt: "2026-09-08T15:05:00+08:00",
      },
      {
        id: "pc-dr-3",
        question: "With the new deadline, must the bid security be valid from the new date?",
        answer: "Yes. Bid securities must remain valid for 120 calendar days from the new deadline of 22 September 2026.",
        answeredAt: "2026-09-10T10:20:00+08:00",
      },
    ],
  },
  ambulance: {
    key: "ambulance",
    scope:
      "One (1) brand-new Type II patient transport ambulance, diesel, with main stretcher, oxygen system, suction unit, LED emergency lights and siren, compliant with DOH land ambulance standards. Includes first LTO registration, three-year or 100,000 km warranty and driver orientation.",
    preBid: "2026-09-17T09:00:00+08:00",
    deliveryPeriod: "60 calendar days from receipt of the Notice to Proceed",
    deliveryPlace: "Hospital Operations and Patient Support Service, BRHMC",
    lot: "Single lot",
    eligibility: [
      ...STANDARD_ELIGIBILITY,
      "Authorized dealer certificate from the vehicle manufacturer.",
      "Certificate of compliance of the ambulance conversion with DOH land ambulance standards.",
    ],
    eligibilityDocs: [...STANDARD_ELIGIBILITY_DOCS, { code: "dealer", label: "Authorized dealer certificate", required: true }],
    technicalDocs: [
      { code: "compliance", label: "Statement of compliance with the technical specifications (Section VII)", required: true },
      { code: "brochure", label: "Vehicle and conversion brochures, with layout drawings", required: true },
      { code: "doh", label: "DOH land ambulance standards compliance certificate", required: true },
      { code: "warranty", label: "Warranty and after-sales service commitment", required: true },
      { code: "schedule", label: "Delivery schedule", required: true },
    ],
    bulletins: [],
    publishedClarifications: [],
  },
  hema: {
    key: "hema",
    scope:
      "One (1) automated hematology analyzer with 5-part differential, reagent starter kit for three months, interfacing with the laboratory information system, installation and training.",
    preBid: "2026-08-20T10:00:00+08:00",
    deliveryPeriod: "45 calendar days from receipt of the Notice to Proceed",
    deliveryPlace: "Department of Pathology and Laboratory Medicine, BRHMC",
    lot: "Single lot",
    eligibility: [...STANDARD_ELIGIBILITY, "FDA License to Operate and product registration of the analyzer and reagents.", "Manufacturer's authorization."],
    eligibilityDocs: [...STANDARD_ELIGIBILITY_DOCS, { code: "maf", label: "Manufacturer's authorization", required: true }],
    technicalDocs: [
      { code: "compliance", label: "Statement of compliance with the technical specifications", required: true },
      { code: "brochure", label: "Product brochures and technical data sheets", required: true },
      { code: "schedule", label: "Delivery and installation schedule", required: true },
    ],
    bulletins: [
      {
        id: "bb-hema-1",
        number: "Bid Bulletin No. 1",
        issuedAt: "2026-08-26T14:00:00+08:00",
        title: "Clarification on the reagent starter kit",
        summary: "Clarifies the quantity of the reagent starter kit. The deadline is unchanged.",
        changes: ["The reagent starter kit covers three months of operation based on 1,800 tests per month, including controls and calibrators."],
      },
    ],
    publishedClarifications: [
      {
        id: "pc-hema-1",
        question: "What test volume should the three-month reagent starter kit be based on?",
        answer: "1,800 tests per month, including controls and calibrators.",
        bulletinRef: "Bid Bulletin No. 1",
      },
    ],
  },
  ppe: {
    key: "ppe",
    scope: "Request for Quotation: surgical masks, fit-tested N95 respirators, isolation gowns and examination gloves for the fourth-quarter replenishment of the Nursing Service.",
    deliveryPeriod: "15 calendar days from receipt of the Purchase Order",
    deliveryPlace: "Supply and Property Management Unit, BRHMC",
    lot: "Single lot",
    eligibility: [
      "Valid PhilGEPS registration and Mayor's permit — on file in your supplier registration.",
      "Latest income or business tax return.",
      "Omnibus sworn statement.",
      "FDA License to Operate as a medical device distributor.",
    ],
    eligibilityDocs: [
      { code: "oss", label: "Omnibus sworn statement (notarised)", required: true },
      { code: "itr", label: "Latest income or business tax return", required: true },
    ],
    technicalDocs: [{ code: "compliance", label: "Signed quotation form with compliance to specifications", required: true }],
    bulletins: [],
    publishedClarifications: [],
  },
  icubeds: {
    key: "icubeds",
    scope: "Ten (10) electrically operated ICU beds with pressure-relief mattresses, side rails, CPR release and integrated weighing scale.",
    preBid: "2026-08-05T10:00:00+08:00",
    deliveryPeriod: "60 calendar days from receipt of the Notice to Proceed",
    deliveryPlace: "Nursing Service — Intensive Care Unit, BRHMC",
    lot: "Single lot",
    eligibility: [...STANDARD_ELIGIBILITY, "FDA License to Operate as a medical device distributor."],
    eligibilityDocs: STANDARD_ELIGIBILITY_DOCS,
    technicalDocs: [
      { code: "compliance", label: "Statement of compliance with the technical specifications", required: true },
      { code: "brochure", label: "Product brochures", required: true },
    ],
    bulletins: [],
    publishedClarifications: [],
  },
  surgical: {
    key: "surgical",
    scope: "Replenishment of major surgical instrument sets (laparotomy, thoracotomy, cesarean section and orthopedic basic sets), stainless steel, with instrument containers.",
    preBid: "2026-06-23T10:00:00+08:00",
    deliveryPeriod: "45 calendar days from receipt of the Notice to Proceed",
    deliveryPlace: "Department of Surgery — Central Sterile Supply, BRHMC",
    lot: "Single lot",
    eligibility: [...STANDARD_ELIGIBILITY, "FDA License to Operate as a medical device distributor."],
    eligibilityDocs: STANDARD_ELIGIBILITY_DOCS,
    technicalDocs: [{ code: "compliance", label: "Statement of compliance with the technical specifications", required: true }],
    bulletins: [],
    publishedClarifications: [],
  },
  linen: {
    key: "linen",
    scope: "Hospital linen (bed sheets, pillow cases, draw sheets, blankets) and patient gowns in BRHMC colours, 100% cotton or approved blend.",
    preBid: "2026-06-09T10:00:00+08:00",
    deliveryPeriod: "30 calendar days from receipt of the Notice to Proceed",
    deliveryPlace: "Supply and Property Management Unit, BRHMC",
    lot: "Single lot",
    eligibility: STANDARD_ELIGIBILITY,
    eligibilityDocs: STANDARD_ELIGIBILITY_DOCS,
    technicalDocs: [
      { code: "compliance", label: "Statement of compliance with the technical specifications", required: true },
      { code: "samples", label: "Acknowledgement receipt of submitted fabric samples", required: true },
    ],
    bulletins: [],
    publishedClarifications: [],
  },
};

/** Opportunities visible in the portal and on the public page, newest posting first. */
export const PUBLISHED_OPPORTUNITY_KEYS = ["ambulance", "dr", "hema", "ppe", "icubeds", "surgical", "linen"];

/**
 * Published details for a project, or a standard set taken from the
 * Philippine Bidding Documents for activities posted later (for example, once
 * the Procurement module publishes the air-conditioning units).
 */
export function opportunityDetailFor(key: string, title: string, live?: { description?: string; deliveryPeriod?: string }): OpportunityDetail {
  return (
    OPPORTUNITY_DETAILS[key] ?? {
      key,
      scope: `${live?.description ? live.description.replace(/\.?$/, ".") : `${title}.`} See Section VII (Technical Specifications) of the bidding documents for the complete requirements.`,
      deliveryPeriod: live?.deliveryPeriod ?? "As stated in the bidding documents",
      deliveryPlace: "Supply and Property Management Unit, BRHMC",
      lot: "Single lot",
      eligibility: STANDARD_ELIGIBILITY,
      eligibilityDocs: STANDARD_ELIGIBILITY_DOCS,
      technicalDocs: [
        { code: "compliance", label: "Statement of compliance with the technical specifications", required: true },
        { code: "brochure", label: "Product brochures and technical data sheets", required: true },
        { code: "schedule", label: "Delivery schedule", required: true },
      ],
      bulletins: [],
      publishedClarifications: [],
    }
  );
}
