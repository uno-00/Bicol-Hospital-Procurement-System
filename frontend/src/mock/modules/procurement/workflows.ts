import { PROCUREMENT_FROM_API } from "@/config/env";
import { compareAmounts } from "@/lib/decimal";
import { formatMoney } from "@/lib/format";
import { DEMO_TODAY, daysFromToday, manilaDate } from "@/mock/clock";
import { STAGES, type ActivityStage } from "@/mock/spine";
import { defineWorkflow, type WorkflowActionDef, type WorkflowStateDef } from "@/mock/workflow";
import { modeOption } from "./mode-rules";
import { addDays, buildStandardCalendar, EVENT_TYPES, keyDatesFrom } from "./timeline";
import type { CalendarEventType, ProcurementActivity, PurchaseRequest } from "./types";

// ---------------------------------------------------------------------------
// Purchase request: draft → submitted → endorsed (division) → approved (Procurement Unit)
// ---------------------------------------------------------------------------

/** Everything that must be complete before a PR can be submitted (docs/diagrams/07 gates). */
export function prReadinessIssues(pr: PurchaseRequest): string[] {
  const issues: string[] = [];

  if (pr.purpose.trim().length < 20) {
    issues.push("State the purpose of the request");
  }

  if (pr.lineItems.length === 0) {
    issues.push("Add at least one line item");
  } else if (pr.lineItems.some((line) => line.description.trim() === "" || line.quantity < 1 || compareAmounts(line.unitCost, "0") <= 0)) {
    issues.push("Give every line item a description, quantity and unit cost");
  }

  if (compareAmounts(pr.total, pr.ppmpAvailable) > 0) {
    issues.push(`Bring the total of ${formatMoney(pr.total)} within the remaining PPMP amount of ${formatMoney(pr.ppmpAvailable)}`);
  }

  if (pr.marketStudy.quotations.length < 3) {
    issues.push(`Record at least three price quotations in the market study (${pr.marketStudy.quotations.length} recorded)`);
  }

  if (!pr.tor.scope.trim() || !pr.tor.specifications.trim() || !pr.tor.deliveryPeriod.trim() || !pr.tor.deliveryPlace.trim()) {
    issues.push("Complete the Terms of Reference and technical specifications");
  }

  if (!pr.tor.brandNeutral) {
    issues.push("Confirm that the specifications are brand-neutral");
  }

  if (pr.mycaRequired && !pr.mycaId) {
    issues.push("Attach the Multi-Year Contractual Authority required for this project");
  }

  return issues;
}

function prSubmissionGate(pr: PurchaseRequest): string | null {
  const issues = prReadinessIssues(pr);

  return issues.length === 0 ? null : `Not ready to submit: ${issues.join("; ")}.`;
}

// ---------------------------------------------------------------------------
// Backend mode (NEXT_PUBLIC_PROCUREMENT_SOURCE=api). The backend checks the
// plan line, the allocation, MYCA and every other gate; these lists only
// decide which buttons to show, with the backend's transition codes.
// ---------------------------------------------------------------------------

export const API_PR_ACTIONS: WorkflowActionDef<PurchaseRequest>[] = [
  {
    code: "submit",
    label: "Submit PR",
    from: ["draft", "returned"],
    to: "submitted",
    permission: "procurement.pr.submit",
    confirmMessage: "The request goes to your division head. The server checks the plan line, the remaining allocation and MYCA where needed.",
    successMessage: "Purchase request submitted for division review.",
  },
  {
    code: "endorse",
    label: "Endorse PR",
    from: ["submitted"],
    to: "endorsed",
    permission: "procurement.pr.review",
    forbidSameActorAs: ["submit"],
    confirmMessage: "You confirm the request is needed by the division and matches the approved Final PPMP line.",
    successMessage: "Purchase request endorsed to the Procurement Unit.",
  },
  {
    code: "approve",
    label: "Approve PR",
    from: ["endorsed"],
    to: "approved",
    permission: "procurement.pr.approve",
    forbidSameActorAs: ["submit", "endorse"],
    confirmMessage: "Approving reserves the amount on the division's allocation and asks the Budget Officer for the CAF.",
    successMessage: "PR approved and the amount reserved. The Budget Officer has been asked for the CAF.",
  },
  {
    code: "return",
    label: "Return for correction",
    from: ["submitted", "endorsed"],
    to: "returned",
    permission: "procurement.pr.return",
    variant: "secondary",
    requiresReason: true,
    reasonLabel: "What needs to be corrected",
    successMessage: "Purchase request returned to the end user.",
  },
  {
    code: "reject",
    label: "Reject PR",
    from: ["endorsed"],
    to: "rejected",
    permission: "procurement.pr.reject",
    variant: "danger",
    requiresReason: true,
    reasonLabel: "Reason for rejection",
    successMessage: "Purchase request rejected.",
  },
];

