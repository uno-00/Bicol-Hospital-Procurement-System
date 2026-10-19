import { PROCUREMENT_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { updatePurchaseRequest } from "@/lib/api/procurement-commands";
import { addNotification, addRecord, newId, nowIso, updateRecord, type Actor, type UpdateOptions } from "@/mock/actions";
import { MODE_RULE_SET, modeOption, recommendMode } from "@/mock/modules/procurement/mode-rules";
import type { ProcurementActivity, PurchaseRequest } from "@/mock/modules/procurement/types";
import { STAGES } from "@/mock/spine";
import type { HistoryEntry } from "@/mock/types";
import { nextActivityNumber } from "./activity-logic";
import type { CafInfo } from "./pr-logic";

/**
 * Typed wrappers around the shared store mutations for this module's records.
 * Call from event handlers only (they read the real clock).
 */

export function addPurchaseRequest(record: PurchaseRequest, actor: Actor, summary: string): void {
  addRecord("purchaseRequests", record, actor, summary);
}

export function patchPurchaseRequest(
  id: string,
  patch: Partial<PurchaseRequest> | ((record: PurchaseRequest) => Partial<PurchaseRequest>),
  actor: Actor,
  summary: string,
  options?: UpdateOptions,
): void {
  updateRecord<PurchaseRequest>("purchaseRequests", id, patch, actor, summary, options);
}

export function patchActivity(
  id: string,
  patch: Partial<ProcurementActivity> | ((record: ProcurementActivity) => Partial<ProcurementActivity>),
  actor: Actor,
  summary: string,
  options?: UpdateOptions,
): void {
  updateRecord<ProcurementActivity>("procurementActivities", id, patch, actor, summary, options);
}

function historyOf(actor: Actor, action: string, extra: Partial<HistoryEntry> = {}): HistoryEntry {
  return { id: newId("his"), at: nowIso(), actorId: actor.id, actorName: actor.name, actorRole: actor.roleName, action, ...extra };
}

/**
 * Opens the procurement activity for an approved PR whose CAF is issued: the
 * system generates its mode recommendation and the BAC Chairperson is asked
 * for the decision.
 */
export function openActivityFromPr(input: {
  pr: PurchaseRequest;
  caf: CafInfo;
  activities: ProcurementActivity[];
  otherActivityIds: string[];
  actor: Actor;
}): ProcurementActivity {
  const { pr, caf, activities, otherActivityIds, actor } = input;
  const at = nowIso();
  const recommendation = recommendMode(pr.total, pr.marketStudy.quotations.length);
  const prefix = modeOption(recommendation.code)?.prefix ?? "CB";
  const { id, referenceNo } = nextActivityNumber(activities, otherActivityIds, pr.fiscalYear, prefix);

  const activity: ProcurementActivity = {
    id,
    status: "method_pending",
    referenceNo,
    title: pr.title,
    officeId: pr.officeId,
    prIds: [pr.id],
    prNos: [pr.number],
    abc: pr.total,
    fiscalYear: pr.fiscalYear,
    category: pr.category,
    projectKey: pr.projectKey,
    cafId: caf.cafRecordId ?? pr.cafId,
    cafNo: caf.number ?? pr.cafNo,
    mycaId: pr.mycaId,
    description: pr.purpose,
    deliveryPeriod: pr.tor.deliveryPeriod,
    endUserName: pr.requestedByName,
    mode: {
      recommendation: { ...recommendation, ruleSet: MODE_RULE_SET, generatedAt: at },
      requestedAt: at,
      requestedByName: actor.name,
    },
    calendar: [],
    postings: [],
    bulletins: [],
    clarifications: [],
    documents: [],
    history: [
      {
        ...historyOf(actor, "Opened activity record and requested mode decision", { actionCode: "open", toStatus: "method_pending" }),
        at,
        note: `${caf.number ?? "CAF"} verified; system recommendation generated (${recommendation.label}).`,
      },
    ],
    createdAt: at,
    updatedAt: at,
  };

  addRecord("procurementActivities", activity, actor, `Opened ${referenceNo} from ${pr.number} and requested a mode decision`);
  patchPurchaseRequest(pr.id, { activityId: id }, actor, `Linked ${pr.number} to ${referenceNo}`, { historyAction: `Procurement activity ${referenceNo} opened` });
  addNotification({
    title: "Procurement mode decision requested",
    body: `${referenceNo} — ${pr.title}. System recommendation: ${recommendation.label} (recommendation only).`,
    href: routes.activity(id),
    tone: "info",
    module: "procurement",
    recipientRoleCodes: ["bac_chair"],
  });

  return activity;
}

/** Returns a suspended activity to the exact stage it was suspended from. */
export function resumeActivity(activity: ProcurementActivity, reason: string, actor: Actor): string {
  const target = activity.suspendedFrom ?? "receiving";

  patchActivity(
    activity.id,
    (record) => ({
      status: record.suspendedFrom ?? target,
      suspendedFrom: undefined,
      suspendReason: undefined,
      suspendedAt: undefined,
      history: [...record.history, historyOf(actor, "Resume activity", { actionCode: "resume", fromStatus: "suspended", toStatus: record.suspendedFrom ?? target, reason })],
    }),
    actor,
    `Resume activity: ${activity.referenceNo}`,
    { reason, auditAction: "procurement.activity.resume" },
  );
  addNotification({
    title: "Procurement activity resumed",
    body: `${activity.referenceNo} — ${activity.title} is back at ${STAGES[target].label}.`,
    href: routes.activity(activity.id),
    tone: "success",
    module: "procurement",
    recipientRoleCodes: ["bac_chair", "bac_secretariat", "hope"],
  });

  return STAGES[target].label;
}

/** Appends a history entry with a specific action code (calendar, bulletin, clarification…). */
export function activityHistory(record: ProcurementActivity, actor: Actor, action: string, extra: Partial<HistoryEntry> = {}): HistoryEntry[] {
  return [...record.history, historyOf(actor, action, extra)];
}

/**
 * Saves edits to a draft or returned PR: on the backend when connected
 * (inherited planning fields are never sent), in the sample store otherwise.
 * Returns the refusal message, or null when saved.
 */
export async function savePurchaseRequest(pr: PurchaseRequest, patch: Partial<PurchaseRequest>, actor: Actor, summary: string, options?: UpdateOptions): Promise<string | null> {
  if (PROCUREMENT_FROM_API) {
    const outcome = await updatePurchaseRequest(pr, { title: patch.title, purpose: patch.purpose, lineItems: patch.lineItems, marketStudy: patch.marketStudy, tor: patch.tor });

    return outcome.ok ? null : outcome.error;
  }

  patchPurchaseRequest(pr.id, patch, actor, summary, options);

  return null;
}
