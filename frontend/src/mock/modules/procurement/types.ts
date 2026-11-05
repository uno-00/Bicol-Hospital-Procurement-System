import type { ActivityStage } from "@/mock/spine";
import type { DocumentRef, HistoryEntry } from "@/mock/types";

/**
 * Record types of the Procurement Activity module (Phase 3A): purchase
 * requests and the front half of a procurement activity (mode decision →
 * calendar → posting → bid intake).
 *
 * Declared as type aliases (not interfaces) so they satisfy the store's
 * AnyRecord constraint. Other modules read and update `procurementActivities`
 * (Bidding, Award, Contracts, Supplier Portal) — keep its top-level fields stable.
 */

type RecordBase = {
  id: string;
  officeId: string;
  history: HistoryEntry[];
  createdAt: string;
  updatedAt: string;
};

// ---------------------------------------------------------------------------
// Purchase requests
// ---------------------------------------------------------------------------

export type PrStatus = "draft" | "submitted" | "endorsed" | "approved" | "returned" | "rejected";

export type PrLineItem = {
  id: string;
  description: string;
  specification: string;
  unit: string;
  quantity: number;
  /** Decimal string, e.g. "4150000.00". */
  unitCost: string;
};

export type MarketQuotation = {
  id: string;
  supplierName: string;
  supplierId?: string;
  amount: string;
  quotedOn: string;
  reference: string;
};

export type MarketStudy = {
  method: string;
  quotations: MarketQuotation[];
  conductedByName: string;
  conductedOn: string;
  notes: string;
};

export type TermsOfReference = {
  scope: string;
  specifications: string;
  deliveryPeriod: string;
  deliveryPlace: string;
  warranty: string;
  /** The end user confirms the specifications name no brand. */
  brandNeutral: boolean;
};

export type PurchaseRequest = RecordBase & {
  status: PrStatus;
  number: string;
  title: string;
  fiscalYear: number;
  category: string;
  purpose: string;
  /** Inherited from the approved Final PPMP item — never edited on the PR. */
  ppmpItemId: string;
  ppmpItemRef: string;
  appItemId: string;
  /** "FAPP-2027 v1 · line 1" from the server; the id is shown only when absent. */
  appItemRef?: string;
  proposalId?: string;
  proposalNo?: string;
  /** SPINE key when the PR belongs to one of the shared FY 2026 projects. */
  projectKey?: string;
  fundSource: string;
  requestedById?: string;
  requestedByName: string;
  lineItems: PrLineItem[];
  total: string;
  /** Remaining Final PPMP amount available to this PR when it was last saved. */
  ppmpAvailable: string;
  marketStudy: MarketStudy;
  tor: TermsOfReference;
  documents: DocumentRef[];
  mycaRequired?: boolean;
  mycaId?: string;
  submittedAt?: string;
  endorsedAt?: string;
  endorsedByName?: string;
  approvedAt?: string;
  approvedByName?: string;
  returnReason?: string;
  rejectReason?: string;
  /** CAF details as last known to this module; the Budget module's `cafs` collection is checked first. */
  cafId?: string;
  cafNo?: string;
  cafIssuedAt?: string;
  activityId?: string;
};

// ---------------------------------------------------------------------------
// Procurement activities
// ---------------------------------------------------------------------------

export type CalendarEventType =
  | "pre_procurement"
  | "posting"
  | "prebid"
  | "deadline"
  | "opening"
  | "evaluation"
  | "postqual"
  | "resolution"
  | "award"
  | "contract"
  | "ntp"
  | "other";

export type CalendarEventStatus = "scheduled" | "done" | "cancelled";

export type CalendarChange = {
  id: string;
  at: string;
  byName: string;
  from: string;
  to: string;
  reason: string;
  bulletinId?: string;
};

export type CalendarEvent = {
  id: string;
  type: CalendarEventType;
  label: string;
  /** "YYYY-MM-DD", or an ISO timestamp with +08:00 for timed events. */
  plannedAt: string;
  actualAt?: string;
  venue?: string;
  responsible: string;
  status: CalendarEventStatus;
  note?: string;
  changes: CalendarChange[];
};

