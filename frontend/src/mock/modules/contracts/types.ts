import type { DocumentRef, MockRecord } from "@/mock/types";

/**
 * Award & Contracts record types (docs/05 §12, docs/03 FR-BID-010..012 and
 * FR-CON-001..009). Sub-records of a contract (signatures, performance
 * security, NTP, milestones, deliveries, payments, variations, close-out,
 * rating) live inside the contract so its history stays in one place.
 */

// ---------------------------------------------------------------- Awards

export type AwardStatus = "recommended" | "approved" | "declined" | "noa_issued";

export type BidOutcome = "recommended" | "responsive" | "post_qual_failed" | "non_responsive" | "disqualified";

/** One bid as read at the authorised opening and after arithmetic correction. */
export interface BidLine {
  supplierId: string;
  bidAmount: string;
  calculatedAmount: string;
  rank: number | null;
  outcome: BidOutcome;
  note?: string;
}

export type CheckAnswer = "clear" | "flagged" | "not_applicable";

export interface ConflictCheckItem {
  code: string;
  answer: CheckAnswer;
  note?: string;
}

/** Conflict-of-interest and beneficial-ownership check. Versioned — a new check never overwrites an earlier one. */
export interface ConflictCheck {
  id: string;
  version: number;
  recordedAt: string;
  recordedById: string;
  recordedByName: string;
  items: ConflictCheckItem[];
  conclusion: "no_conflict" | "conflict_found";
  remarks: string;
}

/** A tracked-only external posting (e.g. PhilGEPS). The system never transmits it. */
export interface TrackedPosting {
  reference: string;
  recordedAt: string;
  recordedByName: string;
}

/**
 * Records are type aliases (not interfaces) so they satisfy the store's
 * `AnyRecord` index signature used by addRecord/updateRecord.
 */
type RecordBase = Omit<MockRecord, "status">;

export type Award = RecordBase & {
  status: AwardStatus;
  number: string;
  title: string;
  projectKey: string | null;
  activityId: string;
  activityRef: string;
  prNo?: string;
  officeId: string;
  category: string;
  modeLabel: string;
  fundSource: string;
  abc: string;
  amount: string;
  supplierId: string;
  openingDate: string;
  bids: BidLine[];
  postQualification: { completedAt: string; summary: string; leadName: string };
  bacResolutionNo: string;
  bacResolutionDate: string;
  recommendation: string;
  recommendedAt: string;
  recommendedByName: string;
  protest: { status: "none" | "pending" | "resolved"; summary?: string; resolvedAt?: string };
  conflictChecks: ConflictCheck[];
  approvedAt?: string;
  approvedByName?: string;
  decisionNote?: string;
  declinedAt?: string;
  declinedByName?: string;
  declineReason?: string;
  noaNo?: string;
  noaIssuedAt?: string;
  noaIssuedByName?: string;
  noaReceivedAt?: string;
  noaReceivedBy?: string;
  philgepsNotice?: TrackedPosting;
  contractId?: string;
  documents: DocumentRef[];
  /** Connected mode: the configured conflict-of-interest check items (FR-BID-011), empty until set. */
  conflictItems?: Array<{ code: string; label: string }>;
};

// ------------------------------------------------------------- Contracts

export type ContractStatus = "draft" | "legal_review" | "for_signature" | "signed" | "ntp_issued" | "implementing" | "completed" | "closed";

export type SignatoryRole = "supplier" | "end_user_head" | "hope";

/** One rung of the signature ladder. Each is a recorded approval — never a digital signature (D1). */
export interface SignatureStep {
  order: number;
  role: SignatoryRole;
  signatoryName: string;
  signatoryTitle: string;
  signedAt?: string;
  recordedAt?: string;
  recordedByName?: string;
  capture: "in_system" | "signed_copy";
  note?: string;
}

export type SecurityStatus = "received" | "validated" | "rejected" | "released";

export interface PerformanceSecurity {
  id: string;
  form: string;
  issuer: string;
  referenceNo: string;
  amount: string;
  requiredAmount: string;
  receivedAt: string;
  validUntil: string;
  status: SecurityStatus;
  recordedById: string;
  recordedByName: string;
  validatedAt?: string;
  validatedByName?: string;
  validationNote?: string;
  rejectedAt?: string;
  rejectedReason?: string;
  releasedAt?: string;
  releasedByName?: string;
}

