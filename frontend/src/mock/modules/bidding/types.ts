import type { DocumentRef, MockRecord } from "@/mock/types";

/**
 * Bidding & Evaluation record types (docs/02 Phase 3B, docs/03 FR-BID-002…009).
 * Sealed bids carry metadata only; `bidAmount` exists on a submission only
 * after the authorised opening.
 */

export type SubmissionStatus = "submitted" | "opened" | "responsive" | "non_responsive" | "disqualified" | "withdrawn";

/** Shared with the Supplier Portal (which adds new sealed submissions). */
export interface BidSubmission extends MockRecord {
  status: SubmissionStatus;
  activityId: string;
  supplierId: string;
  submittedAt: string;
  receiptNo: string;
  /** SHA-256 of the sealed package, 64 hex characters. */
  receiptHash: string;
  bidSecurity: { form: string; amount: string } | null;
  sealed: boolean;
  /** Present ONLY once opened. */
  bidAmount?: string;
  documentsCount: number;
  officeId: null;
  withdrawnAt?: string;
  remarks?: string;
}

export type OpeningStatus = "scheduled" | "intake_closed" | "opened" | "failed";

export interface OpeningAttendance {
  memberId: string;
  present: boolean;
  note?: string;
}

export type ObserverKind = "cso" | "coa" | "private_sector" | "professional";

export interface OpeningObserver {
  id: string;
  name: string;
  organization: string;
  kind: ObserverKind;
  userId?: string;
  signedInAt: string;
  recordedBy: string;
}

export interface OpeningReading {
  submissionId: string;
  supplierId: string;
  receiptNo: string;
  submittedAt: string;
  bidSecurity: { form: string; amount: string } | null;
  amountAsRead: string;
  documentsCount: number;
  remarks?: string;
}

export interface OpeningSupersession {
  id: string;
  version: number;
  at: string;
  by: string;
  reason: string;
}

/** A written invitation to an observer (IRR Sec. 43), connected mode. */
export interface ObserverInvitation {
  id: string;
  kind: "coa" | "private_sector" | "cso";
  name: string;
  organization: string;
  invitedOn: string;
  reference: string;
  recordedBy: string;
}

export interface BidOpening extends MockRecord {
  /** Connected mode: the written invitations (IRR Sec. 43) and what is still missing. */
  invitations?: ObserverInvitation[];
  invitationProblems?: string[];
  status: OpeningStatus;
  activityId: string;
  activityRef: string;
  /** SPINE project key, for the traceability chain. */
  projectKey: string;
  title: string;
  officeId: string;
  abc: string;
  modeLabel: string;
  bidDeadline: string;
  openingAt: string;
  venue: string;
  attendance: OpeningAttendance[];
  observers: OpeningObserver[];
  /** Video evidence — blocking or recorded evidence is pending BRHMC (DR-6). */
  video: { required: boolean; reference?: string };
  /** Submissions counted when intake closed (frozen with the closing timestamp). */
  receivedCount?: number;
  intakeClosedAt?: string;
  openedAt?: string;
  openedBy?: string;
  readings?: OpeningReading[];
  recordVersion?: number;
  supersessions?: OpeningSupersession[];
  failedAt?: string;
  failureReason?: string;
  /** Prototype-only: a simulated "now" so reviewers can try intake closure before the real deadline. */
  simulatedNow?: string;
  documents: DocumentRef[];
  /** Connected mode: the BAC members seated today, the configured quorum rule (null until set, open item 7) and what still blocks the opening. */
  roster?: Array<{ memberId: string; name: string; role: string }>;
  quorum?: { members: number | null; observers: number | null } | null;
  gateProblems?: string[];
  recordHash?: string;
}

/** "opened" exists only in connected mode: bids are open and the evaluation has not been started on the activity. */
export type EvaluationStatus = "opened" | "completeness" | "technical" | "financial" | "completed" | "ranked" | "failed";

export interface Specification {
  id: string;
  label: string;
  requirement: string;
}

export interface ChecklistItemDef {
  id: string;
  label: string;
}

export type ItemResult = "pending" | "pass" | "fail";

export interface FinancialCorrection {
  id: string;
  description: string;
  /** Signed decimal string: negative deducts from the bid as read. */
  amount: string;
}

