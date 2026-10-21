"use client";

import { apiPatch, apiPost, apiUpload, errorMessage } from "@/lib/api/client";
import { emailOf, refreshPlanning } from "@/lib/api/planning-sync";
import { getMockState } from "@/mock/store";
import type { ProcurementActivity, PrLineItem, PurchaseRequest } from "@/mock/modules/procurement/types";

/**
 * Phase 3A actions sent to the backend: Purchase Requests, CAFs and the
 * procurement activity up to bid intake. The backend checks permissions,
 * office scope, the plan line, the allocation, MYCA, step-up and every gate;
 * the records reload afterwards so the screens show what the server holds.
 */

export type ProcurementResult<T = void> = { ok: true; value: T } | { ok: false; error: string };

async function run<T>(action: () => Promise<T>): Promise<ProcurementResult<T>> {
  try {
    const value = await action();
    await refreshPlanning();

    return { ok: true, value };
  } catch (error) {
    await refreshPlanning();

    return { ok: false, error: errorMessage(error) };
  }
}

type Versioned = { recordVersion?: number; workflowRecordVersion?: number };

const versionOf = (record: unknown) => (record as Versioned).recordVersion;
const workflowVersionOf = (record: unknown) => (record as Versioned).workflowRecordVersion;

/* ------------------------------------------------------ Workflow actions */

/** Runs a status action on a Phase 3A record, by the screens' collection name and the backend's action code. */
export function runProcurementAction(collection: string, record: { id: string }, actionCode: string, reason?: string): Promise<ProcurementResult> {
  const body = reason ? { reason } : {};

  return run(async () => {
    switch (collection) {
      case "purchaseRequests":
        await apiPost(`/procurement/purchase-requests/${record.id}/transitions/${actionCode}`, body, workflowVersionOf(record));
        break;
      case "procurementActivities":
        await apiPost(`/procurement/activities/${record.id}/transitions/${actionCode}`, body, workflowVersionOf(record));
        break;
      default:
        throw new Error("This action is not available here yet.");
    }
  });
}

/* ------------------------------------------------------ Purchase Requests */

export interface PrInput {
  title?: string;
  purpose: string;
  lineItems: PrLineItem[];
  marketStudy?: PurchaseRequest["marketStudy"];
  tor?: PurchaseRequest["tor"];
}

function prBody(input: PrInput) {
  return {
    ...(input.title ? { title: input.title } : {}),
    purpose: input.purpose,
    ...(input.marketStudy ? { market_study: input.marketStudy } : {}),
    ...(input.tor ? { tor: input.tor } : {}),
    lines: input.lineItems.map((line) => ({ description: line.description, specification: line.specification, unit: line.unit, quantity: line.quantity, unit_cost: line.unitCost })),
  };
}

/** Raises a PR from an approved Final PPMP line. Returns the new PR id. */
export function createPurchaseRequest(finalPpmpItemId: string, input: PrInput): Promise<ProcurementResult<string>> {
  return run(async () => (await apiPost<{ id: string }>("/procurement/purchase-requests", { final_ppmp_item_id: finalPpmpItemId, ...prBody(input) })).id);
}

/** Saves a draft or returned PR. Inherited planning fields are never sent. */
export function updatePurchaseRequest(pr: PurchaseRequest, changes: Partial<PrInput>): Promise<ProcurementResult> {
  return run(async () => {
    await apiPatch(
      `/procurement/purchase-requests/${pr.id}`,
      {
        ...(changes.title !== undefined ? { title: changes.title } : {}),
        ...(changes.purpose !== undefined ? { purpose: changes.purpose } : {}),
        ...(changes.marketStudy !== undefined ? { market_study: changes.marketStudy } : {}),
        ...(changes.tor !== undefined ? { tor: changes.tor } : {}),
        ...(changes.lineItems !== undefined
          ? { lines: changes.lineItems.map((line) => ({ description: line.description, specification: line.specification, unit: line.unit, quantity: line.quantity, unit_cost: line.unitCost })) }
          : {}),
      },
      versionOf(pr),
    );
  });
}

export function uploadPrDocument(prId: string, kind: "tor" | "market_study" | "specification" | "other", file: File): Promise<ProcurementResult> {
  return run(async () => {
    await apiUpload(`/procurement/purchase-requests/${prId}/documents`, { kind, file });
  });
}

/* ------------------------------------------------------------------- CAF */

export function prepareCaf(prId: string, objectOfExpenditure: string, purpose?: string): Promise<ProcurementResult<string>> {
  return run(async () => (await apiPost<{ id: string }>(`/budget/purchase-requests/${prId}/caf`, { object_of_expenditure: objectOfExpenditure, purpose: purpose || null })).id);
}

