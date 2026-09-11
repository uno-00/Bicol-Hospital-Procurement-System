import { addRecord, updateRecord, type Actor, type UpdateOptions } from "@/mock/actions";
import type { ActivityLite } from "@/mock/modules/bidding/types";
import { LIFECYCLE_PHASES, STAGES, type ActivityStage } from "@/mock/spine";
import type { AnyRecord, MockRecord } from "@/mock/types";

/**
 * Typed wrappers around the shared store mutations for this module's records.
 * Call from event handlers only.
 */
export function addBiddingRecord<T extends MockRecord>(collection: string, record: T, actor: Actor, summary: string): void {
  addRecord(collection, record as unknown as AnyRecord, actor, summary);
}

export function patchBiddingRecord<T extends MockRecord>(collection: string, id: string, patch: Partial<T>, actor: Actor, summary: string, options?: UpdateOptions): void {
  updateRecord(collection, id, patch as unknown as Partial<AnyRecord>, actor, summary, options);
}

const STAGE_ORDER: ActivityStage[] = LIFECYCLE_PHASES.flatMap((phase) => phase.stages);

/**
 * Moves the Procurement module's activity record forward after a bidding
 * milestone. Reads defensively: does nothing when the activity is not in the
 * store yet, is already at the stage, or is already further along.
 */
export function advanceActivity(activities: ActivityLite[], activityId: string, stage: ActivityStage, actor: Actor, historyAction: string): boolean {
  const activity = activities.find((item) => item.id === activityId);

  if (!activity || activity.status === stage) {
    return false;
  }

  if (stage !== "failed") {
    const current = STAGE_ORDER.indexOf(activity.status as ActivityStage);

    if (current > STAGE_ORDER.indexOf(stage)) {
      return false;
    }
  }

  updateRecord("procurementActivities", activityId, { status: stage }, actor, `${STAGES[stage].label}: ${activity.referenceNo ?? activityId}`, { historyAction });

  return true;
}