export interface NoticeToProceed {
  number: string;
  issuedAt: string;
  issuedByName: string;
  contractDays: number;
  receivedAt?: string;
  receivedBy?: string;
  receiptRecordedByName?: string;
}

export interface Milestone {
  id: string;
  sequence: number;
  title: string;
  deliverable: string;
  dueDate: string;
  /** Shown before the NTP fixes the contract time, e.g. "Within 45 calendar days of NTP receipt". */
  dueBasis?: string;
  /** Set when an approved variation moved the due date. */
  originalDueDate?: string;
  amount: string;
  responsible: string;
}

export interface Inspection {
  iarNo: string;
  inspectedAt: string;
  inspectorName: string;
  result: "conforming" | "deficient";
  findings: string;
}

export interface Acceptance {
  decision: "accepted" | "rejected";
  decidedAt: string;
  decidedByName: string;
  reason?: string;
}

export interface Delivery {
  id: string;
  milestoneId: string;
  drNo: string;
  deliveredAt: string;
  description: string;
  quantity: string;
  receivedByName: string;
  recordedByName: string;
  replacesDeliveryId?: string;
  inspection: Inspection | null;
  acceptance: Acceptance | null;
}

export type PaymentStatus = "processing" | "voucher_prepared" | "paid_recorded";

export interface PaymentUpdate {
  status: PaymentStatus;
  at: string;
  byName: string;
  note?: string;
}

/** Payment status as recorded by Accounting — never a claim that a bank disbursed funds (B6). */
export interface PaymentEntry {
  id: string;
  deliveryId: string;
  billingRef: string;
  amount: string;
  status: PaymentStatus;
  dvNo?: string;
  paidRef?: string;
  recordedAt: string;
  recordedByName: string;
  updates: PaymentUpdate[];
}

export interface ContractVersion {
  version: number;
  basis: string;
  amount: string;
  completionDate: string;
  effectiveAt: string;
  recordedByName: string;
  current: boolean;
}

export type VariationType = "time_extension" | "variation_order" | "scope_clarification";

export interface Variation {
  id: string;
  number: string;
  version: number;
  type: VariationType;
  title: string;
  reason: string;
  costImpact: string;
  timeImpactDays: number;
  milestoneIds: string[];
  extendsCompletion: boolean;
  authorityRef: string;
  approvedAt: string;
  approvedByName: string;
  recordedAt: string;
  recordedByName: string;
}

export interface Closeout {
  confirmed: string[];
  remarks: string;
  preparedAt: string;
  preparedByName: string;
  /** Connected mode: IRR Sec. 90.1 warranty recorded at close-out. */
  warrantyKind?: string;
  warrantyUntil?: string;
  retentionPercent?: string;
}

export interface PerformanceRating {
  scores: Record<string, number>;
  overall: string;
  comments: string;
  ratedAt: string;
  ratedById: string;
  ratedByName: string;
}

export type Contract = RecordBase & {
  status: ContractStatus;
  number: string;
  title: string;
  projectKey: string | null;
  awardId: string;
  noaNo: string;
  activityId: string;
  activityRef: string;
  officeId: string;
  supplierId: string;
  category: string;
  fundSource: string;
  abc: string;
  originalAmount: string;
  amount: string;
  contractDays: number;
  startDate?: string;
  completionDate: string;
  deliveryTerms: string;
  warranty: string;
  endUserHead: { name: string; title: string };
  signatures: SignatureStep[];
  signedAt?: string;
  legalReview?: { clearedAt: string; clearedByName: string; notes: string };
  performanceSecurity: PerformanceSecurity[];
  ntp: NoticeToProceed | null;
  milestones: Milestone[];
  deliveries: Delivery[];
  payments: PaymentEntry[];
  versions: ContractVersion[];
  variations: Variation[];
  completedAt?: string;
  closeout: Closeout | null;
  closedAt?: string;
  rating: PerformanceRating | null;
  philgepsNotice?: TrackedPosting;
  /** Connected mode: the IRR Sec. 68.4 minimum per form (cash, bank, surety); null while the rule is not loaded. */
  securityMinimums?: Record<string, { rate: string; required: string }> | null;
  documents: DocumentRef[];
  /** Connected mode: the configured rating method (policy contract.performance_rating), null until set. */
  ratingMethod?: { criteria: string[]; scaleMax: number | null } | null;
};