export interface EvaluationBidder {
  submissionId: string;
  supplierId: string;
  receiptNo: string;
  amountAsRead: string;
  bidSecurity: { form: string; amount: string } | null;
  completeness: {
    result: "pending" | "complete" | "incomplete";
    missing: string[];
    notes?: string;
    recordedBy?: string;
    recordedAt?: string;
  };
  technical: {
    result: ItemResult;
    items: Array<{ specId: string; result: ItemResult; note?: string }>;
    recordedBy?: string;
    recordedAt?: string;
    version: number;
  };
  financial: {
    calculatedAmount?: string;
    corrections: FinancialCorrection[];
    notes?: string;
    recordedBy?: string;
    recordedAt?: string;
    /** Connected mode: the TWG's recorded financial result. */
    result?: ItemResult;
  };
  /** Connected mode: eligibility confirmed by the BAC (a separate finding on the backend). */
  eligibility?: { result: "pending" | "eligible" | "ineligible"; notes?: string; recordedBy?: string; recordedAt?: string };
}

export type PostQualStanding = "not_started" | "in_progress" | "for_decision" | "passed" | "failed";

export interface RankingEntry {
  rank: number;
  submissionId: string;
  supplierId: string;
  calculatedAmount: string;
  postQual: PostQualStanding;
}

export interface BidEvaluation extends MockRecord {
  status: EvaluationStatus;
  activityId: string;
  activityRef: string;
  projectKey: string;
  title: string;
  officeId: string;
  abc: string;
  modeLabel: string;
  openedAt: string;
  twgMemberIds: string[];
  twgMembers: string[];
  dueAt?: string;
  specifications: Specification[];
  completenessItems: ChecklistItemDef[];
  bidders: EvaluationBidder[];
  abstractNo?: string;
  abstractGeneratedAt?: string;
  abstractGeneratedBy?: string;
  ranking?: RankingEntry[];
  rankedAt?: string;
  rankedBy?: string;
  failedAt?: string;
  failureReason?: string;
  documents: DocumentRef[];
  /** Connected mode: the activity's workflow state, and whether a later finding made the abstract out of date. */
  activityState?: string;
  abstractStale?: boolean;
  rankingVersion?: number;
}

export type PostQualStatus = "in_progress" | "for_decision" | "passed" | "failed";

export type PostQualGroup = "legal" | "technical" | "financial" | "verification";

export interface PostQualItem {
  id: string;
  group: PostQualGroup;
  label: string;
  result: ItemResult;
  note?: string;
}

export interface PostQualification extends MockRecord {
  status: PostQualStatus;
  activityId: string;
  activityRef: string;
  projectKey: string;
  title: string;
  officeId: string;
  evaluationId: string;
  submissionId: string;
  supplierId: string;
  rank: number;
  calculatedAmount: string;
  noticeSentAt: string;
  documentsDueAt: string;
  twgLeadId: string;
  checklist: PostQualItem[];
  siteVisit?: { date: string; location: string; findings: string };
  /** Connected mode: the TWG summary of findings, used when no checklist is configured. */
  summary?: string;
  decidedAt?: string;
  decidedBy?: string;
  decisionReason?: string;
  documents: DocumentRef[];
}

export type ProtestStatus = "filed" | "under_review" | "resolved";

export type ProtestKind = "motion_for_reconsideration" | "protest";

export interface BidProtest extends MockRecord {
  status: ProtestStatus;
  referenceNo: string;
  kind: ProtestKind;
  activityId: string;
  activityRef: string;
  title: string;
  officeId: string;
  supplierId: string;
  contestedDecision: string;
  grounds: string;
  filedAt: string;
  receivedBy: string;
  decision?: "granted" | "denied";
  decisionReason?: string;
  resolvedAt?: string;
  resolvedBy?: string;
  /** Connected mode: when the bidder received the contested decision (IRR Sec. 83). */
  notifiedOn?: string | null;
  /** Connected mode: when the BAC (Sec. 83.1) or the HoPE (Sec. 84.1) must decide. */
  decisionDueOn?: string | null;
  /** Connected mode: the IRR Sec. 83.2 protest fee, for a protest to the HoPE. */
  protestFee?: string | null;
  documents: DocumentRef[];
}

/** Minimal view of the Procurement module's activity record, read defensively. */
export interface ActivityLite {
  id: string;
  status: string;
  referenceNo?: string;
  title?: string;
}
