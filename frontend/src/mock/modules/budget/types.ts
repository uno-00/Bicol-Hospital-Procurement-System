import type { DocumentRef, HistoryEntry } from "@/mock/types";

/**
 * Budget module record types (Phase 2 + CAF). Records are written as type
 * aliases (structurally identical to MockRecord) so they can be passed to
 * addRecord/updateRecord, which accept any record with an id.
 */
export type BudgetRecordBase = {
  id: string;
  status: string;
  officeId?: string | null;
  history: HistoryEntry[];
  createdAt: string;
  updatedAt: string;
};

export type FundClassCode = "MOOE" | "CO" | "RHI";

export type Quarter = "Q1" | "Q2" | "Q3" | "Q4";

/** GAA / fund record (FR-BUD-001). */
export type Fund = BudgetRecordBase & {
  status: "draft" | "recorded" | "allocated";
  officeId: null;
  number: string;
  title: string;
  fiscalYear: number;
  source: string;
  classification: string;
  classCode: FundClassCode;
  legalBasis: string;
  allotmentRef: string;
  amount: string;
  awaitingEnactment: boolean;
  availableUntil?: string;
  description: string;
  recordedById?: string;
  recordedAt?: string;
  documents: DocumentRef[];
};

export type AllocationLine = { fundId: string; amount: string };

/** Division allocation (FR-BUD-002/003). `confirmedLines` are the amounts in force. */
export type Allocation = BudgetRecordBase & {
  status: "draft" | "for_confirmation" | "confirmed" | "revision";
  /** The division (service or the OMCC) the allocation is for. */
  officeId: string;
  number: string;
  title: string;
  fiscalYear: number;
  kind: "annual" | "augmentation";
  purpose: string;
  requestedAmount: string;
  lines: AllocationLine[];
  amount: string;
  confirmedLines: AllocationLine[] | null;
  confirmedAmount: string | null;
  preparedById: string;
  confirmedById?: string;
  confirmedAt?: string;
};

/**
 * Reservation ledger entry. Effects on the division/fund buckets:
 * reservation → reserved +; commitment → reserved −, committed +;
 * reversal → committed −, reserved + (CAF superseded); release → committed − (returned to available).
 */
export type LedgerEntryType = "reservation" | "commitment" | "reversal" | "release";

export type LedgerEntry = {
  id: string;
  entryNo: string;
  fiscalYear: number;
  postedAt: string;
  type: LedgerEntryType;
  divisionId: string;
  /** The requesting office (department, section or unit). */
  officeId: string;
  fundId: string;
  amount: string;
  prId?: string;
  prNo?: string;
  cafId?: string;
  cafNo?: string;
  projectKey?: string;
  description: string;
  postedById: string;
  postedByName: string;
};

export type PpmpItem = {
  id: string;
  officeId: string;
  description: string;
  category: string;
  unit: string;
  quantity: number;
  unitCost: string;
  amount: string;
  fundId: string;
  quarter: Quarter;
  modeLabel: string;
  projectKey?: string;
};

/** Final PPMP and WFP of one division (FR-BUD-005). */
export type FinalPpmp = BudgetRecordBase & {
  status: "draft" | "submitted" | "approved" | "returned";
  /** The division. */
  officeId: string;
  number: string;
  title: string;
  fiscalYear: number;
  version: number;
  revisionNote?: string;
  items: PpmpItem[];
  preparedById?: string;
  preparedByName: string;
  approvedById?: string;
  approvedAt?: string;
  supersedesId?: string;
  supersededById?: string;
  documents: DocumentRef[];
};

export type AppItem = {
  id: string;
  ppmpItemId: string;
  finalPpmpId: string;
  divisionId: string;
  officeId: string;
  description: string;
  category: string;
  modeLabel: string;
  abc: string;
  quarter: Quarter;
  fundId: string;
  projectKey?: string;
};

/** Final Consolidated APP, agency-wide (FR-BUD-007/008). */
export type FinalApp = BudgetRecordBase & {
  status: "draft" | "for_approval" | "approved" | "locked";
  officeId: null;
  number: string;
  title: string;
  fiscalYear: number;
  version: number;
  items: AppItem[];
  sourcePpmpIds: string[];
  revisionNote?: string;
  preparedById: string;
  approvedById?: string;
  approvedAt?: string;
  lockedById?: string;
  lockedAt?: string;
  supersedesId?: string;
  supersededById?: string;
  documents: DocumentRef[];
};

/** Certificate of Availability of Funds. The number is assigned and the amount locked on issue. */
export type Caf = BudgetRecordBase & {
  status: "prepared" | "issued" | "superseded";
  /** The requesting office. */
  officeId: string;
  number: string | null;
  title: string;
  fiscalYear: number;
  divisionId: string;
  prId: string;
  prNo: string;
  ppmpItemId?: string;
  appItemId?: string;
  projectKey?: string;
  allocationId: string;
  fundId: string;
  objectOfExpenditure: string;
  amount: string;
  amountLocked: boolean;
  purpose: string;
  requestedByName: string;
  preparedById: string;
  preparedByName: string;
  preparedAt: string;
  issuedById?: string;
  issuedAt?: string;
  supersedesId?: string;
  supersededById?: string;
  supersessionReason?: string;
  commitmentReleasedAt?: string;
  documents: DocumentRef[];
};
