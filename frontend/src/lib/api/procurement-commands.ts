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

/** IRR Sec. 43: a written invitation to the COA or an observer, recorded from the letter. */
export function recordObserverInvitation(activityId: string, invitation: { kind: string; name: string; organization: string; invitedOn: string; reference: string }): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/bidding/activities/${activityId}/observer-invitations`, { kind: invitation.kind, name: invitation.name, organization: invitation.organization, invited_on: invitation.invitedOn, reference: invitation.reference });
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

export function fileProtest(activityId: string, protest: { kind: string; supplierId?: string; contestedDecision: string; grounds: string; notifiedOn?: string }): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/bidding/activities/${activityId}/protests`, {
      kind: protest.kind,
      supplier_id: protest.supplierId ? Number(protest.supplierId) : null,
      contested_decision: protest.contestedDecision,
      grounds: protest.grounds,
      notified_on: protest.notifiedOn || null,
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

/* ---------------------------------------------------------------- Award */

/**
 * The BAC's award recommendation: its resolution is recorded on the post-
 * qualified bidder at the calculated amount, then the activity moves to
 * "recommended" for the HoPE.
 */
export function recommendAward(activityId: string, resolution: { number?: string; date: string; summary: string; bacResolutionId?: string }): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/bidding/activities/${activityId}/resolution`, {
      resolution_number: resolution.number || null,
      bac_resolution_id: resolution.bacResolutionId || null,
      resolution_date: resolution.date,
      summary: resolution.summary,
    });
    const activity = (getMockState().collections.procurementActivities ?? []).find((record) => record.id === activityId);
    await apiPost(`/procurement/activities/${activityId}/transitions/recommend`, {}, workflowVersionOf(activity));
  });
}

export function recordConflictCheck(awardId: string, items: Array<{ item: string; answer: string; note?: string }>): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/bidding/awards/${awardId}/conflict-check`, { items });
  });
}

/**
 * The HoPE's decision and the Notice of Award are activity transitions. The
 * NOA passes the EPA gate only by a recorded override while EPA is undefined
 * (decision register item 1), so its reason is sent as the override reason.
 */
export function runAwardAction(award: { activityId: string }, actionCode: string, reason?: string): Promise<ProcurementResult> {
  return run(async () => {
    const transition = { approve: "approve_award", decline: "decline_award", issue_noa: "issue_noa" }[actionCode];

    if (!transition) {
      throw new Error("This action is not available here yet.");
    }

    const activity = (getMockState().collections.procurementActivities ?? []).find((record) => record.id === award.activityId);
    const body = reason ? { reason } : {};
    await apiPost(`/procurement/activities/${award.activityId}/transitions/${transition}`, body, workflowVersionOf(activity));
  });
}

/* ------------------------------------------------------------- Contract */

/** Creates the contract from the activity's Notice of Award. Returns the contract id. */
export function createContract(activityId: string, details: { title?: string; terms?: string; deliveryPeriod?: string }): Promise<ProcurementResult<string>> {
  return run(async () => (await apiPost<{ id: string }>(`/contracts/from-activity/${activityId}`, { ...(details.title ? { title: details.title } : {}), ...(details.terms ? { terms: details.terms } : {}), ...(details.deliveryPeriod ? { delivery_period: details.deliveryPeriod } : {}) })).id);
}

export function recordLegalReview(contractId: string, remarks: string): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/contracts/${contractId}/legal-review`, { remarks });
  });
}

/** One signature in the configured order; the last one locks the contract with its hash. */
export function recordSignature(contractId: string, signature: { role: string; name: string; evidence?: string }): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/contracts/${contractId}/signatures`, { signatory_role: signature.role, signatory_name: signature.name, evidence_reference: signature.evidence || null });
  });
}

/** The performance security as received; the required amount is not computed (open item 12). */
export function recordPerformanceSecurity(contractId: string, security: { form: string; amount: string; reference: string }): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/contracts/${contractId}/performance-security`, security);
  });
}

export function validatePerformanceSecurity(contractId: string): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/contracts/${contractId}/performance-security/validate`, {});
  });
}

/**
 * A status action on the contract. Legal review and the HoPE's signature have
 * their own endpoints; the NTP is an activity transition (with step-up).
 */
export function runContractAction(contract: { id: string; activityId: string }, actionCode: string, reason?: string, signatoryName?: string): Promise<ProcurementResult> {
  if (actionCode === "clear_legal") {
    return recordLegalReview(contract.id, reason || "Consistent with the bidding documents, the winning bid and the Notice of Award.");
  }

  if (actionCode === "sign_hope") {
    return recordSignature(contract.id, { role: "hope", name: signatoryName ?? "" });
  }

  if (actionCode === "issue_ntp") {
    return runActivityTransition(contract.activityId, "issue_ntp");
  }

  return run(async () => {
    throw new Error("This action is not available here yet.");
  });
}

