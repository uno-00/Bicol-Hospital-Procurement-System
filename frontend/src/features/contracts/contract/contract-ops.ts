import { newId, nowIso, updateRecord } from "@/mock/actions";
import type { Contract } from "@/mock/modules/contracts/types";
import { actorOf, type SessionUser } from "@/mock/session";
import type { DocumentRef, HistoryEntry } from "@/mock/types";

/** Every role that takes part in contract administration holds this permission. */
export const CONTRACT_VIEW_PERMISSIONS = ["contract.record.view"];

/** Document types held in a contract file. */
export const CONTRACT_DOCUMENT_KINDS = [
  "Contract draft",
  "Legal review",
  "Signed contract",
  "Performance security",
  "Notice to Proceed",
  "Delivery receipt",
  "Inspection and Acceptance Report",
  "Billing and payment support",
  "Variation",
  "Completion evidence",
  "Close-out report",
  "Supporting document",
];

/** Types kept once per contract: a new upload becomes the next version and the earlier one is marked superseded. */
const SINGLE_KINDS = new Set(["Contract draft", "Legal review", "Signed contract", "Completion evidence", "Close-out report"]);

export interface ContractChange {
  action: string;
  note?: string;
  reason?: string;
  auditAction?: string;
}

/**
 * Applies a change to a contract, appends one history entry (with an optional
 * note or reason) and records an audit event. Call from event handlers only.
 */
export function changeContract(
  contract: Contract,
  user: SessionUser,
  changes: (record: Contract) => Partial<Contract>,
  summary: string,
  change: ContractChange,
): void {
  const entry: HistoryEntry = {
    id: newId("his"),
    at: nowIso(),
    actorId: user.id,
    actorName: user.name,
    actorRole: user.primaryRole.name,
    action: change.action,
    note: change.note,
    reason: change.reason,
  };

  updateRecord<Contract>("contracts", contract.id, (record) => ({ ...changes(record), history: [...record.history, entry] }), actorOf(user), summary, {
    reason: change.reason,
    auditAction: change.auditAction,
  });
}

/** A new document entry, pending review unless stated otherwise. Call from event handlers only. */
export function newDocument(
  name: string,
  kind: string,
  user: SessionUser,
  options: Partial<Pick<DocumentRef, "fileType" | "sizeKb" | "status" | "expiresAt">> = {},
): DocumentRef {
  const extension = name.split(".").pop()?.toLowerCase();
  const fileType: DocumentRef["fileType"] = extension === "docx" ? "docx" : extension === "xlsx" ? "xlsx" : extension === "jpg" ? "jpg" : extension === "png" ? "png" : "pdf";

  return {
    id: newId("doc"),
    name,
    kind,
    fileType: options.fileType ?? fileType,
    sizeKb: options.sizeKb ?? 240,
    version: 1,
    status: options.status ?? "pending_review",
    uploadedAt: nowIso(),
    uploadedBy: user.name,
    expiresAt: options.expiresAt,
  };
}

/** Adds a document without overwriting anything already on file. */
export function withDocument(documents: DocumentRef[], document: DocumentRef): DocumentRef[] {
  if (!SINGLE_KINDS.has(document.kind)) {
    return [...documents, document];
  }

  const version = documents.filter((item) => item.kind === document.kind).reduce((max, item) => Math.max(max, item.version), 0) + 1;

  return [
    ...documents.map((item) => (item.kind === document.kind && item.status !== "superseded" ? { ...item, status: "superseded" as const } : item)),
    { ...document, version },
  ];
}
