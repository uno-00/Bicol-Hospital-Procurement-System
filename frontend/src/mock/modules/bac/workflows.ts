import { compareAmounts } from "@/lib/decimal";
import { daysFromToday } from "@/mock/clock";
import { spineByActivity, type ActivityStage } from "@/mock/spine";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { loadedCollection } from "@/mock/loaded-collections";
import type { MockRecord } from "@/mock/types";
import { defineWorkflow, type WorkflowActionDef } from "@/mock/workflow";
import { mycaRequired } from "./rules";
import { declarationSummary, quorumOf, sumYearAmounts } from "./selectors";
import type { BacMeeting, BacResolution, MycaRequest, TwgAssignment } from "./types";

/** Evidence document kind required before a MYCA issuance can be recorded. */
/**
 * Connected mode drops the steps the backend does not have: the TWG team is active
 * when assigned (no separate confirmation), and minutes are versioned, not approved.
 */
function connected<R extends MockRecord>(actions: WorkflowActionDef<R>[], drop: string[]): WorkflowActionDef<R>[] {
  return PROCUREMENT_FROM_API ? actions.filter((action) => !drop.includes(action.code)) : actions;
}

export const MYCA_EVIDENCE_KIND = "MYCA issued by DBM (certified copy)";

const RELEASABLE_STAGES = new Set<ActivityStage>(["noa_issued", "contracted", "ntp_issued", "closed", "failed", "cancelled"]);

function names(list: Array<{ name: string }>): string {
  return list.map((item) => item.name).join(", ");
}

/* ------------------------------------------------------------------ */

export const twgAssignmentWorkflow = defineWorkflow<TwgAssignment>({
  id: "bac.twg_assignment",
  name: "TWG assignment and conflict-of-interest declarations",
  entityLabel: "TWG assignment",
  collection: "twgAssignments",
  states: {
    pending_coi: { label: "Declarations pending", tone: "info", description: "Assigned to the activity. Every member must sign a conflict-of-interest declaration before the TWG starts work." },
    active: {
      label: "Active",
      tone: "success",
      // Connected mode: the team is active once assigned; declarations are required only when BRHMC activates the policy.
      description: PROCUREMENT_FROM_API
        ? "The TWG may review, evaluate and post-qualify for this activity. Each member records a conflict-of-interest declaration in their own name; it becomes a condition once BRHMC activates the declaration policy."
        : "All members declared no conflict of interest. The TWG may review, evaluate and post-qualify for this activity.",
    },
    released: { label: "Released", tone: "neutral", terminal: true, description: "The assignment ended when the procurement reached award or closed. Its records are kept for audit." },
  },
  actions: connected<TwgAssignment>([
    {
      code: "confirm",
      label: "Confirm assignment",
      from: ["pending_coi"],
      to: "active",
      permission: "bac.twg.assign",
      confirmMessage: "All members have declared no conflict of interest. The TWG will be able to work on this procurement activity.",
      successMessage: "TWG assignment confirmed.",
      guard: (record) => {
        const summary = declarationSummary(record);

        if (summary.conflicts.length > 0) {
          return `Replace ${names(summary.conflicts)} — a conflict of interest was declared.`;
        }

        if (summary.pending.length > 0) {
          return `Waiting for ${summary.pending.length} declaration${summary.pending.length === 1 ? "" : "s"}: ${names(summary.pending)}.`;
        }

        return null;
      },
      notify: { roleCodes: ["twg_evaluator"], title: "TWG assignment confirmed" },
    },
    {
      code: "release",
      label: "Release TWG",
      from: ["active"],
      to: "released",
      permission: "bac.twg.assign",
      variant: "secondary",
      confirmMessage: "The TWG is released from this activity. Its declarations, findings and history stay on record.",
      successMessage: "TWG released from the activity.",
      guard: (record) => {
        const stage = PROCUREMENT_FROM_API
          ? (loadedCollection("procurementActivities").find((activity) => activity.id === record.activityId)?.status as ActivityStage | undefined)
          : spineByActivity(record.activityId)?.stage;

        return stage && RELEASABLE_STAGES.has(stage) ? null : "The TWG stays assigned until the award is decided or the procurement ends.";
      },
      patch: (_record, context) => ({ releasedAt: context.at }),
    },
  ], ["confirm"]),
});

