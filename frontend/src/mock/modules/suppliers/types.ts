import type { HistoryEntry, Tone } from "@/mock/types";

/**
 * Record types of the Suppliers module (P2.5 registry + P4 portal).
 * Declared as type aliases so they are assignable to AnyRecord for
 * addRecord/updateRecord.
 */

/** "registering" exists only in connected mode: the account was created and the registration not yet submitted. */
export type SupplierStatus = "registering" | "pending" | "under_review" | "returned" | "rejected" | "approved" | "suspended" | "blacklisted";

export type OrganizationType = "Corporation" | "Sole proprietorship" | "Partnership" | "Cooperative";

export type DocumentValidation = "pending" | "valid" | "needs_correction";

export type SupplierFileType = "pdf" | "docx" | "xlsx" | "jpg" | "png";

/** One uploaded version of a required supplier document. The current version is the highest version per requirement. */
export type SupplierDocument = {
  id: string;
  requirement: string;
  version: number;
  fileName: string;
  fileType: SupplierFileType;
  sizeKb: number;
  referenceNo: string;
  issuedAt: string;
  expiresAt: string | null;
  uploadedAt: string;
  uploadedBy: string;
  uploadedVia: "portal" | "staff";
  sha256: string;
  validation: DocumentValidation;
  validatedAt?: string;
  validatedBy?: string;
  validationNote?: string;
};

export type OwnershipControl = "Direct shareholding" | "Indirect shareholding" | "Controlling officer" | "Proprietor" | "Partner";

/** Restricted (docs/07 §10): shown only to holders of supplier.beneficial_ownership.view and to the supplier itself. */
export type BeneficialOwner = {
  id: string;
  name: string;
  nationality: string;
  ownershipPercent: string;
  control: OwnershipControl;
  position: string;
  tinMasked: string;
  relationshipToBrhmc: string;
};

export type PerformanceRating = {
  id: string;
  contractNo: string;
  contractId?: string;
  projectTitle: string;
  period: string;
  overall: number;
  quality: number;
  timeliness: number;
  compliance: number;
  responsiveness: number;
  ratedBy: string;
  ratedAt: string;
  remarks: string;
  interim?: boolean;
  /** Connected mode: the scores by the configured criteria (policy contract.performance_rating), with its scale. */
  scores?: Record<string, number>;
  scaleMax?: number;
};

export type SupplierProfile = {
  id: string;
  status: SupplierStatus;
  officeId: null;
  history: HistoryEntry[];
  createdAt: string;
  updatedAt: string;
  /** Supplier registration reference (used as the record number in audit entries). */
  number: string;
  name: string;
  tradeName?: string;
  tin: string;
  address: string;
  city: string;
  province: string;
  category: string;
  lineOfBusiness: string;
  philgepsRef: string;
  contactName: string;
  contactPosition: string;
  email: string;
  phone: string;
  registeredAt: string;
  organizationType: OrganizationType;
  secDtiNo: string;
  yearEstablished: number;
  website?: string;
  submittedAt: string;
  reviewStartedAt?: string;
  approvedAt?: string;
  returnReason?: string;
  returnedAt?: string;
  resubmittedAt?: string;
  rejectedAt?: string;
  decisionReason?: string;
  suspendedAt?: string;
  blacklistedAt?: string;
  blacklistUntil?: string;
  profileVersion: number;
  /** True for companies in the shared directory (src/mock/directory.ts), which have demo portal logins. */
  inDirectory: boolean;
  documents: SupplierDocument[];
  beneficialOwners: BeneficialOwner[];
  beneficialOwnershipDeclaredAt?: string;
  performance: PerformanceRating[];
};

export type ParticipationStatus = "joined" | "submitted" | "opened" | "awarded" | "not_awarded" | "disqualified" | "withdrawn" | "lapsed";

export type Clarification = {
  id: string;
  section: string;
  question: string;
  askedAt: string;
  askedBy: string;
  status: "pending" | "answered";
  answer?: string;
  answeredAt?: string;
  bulletinRef?: string;
};

/** Procurement-specific participation (docs/05 supplier_participations). Registration is not automatic eligibility. */
export type SupplierParticipation = {
  id: string;
  status: ParticipationStatus;
  officeId: null;
  history: HistoryEntry[];
  createdAt: string;
  updatedAt: string;
  supplierId: string;
  activityId: string;
  activityRef: string;
  /** Connected mode: the activity title from the backend. */
  activityTitle?: string;
  projectKey: string;
  joinedAt: string;
  joinedBy: string;
  docsFeeReceiptNo?: string;
  submittedAt?: string;
  receiptNo?: string;
  receiptHash?: string;
  submissionId?: string;
  outcome?: string;
  clarifications: Clarification[];
};

export type NoticeKind =
  | "bid_bulletin"
  | "clarification"
  | "noa"
  | "award_result"
  | "registration"
  | "document"
  | "participation"
  | "post_qualification"
  | "opening"
  | "opportunity"
  | "eligibility"
  | "receipt";

/** Notices shown in the supplier portal (separate from staff notifications). */
export type SupplierNotice = {
  id: string;
  kind: NoticeKind;
  audience: "supplier" | "participants" | "all_registered";
  supplierId?: string;
  activityId?: string;
  title: string;
  body: string;
  reference?: string;
  sentAt: string;
  tone: Tone;
  readBy: string[];
};

/** Shape of the Bidding module's bidSubmissions records (the portal adds new ones). */
export type BidSubmissionRecord = {
  id: string;
  status: "submitted" | "opened" | "responsive" | "non_responsive" | "disqualified" | "withdrawn";
  officeId: null;
  history: HistoryEntry[];
  createdAt: string;
  updatedAt: string;
  activityId: string;
  activityRef?: string;
  supplierId: string;
  submittedAt: string;
  receiptNo: string;
  receiptHash: string;
  bidSecurity: { form: string; amount: string } | null;
  sealed: boolean;
  /** Present only once opened. The portal never stores a readable amount. */
  bidAmount?: string;
  documentsCount: number;
  withdrawnAt?: string;
  remarks?: string;
};
