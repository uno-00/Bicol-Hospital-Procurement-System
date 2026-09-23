import { BASE_ROLES_BY_CODE } from "@/mock/access/roles";
import { USERS_BY_ID } from "@/mock/people";
import type { DocumentRef, HistoryEntry } from "@/mock/types";

/**
 * Helpers for writing readable seed data. Actor ids are demo user ids
 * (src/mock/people.ts); for people without a demo account pass `actorName`.
 */
export function historyEntry(
  id: string,
  at: string,
  actorId: string,
  action: string,
  options: { code?: string; from?: string; to?: string; reason?: string; note?: string; actorName?: string; actorRole?: string } = {},
): HistoryEntry {
  const user = USERS_BY_ID.get(actorId);

  return {
    id,
    at,
    actorId,
    actorName: options.actorName ?? user?.name ?? actorId,
    actorRole: options.actorRole ?? (user ? BASE_ROLES_BY_CODE.get(user.roleCodes[0])?.name : undefined),
    action,
    actionCode: options.code,
    fromStatus: options.from,
    toStatus: options.to,
    reason: options.reason,
    note: options.note,
  };
}

export function documentRef(
  id: string,
  name: string,
  kind: string,
  uploadedAt: string,
  uploadedBy: string,
  options: Partial<Pick<DocumentRef, "fileType" | "sizeKb" | "version" | "status" | "expiresAt" | "sha256">> = {},
): DocumentRef {
  const extension = name.split(".").pop()?.toLowerCase();

  return {
    id,
    name,
    kind,
    uploadedAt,
    uploadedBy,
    fileType: options.fileType ?? (extension === "xlsx" ? "xlsx" : extension === "docx" ? "docx" : extension === "jpg" ? "jpg" : extension === "png" ? "png" : "pdf"),
    sizeKb: options.sizeKb ?? 420,
    version: options.version ?? 1,
    status: options.status ?? "approved",
    expiresAt: options.expiresAt,
    sha256: options.sha256,
  };
}
