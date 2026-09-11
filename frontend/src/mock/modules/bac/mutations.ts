import { addRecord as addAnyRecord, updateRecord as updateAnyRecord, type Actor, type UpdateOptions } from "@/mock/actions";
import type { AnyRecord, MockRecord } from "@/mock/types";

/**
 * Typed wrappers over the shared store mutations. The BAC & MYCA record
 * interfaces carry no index signature, so they are widened to AnyRecord here
 * once and call sites keep full typing of the patch.
 */

type Patch<T> = Partial<T> | ((record: T) => Partial<T>);

export function addRecord<T extends MockRecord>(collection: string, record: T, actor: Actor, summary: string): T {
  addAnyRecord(collection, record as unknown as AnyRecord, actor, summary);

  return record;
}

export function updateRecord<T extends MockRecord>(collection: string, id: string, patch: Patch<T>, actor: Actor, summary: string, options?: UpdateOptions): void {
  updateAnyRecord<AnyRecord>(collection, id, patch as unknown as Patch<AnyRecord>, actor, summary, options);
}
