import type { MockRecord, ScopeType } from "@/mock/types";

/**
 * Record types of the Administration module (identity, policy & reference
 * data, module switches, notification delivery log). Every record is a
 * MockRecord so changes carry history and appear in the audit trail.
 */

/* ------------------------------------------------------------------ */
/* Identity                                                            */
/* ------------------------------------------------------------------ */

export type AccountStatus = "invited" | "active" | "locked" | "disabled";

export interface RoleAssignment {
  id: string;
  roleCode: string;
  /** YYYY-MM-DD */
  effectiveFrom: string;
  /** YYYY-MM-DD, inclusive; null = open-ended. */
  effectiveTo: string | null;
  /** The appointment or designation the assignment rests on. */
  basis: string;
  assignedById: string;
  assignedByName: string;
  assignedAt: string;
  endedById?: string;
  endedByName?: string;
  endedAt?: string;
  endReason?: string;
}

export type SignInOutcome = "success" | "failed" | "locked_out" | "step_up";

export interface SignInEvent {
  id: string;
  at: string;
  outcome: SignInOutcome;
  ipAddress: string;
  device: string;
  detail?: string;
}

export interface UserAccount extends MockRecord {
  status: AccountStatus;
  officeId: string;
  /** Employee number — the account reference shown in audit entries. */
  number: string;
  name: string;
  position: string;
  email: string;
  phone: string;
  scope: ScopeType;
  roleAssignments: RoleAssignment[];
  signIns: SignInEvent[];
  lastSignInAt: string | null;
  invitedAt?: string;
  lockedAt?: string;
  lockReason?: string;
  disabledAt?: string;
  disabledReason?: string;
  /** One of the fixed demo sign-in accounts (src/mock/people.ts). */
  isDemoAccount: boolean;
}

/* ------------------------------------------------------------------ */
/* Policy & rules                                                      */
/* ------------------------------------------------------------------ */

/** Mock = placeholder legal source; Pending = source proposed, awaiting Legal; Validated = confirmed. */
export type PolicyValidation = "mock" | "pending" | "validated";

export type PolicyVersionStatus = "active" | "scheduled" | "superseded";

export type RuleUnit =
  | "peso"
  | "percent"
  | "count"
  | "calendar_days"
  | "working_days"
  | "months"
  | "minutes"
  | "hours"
  | "boolean"
  | "text";

export interface PolicyRule {
  parameter: string;
  label: string;
  value: string;
  unit: RuleUnit;
  applicability?: string;
}

export interface PolicyVersion {
  id: string;
  version: number;
  status: PolicyVersionStatus;
  legalSource: string;
  sectionReference: string | null;
  validation: PolicyValidation;
  validationEvidence?: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  activatedById: string;
  activatedByName: string;
  activatedAt: string;
  changeNote: string;
  rules: PolicyRule[];
  draftId?: string;
}

export type PolicyCategory =
  | "Procurement modes"
  | "Timelines"
  | "Bidding"
  | "Suppliers"
  | "Planning"
  | "Budget"
  | "Award & contract"
  | "Calendar"
  | "Records"
  | "Security"
  | "Platform";

export interface Policy extends MockRecord {
  status: "in_force" | "retired";
  officeId: null;
  code: string;
  title: string;
  category: PolicyCategory;
  description: string;
  /** Open item in docs/brhmc/QUESTIONS-FOR-BRHMC.md (A4…) or docs/09 Part 2 (DR-7…). */
  openDecision: string | null;
  ownerOfficeId: string;
  usedBy: string[];
  versions: PolicyVersion[];
  retiredAt?: string;
  retiredReason?: string;
}

export type PolicyDraftStatus = "draft" | "activated" | "discarded";

export interface PolicyDraft extends MockRecord {
  status: PolicyDraftStatus;
  officeId: null;
  policyId: string;
  policyCode: string;
  policyTitle: string;
  /** "<policy code> v<n>" — the reference used in audit entries. */
  number: string;
  version: number;
  basedOnVersion: number | null;
  legalSource: string;
  sectionReference: string | null;
  validation: PolicyValidation;
  validationEvidence?: string;
  effectiveFrom: string;
  changeNote: string;
  rules: PolicyRule[];
  preparedById: string;
  preparedByName: string;
  activatedAt?: string;
  discardedReason?: string;
}

/* ------------------------------------------------------------------ */
/* Reference data                                                      */
/* ------------------------------------------------------------------ */

