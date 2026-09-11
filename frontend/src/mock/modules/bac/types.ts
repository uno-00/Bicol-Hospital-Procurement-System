import type { DocumentRef, MockRecord } from "@/mock/types";

/**
 * Record types of the BAC Administration & MYCA module (docs/03 FR-BAC,
 * FR-MYCA; docs/05 bac_* and myca_* tables). Other modules may read these
 * collections: bacCommittees, twgAssignments, bacMeetings, bacResolutions,
 * mycaRequests.
 */

/* ------------------------------------------------------------------ */
/* Committees (effective-dated composition versions)                   */
/* ------------------------------------------------------------------ */

export type CommitteeKind = "bac" | "twg";

export type MemberRole =
  | "chairperson"
  | "vice_chairperson"
  | "member"
  | "provisional_member"
  | "secretariat_head"
  | "secretariat_member"
  | "twg_head"
  | "twg_member";

export interface CommitteeMember {
  /** Stable key of the person across versions. */
  key: string;
  /** Demo account, when the person has one. */
  userId?: string;
  name: string;
  position: string;
  role: MemberRole;
  voting: boolean;
  /** Date this designation took effect. */
  since: string;
}

/** One Office Order. Versions are appended, never edited. */
export interface CompositionVersion {
  version: number;
  officeOrderNo: string;
  effectiveFrom: string;
  /** Null for the version in force. */
  effectiveTo: string | null;
  members: CommitteeMember[];
  reason: string;
  recordedById: string;
  recordedByName: string;
  recordedAt: string;
}

export interface BacCommittee extends MockRecord {
  status: "active" | "dissolved";
  code: string;
  name: string;
  shortName: string;
  kind: CommitteeKind;
  mandate: string;
  parentCommitteeId?: string;
  versions: CompositionVersion[];
  documents: DocumentRef[];
}

/* ------------------------------------------------------------------ */
/* TWG assignment to a procurement activity                            */
/* ------------------------------------------------------------------ */

export type DeclarationStatus = "pending" | "no_conflict" | "conflict";

export interface CoiDeclaration {
  status: DeclarationStatus;
  at?: string;
  recordedByName?: string;
  /** True when the member signed in BPMS; false when staff recorded a signed paper form. */
  selfDeclared?: boolean;
  note?: string;
}

export interface TwgAssignmentMember {
  key: string;
  userId?: string;
  name: string;
  position: string;
  role: "twg_head" | "twg_member" | "provisional_member";
  declaration: CoiDeclaration;
  /** Kept for the record when a member is replaced — never deleted. */
  replaced?: { at: string; byName: string; reason: string; replacementKey: string };
}

export type TwgAssignmentStatus = "pending_coi" | "active" | "released";

export interface TwgAssignment extends MockRecord {
  status: TwgAssignmentStatus;
  number: string;
  activityId: string;
  activityRef: string;
  activityTitle: string;
  committeeId: string;
  scope: string[];
  members: TwgAssignmentMember[];
  assignedById: string;
  assignedByName: string;
  assignedAt: string;
  remarks?: string;
  releasedAt?: string;
}

/* ------------------------------------------------------------------ */
/* Meetings and minutes                                                */
/* ------------------------------------------------------------------ */

export type MeetingStatus = "scheduled" | "held" | "minutes_draft" | "minutes_approved" | "cancelled";

export type MeetingType =
  | "regular"
  | "special"
  | "pre_procurement"
  | "pre_bid"
  | "bid_opening"
  | "evaluation"
  | "post_qualification"
  | "mode_decision";

export type AttendeeKind = "member" | "secretariat" | "twg" | "observer" | "resource";

export interface AttendanceEntry {
  key: string;
  userId?: string;
  name: string;
  position: string;
  roleLabel: string;
  kind: AttendeeKind;
  voting: boolean;
  /** Null until attendance is recorded. */
  present: boolean | null;
}

export interface MeetingMinutes {
  text: string;
  preparedById: string;
  preparedByName: string;
  preparedAt: string;
}

export interface BacMeeting extends MockRecord {
  status: MeetingStatus;
  number: string;
  title: string;
  type: MeetingType;
  committeeId: string;
  activityIds: string[];
  scheduledAt: string;
  endsAt?: string;
  venue: string;
  agenda: string[];
  attendance: AttendanceEntry[];
  minutes?: MeetingMinutes;
  heldAt?: string;
  minutesApprovedAt?: string;
  minutesApprovedByName?: string;
  documents: DocumentRef[];
}

/* ------------------------------------------------------------------ */
/* Resolutions                                                         */
/* ------------------------------------------------------------------ */

export type ResolutionStatus = "draft" | "for_approval" | "approved" | "returned";

export type ResolutionType = "recommend_award" | "declare_failure" | "postqual_result" | "recommend_mode" | "bidding_documents" | "other";

export interface BacResolution extends MockRecord {
  status: ResolutionStatus;
  /** Audit label, e.g. "BAC Res. No. 2026-112". */
  number: string;
  /** Series number, e.g. "2026-112". */
  seq: string;
  title: string;
  type: ResolutionType;
  activityId?: string;
  meetingId?: string;
  whereas: string[];
  resolved: string[];
  supplierId?: string;
  amount?: string;
  modeLabel?: string;
  resolvedOn: string;
  draftedById: string;
  draftedByName: string;
  draftedAt: string;
  submittedAt?: string;
  approvedAt?: string;
  approvedById?: string;
  approvedByName?: string;
  documents: DocumentRef[];
}

/* ------------------------------------------------------------------ */
/* MYCA — Multi-Year Contract Authority                                */
/* ------------------------------------------------------------------ */

export type MycaStatus = "draft" | "submitted" | "returned" | "endorsed" | "rejected" | "issued_recorded";

export interface YearAmount {
  fiscalYear: number;
  amount: string;
}

/** Answers to the sample applicability rule (G4, pending BRHMC). */
export interface MycaApplicability {
  spansFiscalYears: boolean;
  chargedToMultipleYears: boolean;
  recurringAnnualService: boolean;
}

/** Authority issued by DBM outside the system and recorded by staff from the official copy. */
export interface MycaIssuance {
  reference: string;
  issuedBy: string;
  issuedOn: string;
  validFrom: string;
  validTo: string;
  yearlyAmounts: YearAmount[];
  coveredProjects: string;
  remarks?: string;
  enteredById: string;
  enteredByName: string;
  enteredAt: string;
}

export interface MycaRequest extends MockRecord {
  status: MycaStatus;
  number: string;
  title: string;
  officeId: string;
  category: string;
  requestedById?: string;
  requestedByName: string;
  projectKey?: string;
  proposalId?: string;
  proposalRef?: string;
  activityId?: string;
  fundSource: string;
  startFiscalYear: number;
  endFiscalYear: number;
  totalCost: string;
  yearlyAmounts: YearAmount[];
  justification: string;
  applicability: MycaApplicability;
  submittedAt?: string;
  endorsedAt?: string;
  endorsedByName?: string;
  issuance?: MycaIssuance;
  documents: DocumentRef[];
}
