import type { ChecklistItemDef, ObserverKind, PostQualGroup, PostQualItem, ProtestKind, Specification } from "./types";

/**
 * Reference values for the Bidding module. Quorum, observer rules, video
 * evidence and key custody are open BRHMC decisions (docs/09 items 3, 6, 7) —
 * the values here are labelled sample values wherever they are shown.
 */

export const SAMPLE_VALUE_NOTE = "Pending BRHMC confirmation";

/** Bid-opening quorum (docs/09 item 7 / DR-7). */
export const SAMPLE_QUORUM = { required: 3, of: 5 } as const;

export const OPENING_VENUE = "BAC Conference Room, 3F Administrative Building, BRHMC";

export interface BacMember {
  id: string;
  userId?: string;
  name: string;
  position: string;
}

/** Regular BAC composition used for opening attendance (fictional). */
export const BAC_ROSTER: BacMember[] = [
  { id: "bac-bautista", userId: "u-bautista", name: "Dr. Eduardo Bautista", position: "Chairperson" },
  { id: "bac-navarro", userId: "u-navarro", name: "Engr. Patricia Navarro", position: "Vice-Chairperson" },
  { id: "bac-fajardo", name: "Marites Fajardo, CPA", position: "Member — Finance Service" },
  { id: "bac-pascual", name: "Arnel Pascual", position: "Member — HOPSS" },
  { id: "bac-belmonte", name: "Dr. Honorio Belmonte", position: "Member — Medical Service" },
];

export const BAC_ROSTER_BY_ID = new Map(BAC_ROSTER.map((member) => [member.id, member]));

export const OBSERVER_KIND_LABELS: Record<ObserverKind, string> = {
  cso: "Civil society organization",
  coa: "Commission on Audit",
  private_sector: "Private sector / professional association",
  professional: "Professional organization",
};

/** Registered observer accounts that can be picked when recording attendance. */
export const OBSERVER_ACCOUNTS: Array<{ userId: string; name: string; organization: string; kind: ObserverKind }> = [
  { userId: "u-villareal", name: "Nestor Villareal", organization: "Bicol Citizens for Good Governance (CSO)", kind: "cso" },
  { userId: "u-tan", name: "Gloria Tan", organization: "COA Audit Team (Resident), BRHMC", kind: "coa" },
];

export const PROTEST_KIND_LABELS: Record<ProtestKind, string> = {
  motion_for_reconsideration: "Motion for reconsideration",
  protest: "Protest",
};

/** Completeness check of the opened bid envelopes (FR-BID-005). */
export const COMPLETENESS_ITEMS: ChecklistItemDef[] = [
  { id: "cmp-philgeps", label: "PhilGEPS Platinum certificate (Annex A eligibility documents)" },
  { id: "cmp-ongoing", label: "Statement of ongoing government and private contracts" },
  { id: "cmp-slcc", label: "Statement of single largest completed contract (SLCC)" },
  { id: "cmp-nfcc", label: "NFCC computation or committed line of credit" },
  { id: "cmp-security", label: "Bid security in the prescribed form and amount" },
  { id: "cmp-techspecs", label: "Technical specifications and schedule of requirements, signed" },
  { id: "cmp-omnibus", label: "Omnibus Sworn Statement, notarised" },
  { id: "cmp-financial", label: "Financial bid form and price schedule" },
];

export const POSTQUAL_GROUP_LABELS: Record<PostQualGroup, string> = {
  legal: "Legal documents",
  technical: "Technical documents",
  financial: "Financial documents",
  verification: "Site and stock verification",
};

const POSTQUAL_ITEMS: Array<Omit<PostQualItem, "result" | "note">> = [
  { id: "pq-permit", group: "legal", label: "Mayor's / business permit valid for the current year" },
  { id: "pq-registration", group: "legal", label: "SEC / DTI / CDA registration" },
  { id: "pq-taxclearance", group: "legal", label: "BIR tax clearance valid" },
  { id: "pq-philgeps", group: "legal", label: "PhilGEPS registration active" },
  { id: "pq-ongoing", group: "technical", label: "Ongoing contracts verified with the contracting entities" },
  { id: "pq-slcc", group: "technical", label: "SLCC verified against a certificate of acceptance" },
  { id: "pq-conformity", group: "technical", label: "Brochures / samples conform to the specifications" },
  { id: "pq-authority", group: "technical", label: "Manufacturer's or distributor's authorisation" },
  { id: "pq-afs", group: "financial", label: "Latest audited financial statements (BIR-received)" },
  { id: "pq-nfcc", group: "financial", label: "NFCC / committed line of credit verified with the bank" },
  { id: "pq-site", group: "verification", label: "Office and warehouse visit; stock availability confirmed" },
  { id: "pq-references", group: "verification", label: "Performance references checked with previous clients" },
];