/** Front half of the activity on the backend; opening onward belongs to the bidding screens. */
export const API_ACTIVITY_ACTIONS: WorkflowActionDef<ProcurementActivity>[] = [
  {
    code: "request_mode",
    label: "Request mode decision",
    from: ["caf_issued"],
    to: "method_pending",
    permission: "procurement.mode.request",
    confirmMessage: "The BAC Chairperson is asked to decide the mode. The system lists the facts it would consider; it does not choose a mode.",
    successMessage: "Mode decision requested from the BAC Chairperson.",
  },
  {
    code: "approve_mode",
    label: "Approve procurement mode",
    from: ["method_pending"],
    to: "method_approved",
    permission: "procurement.mode.approve",
    successMessage: "Procurement mode approved and recorded.",
  },
  {
    code: "open",
    label: "Start preparation",
    from: ["method_approved"],
    to: "preparation",
    permission: "procurement.activity.open",
    confirmMessage: "The activity moves to Preparation. Set the bid deadline and opening in the Calendar of Activities before publishing.",
    successMessage: "Preparation started.",
  },
  {
    code: "post",
    label: "Publish opportunity",
    from: ["preparation"],
    to: "posted",
    permission: "procurement.posting.publish",
    confirmMessage: "The server checks the Calendar of Activities and that a posting is recorded. BPMS itself transmits nothing to PhilGEPS.",
    successMessage: "Opportunity published.",
  },
  {
    code: "open_intake",
    label: "Open bid intake",
    from: ["posted"],
    to: "receiving",
    permission: "bidding.opportunity.manage",
    confirmMessage: "Suppliers can submit sealed bids until the deadline. Bids stay sealed until the authorised opening.",
    successMessage: "Bid intake is open.",
  },
  {
    code: "close",
    label: "Close activity",
    from: ["ntp_issued"],
    to: "closed",
    permission: "procurement.activity.close",
    confirmMessage: "The procurement activity is closed. Its records and full history are kept.",
    successMessage: "Procurement activity closed.",
  },
  {
    code: "cancel",
    label: "Cancel activity",
    from: ["caf_issued", "method_pending", "method_approved", "preparation", "posted", "receiving", "opened", "evaluating", "post_qualifying", "recommended"],
    to: "cancelled",
    permission: "procurement.activity.cancel",
    variant: "danger",
    requiresReason: true,
    reasonLabel: "Reason for cancellation",
    successMessage: "Activity cancelled. The CAF commitment is released.",
  },
];