/* ------------------------------------------------------------------ */

export const meetingWorkflow = defineWorkflow<BacMeeting>({
  id: "bac.meeting",
  name: "BAC meeting and minutes",
  entityLabel: "BAC meeting",
  collection: "bacMeetings",
  states: {
    scheduled: { label: "Scheduled", tone: "info", description: "Notice issued. On the day, record attendance, then record the meeting as held." },
    held: { label: "Held — minutes pending", tone: "info", description: "Attendance and quorum recorded. The BAC Secretariat prepares the minutes." },
    minutes_draft: { label: "Minutes for approval", tone: "info", description: "Draft minutes circulated for approval by the BAC Chairperson." },
    minutes_approved: { label: "Minutes approved", tone: "success", terminal: true, description: "Minutes approved and kept as the official record of the proceeding." },
    cancelled: { label: "Cancelled", tone: "danger", terminal: true, description: "The meeting did not take place. The reason is kept in the history." },
  },
  actions: connected<BacMeeting>([
    {
      code: "record_held",
      label: "Record meeting as held",
      from: ["scheduled"],
      to: "held",
      permission: "bac.activity.record",
      confirmMessage: "Attendance and quorum are locked as recorded. The minutes can then be prepared.",
      successMessage: "Meeting recorded as held.",
      guard: (record) => {
        if (daysFromToday(record.scheduledAt) > 0) {
          return "The meeting date has not arrived yet.";
        }

        if (PROCUREMENT_FROM_API) {
          return record.attendance.length > 0 ? null : "Record the attendance first.";
        }

        const quorum = quorumOf(record);

        if (!quorum.recorded) {
          return "Record the attendance of every voting member first.";
        }

        if (!quorum.met) {
          return `Quorum not met: ${quorum.present} of ${quorum.voting} voting members present, ${quorum.required} needed.`;
        }

        return null;
      },
      patch: (_record, context) => ({ heldAt: context.at }),
    },
    {
      code: "submit_minutes",
      label: "Submit minutes for approval",
      from: ["held"],
      to: "minutes_draft",
      permission: "bac.activity.record",
      successMessage: "Minutes submitted to the BAC Chairperson.",
      guard: (record) => (record.minutes && record.minutes.text.trim().length >= 80 ? null : "Write and save the minutes first — at least a short account of each agenda item."),
      notify: { roleCodes: ["bac_chair"], title: "BAC minutes ready for approval" },
    },
    {
      code: "approve_minutes",
      label: "Approve minutes",
      from: ["minutes_draft"],
      to: "minutes_approved",
      permission: "bac.resolution.approve",
      forbidSameActorAs: ["submit_minutes"],
      confirmMessage: "The minutes become the official record of the proceeding and can no longer be edited.",
      successMessage: "Minutes approved.",
      patch: (_record, context) => ({ minutesApprovedAt: context.at, minutesApprovedByName: context.actorName }),
      notify: { roleCodes: ["bac_secretariat"], title: "BAC minutes approved" },
    },
    {
      code: "return_minutes",
      label: "Return minutes for revision",
      from: ["minutes_draft"],
      to: "held",
      permission: "bac.resolution.approve",
      variant: "secondary",
      requiresReason: true,
      reasonLabel: "What needs revising?",
      forbidSameActorAs: ["submit_minutes"],
      notify: { roleCodes: ["bac_secretariat"], title: "BAC minutes returned for revision" },
    },
    {
      code: "cancel",
      label: "Cancel meeting",
      from: ["scheduled"],
      to: "cancelled",
      permission: "bac.activity.record",
      variant: "danger",
      requiresReason: true,
      reasonLabel: "Reason for cancelling",
      notify: { roleCodes: ["bac_chair", "bac_member"], title: "BAC meeting cancelled" },
    },
  ], ["submit_minutes", "approve_minutes", "return_minutes"]),
});

