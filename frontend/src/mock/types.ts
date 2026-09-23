/**
 * Shared types for the BPMS mock-up. Module-specific record types live in
 * src/mock/modules/<module>/types.ts and extend MockRecord.
 */

export type Tone = "neutral" | "brand" | "info" | "success" | "warning" | "danger" | "violet";

export type ScopeType = "own_office" | "own_and_descendants" | "agency_wide" | "assigned";

export type OfficeType = "agency" | "office" | "service" | "department" | "section" | "unit" | "committee";

export interface Office {
  id: string;
  code: string;
  name: string;
  shortName: string;
  type: OfficeType;
  parentId: string | null;
  headName?: string;
}

export interface DemoUser {
  id: string;
  name: string;
  email: string;
  title: string;
  officeId: string;
  roleCodes: string[];
  scope: ScopeType;
  phone: string;
  employeeNo: string;
  status: "active" | "disabled";
  lastSignInAt: string;
}

/** One entry in a record's workflow history. */
export interface HistoryEntry {
  id: string;
  at: string;
  actorId: string;
  actorName: string;
  actorRole?: string;
  action: string;
  actionCode?: string;
  fromStatus?: string;
  toStatus?: string;
  reason?: string;
  note?: string;
}

export type DocumentStatus = "approved" | "pending_review" | "draft" | "superseded" | "quarantined" | "rejected";

export interface DocumentRef {
  id: string;
  name: string;
  kind: string;
  fileType: "pdf" | "docx" | "xlsx" | "jpg" | "png";
  sizeKb: number;
  version: number;
  status: DocumentStatus;
  uploadedAt: string;
  uploadedBy: string;
  expiresAt?: string;
  sha256?: string;
  /** Account type whose review the version is waiting for, e.g. "Budget Account". */
  reviewBy?: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

/** Every workflow-managed mock record. */
export interface MockRecord {
  id: string;
  status: string;
  officeId?: string | null;
  history: HistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

/** Records without a workflow still carry an id. */
export interface AnyRecord {
  id: string;
  [key: string]: unknown;
}

export interface NotificationItem {
  id: string;
  at: string;
  title: string;
  body: string;
  href?: string;
  tone: Tone;
  module: string;
  recipientRoleCodes?: string[];
  recipientUserIds?: string[];
  readBy: string[];
}

export interface AuditEvent {
  id: string;
  at: string;
  actorId: string;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string;
  entityLabel?: string;
  officeId?: string | null;
  summary: string;
  reason?: string;
  ipAddress?: string;
}

export interface SupplierBase {
  id: string;
  name: string;
  tradeName?: string;
  tin: string;
  address: string;
  city: string;
  province: string;
  category: string;
  lineOfBusiness: string;
  status: "approved" | "pending" | "returned" | "rejected" | "suspended" | "blacklisted";
  philgepsRef: string;
  contactName: string;
  contactPosition: string;
  email: string;
  phone: string;
  registeredAt: string;
}

export interface SupplierAccountDemo {
  id: string;
  supplierId: string;
  name: string;
  position: string;
  email: string;
}
