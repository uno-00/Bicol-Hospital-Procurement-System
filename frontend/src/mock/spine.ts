import type { Tone } from "@/mock/types";

/**
 * The procurement traceability spine (AGENTS.md): Proposal → PPMP → APP → PR →
 * CAF → Activity → Bids → Award → Contract → NTP. These fifteen FY 2026
 * projects are the shared storyline every module's sample data follows, so a
 * record in one module links to the matching record in the next.
 */

export type ActivityStage =
  | "draft_pr"
  | "submitted"
  | "returned"
  | "caf_pending"
  | "caf_issued"
  | "method_pending"
  | "method_approved"
  | "preparation"
  | "posted"
  | "receiving"
  | "opened"
  | "evaluating"
  | "post_qualifying"
  | "recommended"
  | "hope_approved"
  | "noa_issued"
  | "contracted"
  | "ntp_issued"
  | "closed"
  | "suspended"
  | "failed"
  | "cancelled";

export interface StageMeta {
  label: string;
  tone: Tone;
  description: string;
  nextActor: string;
}

/** docs/diagrams/07-procurement-state-machine.md */
export const STAGES: Record<ActivityStage, StageMeta> = {
  draft_pr: { label: "Draft PR", tone: "neutral", description: "Purchase Request being prepared.", nextActor: "End User" },
  submitted: { label: "PR Submitted", tone: "info", description: "Purchase Request submitted for review.", nextActor: "Division Head / Procurement Unit" },
  returned: { label: "PR Returned", tone: "warning", description: "Sent back for correction with a recorded reason.", nextActor: "End User" },
  caf_pending: { label: "CAF Pending", tone: "warning", description: "PR approved; awaiting the Certificate of Availability of Funds.", nextActor: "Budget Officer" },
  caf_issued: { label: "CAF Issued", tone: "success", description: "CAF issued and amount locked.", nextActor: "BAC Secretariat" },
  method_pending: { label: "Mode Decision Pending", tone: "warning", description: "Awaiting the procurement mode decision by an authorised person.", nextActor: "BAC Chairperson" },
  method_approved: { label: "Mode Approved", tone: "success", description: "Procurement mode decided and recorded by a human.", nextActor: "BAC Secretariat" },
  preparation: { label: "Preparation", tone: "info", description: "Activity record open; Calendar of Activities being set.", nextActor: "BAC Secretariat" },
  posted: { label: "Posted", tone: "brand", description: "Opportunity published; suppliers may request bidding documents.", nextActor: "Suppliers" },
  receiving: { label: "Receiving Bids", tone: "brand", description: "Sealed bid intake is open until the deadline.", nextActor: "Suppliers" },
  opened: { label: "Bids Opened", tone: "violet", description: "Authorised opening completed; bids are now readable.", nextActor: "BAC / TWG" },
  evaluating: { label: "Evaluating", tone: "violet", description: "Completeness, technical and financial evaluation under way.", nextActor: "BAC / TWG" },
  post_qualifying: { label: "Post-Qualification", tone: "violet", description: "Verifying the lowest calculated bidder.", nextActor: "TWG / BAC Chairperson" },
  recommended: { label: "Award Recommended", tone: "warning", description: "BAC resolution recommends award; awaiting HoPE approval.", nextActor: "HoPE" },
  hope_approved: { label: "Award Approved", tone: "success", description: "HoPE approved the award.", nextActor: "BAC Secretariat" },
  noa_issued: { label: "NOA Issued", tone: "success", description: "Notice of Award issued; contract being prepared and signed.", nextActor: "Supplier / Procurement Unit" },
  contracted: { label: "Contract Signed", tone: "success", description: "Contract signed through the required sequence.", nextActor: "HoPE" },
  ntp_issued: { label: "NTP Issued", tone: "success", description: "Notice to Proceed issued; implementation under way.", nextActor: "Implementation" },
  closed: { label: "Closed", tone: "neutral", description: "Contract completed and closed out.", nextActor: "—" },
  suspended: { label: "Suspended", tone: "danger", description: "Downstream steps halted by an unresolved protest.", nextActor: "BAC Chairperson" },
  failed: { label: "Failed", tone: "danger", description: "Procurement did not produce an award; next procedure to follow.", nextActor: "BAC Secretariat" },
  cancelled: { label: "Cancelled", tone: "danger", description: "Authorised cancellation with recorded reason.", nextActor: "—" },
};