/** Issues the CAF. The dialog has already stepped up; the server checks again. */
export function issueCaf(caf: { id: string; recordVersion?: number }): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/budget/cafs/${caf.id}/issue`, {}, caf.recordVersion);
  });
}

export function supersedeCaf(cafId: string, reason: string, objectOfExpenditure: string): Promise<ProcurementResult<string>> {
  return run(async () => (await apiPost<{ id: string }>(`/budget/cafs/${cafId}/supersede`, { reason, object_of_expenditure: objectOfExpenditure })).id);
}

/* ------------------------------------------------------------- Activity */

/** Opens the procurement activity for an approved PR with an issued CAF. Returns its id. */
export function openActivity(prId: string): Promise<ProcurementResult<string>> {
  return run(async () => (await apiPost<{ id: string }>("/procurement/activities", { purchase_request_id: prId })).id);
}

/** Records the human mode decision, then approves it in the same step. */
export function decideMode(activity: ProcurementActivity, modeCode: string, justification: string): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/procurement/activities/${activity.id}/mode-decision`, { mode_code: modeCode, justification }, versionOf(activity));
    await apiPost(`/procurement/activities/${activity.id}/transitions/approve_mode`, {}, workflowVersionOf(activity));
  });
}

export function addCalendarEvent(activityId: string, event: { type: string; label: string; plannedAt: string; venue?: string; responsible?: string; note?: string }): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/procurement/activities/${activityId}/calendar`, { type: event.type, label: event.label, planned_at: event.plannedAt, venue: event.venue || null, responsible: event.responsible || null, note: event.note || null });
  });
}

export function moveCalendarEvent(eventId: string, plannedAt: string, reason: string): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/procurement/calendar-events/${eventId}/move`, { planned_at: plannedAt, reason });
  });
}

export function completeCalendarEvent(eventId: string, status: "done" | "cancelled", note?: string): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/procurement/calendar-events/${eventId}/complete`, { status, note: note || null });
  });
}

export function recordPosting(activityId: string, posting: { channel: string; reference?: string; postedOn: string; note?: string }): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/procurement/activities/${activityId}/postings`, { channel: posting.channel, reference: posting.reference || null, posted_on: posting.postedOn, note: posting.note || null });
  });
}

export function issueBulletin(activityId: string, bulletin: { subject: string; content: string; material: boolean; newDeadline?: string; newOpening?: string; reason?: string }): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/procurement/activities/${activityId}/bulletins`, {
      subject: bulletin.subject,
      content: bulletin.content,
      material: bulletin.material,
      new_deadline: bulletin.newDeadline || null,
      new_opening: bulletin.newOpening || null,
      reason: bulletin.reason || null,
    });
  });
}

export function recordClarification(activityId: string, clarification: { question: string; askedByName: string; channel: string }): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/procurement/activities/${activityId}/clarifications`, { question: clarification.question, asked_by_name: clarification.askedByName, channel: clarification.channel });
  });
}

export function answerClarification(clarificationId: string, answer: string): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/procurement/clarifications/${clarificationId}/answer`, { answer });
  });
}

export function uploadActivityDocument(activityId: string, kind: string, file: File): Promise<ProcurementResult> {
  return run(async () => {
    await apiUpload(`/procurement/activities/${activityId}/documents`, { kind, file });
  });
}

/* ------------------------------------------------------------ Suppliers */

const ELIGIBILITY_BY_ACTION: Record<string, "eligible" | "suspended" | "blacklisted"> = {
  suspend: "suspended",
  blacklist: "blacklisted",
  reinstate: "eligible",
  lift_blacklist: "eligible",
};

/**
 * A staff action on a supplier record: the registration decision (approve,
 * return, reject) or the eligibility standing (suspend, blacklist, reinstate,
 * lift). The backend notifies the supplier.
 */
export function runSupplierAction(supplier: { id: string; recordVersion?: number }, actionCode: string, reason?: string): Promise<ProcurementResult> {
  return run(async () => {
    if (["approve", "return", "reject"].includes(actionCode)) {
      await apiPost(`/suppliers/${supplier.id}/registration-decision`, { decision: actionCode, reason: reason || null }, versionOf(supplier));

      return;
    }

    const status = ELIGIBILITY_BY_ACTION[actionCode];

    if (!status) {
      throw new Error("This action is not available here yet.");
    }

    await apiPost(`/suppliers/${supplier.id}/eligibility`, { status, reason: reason ?? "" });
  });
}

export function validateSupplierDocument(documentId: string, decision: "valid" | "needs_correction", reason?: string): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/suppliers/documents/${documentId}/validation`, { decision, reason: reason || null });
  });
}

/* -------------------------------------------------------- Bid opening */

/** Runs a status action on a procurement activity, at the activity's current workflow version. */
export function runActivityTransition(activityId: string, actionCode: string, reason?: string): Promise<ProcurementResult> {
  return run(async () => {
    const activity = (getMockState().collections.procurementActivities ?? []).find((record) => record.id === activityId);
    await apiPost(`/procurement/activities/${activityId}/transitions/${actionCode}`, reason ? { reason } : {}, workflowVersionOf(activity));
  });
}