/* ------------------------------------------------------------------ */

function hasText(values: string[]): boolean {
  return values.some((value) => value.trim().length > 0);
}

/** Business gate for submitting a resolution. */
export function resolutionCompleteness(record: BacResolution): string | null {
  if (!hasText(record.whereas)) return "Add at least one WHEREAS clause.";
  if (!hasText(record.resolved)) return "Add at least one RESOLVED clause.";
  if (record.type !== "other" && !record.activityId) return "Link the resolution to its procurement activity.";
  // The connected system keeps the resolution text only. The award takes its bidder and amount from post-qualification.
  if (PROCUREMENT_FROM_API) return null;
  if (record.type === "recommend_award" && (!record.supplierId || !record.amount)) return "Name the recommended bidder and the contract amount.";
  if (record.type === "postqual_result" && !record.supplierId) return "Name the bidder the post-qualification result refers to.";
  if (record.type === "recommend_mode" && !record.modeLabel) return "State the recommended mode of procurement.";

  return null;
}

export const resolutionWorkflow = defineWorkflow<BacResolution>({
  id: "bac.resolution",
  name: "BAC resolution approval",
  entityLabel: "BAC resolution",
  collection: "bacResolutions",
  states: {
    draft: { label: "Draft", tone: "neutral", description: "Being drafted by the BAC Secretariat or a BAC member." },
    for_approval: { label: "For approval", tone: "info", description: "Submitted to the BAC Chairperson for approval." },
    returned: { label: "Returned", tone: "warning", description: "Returned for revision with a recorded reason. Revise the text and resubmit." },
    approved: { label: "Approved", tone: "success", terminal: true, description: "Approved by the BAC Chairperson. The approved text is never overwritten; corrections need a new resolution." },
  },
  actions: [
    {
      code: "submit",
      label: "Submit for approval",
      from: ["draft", "returned"],
      to: "for_approval",
      permission: "bac.resolution.draft",
      successMessage: "Resolution submitted to the BAC Chairperson.",
      guard: resolutionCompleteness,
      patch: (_record, context) => ({ submittedAt: context.at }),
      notify: { roleCodes: ["bac_chair"], title: "BAC resolution awaiting your approval" },
    },
    {
      code: "approve",
      label: "Approve resolution",
      from: ["for_approval"],
      to: "approved",
      permission: "bac.resolution.approve",
      forbidSameActorAs: ["draft", "submit"],
      confirmMessage: "The resolution text is locked once approved. The BAC Secretariat prints it for the members' signatures.",
      successMessage: "Resolution approved.",
      patch: (_record, context) => ({ approvedAt: context.at, approvedById: context.actorId, approvedByName: context.actorName }),
      notify: { roleCodes: ["bac_secretariat"], title: "BAC resolution approved" },
    },
    {
      code: "return",
      label: "Return for revision",
      from: ["for_approval"],
      to: "returned",
      permission: "bac.resolution.approve",
      variant: "secondary",
      requiresReason: true,
      reasonLabel: "What should be revised?",
      forbidSameActorAs: ["draft", "submit"],
      notify: { roleCodes: ["bac_secretariat"], title: "BAC resolution returned for revision" },
    },
  ],
});

/* ------------------------------------------------------------------ */

/** Business gate for submitting a MYCA request. */
export function mycaCompleteness(record: MycaRequest): string | null {
  if (!PROCUREMENT_FROM_API && !mycaRequired(record.applicability)) return "Under the applicability rule (G4, awaiting BRHMC confirmation) this project does not need a MYCA. Review the applicability answers.";
  if (record.endFiscalYear <= record.startFiscalYear) return "A MYCA covers two or more fiscal years.";
  if (record.yearlyAmounts.length !== record.endFiscalYear - record.startFiscalYear + 1) return "Enter an amount for every fiscal year covered.";
  if (compareAmounts(sumYearAmounts(record.yearlyAmounts), record.totalCost) !== 0) return "The yearly amounts must add up to the total contract cost.";
  if (record.justification.trim().length < 40) return "Explain why the contract has to run over several fiscal years.";
  if (!PROCUREMENT_FROM_API && record.documents.length === 0) return "Attach the supporting documents (cost estimate and implementation schedule) first.";

  return null;
}