export const prWorkflow = defineWorkflow<PurchaseRequest>({
  id: "procurement.pr",
  name: "Purchase request review",
  entityLabel: "Purchase request",
  collection: "purchaseRequests",
  states: {
    draft: { label: "Draft", tone: "neutral", description: "Being prepared by the end user. Line items, market study and TOR can still be changed." },
    submitted: { label: "Submitted", tone: "info", description: "Submitted by the end user and awaiting review by the division head." },
    endorsed: { label: "Endorsed", tone: "info", description: "Endorsed by the division head and awaiting approval by the Procurement Unit." },
    approved: {
      label: "Approved",
      tone: "success",
      description: "Approved by the Procurement Unit. Procurement cannot start until the Budget Section issues the Certificate of Availability of Funds (CAF).",
    },
    returned: { label: "Returned", tone: "warning", description: "Returned to the end user for correction. The recorded reason explains what to fix." },
    rejected: { label: "Rejected", tone: "danger", description: "Rejected with a recorded reason. The request cannot proceed.", terminal: true },
  },
  actions: PROCUREMENT_FROM_API ? API_PR_ACTIONS : [
    {
      code: "submit",
      label: "Submit PR",
      from: ["draft"],
      to: "submitted",
      permission: "procurement.pr.submit",
      guard: prSubmissionGate,
      confirmMessage: "The request goes to your division head for review. You cannot edit it while it is under review.",
      successMessage: "Purchase request submitted for division review.",
      patch: (_record, context) => ({ submittedAt: context.at }),
      notify: { roleCodes: ["division_head"], title: "Purchase request awaiting your review" },
    },
    {
      code: "resubmit",
      label: "Resubmit PR",
      from: ["returned"],
      to: "submitted",
      permission: "procurement.pr.submit",
      guard: prSubmissionGate,
      confirmMessage: "Confirm that you have made the corrections requested. The request goes back to your division head.",
      successMessage: "Purchase request resubmitted.",
      patch: (_record, context) => ({ submittedAt: context.at, returnReason: undefined }),
      notify: { roleCodes: ["division_head"], title: "Corrected purchase request resubmitted" },
    },
    {
      code: "review",
      label: "Endorse PR",
      from: ["submitted"],
      to: "endorsed",
      permission: "procurement.pr.review",
      forbidSameActorAs: ["submit", "resubmit"],
      confirmMessage: "You confirm the request is needed by the division and matches the approved PPMP item.",
      successMessage: "Purchase request endorsed to the Procurement Unit.",
      patch: (_record, context) => ({ endorsedAt: context.at, endorsedByName: context.actorName }),
      notify: { roleCodes: ["procurement_officer"], title: "PR endorsed — awaiting Procurement Unit approval" },
    },
    {
      code: "approve",
      label: "Approve PR",
      from: ["endorsed"],
      to: "approved",
      permission: "procurement.pr.approve",
      forbidSameActorAs: ["submit", "resubmit", "review"],
      confirmMessage: "Approving sends the request to the Budget Section for the Certificate of Availability of Funds (CAF).",
      successMessage: "PR approved. The Budget Section has been asked to issue the CAF.",
      patch: (_record, context) => ({ approvedAt: context.at, approvedByName: context.actorName }),
      notify: { roleCodes: ["budget_officer"], title: "PR approved — CAF requested" },
    },
    {
      code: "return",
      label: "Return for correction",
      from: ["submitted", "endorsed"],
      to: "returned",
      permission: "procurement.pr.return",
      variant: "secondary",
      requiresReason: true,
      reasonLabel: "What needs to be corrected",
      forbidSameActorAs: ["submit", "resubmit"],
      successMessage: "Purchase request returned to the end user.",
      patch: (_record, context) => ({ returnReason: context.reason }),
      notify: { roleCodes: ["end_user"], title: "Purchase request returned for correction" },
    },
    {
      code: "reject",
      label: "Reject PR",
      from: ["endorsed"],
      to: "rejected",
      permission: "procurement.pr.reject",
      variant: "danger",
      requiresReason: true,
      reasonLabel: "Reason for rejection",
      forbidSameActorAs: ["submit", "resubmit"],
      successMessage: "Purchase request rejected.",
      patch: (_record, context) => ({ rejectReason: context.reason }),
      notify: { roleCodes: ["end_user", "division_head"], title: "Purchase request rejected" },
    },
  ],
});

// ---------------------------------------------------------------------------
// Procurement activity: method_pending → method_approved → preparation → posted → receiving
// Later stages (opened … closed, failed) are recorded by Bidding, Award and Contracts.
// ---------------------------------------------------------------------------

/** Stages from which an activity can be suspended or cancelled. */
export const ACTIVE_STAGES: ActivityStage[] = [
  "method_pending",
  "method_approved",
  "preparation",
  "posted",
  "receiving",
  "opened",
  "evaluating",
  "post_qualifying",
  "recommended",
  "hope_approved",
  "noa_issued",
];

export const ACTIVITY_STAGES: ActivityStage[] = ["caf_issued", ...ACTIVE_STAGES, "contracted", "ntp_issued", "closed", "suspended", "failed", "cancelled"];

/** Stages this module moves an activity through. */
export const FRONT_HALF_STAGES: ActivityStage[] = ["method_pending", "method_approved", "preparation", "posted", "receiving"];

/** Pseudo-state: resuming returns an activity to the stage it was suspended from. */
export const RESUME_TARGET = "previous";

const TERMINAL: ActivityStage[] = ["closed", "failed", "cancelled"];