/* ------------------------------------------------- Contract implementation */

export function addMilestone(contractId: string, milestone: { title: string; deliverable: string; dueOn: string; responsible?: string }): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/contracts/${contractId}/milestones`, { title: milestone.title, deliverable: milestone.deliverable, due_on: milestone.dueOn, responsible: milestone.responsible || null });
  });
}

export function recordDelivery(contractId: string, delivery: { milestoneId?: string; reference: string; deliveredOn: string; description: string }): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/contracts/${contractId}/deliveries`, { milestone_id: delivery.milestoneId || null, reference: delivery.reference, delivered_on: delivery.deliveredOn, description: delivery.description });
  });
}

export function recordInspection(deliveryId: string, inspection: { result: "passed" | "failed" | "partial"; findings: string; inspectedOn: string }): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/contracts/deliveries/${deliveryId}/inspection`, { result: inspection.result, findings: inspection.findings, inspected_on: inspection.inspectedOn });
  });
}

export function decideAcceptance(deliveryId: string, decision: "accepted" | "rejected", reason?: string): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/contracts/deliveries/${deliveryId}/acceptance`, { decision, reason: reason || null });
  });
}

/** Payment tracking only: BPMS records accounting's evidence and never disburses. */
export function recordPayment(contractId: string, payment: { deliveryId?: string; reference: string; amount: string; evidence: string }): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/contracts/${contractId}/payments`, { delivery_id: payment.deliveryId || null, reference: payment.reference, amount: payment.amount, evidence_reference: payment.evidence });
  });
}

export function updatePaymentStatus(paymentId: string, update: { status: string; evidence: string; note?: string }): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/contracts/payments/${paymentId}/status`, { status: update.status, evidence_reference: update.evidence, note: update.note || null });
  });
}

/** A variation writes a new contract version; the signed contract is never changed. */
export function recordVariation(contractId: string, variation: { type: string; description: string; amountChange?: string; daysChange?: number; authorityReference: string; reason: string; hopeApproved?: boolean }): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/contracts/${contractId}/variations`, {
      type: variation.type,
      description: variation.description,
      amount_change: variation.amountChange || null,
      days_change: variation.daysChange ?? null,
      authority_reference: variation.authorityReference,
      reason: variation.reason,
      hope_approved: variation.hopeApproved ?? false,
    });
  });
}

export function closeOutContract(contractId: string, closeout: { evidence: string; remarks: string; warrantyKind?: string; retentionPercent?: string; checklist?: string[] }): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/contracts/${contractId}/closeout`, { evidence_reference: closeout.evidence, remarks: closeout.remarks, warranty_kind: closeout.warrantyKind || null, retention_percent: closeout.retentionPercent || null, checklist: closeout.checklist ?? [] });
  });
}

/** Scores by the configured criteria (policy contract.performance_rating). */
export function rateSupplier(contractId: string, rating: { scores: Record<string, number>; remarks: string }): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/contracts/${contractId}/rating`, rating);
  });
}

/* ------------------------------------------------------------ BAC, MYCA */

/**
 * A status action on a BAC or MYCA record. Resolutions and MYCA requests are
 * backend workflows; meetings and TWG teams have their own endpoints.
 */
export function runBacAction(collection: string, record: { id: string; workflowRecordVersion?: number; members?: Array<{ key: string; replaced?: unknown }> }, actionCode: string, reason?: string): Promise<ProcurementResult> {
  return run(async () => {
    switch (collection) {
      case "bacResolutions":
        await apiPost(`/bac/resolutions/${record.id}/transitions/${actionCode}`, reason ? { reason } : {}, workflowVersionOf(record));
        return;
      case "mycaRequests":
        await apiPost(`/myca/requests/${record.id}/transitions/${actionCode}`, reason ? { reason } : {}, workflowVersionOf(record));
        return;
      case "bacMeetings":
        if (actionCode === "record_held") {
          await apiPost(`/bac/meetings/${record.id}/held`, {});
          return;
        }

        if (actionCode === "cancel") {
          await apiPost(`/bac/meetings/${record.id}/cancel`, { reason: reason ?? "" });
          return;
        }

        break;
      case "twgAssignments":
        if (actionCode === "release") {
          // The backend assigns one person at a time: releasing the team releases each active member.
          for (const member of (record.members ?? []).filter((item) => !item.replaced)) {
            await apiPost(`/procurement/assignments/${member.key}/release`, { reason: reason ?? "" });
          }

          return;
        }

        break;
    }

    throw new Error("This action is not available here yet.");
  });
}

export function createCommittee(committee: { kind: "bac" | "twg"; name: string; basis?: string; effectiveFrom: string }): Promise<ProcurementResult<string>> {
  return run(async () => (await apiPost<{ id: string }>("/bac/committees", { kind: committee.kind, name: committee.name, basis: committee.basis || null, effective_from: committee.effectiveFrom })).id);
}

export function addCommitteeMember(committeeId: string, member: { email: string; role: string; effectiveFrom: string; basis?: string }): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/bac/committees/${committeeId}/members`, { user_email: member.email, member_role: member.role, effective_from: member.effectiveFrom, basis: member.basis || null });
  });
}