export const mycaWorkflow = defineWorkflow<MycaRequest>({
  id: "myca.request",
  name: "MYCA request and recording",
  entityLabel: "MYCA request",
  collection: "mycaRequests",
  states: {
    draft: { label: "Draft", tone: "neutral", description: "Being prepared by the proponent office." },
    submitted: { label: "For endorsement", tone: "info", description: "Awaiting endorsement by the division head." },
    returned: { label: "Returned", tone: "warning", description: "Returned to the proponent for correction with a recorded reason." },
    endorsed: { label: "Endorsed — awaiting DBM", tone: "info", description: "Endorsed and forwarded to DBM through the Budget Section outside BPMS. Waiting for the issued MYCA to be recorded." },
    rejected: { label: "Rejected", tone: "danger", terminal: true, description: "Not endorsed. The reason is kept in the history." },
    issued_recorded: { label: "Issued — recorded", tone: "success", terminal: true, description: "Issued by DBM outside BPMS and recorded by staff from the official copy. Used by the MYCA gate at procurement." },
  },
  actions: [
    {
      code: "submit",
      label: "Submit for endorsement",
      from: ["draft", "returned"],
      to: "submitted",
      permission: "myca.request.create",
      successMessage: "MYCA request submitted for endorsement.",
      guard: mycaCompleteness,
      patch: (_record, context) => ({ submittedAt: context.at }),
      notify: { roleCodes: ["division_head"], title: "MYCA request awaiting endorsement" },
    },
    {
      code: "endorse",
      label: "Endorse request",
      from: ["submitted"],
      to: "endorsed",
      permission: "myca.request.endorse",
      forbidSameActorAs: ["submit"],
      confirmMessage: "The Budget Section forwards the endorsed request to DBM outside BPMS. BPMS only tracks it.",
      successMessage: "MYCA request endorsed.",
      patch: (_record, context) => ({ endorsedAt: context.at, endorsedByName: context.actorName }),
      notify: { roleCodes: ["budget_officer"], title: "MYCA request endorsed — record the DBM issuance when received" },
    },
    {
      code: "return",
      label: "Return for correction",
      from: ["submitted"],
      to: "returned",
      permission: "myca.request.endorse",
      variant: "secondary",
      requiresReason: true,
      reasonLabel: "What should the proponent correct?",
      forbidSameActorAs: ["submit"],
    },
    {
      code: "reject",
      label: "Reject request",
      from: ["submitted"],
      to: "rejected",
      permission: "myca.request.endorse",
      variant: "danger",
      requiresReason: true,
      forbidSameActorAs: ["submit"],
    },
    {
      code: "record_issuance",
      label: "Record MYCA issuance",
      from: ["endorsed"],
      to: "issued_recorded",
      permission: "myca.record.manage",
      confirmMessage: "This records the authority DBM issued outside BPMS, from the certified copy. BPMS does not issue or transmit a MYCA.",
      successMessage: "MYCA issuance recorded. The MYCA gate now uses this authority.",
      guard: (record) => {
        if (!record.issuance) return "Enter the MYCA reference, yearly amounts and validity from the DBM-issued document first.";
        if (!PROCUREMENT_FROM_API && !record.documents.some((document) => document.kind === MYCA_EVIDENCE_KIND)) return "Attach the certified copy of the DBM-issued MYCA as evidence.";

        return null;
      },
      notify: { roleCodes: ["bac_secretariat", "procurement_officer"], title: "MYCA recorded — procurement gate cleared" },
    },
  ],
});
