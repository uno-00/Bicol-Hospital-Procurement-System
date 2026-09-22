import { addRecord, updateRecord, type Actor, type UpdateOptions } from "@/mock/actions";
import { getMockState } from "@/mock/store";
import type { AnyRecord } from "@/mock/types";

/**
 * Typed wrappers over the shared store mutations for the Administration
 * module's record interfaces (the shared helpers are typed against AnyRecord,
 * which interfaces cannot satisfy without an index signature).
 * Call from event handlers only.
 */
export function addAdminRecord<T extends { id: string }>(collection: string, record: T, actor: Actor, summary: string): void {
  addRecord(collection, record as unknown as AnyRecord, actor, summary);
}

export function updateAdminRecord<T extends { id: string }>(
  collection: string,
  id: string,
  patch: Partial<T> | ((record: T) => Partial<T>),
  actor: Actor,
  summary: string,
  options: UpdateOptions = {},
): void {
  updateRecord<AnyRecord>(collection, id, patch as unknown as Partial<AnyRecord> | ((record: AnyRecord) => Partial<AnyRecord>), actor, summary, options);
}

/** Current records of a collection, read inside an event handler (never during render). */
export function readAdminCollection<T>(name: string): T[] {
  return (getMockState().collections[name] ?? []) as unknown as T[];
}
