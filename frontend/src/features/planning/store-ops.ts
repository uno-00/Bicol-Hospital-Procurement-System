import { addRecord, newId, updateRecord, type Actor, type UpdateOptions } from "@/mock/actions";
import { getMockState } from "@/mock/store";
import type { AnyRecord, HistoryEntry, MockRecord } from "@/mock/types";

/**
 * Typed wrappers around the shared store mutations for planning records.
 * Call from event handlers only (they read the real clock).
 */
export function addPlanningRecord<T extends MockRecord>(collection: string, record: T, actor: Actor, summary: string): void {
  addRecord(collection, record as unknown as AnyRecord, actor, summary);
}

export function patchPlanningRecord<T extends MockRecord>(
  collection: string,
  id: string,
  patch: Partial<T> | ((record: T) => Partial<T>),
  actor: Actor,
  summary: string,
  options?: UpdateOptions,
): void {
  updateRecord<AnyRecord>(collection, id, patch as unknown as Partial<AnyRecord> | ((record: AnyRecord) => Partial<AnyRecord>), actor, summary, options);
}

/** Current records of a collection, read inside an event handler (never during render). */
export function readCollection<T>(name: string): T[] {
  return (getMockState().collections[name] ?? []) as unknown as T[];
}

/** A history entry for a record created in a handler. */
export function historyItem(actor: Actor, at: string, action: string, extra: Partial<HistoryEntry> = {}): HistoryEntry {
  return { id: newId("his"), at, actorId: actor.id, actorName: actor.name, actorRole: actor.roleName, action, ...extra };
}
