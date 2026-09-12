import { RECORD_SOURCES } from "@/mock/modules";
import { canSeeOffice } from "@/mock/people";
import type { MockState } from "@/mock/store";
import type { MockRecord, Tone } from "@/mock/types";
import { evaluateActions, isOutOfReach, stateMeta, type ActorContext, type BlockReason } from "@/mock/workflow";

export interface WorkItemAction {
  code: string;
  label: string;
  permitted: boolean;
  reasons: string[];
  /** What a listed action is waiting on (a business gate or segregation of duties). Empty when permitted. */
  blockedBy: BlockReason[];
}

export interface WorkItem {
  key: string;
  id: string;
  collection: string;
  entityLabel: string;
  moduleLabel: string;
  title: string;
  reference?: string;
  href: string;
  status: string;
  statusLabel: string;
  statusTone: Tone;
  officeId?: string | null;
  updatedAt: string;
  actions: WorkItemAction[];
}

/**
 * "What can I act on now?" — records within the user's office scope with at
 * least one action from their status that the user may take now, or that is
 * waiting only on a business gate or segregation of duties. Actions blocked by
 * who the user is (missing permission, platform-admin rule, office scope) are
 * never listed, and a record with only such actions is left out.
 */
export function workQueueFor(state: MockState, actor: ActorContext): WorkItem[] {
  const items: WorkItem[] = [];

  for (const source of RECORD_SOURCES) {
    const workflow = source.workflow;

    if (!workflow) {
      continue;
    }

    const records = (state.collections[source.collection] ?? []) as unknown as MockRecord[];

    for (const record of records) {
      if (!canSeeOffice(actor, record.officeId)) {
        continue;
      }

      const relevant = evaluateActions(workflow, record, actor).filter((availability) => !isOutOfReach(availability));

      if (relevant.length === 0) {
        continue;
      }

      const meta = stateMeta(workflow, record.status);

      items.push({
        key: `${source.collection}:${record.id}`,
        id: record.id,
        collection: source.collection,
        entityLabel: source.entityLabel,
        moduleLabel: source.moduleLabel,
        title: source.title(record),
        reference: source.reference?.(record),
        href: source.href(record),
        status: record.status,
        statusLabel: meta.label,
        statusTone: meta.tone,
        officeId: record.officeId,
        updatedAt: record.updatedAt,
        actions: relevant.map((availability) => ({
          code: availability.action.code,
          label: availability.action.label,
          permitted: availability.permitted,
          reasons: availability.reasons,
          blockedBy: availability.blockedBy,
        })),
      });
    }
  }

  return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export interface SearchHit {
  key: string;
  title: string;
  reference?: string;
  href: string;
  entityLabel: string;
  moduleLabel: string;
  statusLabel?: string;
  statusTone?: Tone;
}

export function searchRecords(state: MockState, actor: ActorContext, query: string, limit = 50): SearchHit[] {
  const needle = query.trim().toLowerCase();

  if (needle.length < 2) {
    return [];
  }

  const hits: SearchHit[] = [];

  for (const source of RECORD_SOURCES) {
    if (source.viewPermission && !actor.permissions.includes(source.viewPermission)) {
      continue;
    }

    const records = (state.collections[source.collection] ?? []) as unknown as MockRecord[];

    for (const record of records) {
      if (!canSeeOffice(actor, record.officeId)) {
        continue;
      }

      const title = source.title(record);
      const reference = source.reference?.(record);
      const haystack = `${title} ${reference ?? ""} ${source.searchText?.(record) ?? ""}`.toLowerCase();

      if (!haystack.includes(needle)) {
        continue;
      }

      const meta = source.workflow ? stateMeta(source.workflow, record.status) : undefined;

      hits.push({
        key: `${source.collection}:${record.id}`,
        title,
        reference,
        href: source.href(record),
        entityLabel: source.entityLabel,
        moduleLabel: source.moduleLabel,
        statusLabel: meta?.label,
        statusTone: meta?.tone,
      });

      if (hits.length >= limit) {
        return hits;
      }
    }
  }

  return hits;
}
