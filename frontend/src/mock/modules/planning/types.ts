import type { DocumentRef, MockRecord } from "@/mock/types";

/**
 * Record types of the Planning & Indicative APP module (Phase 1):
 * Budget Call → Project Proposal → Indicative PPMP → BP202/WFP → Ranking →
 * HoPE selection → Indicative APP → DBM submission package.
 */

export type ExpenseClass = "MOOE" | "CO";
export type Quarter = "Q1" | "Q2" | "Q3" | "Q4";
export type Priority = "high" | "medium" | "low";

export interface YearAmount {
  fiscalYear: number;
  amount: string;
}

/* ------------------------------------------------------------------ */
/* Budget Call                                                         */
/* ------------------------------------------------------------------ */

export type BudgetCallStatus = "draft" | "open" | "closed";

export interface BudgetCall extends MockRecord {
  status: BudgetCallStatus;
  number: string;
  title: string;
  fiscalYear: number;
  opensOn: string;
  closesOn: string;
  openedAt?: string;
  closedAt?: string;
  instructions: string[];
  eligibility: string[];
  /** Formatted versions of the lists above, as written in the editor. */
  instructionsHtml?: string;
  eligibilityHtml?: string;
  createdByName: string;
  documents: DocumentRef[];
  officeId: null;
}

/* ------------------------------------------------------------------ */
/* Project proposal                                                    */
/* ------------------------------------------------------------------ */

export type ProposalStatus = "draft" | "submitted" | "endorsed" | "approved" | "returned" | "rejected";

export interface ProposalLineItem {
  id: string;
  description: string;
  unit: string;
  quantity: number;
  unitCost: string;
  amount: string;
  /** Capital Outlay and MOOE items are listed in separate sections of the proposal. */
  expenseClass: ExpenseClass;
}