export interface ReferenceItem {
  code: string;
  label: string;
  description?: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  meta?: Record<string, string>;
  endedAt?: string;
  endedByName?: string;
  endedReason?: string;
}

export interface ReferenceList extends MockRecord {
  status: "active";
  officeId: null;
  code: string;
  name: string;
  description: string;
  itemNoun: string;
  metaColumns: Array<{ key: string; label: string }>;
  items: ReferenceItem[];
  sourceNote: string;
  openDecision: string | null;
}

export interface SequenceCounter {
  scopeKey: string;
  currentValue: number;
  lastIssuedAt: string | null;
}

export interface NumberingScheme extends MockRecord {
  status: "active" | "suspended";
  officeId: null;
  code: string;
  name: string;
  moduleLabel: string;
  formatTemplate: string;
  prefix: string;
  resetPeriod: "fiscal_year" | "activity" | "none";
  /** Token values used for the preview (e.g. the mode code of an activity number). */
  sampleTokens: Record<string, string>;
  counters: SequenceCounter[];
  note?: string;
}

export type HolidayType = "regular" | "special_non_working" | "special_working" | "local";

export interface Holiday extends MockRecord {
  status: "active" | "withdrawn";
  officeId: null;
  date: string;
  name: string;
  type: HolidayType;
  source: string;
  note?: string;
  withdrawnReason?: string;
}

/* ------------------------------------------------------------------ */
/* Platform                                                            */
/* ------------------------------------------------------------------ */

export interface ModuleSwitch extends MockRecord {
  status: "enabled" | "disabled";
  officeId: null;
  code: string;
  name: string;
  description: string;
  group: "core" | "lifecycle" | "optional";
  phase: string;
  /** Core modules and unbuilt integrations cannot be switched. */
  locked: boolean;
  lockedReason?: string;
  dependsOn: string[];
  decisionRef?: string;
  changedAt: string;
  changedByName: string;
  changeReason?: string;
}

export type DeliveryChannel = "in_app" | "email" | "sms";

export type DeliveryStatus = "delivered" | "queued" | "retrying" | "failed" | "suppressed";

export interface DeliveryAttempt {
  at: string;
  outcome: "sent" | "delivered" | "deferred" | "failed" | "suppressed";
  detail: string;
}

export interface NotificationDelivery extends MockRecord {
  status: DeliveryStatus;
  officeId: null;
  eventType: string;
  subject: string;
  moduleLabel: string;
  recipientName: string;
  recipientUserId?: string;
  address: string;
  channel: DeliveryChannel;
  queuedAt: string;
  lastAttemptAt: string | null;
  attempts: DeliveryAttempt[];
  error?: string;
  providerReference?: string;
  /** Reference of the record the notification is about (shown as text only). */
  recordReference?: string;
}

/* ------------------------------------------------------------------ */
/* Audit detail (seeded historical events)                             */
/* ------------------------------------------------------------------ */

export interface AuditDetail {
  outcome: "success" | "denied" | "failed";
  requestId: string;
  userAgent?: string;
  before?: Record<string, string>;
  after?: Record<string, string>;
}

/* ------------------------------------------------------------------ */
/* Role edits and office head designations                             */
/* ------------------------------------------------------------------ */

/**
 * An edit applied on top of a seeded role bundle. The role code never changes,
 * so every account that already holds the role keeps it — editing a role never
 * recreates it and never touches role assignments.
 */
export interface RoleOverride extends MockRecord {
  /** Same as the role code it edits. */
  id: string;
  status: "edited";
  officeId: null;
  roleCode: string;
  name: string;
  description: string;
  scope: ScopeType;
  permissions: string[];
  reason: string;
  updatedByName: string;
}

export type HeadRole = "head_of_division" | "head_of_unit";

/**
 * A designation of a person as Head of Division or Head of Unit for one
 * office. Only one designation of each kind is active per office; an earlier
 * one is ended (never deleted) when a new one is recorded.
 */
export interface OfficeHead extends MockRecord {
  status: "active" | "ended";
  officeId: string;
  headRole: HeadRole;
  userId: string;
  userName: string;
  position: string;
  /** YYYY-MM-DD */
  effectiveFrom: string;
  effectiveTo: string | null;
  basis: string;
  assignedById: string;
  assignedByName: string;
  endedByName?: string;
  endedAt?: string;
  endReason?: string;
}