export function endCommitteeMember(membershipId: string, end: { effectiveTo: string; reason: string }): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/bac/memberships/${membershipId}/end`, { effective_to: end.effectiveTo, reason: end.reason });
  });
}

export function assignToActivity(activityId: string, assignment: { email: string; role: string }): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/procurement/activities/${activityId}/assignments`, { user_email: assignment.email, role: assignment.role });
  });
}

export function releaseAssignment(assignmentId: string, reason: string): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/procurement/assignments/${assignmentId}/release`, { reason });
  });
}

/** The assigned person's own conflict-of-interest declaration. */
export function declareConflict(assignmentId: string, declaration: "no_conflict" | "conflict", statement: string): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/procurement/assignments/${assignmentId}/declaration`, { declaration, statement });
  });
}

export function scheduleMeeting(meeting: { committeeId: string; type: string; title: string; scheduledAt: string; venue?: string; activityId?: string }): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost("/bac/meetings", {
      bac_committee_id: meeting.committeeId,
      type: meeting.type,
      title: meeting.title,
      scheduled_at: meeting.scheduledAt,
      venue: meeting.venue || null,
      procurement_activity_id: meeting.activityId || null,
    });
  });
}

export function recordMeetingAttendance(meetingId: string, attendees: Array<{ email?: string; name: string; kind: string; present: boolean }>): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/bac/meetings/${meetingId}/attendance`, { attendees: attendees.map((item) => ({ user_email: item.email || null, name: item.name, kind: item.kind, present: item.present })) });
  });
}

/** A new version of the minutes; a correction of recorded minutes needs a reason. */
export function recordMinutes(meetingId: string, content: string, reason?: string): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/bac/meetings/${meetingId}/minutes`, { content, reason: reason || null });
  });
}

export function draftResolution(resolution: { type: string; title: string; body: string; activityId?: string; meetingId?: string }): Promise<ProcurementResult<string>> {
  return run(async () =>
    (
      await apiPost<{ id: string }>("/bac/resolutions", {
        type: resolution.type,
        title: resolution.title,
        body: resolution.body,
        procurement_activity_id: resolution.activityId || null,
        bac_meeting_id: resolution.meetingId || null,
      })
    ).id,
  );
}

export function updateResolution(resolution: { id: string; recordVersion?: number }, changes: { title?: string; body?: string }): Promise<ProcurementResult> {
  return run(async () => {
    await apiPatch(`/bac/resolutions/${resolution.id}`, changes, versionOf(resolution));
  });
}

export function createMycaRequest(request: { proposalId: string; title: string; yearAmounts: Record<string, string>; justification: string }): Promise<ProcurementResult<string>> {
  return run(async () => (await apiPost<{ id: string }>("/myca/requests", { project_proposal_id: request.proposalId, title: request.title, year_amounts: request.yearAmounts, justification: request.justification })).id);
}

/** The issuance as recorded from the official evidence, before the "record issuance" step. BPMS never issues a MYCA. */
export function stageMycaIssuance(requestId: string, issuance: { reference: string; authority: string; issuedOn: string; validFrom: string; validTo: string; evidence: File }): Promise<ProcurementResult> {
  return run(async () => {
    await apiUpload(`/myca/requests/${requestId}/issuance`, {
      issuance_reference: issuance.reference,
      issuing_authority: issuance.authority,
      issued_on: issuance.issuedOn,
      valid_from: issuance.validFrom,
      valid_to: issuance.validTo,
      evidence: issuance.evidence,
    });
  });
}

/* ------------------------------------------------------- Notice records */

/** The supplier's receipt of the Notice of Award (the signed conforme), recorded once by staff. */
export function recordNoaReceipt(awardId: string, receivedBy: string, receivedOn: string): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/bidding/awards/${awardId}/noa-receipt`, { received_by: receivedBy, received_on: receivedOn });
  });
}

/** The PhilGEPS reference staff obtained after posting the award notice. BPMS does not post. */
export function recordAwardPosting(awardId: string, reference: string): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/bidding/awards/${awardId}/philgeps-notice`, { reference });
  });
}

/** The supplier's receipt of the Notice to Proceed, recorded once by staff. */
export function recordNtpReceipt(contractId: string, receivedBy: string, receivedOn: string): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/contracts/${contractId}/ntp-receipt`, { received_by: receivedBy, received_on: receivedOn });
  });
}

/** The PhilGEPS reference staff obtained after posting the contract notice. */
export function recordContractPosting(contractId: string, reference: string): Promise<ProcurementResult> {
  return run(async () => {
    await apiPost(`/contracts/${contractId}/philgeps-notice`, { reference });
  });
}