export interface SectionMeta {
  complete: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export type HgdgResponse = "no" | "partly" | "yes";

/** Harmonized Gender and Development Guidelines — Box 5 and Box 6 checklist (10 elements, 0–2 each). */
export interface HgdgSection extends SectionMeta {
  /** Whether the project is eligible for HGDG. The checklist is only asked for when it is; null = not yet answered. */
  eligible: boolean | null;
  genderIssue: string;
  /** One score per element, worked out from the answers; null until every item of the element is answered. */
  scores: Array<number | null>;
  /** Answer per checklist item, keyed by item code. Optional so earlier records still open. */
  responses?: Record<string, HgdgResponse>;
  /** Column 4 of the checklist — gender issues identified or remarks, keyed by item code. */
  remarks?: Record<string, string>;
  notes: string;
}

/** The supplier id used when the quotation comes from a supplier not in the registry. */
export const OTHER_SUPPLIER = "other";

export interface QuotationAttachment {
  name: string;
  fileType: DocumentRef["fileType"];
  sizeKb: number;
  uploadedAt: string;
  uploadedBy: string;
}

export interface Quotation {
  id: string;
  /** A registered supplier, or OTHER_SUPPLIER with the name typed in supplierName. */
  supplierId: string;
  supplierName?: string;
  amount: string;
  quotedOn: string;
  reference: string;
  /** The quotation as received (PDF or image). */
  attachment?: QuotationAttachment;
}

/** One row of section 4 of the Market Scoping Checklist. */
export interface MarketScopingResult {
  considered: "yes" | "no" | "na" | "";
  recommendation: string;
}

export interface MarketScopingSection extends SectionMeta {
  /** Summary of the activities conducted (kept for the submission rules). */
  method: string;
  quotations: Quotation[];
  notes: string;
  /* Market Scoping Checklist — fields of the official form. Optional so earlier records still open. */
  /** YYYY-MM */
  scopingFrom?: string;
  /** YYYY-MM */
  scopingTo?: string;
  /** YYYY-MM */
  expectedDelivery?: string;
  /** Codes of MARKET_ACTIVITIES ticked in section 3. */
  activities?: string[];
  otherActivity?: string;
  /** Section 4, keyed by MARKET_PARAMETERS code. */
  results?: Record<string, MarketScopingResult>;
}

/** One part of a Terms of Reference: a heading the proponent chooses and its formatted content. */
export interface TorPart {
  id: string;
  heading: string;
  /** Formatted text. */
  content: string;
}

export interface TorSection extends SectionMeta {
  /** The TOR's own title, usually the project title. */
  title?: string;
  /** The parts in order. Older TORs have none and use the five fixed fields below. */
  parts?: TorPart[];
  /** Kept in step with the parts whose headings match, for the plans and forms that read them. */
  scope: string;
  deliverables: string[];
  timeline: string;
  specifications: string;
  warranty: string;
}

/** One Activity/Process row of the Work and Financial Plan form (columns [3] to [8]). */
export interface WfpRow {
  id: string;
  activity: string;
  /** Physical Target Q1–Q4 (column [4]); whole numbers as text. */
  physicalTargets: string[];
  objectOfExpenditure: string;
  /** Amount (in Php) Q1–Q4 (column [6]). */
  amounts: string[];
  fundSource: string;
  remarks: string;
}

export interface WfpSection extends SectionMeta {
  /** Q1–Q4 obligation schedule for the proposal's fiscal year — the TOTAL row of the form. */
  quarters: string[];
  physicalTargets: string;
  fundSource: string;
  /* Work and Financial Plan form header and rows. Optional so earlier records still open. */
  cluster?: string;
  costStructure?: string;
  planLevel?: string;
  revisionNo?: string;
  rows?: WfpRow[];
}

export interface ProposalSections {
  hgdg: HgdgSection;
  marketScoping: MarketScopingSection;
  tor: TorSection;
  wfp: WfpSection;
}

/** One row of section 5 (Work Plan and Timetable) of the Project Proposal form. */
export interface ProposalWorkPlanRow {
  id: string;
  activity: string;
  targetOutput: string;
  responsible: string;
  date: string;
}

/** One row of section 6 (Program of Activities) of the Project Proposal form. */
export interface ProposalProgramRow {
  id: string;
  time: string;
  topic: string;
  responsible: string;
}

/** Fields of the official Project Proposal form that the record does not otherwise hold. */
export interface ProposalFormDetails {
  purpose: "budget_proposal" | "project_implementation" | "";
  /** Asked only when the purpose is a budget proposal. */
  fundManagement: "centrally_managed" | "decentralized" | "";
  projectType: string;
  schedule: string;
  venueMode: "online" | "onsite" | "hybrid" | "";
  venue: string;
  participantsInternal: string;
  participantsExternal: string;
  gadResultStatement: string;
  workPlan: ProposalWorkPlanRow[];
  program: ProposalProgramRow[];
  fundSource: string;
}

/** One post on a proposal's discussion board; replies point at the post they answer. */
export interface DiscussionPost {
  id: string;
  parentId: string | null;
  authorId: string;
  authorName: string;
  authorRole: string;
  body: string;
  at: string;
}

export interface Proposal extends MockRecord {
  status: ProposalStatus;
  number: string;
  budgetCallId: string;
  fiscalYear: number;
  title: string;
  objective: string;
  justification: string;
  /** BP Form 202 item 9. */
  beneficiaries?: string;
  officeId: string;
  proponentId: string | null;
  proponentName: string;
  category: string;
  /** Every expense class the proposal charges to. */
  expenseClasses: ExpenseClass[];
  /** The class carrying the larger share — what downstream plans list the project under. */
  expenseClass: ExpenseClass;
  structure: "single" | "multi";
  lineItems: ProposalLineItem[];
  estimatedAmount: string;
  yearAmounts: YearAmount[];
  requiresMyca: boolean;
  targetQuarter: Quarter;
  priority: Priority;
  sections: ProposalSections;
  /** Project Proposal form fields. Optional so earlier records still open. */
  formDetails?: ProposalFormDetails;
  documents: DocumentRef[];
  /** Threaded comments between reviewers and the proponent. */
  discussion?: DiscussionPost[];
  submittedAt?: string;
  endorsedAt?: string;
  approvedAt?: string;
  /** Set when a HoPE reprioritisation moves an approved project to a later fiscal year. */
  deferredTo?: number;
  deferralNote?: string;
  /** FY 2026 projects on the traceability spine (src/mock/spine.ts). */
  spineKey?: string;
}

/* ------------------------------------------------------------------ */
/* Indicative PPMP                                                     */
/* ------------------------------------------------------------------ */

export type PpmpStatus = "draft" | "consolidated" | "superseded";

export interface PpmpLine {
  id: string;
  lineNo: number;
  proposalId: string;
  proposalNo: string;
  description: string;
  officeId: string;
  category: string;
  expenseClass: ExpenseClass;
  quantity: number;
  unit: string;
  amount: string;
  schedule: Quarter;
  requiresMyca: boolean;
  fundSource: string;
}

export interface IndicativePpmp extends MockRecord {
  status: PpmpStatus;
  number: string;
  fiscalYear: number;
  budgetCallId: string;
  /** An office plan is generated by the proponent; division and agency plans by the Planning Unit. */
  scope: "office" | "division" | "agency";
  divisionId: string | null;
  officeId: string | null;
  version: number;
  previousVersionId?: string;
  revisionReason?: string;
  lines: PpmpLine[];
  totalAmount: string;
  sourcePpmpIds?: string[];
  consolidatedAt?: string;
  consolidatedByName?: string;
  supersededAt?: string;
  createdByName: string;
}

/* ------------------------------------------------------------------ */
/* BP202 / WFP                                                         */
/* ------------------------------------------------------------------ */

export interface Bp202Line {
  id: string;
  lineNo: number;
  proposalId: string;
  proposalNo: string;
  description: string;
  officeId: string;
  expenseClass: ExpenseClass;
  category: string;
  amounts: YearAmount[];
  currentYearAmount: string;
  requiresMyca: boolean;
}

export interface WfpLine {
  id: string;
  lineNo: number;
  proposalId: string;
  proposalNo: string;
  description: string;
  officeId: string;
  expenseClass: ExpenseClass;
  quarters: string[];
  total: string;
  physicalTargets: string;
}

export interface Bp202Package extends MockRecord {
  status: "generated" | "superseded";
  number: string;
  fiscalYear: number;
  version: number;
  sourcePpmpId: string;
  sourcePpmpNumber: string;
  sourcePpmpVersion: number;
  bp202Lines: Bp202Line[];
  wfpLines: WfpLine[];
  totals: { mooe: string; co: string; total: string };
  generatedAt: string;
  generatedByName: string;
  officeId: null;
}

/* ------------------------------------------------------------------ */
/* Ranking round and HoPE selection                                    */
/* ------------------------------------------------------------------ */

export type RankingStatus = "draft" | "scoring" | "completed" | "selection_recorded";

export interface RankingCriterion {
  code: string;
  label: string;
  description: string;
  weight: number;
}

export interface RankingEntry {
  proposalId: string;
  proposalNo: string;
  title: string;
  officeId: string;
  /** Amount for the round's fiscal year. */
  amount: string;
  scores: Record<string, number | null>;
  scoredByName?: string;
  scoredAt?: string;
  weightedScore?: number;
  rank?: number;
  recommended?: boolean;
  decision?: "selected" | "not_selected";
}

export interface SelectionRecord {
  decidedAt: string;
  decidedById: string;
  decidedByName: string;
  deviates: boolean;
  reason?: string;
  selectedCount: number;
  selectedAmount: string;
}

export interface RankingRound extends MockRecord {
  status: RankingStatus;
  number: string;
  title: string;
  purpose: string;
  fiscalYear: number;
  budgetCallId: string | null;
  criteria: RankingCriterion[];
  tieBreak: string;
  /** Funding envelope used for the recommendation (sample value). */
  ceiling: string;
  entries: RankingEntry[];
  createdByName: string;
  scoringStartedAt?: string;
  completedAt?: string;
  completedByName?: string;
  selection?: SelectionRecord;
  officeId: null;
}

/* ------------------------------------------------------------------ */
/* Indicative APP                                                      */
/* ------------------------------------------------------------------ */

export type AppStatus = "draft" | "generated" | "approved" | "locked";

export interface AppSchedule {
  posting: string;
  opening: string;
  award: string;
  signing: string;
}

export interface AppItem {
  id: string;
  itemNo: number;
  proposalId: string;
  proposalNo: string;
  title: string;
  officeId: string;
  category: string;
  expenseClass: ExpenseClass;
  abc: string;
  fyAmount: string;
  modeCode: string;
  modeLabel: string;
  fundSource: string;
  schedule: AppSchedule;
  requiresMyca: boolean;
  rank?: number;
  finalAppItemId?: string;
}

export interface IndicativeApp extends MockRecord {
  status: AppStatus;
  number: string;
  title: string;
  fiscalYear: number;
  version: number;
  previousVersionId?: string;
  revisionReason?: string;
  sourceRoundIds: string[];
  items: AppItem[];
  totalAbc: string;
  createdByName: string;
  generatedAt?: string;
  generatedByName?: string;
  approvedAt?: string;
  approvedByName?: string;
  lockedAt?: string;
  lockedByName?: string;
  officeId: null;
}

/* ------------------------------------------------------------------ */
/* DBM submission package (tracked only)                               */
/* ------------------------------------------------------------------ */

export type DbmStatus = "preparing" | "ready" | "submission_recorded";

export interface DbmComponents {
  ppmpId: string;
  ppmpLabel: string;
  bp202Id: string;
  bp202Label: string;
  appId: string;
  appLabel: string;
}

export interface DbmSubmission {
  externalRef: string;
  submittedOn: string;
  channel: string;
  receivedBy: string;
  remarks: string;
  recordedAt: string;
  recordedByName: string;
}

export interface DbmPackage extends MockRecord {
  status: DbmStatus;
  number: string;
  title: string;
  fiscalYear: number;
  purpose: string;
  components?: DbmComponents;
  readyAt?: string;
  readyByName?: string;
  submission?: DbmSubmission;
  createdByName: string;
  documents: DocumentRef[];
  officeId: null;
}