/** Lifecycle grouped into phases for steppers. */
export const LIFECYCLE_PHASES: Array<{ id: string; label: string; stages: ActivityStage[] }> = [
  { id: "request", label: "Purchase Request", stages: ["draft_pr", "submitted", "returned"] },
  { id: "funding", label: "Funding (CAF)", stages: ["caf_pending", "caf_issued"] },
  { id: "mode", label: "Mode Decision", stages: ["method_pending", "method_approved"] },
  { id: "posting", label: "Posting & Bids", stages: ["preparation", "posted", "receiving"] },
  { id: "evaluation", label: "Opening & Evaluation", stages: ["opened", "evaluating", "post_qualifying"] },
  { id: "award", label: "Award", stages: ["recommended", "hope_approved", "noa_issued"] },
  { id: "contract", label: "Contract & NTP", stages: ["contracted", "ntp_issued"] },
  { id: "closeout", label: "Close-out", stages: ["closed"] },
];

export function phaseIndexOf(stage: ActivityStage): number {
  return LIFECYCLE_PHASES.findIndex((phase) => phase.stages.includes(stage));
}

export interface SpineProject {
  key: string;
  title: string;
  officeId: string;
  fiscalYear: number;
  category: string;
  abc: string;
  modeCode?: string;
  modeLabel?: string;
  stage: ActivityStage;
  proposalId: string;
  proposalNo: string;
  ppmpItemId: string;
  appItemId: string;
  prId: string;
  prNo: string;
  cafId?: string;
  cafNo?: string;
  activityId?: string;
  activityRef?: string;
  awardId?: string;
  noaNo?: string;
  contractId?: string;
  contractNo?: string;
  contractAmount?: string;
  supplierId?: string;
  bidderIds?: string[];
  requiresMyca?: boolean;
  mycaId?: string;
  requestedById?: string;
  requestedByName: string;
  keyDates: {
    prSubmitted?: string;
    prApproved?: string;
    cafIssued?: string;
    modeApproved?: string;
    posted?: string;
    bidDeadline?: string;
    opening?: string;
    noa?: string;
    signed?: string;
    ntp?: string;
    completion?: string;
    closed?: string;
  };
  note?: string;
}