export function postQualChecklist(results: Partial<Record<string, { result: PostQualItem["result"]; note?: string }>> = {}): PostQualItem[] {
  return POSTQUAL_ITEMS.map((item) => ({ ...item, result: results[item.id]?.result ?? "pending", note: results[item.id]?.note }));
}

/** Technical specifications checked per procurement (from the Bidding Documents, Section VII). */
export const SPEC_TEMPLATES: Record<string, Specification[]> = {
  hema: [
    { id: "hema-diff", label: "5-part differential", requirement: "5-part WBC differential with flagging of abnormal cells" },
    { id: "hema-throughput", label: "Throughput", requirement: "At least 80 samples per hour in CBC + DIFF mode" },
    { id: "hema-volume", label: "Sample volume", requirement: "30 µL or less of whole blood per test" },
    { id: "hema-lis", label: "Data and LIS interface", requirement: "Stores ≥ 10,000 results; bidirectional LIS interface (HL7 or ASTM)" },
    { id: "hema-autoloader", label: "Closed-tube sampling", requirement: "Closed-tube sampling with autoloader, at least 50 tubes" },
    { id: "hema-reagents", label: "Reagent starter kit", requirement: "Reagents for at least 4,500 tests (three months' workload)" },
    { id: "hema-service", label: "Local service", requirement: "Service engineer based in the Bicol Region; 4-hour response" },
    { id: "hema-cmdr", label: "FDA registration", requirement: "Valid FDA Certificate of Medical Device Registration" },
    { id: "hema-warranty", label: "Warranty", requirement: "At least 2 years, parts and labour, with quarterly PM" },
  ],
  dr: [
    { id: "dr-detector", label: "Flat-panel detector", requirement: "Wireless CsI flat-panel detector, at least 43 × 43 cm" },
    { id: "dr-generator", label: "High-frequency generator", requirement: "At least 50 kW, 40–150 kV" },
    { id: "dr-dicom", label: "DICOM and PACS", requirement: "DICOM 3.0; worklist and storage commit with the hospital PACS" },
    { id: "dr-tube", label: "Tube suspension", requirement: "Ceiling-suspended tube with motorised auto-positioning" },
    { id: "dr-dap", label: "Dose monitoring", requirement: "Integrated dose-area-product (DAP) meter" },
    { id: "dr-training", label: "Installation and training", requirement: "Turnkey installation; 5 days applications training" },
    { id: "dr-warranty", label: "Warranty and PM", requirement: "3 years warranty; 4 PM visits per year" },
    { id: "dr-permit", label: "Regulatory", requirement: "FDA CMDR and radiation facility licensing support" },
  ],
  linen: [
    { id: "lin-sheet", label: "Bedsheets", requirement: "100% cotton, 200 thread count, 60 × 90 in, white" },
    { id: "lin-gown", label: "Patient gowns", requirement: "65/35 cotton-polyester, snap closures, sizes M–XL" },
    { id: "lin-shrink", label: "Shrinkage", requirement: "3% or less after 5 industrial washes (test report)" },
    { id: "lin-colour", label: "Colour fastness", requirement: "Grade 4 or better (test report)" },
    { id: "lin-logo", label: "Marking", requirement: "BRHMC logo embroidery on every piece" },
    { id: "lin-delivery", label: "Delivery", requirement: "Within 30 calendar days from the Notice to Proceed" },
  ],
  surgical: [
    { id: "srg-material", label: "Material", requirement: "AISI 410/420 stainless steel with mill certificate" },
    { id: "srg-set", label: "Set composition", requirement: "Major set of 62 pieces per the standard list" },
    { id: "srg-sterile", label: "Sterilisation", requirement: "Autoclavable at 134 °C, repeated cycles" },
    { id: "srg-tray", label: "Container", requirement: "Perforated tray with filter and lid" },
    { id: "srg-warranty", label: "Warranty", requirement: "5 years against manufacturing defects" },
  ],
  ppe: [
    { id: "ppe-n95", label: "N95 respirators", requirement: "NIOSH-approved N95, fit-tested models" },
    { id: "ppe-gown", label: "Isolation gowns", requirement: "AAMI Level 2, fluid-resistant" },
    { id: "ppe-gloves", label: "Examination gloves", requirement: "Nitrile, powder-free, sizes S–L" },
    { id: "ppe-fda", label: "FDA notification", requirement: "Valid FDA notification or registration for each item" },
    { id: "ppe-delivery", label: "Delivery", requirement: "Within 7 calendar days from purchase order" },
  ],
  ctmaint: [
    { id: "ct-engineer", label: "Service engineer", requirement: "Manufacturer-trained engineer (certificate attached)" },
    { id: "ct-pm", label: "Preventive maintenance", requirement: "4 PM visits per year per the OEM schedule" },
    { id: "ct-response", label: "Response time", requirement: "On site within 24 hours of a service call" },
    { id: "ct-parts", label: "Parts", requirement: "Genuine OEM parts; tube coverage terms stated" },
    { id: "ct-uptime", label: "Uptime", requirement: "At least 95% uptime guarantee, with penalty clause" },
  ],
  oxygen: [
    { id: "oxy-purity", label: "Purity", requirement: "Medical oxygen USP, 99.5% or better; CoA per delivery" },
    { id: "oxy-lto", label: "FDA licence", requirement: "FDA License to Operate as a medical gas distributor" },
    { id: "oxy-tank", label: "Liquid oxygen tank", requirement: "At least 3,000 L liquid oxygen tank provided on loan" },
    { id: "oxy-response", label: "Cylinder call-off", requirement: "Cylinder deliveries within 4 hours of call-off" },
    { id: "oxy-emergency", label: "Emergency supply", requirement: "24/7 emergency supply arrangement" },
  ],
  reagents: [
    { id: "rea-compat", label: "Compatibility", requirement: "Compatible with the hospital's clinical chemistry analyzer" },
    { id: "rea-shelf", label: "Shelf life", requirement: "At least 12 months remaining on delivery" },
    { id: "rea-cold", label: "Cold chain", requirement: "2–8 °C delivery with temperature logger" },
    { id: "rea-schedule", label: "Delivery schedule", requirement: "Monthly scheduled deliveries, January–June 2026" },
  ],
  ambulance: [
    { id: "amb-type", label: "Vehicle type", requirement: "Type II patient transport ambulance, diesel, 4 × 2" },
    { id: "amb-equipment", label: "Medical fit-out", requirement: "Stretcher, oxygen system, suction and cabinetry" },
    { id: "amb-warning", label: "Warning devices", requirement: "LED light bar and siren with PA" },
    { id: "amb-warranty", label: "Warranty", requirement: "3 years or 100,000 km, whichever comes first" },
  ],
  icubeds: [
    { id: "icu-bed", label: "Bed frame", requirement: "Electric ICU bed, 5-function, CPR release" },
    { id: "icu-mattress", label: "Mattress", requirement: "Alternating-pressure relief mattress" },
    { id: "icu-warranty", label: "Warranty", requirement: "2 years, parts and labour" },
  ],
};

