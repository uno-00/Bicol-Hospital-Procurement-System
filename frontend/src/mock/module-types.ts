import type { AnyRecord, AuditEvent, MockRecord, NotificationItem } from "@/mock/types";
import type { WorkflowDef } from "@/mock/workflow";

/** Seed data a module contributes to the mock store. */
export interface ModuleSeed {
  collections?: Record<string, Array<AnyRecord | MockRecord>>;
  notifications?: NotificationItem[];
  audit?: AuditEvent[];
}

/**
 * Describes a collection of workflow records so shared features (work queue,
 * global search, admin workflow catalogue) can use it.
 */
export interface RecordSource<R extends MockRecord = MockRecord> {
  collection: string;
  entityLabel: string;
  moduleLabel: string;
  /** Permission needed to see these records in search results. */
  viewPermission?: string;
  workflow?: WorkflowDef<R>;
  title: (record: R) => string;
  reference?: (record: R) => string;
  href: (record: R) => string;
  searchText?: (record: R) => string;
}

export interface MockModule {
  id: string;
  label: string;
  seed: ModuleSeed;
  sources: RecordSource[];
}

/** Erases the record type so sources of different modules can share one list. */
export function defineSource<R extends MockRecord>(source: RecordSource<R>): RecordSource {
  return source as unknown as RecordSource;
}