export const SPINE: SpineProject[] = [
  {
    key: "hema", title: "Automated Hematology Analyzer (5-Part Differential) with Reagent Starter Kit", officeId: "off-path", fiscalYear: 2026,
    category: "Medical Equipment", abc: "4850000.00", modeCode: "competitive_bidding", modeLabel: "Competitive Bidding", stage: "evaluating",
    proposalId: "prop-2026-0007", proposalNo: "PROP-2026-0007", ppmpItemId: "fppmp-2026-path-03", appItemId: "app-2026-item-012",
    prId: "pr-2026-0041", prNo: "PR-2026-0041", cafId: "caf-2026-0033", cafNo: "CAF-2026-0033", activityId: "act-2026-012", activityRef: "BRHMC-CB-2026-012",
    bidderIds: ["sup-mayon", "sup-bicoldx", "sup-tabaco"], requestedById: "u-villanueva", requestedByName: "Dr. Andrea Villanueva",
    keyDates: { prSubmitted: "2026-06-22", prApproved: "2026-06-30", cafIssued: "2026-07-06", modeApproved: "2026-07-15", posted: "2026-08-10", bidDeadline: "2026-09-03T10:00:00+08:00", opening: "2026-09-03T10:30:00+08:00" },
    note: "Three bids opened 3 Sep 2026; technical evaluation under way.",
  },
  {
    key: "dr", title: "Digital Radiography System Upgrade (2 Units)", officeId: "off-rad", fiscalYear: 2026,
    category: "Imaging Equipment", abc: "12400000.00", modeCode: "competitive_bidding", modeLabel: "Competitive Bidding", stage: "receiving",
    proposalId: "prop-2026-0011", proposalNo: "PROP-2026-0011", ppmpItemId: "fppmp-2026-rad-01", appItemId: "app-2026-item-004",
    prId: "pr-2026-0044", prNo: "PR-2026-0044", cafId: "caf-2026-0036", cafNo: "CAF-2026-0036", activityId: "act-2026-015", activityRef: "BRHMC-CB-2026-015",
    requiresMyca: true, mycaId: "myca-2026-002", requestedById: "u-morales", requestedByName: "Dr. Joel Morales",
    keyDates: { prSubmitted: "2026-07-14", prApproved: "2026-07-21", cafIssued: "2026-08-03", modeApproved: "2026-08-12", posted: "2026-08-28", bidDeadline: "2026-09-22T10:00:00+08:00", opening: "2026-09-22T10:30:00+08:00" },
    note: "Multi-year contract (FY 2026–2027). Bid Bulletin No. 1 moved the deadline from 18 to 22 Sep 2026.",
  },
  {
    key: "oxygen", title: "Supply and Delivery of Medical Oxygen (Liquid and Cylinders), 12 Months", officeId: "off-nursing", fiscalYear: 2026,
    category: "Medical Gases", abc: "6200000.00", modeCode: "competitive_bidding", modeLabel: "Competitive Bidding", stage: "ntp_issued",
    proposalId: "prop-2026-0002", proposalNo: "PROP-2026-0002", ppmpItemId: "fppmp-2026-nur-01", appItemId: "app-2026-item-001",
    prId: "pr-2026-0003", prNo: "PR-2026-0003", cafId: "caf-2026-0002", cafNo: "CAF-2026-0002", activityId: "act-2026-001", activityRef: "BRHMC-CB-2026-001",
    awardId: "awd-2026-001", noaNo: "NOA-2026-001", contractId: "ctr-2026-003", contractNo: "CTR-2026-003", contractAmount: "5988000.00", supplierId: "sup-albayox",
    bidderIds: ["sup-albayox", "sup-isarog"], requestedById: "u-umali", requestedByName: "Grace Umali, RN",
    keyDates: { prSubmitted: "2025-11-12", prApproved: "2025-11-17", posted: "2025-11-24", opening: "2025-12-15T10:30:00+08:00", cafIssued: "2026-01-08", noa: "2026-01-14", signed: "2026-01-26", ntp: "2026-02-02", completion: "2027-01-31" },
    note: "Monthly deliveries; seven of twelve deliveries accepted to date.",
  },
  {
    key: "surgical", title: "Replenishment of Major Surgical Instrument Sets", officeId: "off-surg", fiscalYear: 2026,
    category: "Surgical Instruments", abc: "2150000.00", modeCode: "competitive_bidding", modeLabel: "Competitive Bidding", stage: "noa_issued",
    proposalId: "prop-2026-0015", proposalNo: "PROP-2026-0015", ppmpItemId: "fppmp-2026-surg-02", appItemId: "app-2026-item-009",
    prId: "pr-2026-0038", prNo: "PR-2026-0038", cafId: "caf-2026-0029", cafNo: "CAF-2026-0029", activityId: "act-2026-009", activityRef: "BRHMC-CB-2026-009",
    awardId: "awd-2026-009", noaNo: "NOA-2026-014", contractId: "ctr-2026-021", contractNo: "CTR-2026-021", contractAmount: "2087400.00", supplierId: "sup-pacific",
    bidderIds: ["sup-pacific", "sup-isarog", "sup-mayon"], requestedByName: "Dr. Samuel Ong",
    keyDates: { prSubmitted: "2026-05-19", prApproved: "2026-05-26", cafIssued: "2026-06-01", modeApproved: "2026-06-08", posted: "2026-06-15", opening: "2026-07-07T10:30:00+08:00", noa: "2026-09-02" },
    note: "Contract under legal review; performance security received.",
  },
  {
    key: "ppe", title: "Personal Protective Equipment (Q4 Replenishment)", officeId: "off-nursing", fiscalYear: 2026,
    category: "Medical Supplies", abc: "980000.00", modeCode: "small_value", modeLabel: "Negotiated — Small Value Procurement", stage: "recommended",
    proposalId: "prop-2026-0021", proposalNo: "PROP-2026-0021", ppmpItemId: "fppmp-2026-nur-04", appItemId: "app-2026-item-017",
    prId: "pr-2026-0047", prNo: "PR-2026-0047", cafId: "caf-2026-0039", cafNo: "CAF-2026-0039", activityId: "act-2026-031", activityRef: "BRHMC-SVP-2026-031",
    awardId: "awd-2026-031", contractAmount: "912500.00", supplierId: "sup-isarog", bidderIds: ["sup-isarog", "sup-mayon", "sup-pacific"],
    requestedById: "u-umali", requestedByName: "Grace Umali, RN",
    keyDates: { prSubmitted: "2026-08-05", prApproved: "2026-08-07", cafIssued: "2026-08-12", modeApproved: "2026-08-14", posted: "2026-08-17", opening: "2026-08-27T14:00:00+08:00" },
    note: "BAC Resolution No. 2026-118 recommends award; awaiting HoPE approval.",
  },
  {
    key: "linen", title: "Hospital Linen and Patient Gowns", officeId: "off-nursing", fiscalYear: 2026,
    category: "Linen & Garments", abc: "1150000.00", modeCode: "competitive_bidding", modeLabel: "Competitive Bidding", stage: "post_qualifying",
    proposalId: "prop-2026-0019", proposalNo: "PROP-2026-0019", ppmpItemId: "fppmp-2026-nur-03", appItemId: "app-2026-item-015",
    prId: "pr-2026-0035", prNo: "PR-2026-0035", cafId: "caf-2026-0027", cafNo: "CAF-2026-0027", activityId: "act-2026-008", activityRef: "BRHMC-CB-2026-008",
    supplierId: "sup-isarog", bidderIds: ["sup-legazpilinen", "sup-isarog", "sup-mayon"], requestedById: "u-umali", requestedByName: "Grace Umali, RN",
    keyDates: { prSubmitted: "2026-05-06", prApproved: "2026-05-13", cafIssued: "2026-05-20", modeApproved: "2026-05-27", posted: "2026-06-02", opening: "2026-06-23T10:30:00+08:00" },
    note: "Lowest bidder failed post-qualification (expired business permit); second-ranked bidder under post-qualification.",
  },
  {
    key: "dialysis", title: "Hemodialysis Machines with Water Treatment System (3 Units)", officeId: "off-im", fiscalYear: 2026,
    category: "Medical Equipment", abc: "7500000.00", modeCode: "competitive_bidding", modeLabel: "Competitive Bidding (recommended)", stage: "method_pending",
    proposalId: "prop-2026-0009", proposalNo: "PROP-2026-0009", ppmpItemId: "fppmp-2026-im-01", appItemId: "app-2026-item-006",
    prId: "pr-2026-0049", prNo: "PR-2026-0049", cafId: "caf-2026-0041", cafNo: "CAF-2026-0041", activityId: "act-2026-018", activityRef: "BRHMC-CB-2026-018",
    requestedByName: "Dr. Felicidad Arce",
    keyDates: { prSubmitted: "2026-08-18", prApproved: "2026-08-26", cafIssued: "2026-09-07" },
    note: "System recommends Competitive Bidding; awaiting the BAC Chairperson's decision.",
  },
  {
    key: "aircon", title: "Air-Conditioning Units for the Outpatient Department Wing", officeId: "off-engg", fiscalYear: 2026,
    category: "Facilities Equipment", abc: "1850000.00", modeCode: "competitive_bidding", modeLabel: "Competitive Bidding", stage: "preparation",
    proposalId: "prop-2026-0024", proposalNo: "PROP-2026-0024", ppmpItemId: "fppmp-2026-engg-01", appItemId: "app-2026-item-019",
    prId: "pr-2026-0046", prNo: "PR-2026-0046", cafId: "caf-2026-0038", cafNo: "CAF-2026-0038", activityId: "act-2026-017", activityRef: "BRHMC-CB-2026-017",
    requestedByName: "Engr. Dante Robles",
    keyDates: { prSubmitted: "2026-08-03", prApproved: "2026-08-10", cafIssued: "2026-08-24", modeApproved: "2026-09-01" },
    note: "Calendar of Activities being finalised; posting targeted for 16 Sep 2026.",
  },
  {
    key: "ambulance", title: "Type II Patient Transport Ambulance (1 Unit)", officeId: "off-hopss", fiscalYear: 2026,
    category: "Transport Equipment", abc: "4200000.00", modeCode: "competitive_bidding", modeLabel: "Competitive Bidding", stage: "posted",
    proposalId: "prop-2026-0017", proposalNo: "PROP-2026-0017", ppmpItemId: "fppmp-2026-hopss-01", appItemId: "app-2026-item-013",
    prId: "pr-2026-0043", prNo: "PR-2026-0043", cafId: "caf-2026-0035", cafNo: "CAF-2026-0035", activityId: "act-2026-016", activityRef: "BRHMC-CB-2026-016",
    requestedByName: "Arnel Pascual",
    keyDates: { prSubmitted: "2026-07-20", prApproved: "2026-07-27", cafIssued: "2026-08-10", modeApproved: "2026-08-19", posted: "2026-09-09", bidDeadline: "2026-09-30T10:00:00+08:00", opening: "2026-09-30T10:30:00+08:00" },
    note: "Pre-bid conference scheduled 17 Sep 2026.",
  },
  {
    key: "icubeds", title: "ICU Beds with Pressure-Relief Mattresses (10 Units)", officeId: "off-nursing", fiscalYear: 2026,
    category: "Medical Equipment", abc: "5400000.00", modeCode: "competitive_bidding", modeLabel: "Competitive Bidding", stage: "failed",
    proposalId: "prop-2026-0005", proposalNo: "PROP-2026-0005", ppmpItemId: "fppmp-2026-nur-02", appItemId: "app-2026-item-003",
    prId: "pr-2026-0029", prNo: "PR-2026-0029", cafId: "caf-2026-0022", cafNo: "CAF-2026-0022", activityId: "act-2026-010", activityRef: "BRHMC-CB-2026-010",
    requestedById: "u-umali", requestedByName: "Grace Umali, RN",
    keyDates: { prSubmitted: "2026-04-20", prApproved: "2026-04-27", cafIssued: "2026-05-04", modeApproved: "2026-07-14", posted: "2026-07-27", bidDeadline: "2026-08-18T10:00:00+08:00" },
    note: "No bids received at the deadline. Declared failed; re-bidding being prepared.",
  },
  {
    key: "reagents", title: "Clinical Chemistry Reagents and Consumables (January–June 2026)", officeId: "off-path", fiscalYear: 2026,
    category: "Laboratory Reagents", abc: "3250000.00", modeCode: "competitive_bidding", modeLabel: "Competitive Bidding", stage: "closed",
    proposalId: "prop-2026-0001", proposalNo: "PROP-2026-0001", ppmpItemId: "fppmp-2026-path-01", appItemId: "app-2026-item-002",
    prId: "pr-2026-0001", prNo: "PR-2026-0001", cafId: "caf-2026-0001", cafNo: "CAF-2026-0001", activityId: "act-2026-002", activityRef: "BRHMC-CB-2026-002",
    awardId: "awd-2026-002", noaNo: "NOA-2026-002", contractId: "ctr-2026-002", contractNo: "CTR-2026-002", contractAmount: "3118750.00", supplierId: "sup-bicoldx",
    bidderIds: ["sup-bicoldx", "sup-mayon"], requestedById: "u-villanueva", requestedByName: "Dr. Andrea Villanueva",
    keyDates: { prSubmitted: "2025-11-05", prApproved: "2025-11-10", posted: "2025-11-17", opening: "2025-12-09T10:30:00+08:00", cafIssued: "2026-01-06", noa: "2026-01-12", signed: "2026-01-15", ntp: "2026-01-19", completion: "2026-06-30", closed: "2026-07-31" },
    note: "Contract completed and closed out. Supplier performance rated 4.6 / 5.",
  },
  {
    key: "hisserver", title: "Hospital Information System Server and Storage Upgrade", officeId: "off-it", fiscalYear: 2026,
    category: "IT Equipment", abc: "3600000.00", stage: "caf_pending",
    proposalId: "prop-2026-0013", proposalNo: "PROP-2026-0013", ppmpItemId: "fppmp-2026-it-01", appItemId: "app-2026-item-008",
    prId: "pr-2026-0050", prNo: "PR-2026-0050", requestedByName: "Paolo Lagman",
    keyDates: { prSubmitted: "2026-08-25", prApproved: "2026-09-08" },
    note: "PR approved; awaiting CAF from the Budget Section.",
  },
  {
    key: "coldchain", title: "Vaccine-Grade Pharmacy Refrigerators (4 Units)", officeId: "off-pharm", fiscalYear: 2026,
    category: "Medical Equipment", abc: "1280000.00", stage: "submitted",
    proposalId: "prop-2026-0023", proposalNo: "PROP-2026-0023", ppmpItemId: "fppmp-2026-pharm-01", appItemId: "app-2026-item-018",
    prId: "pr-2026-0052", prNo: "PR-2026-0052", requestedByName: "Rowena Tolentino, RPh",
    keyDates: { prSubmitted: "2026-09-10" },
    note: "Submitted yesterday; awaiting Medical Service review.",
  },
  {
    key: "ultrasound", title: "Portable Point-of-Care Ultrasound Machine", officeId: "off-rad", fiscalYear: 2026,
    category: "Imaging Equipment", abc: "2300000.00", stage: "draft_pr",
    proposalId: "prop-2026-0012", proposalNo: "PROP-2026-0012", ppmpItemId: "fppmp-2026-rad-02", appItemId: "app-2026-item-010",
    prId: "pr-2026-0053", prNo: "PR-2026-0053", requestedById: "u-morales", requestedByName: "Dr. Joel Morales",
    keyDates: {},
    note: "Draft — technical specifications being finalised.",
  },
  {
    key: "ctmaint", title: "CT Scanner Preventive Maintenance and Repair Services (12 Months)", officeId: "off-rad", fiscalYear: 2026,
    category: "Maintenance Services", abc: "1450000.00", modeCode: "competitive_bidding", modeLabel: "Competitive Bidding", stage: "contracted",
    proposalId: "prop-2026-0010", proposalNo: "PROP-2026-0010", ppmpItemId: "fppmp-2026-rad-03", appItemId: "app-2026-item-007",
    prId: "pr-2026-0033", prNo: "PR-2026-0033", cafId: "caf-2026-0025", cafNo: "CAF-2026-0025", activityId: "act-2026-007", activityRef: "BRHMC-CB-2026-007",
    awardId: "awd-2026-007", noaNo: "NOA-2026-011", contractId: "ctr-2026-019", contractNo: "CTR-2026-019", contractAmount: "1398000.00", supplierId: "sup-tabaco",
    bidderIds: ["sup-tabaco", "sup-mayon"], requestedById: "u-morales", requestedByName: "Dr. Joel Morales",
    keyDates: { prSubmitted: "2026-04-28", prApproved: "2026-05-05", cafIssued: "2026-05-12", modeApproved: "2026-05-19", posted: "2026-05-25", opening: "2026-06-16T10:30:00+08:00", noa: "2026-08-10", signed: "2026-09-04" },
    note: "Contract signed 4 Sep 2026; Notice to Proceed awaiting HoPE.",
  },
];

export const SPINE_BY_KEY = new Map(SPINE.map((project) => [project.key, project]));

export function spineFind(predicate: (project: SpineProject) => boolean): SpineProject | undefined {
  return SPINE.find(predicate);
}

export function spineByActivity(activityId: string): SpineProject | undefined {
  return SPINE.find((project) => project.activityId === activityId);
}

export function spineByPr(prId: string): SpineProject | undefined {
  return SPINE.find((project) => project.prId === prId);
}

export function spineByContract(contractId: string): SpineProject | undefined {
  return SPINE.find((project) => project.contractId === contractId);
}