/** Standard TWG roster per procurement (only Mark Anthony Reyes has a demo account). */
export const TWG_NAMES: Record<string, string[]> = {
  hema: ["Mark Anthony Reyes (Biomedical Engineer II)", "Dr. Andrea Villanueva (Pathologist II, end-user representative)", "Ma. Theresa Lorenzo, RMT (Medical Technologist III)"],
  dr: ["Mark Anthony Reyes (Biomedical Engineer II)", "Dr. Joel Morales (Radiologist III, end-user representative)", "Ernesto Bañares, RRT (Radiologic Technologist III)"],
  linen: ["Mark Anthony Reyes (Biomedical Engineer II)", "Grace Umali, RN (Nurse Supervisor IV, end-user representative)", "Lorna Ibarrientos (Laundry Supervisor)"],
  surgical: ["Mark Anthony Reyes (Biomedical Engineer II)", "Dr. Samuel Ong (Surgeon, end-user representative)", "Josephine Aguilar, RN (OR Nurse Supervisor)"],
  ppe: ["Mark Anthony Reyes (Biomedical Engineer II)", "Grace Umali, RN (Nurse Supervisor IV, end-user representative)"],
  ctmaint: ["Mark Anthony Reyes (Biomedical Engineer II)", "Dr. Joel Morales (Radiologist III, end-user representative)"],
  oxygen: ["Mark Anthony Reyes (Biomedical Engineer II)", "Grace Umali, RN (Nurse Supervisor IV, end-user representative)", "Engr. Dante Robles (Engineering Section)"],
  reagents: ["Mark Anthony Reyes (Biomedical Engineer II)", "Dr. Andrea Villanueva (Pathologist II, end-user representative)"],
};