const activityStates: Record<string, WorkflowStateDef> = Object.fromEntries(
  ACTIVITY_STAGES.map((stage) => [
    stage,
    {
      label: STAGES[stage].label,
      tone: STAGES[stage].tone,
      description:
        stage === "suspended"
          ? "Downstream steps are halted — for example by a protest or a pending BAC review. The recorded reason explains why."
          : STAGES[stage].description,
      terminal: TERMINAL.includes(stage),
    },
  ]),
);

activityStates[RESUME_TARGET] = {
  label: "Stage before suspension",
  tone: "neutral",
  description: "Resuming returns the activity to the stage it was suspended from.",
};

/** Calendar events that must be set before an opportunity is published. */
export function requiredBeforePosting(activity: ProcurementActivity): CalendarEventType[] {
  return activity.modeCode === "competitive_bidding" ? ["posting", "prebid", "deadline", "opening"] : ["posting", "deadline", "opening"];
}

export function missingPostingEvents(activity: ProcurementActivity): CalendarEventType[] {
  return requiredBeforePosting(activity).filter((type) => !activity.calendar.some((event) => event.type === type && event.status !== "cancelled"));
}

function publishGate(activity: ProcurementActivity): string | null {
  const missing = missingPostingEvents(activity);

  if (missing.length > 0) {
    return `Set the ${missing.map((type) => EVENT_TYPES[type].label.toLowerCase()).join(", ")} in the Calendar of Activities before publishing.`;
  }

  const posting = activity.calendar.find((event) => event.type === "posting" && event.status !== "cancelled");
  const deadline = activity.calendar.find((event) => event.type === "deadline" && event.status !== "cancelled");

  if (posting && deadline && manilaDate(deadline.plannedAt) <= manilaDate(posting.plannedAt)) {
    return "The bid deadline must fall after the posting date.";
  }

  if (!activity.postings.some((entry) => entry.channel === "philgeps" && entry.reference)) {
    return "Record the PhilGEPS posting reference (recorded by staff) under Postings & bulletins before publishing.";
  }

  return null;
}

function intakeGate(activity: ProcurementActivity): string | null {
  if (!activity.bidDeadline) {
    return "Set the bid submission deadline in the Calendar of Activities first.";
  }

  if (daysFromToday(activity.bidDeadline) < 0) {
    return "The bid deadline has passed. Issue a bid bulletin with a new deadline before opening bid intake.";
  }

  return null;
}

const MAIN_ACTIONS: WorkflowActionDef<ProcurementActivity>[] = [
  {
    code: "approve_mode",
    label: "Approve procurement mode",
    from: ["method_pending"],
    to: "method_approved",
    permission: "procurement.mode.approve",
    requiresReason: true,
    reasonLabel: "Written justification",
    successMessage: "Procurement mode approved and recorded.",
    patch: (record, context) => {
      const option = modeOption(record.mode.selectedCode ?? record.mode.recommendation.code);

      return {
        modeCode: option?.code,
        modeLabel: option?.label,
        mode: {
          ...record.mode,
          decidedCode: option?.code,
          decidedLabel: option?.label,
          justification: context.reason,
          decidedAt: context.at,
          decidedById: context.actorId,
          decidedByName: context.actorName,
        },
      };
    },
    notify: { roleCodes: ["bac_secretariat", "procurement_officer"], title: "Procurement mode approved — set the Calendar of Activities" },
  },
  {
    code: "start_preparation",
    label: "Start preparation",
    from: ["method_approved"],
    to: "preparation",
    permission: "procurement.activity.open",
    confirmMessage:
      "The activity moves to Preparation. If no calendar exists yet, a draft Calendar of Activities is created from the standard timeline (day counts pending validation). Adjust the dates in the Calendar tab before publishing.",
    successMessage: "Preparation started. Review the draft Calendar of Activities.",
    patch: (record, context) => {
      if (record.calendar.length > 0) {
        return {};
      }

      const calendar = buildStandardCalendar(addDays(DEMO_TODAY, 7), record.modeCode, `cal-${record.id}-${context.at.replace(/\D/g, "")}`);

      return { calendar, ...keyDatesFrom(calendar) };
    },
  },
  {
    code: "publish",
    label: "Publish opportunity",
    from: ["preparation"],
    to: "posted",
    permission: "procurement.posting.publish",
    guard: publishGate,
    successMessage: "Opportunity published. It is now listed on the BPMS opportunities page.",
    patch: (record) => {
      const philgeps = record.postings.filter((posting) => posting.channel === "philgeps");
      const latest = philgeps[philgeps.length - 1];

      return { postedAt: latest?.postedOn, philgepsRef: latest?.reference };
    },
    notify: { roleCodes: ["bac_chair", "bac_member", "twg_evaluator"], title: "Procurement opportunity posted" },
  },
  {
    code: "open_intake",
    label: "Open bid intake",
    from: ["posted"],
    to: "receiving",
    permission: "procurement.posting.publish",
    guard: intakeGate,
    confirmMessage: "Suppliers can submit sealed bids until the deadline. Bid contents stay sealed until the authorised opening.",
    successMessage: "Bid intake is open.",
  },
  {
    code: "resume",
    label: "Resume activity",
    from: ["suspended"],
    to: RESUME_TARGET,
    permission: "procurement.activity.resume",
    requiresReason: true,
    reasonLabel: "Basis for resuming",
    confirmMessage: "The activity returns to the stage it was suspended from.",
  },
];

