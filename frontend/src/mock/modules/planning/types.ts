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
}

export interface SectionMeta {
  complete: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

/** Harmonized Gender and Development Guidelines — design checklist (10 elements, 0–2 each). */
export interface HgdgSection extends SectionMeta {
  genderIssue: string;
  scores: Array<number | null>;
  notes: string;
}

export interface Quotation {
  id: string;
  supplierId: string;
  amount: string;
  quotedOn: string;
  reference: string;
}

export interface MarketScopingSection extends SectionMeta {
  method: string;
  quotations: Quotation[];
  notes: string;
}

export interface TorSection extends SectionMeta {
  scope: string;
  deliverables: string[];
  timeline: string;
  specifications: string;
  warranty: string;
}

export interface WfpSection extends SectionMeta {
  /** Q1–Q4 obligation schedule for the proposal's fiscal year. */
  quarters: string[];
  physicalTargets: string;
  fundSource: string;
}

export interface ProposalSections {
  hgdg: HgdgSection;
  marketScoping: MarketScopingSection;
  tor: TorSection;
  wfp: WfpSection;
}

export interface Proposal extends MockRecord {
  status: ProposalStatus;
  number: string;
  budgetCallId: string;
  fiscalYear: number;
  title: string;
  objective: string;
  justification: string;
  officeId: string;
  proponentId: string | null;
  proponentName: string;
  category: string;
  expenseClass: ExpenseClass;
  structure: "single" | "multi";
  lineItems: ProposalLineItem[];
  estimatedAmount: string;
  yearAmounts: YearAmount[];
  requiresMyca: boolean;
  targetQuarter: Quarter;
  priority: Priority;
  sections: ProposalSections;
  documents: DocumentRef[];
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
  scope: "division" | "agency";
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