export type PostingChannel = "philgeps" | "website" | "bulletin_board" | "newspaper";

/** Postings are recorded by staff; BPMS transmits nothing to PhilGEPS or any other channel. */
export type Posting = {
  id: string;
  channel: PostingChannel;
  reference?: string;
  postedOn: string;
  recordedByName: string;
  recordedAt: string;
  note?: string;
};

export type BidBulletin = {
  id: string;
  sequence: number;
  number: string;
  subject: string;
  content: string;
  /** A material amendment extends the bid deadline. */
  material: boolean;
  previousDeadline?: string;
  newDeadline?: string;
  previousOpening?: string;
  newOpening?: string;
  deadlineReason?: string;
  issuedAt: string;
  issuedByName: string;
};

export type Clarification = {
  id: string;
  question: string;
  askedByName: string;
  supplierId?: string;
  channel: string;
  askedAt: string;
  status: "pending" | "answered";
  answer?: string;
  answeredAt?: string;
  answeredByName?: string;
  bulletinNumber?: string;
  /** Set when the question was received through the supplier portal (id of the portal clarification). */
  portalClarificationId?: string;
  /** Connected mode: asked less than 10 calendar days before the bid deadline (IRR Sec. 51.5.1). */
  lateUnderIrr?: boolean;
};

export type ModeRecommendation = {
  code: string;
  label: string;
  basis: string[];
  ruleSet: string;
  generatedAt: string;
};

export type ModeDecision = {
  /** What the system suggested — advisory only. */
  recommendation: ModeRecommendation;
  requestedAt: string;
  requestedByName: string;
  /** Mode chosen by the decision maker, staged just before approval. */
  selectedCode?: string;
  decidedCode?: string;
  decidedLabel?: string;
  justification?: string;
  decidedAt?: string;
  decidedById?: string;
  decidedByName?: string;
};

export type ProcurementActivity = RecordBase & {
  /** Connected mode: the Calendar of Activities against the IRR (Sec. 50.3, 51, 54.5, 67.3). */
  irrCalendarChecks?: string[];
  /** Connected mode: whether those checks block posting (off on a local test computer). */
  irrDeadlinesEnforced?: boolean;
  /** Connected mode: the IRR Sec. 56.2 minimum bid security per form, from the ABC. */
  bidSecurityMinimums?: Record<string, { rate: string; required: string }> | null;
  /** Connected mode: the IRR periods after posting, as due dates (Sec. 57.1, 63.8, 66, 67.1). */
  irrDueDates?: Array<{ label: string; section: string; dueOn: string; doneOn: string | null }>;
  status: ActivityStage;
  referenceNo: string;
  title: string;
  prIds: string[];
  prNos: string[];
  abc: string;
  modeCode?: string;
  modeLabel?: string;
  fiscalYear: number;
  category: string;
  projectKey?: string;
  cafId?: string;
  cafNo?: string;
  mycaId?: string;
  description: string;
  deliveryPeriod: string;
  endUserName: string;
  mode: ModeDecision;
  calendar: CalendarEvent[];
  postings: Posting[];
  bulletins: BidBulletin[];
  clarifications: Clarification[];
  documents: DocumentRef[];
  /** Mirrors of the calendar for other modules (portal, bidding). */
  bidDeadline?: string;
  openingAt?: string;
  postedAt?: string;
  philgepsRef?: string;
  suspendedFrom?: ActivityStage;
  suspendReason?: string;
  suspendedAt?: string;
  cancelledFrom?: ActivityStage;
  cancelReason?: string;
  cancelledAt?: string;
  failedFrom?: ActivityStage;
};

// ---------------------------------------------------------------------------
// Reference data
// ---------------------------------------------------------------------------

/** An approved Final PPMP item a PR can be raised from. */
export type PpmpSourceItem = {
  id: string;
  reference: string;
  title: string;
  officeId: string;
  category: string;
  fundSource: string;
  amount: string;
  appItemId: string;
  proposalId: string;
  proposalNo: string;
  projectKey?: string;
  mycaRequired?: boolean;
  mycaId?: string;
  schedule: string;
};