const EXCEPTION_ACTIONS: WorkflowActionDef<ProcurementActivity>[] = [
  {
    code: "suspend",
    label: "Suspend activity",
    from: ACTIVE_STAGES,
    to: "suspended",
    permission: "procurement.activity.suspend",
    variant: "secondary",
    requiresReason: true,
    reasonLabel: "Reason for suspension",
    confirmMessage: "Downstream steps stop until the activity is resumed. Suppliers are not notified automatically — issue a bid bulletin if the schedule changes.",
    successMessage: "Activity suspended.",
    patch: (record, context) => ({ suspendedFrom: record.status, suspendReason: context.reason, suspendedAt: context.at }),
    notify: { roleCodes: ["bac_chair", "hope"], title: "Procurement activity suspended" },
  },
  {
    code: "cancel",
    label: "Cancel activity",
    from: [...ACTIVE_STAGES, "suspended"],
    to: "cancelled",
    permission: "procurement.activity.cancel",
    variant: "danger",
    requiresReason: true,
    reasonLabel: "Reason for cancellation",
    successMessage: "Activity cancelled. The reason is recorded permanently.",
    patch: (record, context) => ({
      cancelledFrom: record.status === "suspended" ? record.suspendedFrom : record.status,
      cancelReason: context.reason,
      cancelledAt: context.at,
    }),
    notify: { roleCodes: ["bac_secretariat", "budget_officer", "hope"], title: "Procurement activity cancelled" },
  },
];

/**
 * Registered with the record source (work queue, search, admin catalogue):
 * main-path actions only, so exception actions do not put every activity in
 * every Secretariat and Chairperson queue.
 */
export const activityWorkflow = defineWorkflow<ProcurementActivity>({
  id: "procurement.activity",
  name: "Procurement activity — mode decision to bid intake",
  entityLabel: "Procurement activity",
  collection: "procurementActivities",
  states: activityStates,
  actions: PROCUREMENT_FROM_API ? API_ACTIVITY_ACTIONS.filter((action) => action.code !== "cancel") : MAIN_ACTIONS,
});

/** Used on the activity page: the main path plus suspend and cancel. */
export const activityDetailWorkflow = defineWorkflow<ProcurementActivity>({
  ...activityWorkflow,
  actions: PROCUREMENT_FROM_API ? API_ACTIVITY_ACTIONS : [...MAIN_ACTIONS, ...EXCEPTION_ACTIONS],
});

/**
 * The generic action buttons of the activity page's side panel. The mode
 * decision is recorded in its own tab (mode choice plus written justification)
 * and resuming restores the exact stage the activity was suspended from, so
 * both are rendered by dedicated controls that still use this workflow's rules.
 */
export const activityPanelWorkflow = defineWorkflow<ProcurementActivity>({
  ...activityWorkflow,
  actions: PROCUREMENT_FROM_API ? API_ACTIVITY_ACTIONS.filter((action) => action.code !== "approve_mode") : [...MAIN_ACTIONS, ...EXCEPTION_ACTIONS].filter((action) => action.code !== "approve_mode" && action.code !== "resume"),
});