export function closeBidIntake(activityId: string): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/bidding/activities/${activityId}/close-intake`, {});
  });
}

/** Attendance of the BAC members whose entry changed; the backend counts only members seated today. */
export function recordAttendance(activityId: string, rows: Array<{ memberId: string; present: boolean; note?: string }>): Promise<ProcurementResult> {
  return run(async () => {
    for (const row of rows) {
      await apiPost(`/bidding/activities/${activityId}/attendance`, { user_email: emailOf(row.memberId), present: row.present, note: row.note || null });
    }
  });
}

export function recordObserver(activityId: string, observer: { name: string; organization: string; kind: string }): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/bidding/activities/${activityId}/observers`, observer);
  });
}

export function recordVideoReference(activityId: string, reference: string): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/bidding/activities/${activityId}/video`, { reference });
  });
}

/** A superseding opening record: the corrected amounts as read, by submission, with the reason. */
export function supersedeOpeningRecord(activityId: string, corrections: Record<string, string>, reason: string): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/bidding/activities/${activityId}/opening-record`, { corrections, reason });
  });
}

/** A status action on the bid opening: closing intake has its own endpoint; opening and failure are activity transitions. */
export function runOpeningAction(opening: { activityId: string }, actionCode: string, reason?: string): Promise<ProcurementResult> {
  return actionCode === "close_intake" ? closeBidIntake(opening.activityId) : runActivityTransition(opening.activityId, actionCode, reason);
}

/* --------------------------------------------------------- Evaluation */

/** One versioned finding on an opened bid; a correction of an earlier finding carries a reason. */
export function recordEvaluation(activityId: string, submissionId: string, kind: "completeness" | "eligibility" | "technical" | "financial", result: string, data: Record<string, unknown>, reason?: string): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/bidding/activities/${activityId}/submissions/${submissionId}/evaluation`, { kind, result, data, reason: reason || null });
  });
}

export function generateBidAbstract(activityId: string): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/bidding/activities/${activityId}/abstract`, {});
  });
}

/**
 * A status action on the evaluation. Recording the ranking stores the BAC's
 * order and then moves the activity to post-qualification.
 */
export function runEvaluationAction(evaluation: { activityId: string; rankingVersion?: number }, actionCode: string, reason?: string, rankedSubmissionIds: string[] = []): Promise<ProcurementResult> {
  if (actionCode === "record_ranking") {
    return run(async () => {
      await apiPost(`/bidding/activities/${evaluation.activityId}/ranking`, { submission_ids: rankedSubmissionIds, reason: reason || null });
      const activity = (getMockState().collections.procurementActivities ?? []).find((record) => record.id === evaluation.activityId);
      await apiPost(`/procurement/activities/${evaluation.activityId}/transitions/rank`, {}, workflowVersionOf(activity));
    });
  }

  return runActivityTransition(evaluation.activityId, actionCode, reason);
}

/* --------------------------------------------------- Post-qualification */

/** The TWG findings: the checklist results, the site visit and a summary. Saving them readies the record for the decision. */
export function recordPostQualFindings(postQualId: string, findings: { checklist: Array<{ id: string; group: string; label: string; result: string; note?: string }>; siteVisit?: { date: string; location: string; findings: string }; summary?: string }): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/bidding/post-qualifications/${postQualId}/findings`, { findings });
  });
}

/** The BAC Chairperson's decision. A failure opens the next-ranked bidder's post-qualification on the backend. */
export function runPostQualAction(postQual: { id: string }, actionCode: string, reason?: string): Promise<ProcurementResult> {
  return run(async () => {
    if (actionCode !== "pass" && actionCode !== "fail") {
      throw new Error("This action is not available here yet.");
    }

    await apiPost(`/bidding/post-qualifications/${postQual.id}/decision`, { decision: actionCode, reason: reason || null });
  });
}

/* -------------------------------------------------------------- Protests */

export function fileProtest(activityId: string, protest: { kind: string; supplierId?: string; contestedDecision: string; grounds: string }): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/bidding/activities/${activityId}/protests`, {
      kind: protest.kind,
      supplier_id: protest.supplierId ? Number(protest.supplierId) : null,
      contested_decision: protest.contestedDecision,
      grounds: protest.grounds,
    });
  });
}

export function runProtestAction(protest: { id: string }, actionCode: string, reason?: string): Promise<ProcurementResult> {
  return run(async () => {
    const decision = actionCode === "grant" ? "granted" : actionCode === "deny" ? "denied" : null;

    if (!decision) {
      throw new Error("This action is not available here yet.");
    }

    await apiPost(`/bidding/protests/${protest.id}/resolve`, { decision, reason: reason ?? "" });
  });
}
