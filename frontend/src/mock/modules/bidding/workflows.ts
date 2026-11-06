import { PROCUREMENT_FROM_API } from "@/config/env";
import { formatDateTime } from "@/lib/format";
import { supplierName } from "@/mock/directory";
import { defineWorkflow, type WorkflowActionDef } from "@/mock/workflow";
import { SAMPLE_QUORUM } from "./constants";
import {
  biddersInContention,
  bidderStanding,
  computeRanking,
  deadlinePassed,
  pendingCompleteness,
  pendingFinancial,
  pendingTechnical,
  postQualFailedItems,
  postQualPending,
  presentCount,
  quorumMet,
  videoSatisfied,
} from "./rules";
import type { MockRecord } from "@/mock/types";
import type { BidEvaluation, BidOpening, BidProtest, BidSubmission, PostQualification } from "./types";

function names(list: Array<{ supplierId: string }>): string {
  return list.map((item) => supplierName(item.supplierId)).join(", ");
}

/** Sealed bid submissions: status only changes through the opening and evaluation, never directly. */
export const submissionWorkflow = defineWorkflow<BidSubmission>({
  id: "bidding.submission",
  name: "Sealed bid submission",
  entityLabel: "Bid submission",
  collection: "bidSubmissions",
  states: {
    submitted: { label: "Sealed", tone: "info", description: "Received with a receipt and hash. Contents are unreadable until the authorised opening." },
    opened: { label: "Opened", tone: "info", description: "Opened at the authorised opening; the amount was read and recorded." },
    responsive: { label: "Responsive", tone: "success", description: "Passed completeness and technical evaluation, within the ABC." },
    non_responsive: { label: "Non-responsive", tone: "danger", description: "Failed the technical evaluation on at least one specification." },
    disqualified: { label: "Disqualified", tone: "danger", description: "Incomplete, over the ABC, or post-disqualified — reason recorded." },
    withdrawn: { label: "Withdrawn", tone: "neutral", description: "Withdrawn by written notice before the deadline; returned unopened.", terminal: true },
  },
  actions: [],
});

/** Bid opening per activity (docs/diagrams/03 Part B, FR-BID-002/004). */
export const openingWorkflow = defineWorkflow<BidOpening>({
  id: "bidding.opening",
  name: "Bid opening",
  entityLabel: "Bid opening",
  collection: "bidOpenings",
  states: {
    scheduled: { label: "Scheduled", tone: "info", description: "Sealed intake is open until the deadline. Submissions stay sealed; only their metadata is visible." },
    intake_closed: { label: "Intake closed", tone: "info", description: "The deadline has passed. Submissions are immutable and still sealed, awaiting the authorised opening." },
    opened: { label: "Bids opened", tone: "success", description: "Authorised opening completed. Amounts were read and recorded; evaluation continues under Evaluations.", terminal: true },
    failed: { label: "Failed — no bids", tone: "danger", description: "Declared a failed procurement at opening. All proceedings are preserved.", terminal: true },
  },
  actions: [
    {
      code: "close_intake",
      label: "Close bid intake",
      from: ["scheduled"],
      to: "intake_closed",
      permission: "bidding.intake.close",
      confirmTitle: "Close bid intake?",
      confirmMessage: "The closing timestamp is preserved and every received submission becomes immutable. Late submissions will be refused with their timestamp recorded.",
      successMessage: "Bid intake closed. Submissions are now immutable.",
      guard: (record) => (deadlinePassed(record) ? null : `The bid deadline (${formatDateTime(record.bidDeadline)}) has not passed. Intake stays open until then.`),
      patch: (_record, context) => ({ intakeClosedAt: context.at }),
      notify: { roleCodes: ["bac_chair", "bac_member"], title: "Bid intake closed — ready for the authorised opening" },
    },
    {
      code: "open_bids",
      label: "Open bids",
      from: ["intake_closed"],
      to: "opened",
      permission: "bidding.opening.execute",
      confirmTitle: "Open the sealed bids?",
      confirmMessage: "The sealed bids will be decrypted and read in the presence of the quorum and the observers. The opening is recorded permanently with the time, the authorisers and the observers.",
      successMessage: "Bids opened. Amounts have been read and recorded.",
      guard: (record) => {
        const issues: string[] = [];

        if ((record.receivedCount ?? 0) === 0) {
          issues.push("No bids were received — declare a failed procurement instead.");
        }

        if (record.roster) {
          // Connected mode: the backend's own quorum, observer and video checks (configured rules).
          issues.push(...(record.gateProblems ?? []));
        } else {
          if (!quorumMet(record)) {
            issues.push(`Quorum not met: ${presentCount(record)} of ${SAMPLE_QUORUM.of} BAC members present; at least ${SAMPLE_QUORUM.required} required (pending BRHMC confirmation).`);
          }

          if (!videoSatisfied(record)) {
            issues.push("Record the video evidence reference first — required by the current configuration (pending BRHMC, DR-6).");
          }
        }

        return issues.length > 0 ? issues.join(" ") : null;
      },
      patch: (_record, context) => ({ openedAt: context.at, openedBy: context.actorName, recordVersion: 1 }),
      notify: { roleCodes: ["twg_evaluator", "bac_secretariat"], title: "Bids opened — evaluation can start" },
    },
    {
      code: "declare_failed",
      label: "Declare failed (no bids)",
      from: ["intake_closed"],
      to: "failed",
      permission: "bidding.failed.declare",
      variant: "danger",
      requiresReason: true,
      reasonLabel: "Reason for declaring a failed procurement",
      confirmTitle: "Declare a failed procurement?",
      confirmMessage: "Use this only when no bids were received. The BAC Secretariat then prepares the applicable next procedure.",
      successMessage: "Failed procurement declared and recorded.",
      guard: (record) =>
        (record.receivedCount ?? 0) > 0
          ? `${record.receivedCount} sealed bid${record.receivedCount === 1 ? " was" : "s were"} received. Open and evaluate them; a failure after evaluation is declared from the evaluation record.`
          : null,
      patch: (_record, context) => ({ failedAt: context.at, failureReason: context.reason }),
      notify: { roleCodes: ["bac_secretariat", "hope"], title: "Procurement declared failed at opening" },
    },
  ],
});

/**
 * The actions of a workflow in connected mode: steps the backend does not have
 * are dropped, and an action may start from other states.
 */
function connectedActions<R extends MockRecord>(actions: WorkflowActionDef<R>[], connected: { drop?: string[]; from?: Record<string, string[]> }): WorkflowActionDef<R>[] {
  if (!PROCUREMENT_FROM_API) {
    return actions;
  }

  return actions.filter((action) => !(connected.drop ?? []).includes(action.code)).map((action) => (connected.from?.[action.code] ? { ...action, from: connected.from[action.code] } : action));
}

/** Connected-mode evaluation actions: start, record the ranking, or declare a failure — each a backend step. */
const CONNECTED_EVALUATION_ACTIONS: WorkflowActionDef<BidEvaluation>[] = [
  {
    code: "start_evaluation",
    label: "Start evaluation",
    from: ["opened"],
    to: "completeness",
    permission: "bidding.completeness.record",
    confirmMessage: "The activity moves to evaluation. Completeness and eligibility findings can then be recorded for each opened bid.",
    successMessage: "Evaluation started. Record the completeness and eligibility findings.",
  },
  {
    code: "record_ranking",
    label: "Record ranking",
    from: ["completed"],
    to: "ranked",
    permission: "bidding.ranking.record",
    confirmMessage:
      "The responsive bids are recorded in the order shown on the Ranking tab, by calculated price. The system checks that the evaluation method is configured; post-qualification of the rank 1 bidder then starts.",
    successMessage: "Ranking recorded. Post-qualification of the rank 1 bidder has started.",
    guard: (record) => {
      if (!record.abstractGeneratedAt) {
        return "Generate the Bid Abstract first (BAC Secretariat).";
      }

      if (record.abstractStale) {
        return "A finding changed after the Bid Abstract was generated. Generate it again first.";
      }

      return computeRanking(record).length === 0 ? "No responsive bid to rank." : null;
    },
  },
  {
    code: "declare_failed",
    label: "Declare failed procurement",
    from: ["completeness", "technical", "financial", "completed", "ranked"],
    to: "failed",
    permission: "bidding.failed.declare",
    variant: "danger",
    requiresReason: true,
    reasonLabel: "Reason for declaring a failed procurement",
    successMessage: "Failed procurement declared and recorded.",
    guard: (record) => {
      const remaining = biddersInContention(record);

      return remaining > 0
        ? `${remaining} bidder${remaining === 1 ? " remains" : "s remain"} in contention. A failure is declared only when no bidder remains — the next-ranked bidder is always considered first.`
        : null;
    },
  },
];

/** Evaluation per activity: completeness → technical → financial → completed → ranked (FR-BID-005…007). */
export const evaluationWorkflow = defineWorkflow<BidEvaluation>({
  id: "bidding.evaluation",
  name: "Bid evaluation",
  entityLabel: "Bid evaluation",
  collection: "bidEvaluations",
  states: {
    opened: { label: "Bids opened", tone: "info", description: "The bids are open and read. The evaluation starts when the BAC Secretariat or the TWG starts it on the activity." },
    completeness: { label: "Completeness check", tone: "info", description: "Checking each opened bid for the required documents. Original supplier files are never altered." },
    technical: { label: "Technical evaluation", tone: "info", description: "The TWG records pass or fail against every specification, with notes." },
    financial: { label: "Financial evaluation", tone: "info", description: "The TWG records the calculated bid price, including arithmetic corrections." },
    completed: { label: "Evaluation completed", tone: "info", description: "Completed by the BAC Chairperson. The Bid Abstract and the ranking are recorded next." },
    ranked: { label: "Ranked — post-qualification", tone: "info", description: "Ranking recorded (lowest calculated responsive bid first). Post-qualification proceeds in rank order." },
    failed: { label: "Failed procurement", tone: "danger", description: "No bidder remained in contention. Declared failed with a recorded reason.", terminal: true },
  },
  // Connected mode: the stage follows the recorded findings, so there are no "close stage" steps.
  actions: PROCUREMENT_FROM_API ? CONNECTED_EVALUATION_ACTIONS : [
    {
      code: "close_completeness",
      label: "Close completeness check",
      from: ["completeness"],
      to: "technical",
      permission: "bidding.completeness.record",
      successMessage: "Completeness check closed. Technical evaluation can start.",
      guard: (record) => {
        const pending = pendingCompleteness(record);

        return pending.length > 0 ? `Record completeness findings for every bidder first (pending: ${names(pending)}).` : null;
      },
      notify: { roleCodes: ["twg_evaluator"], title: "Completeness check closed — technical evaluation can start" },
    },
    {
      code: "submit_technical",
      label: "Submit technical results",
      from: ["technical"],
      to: "financial",
      permission: "bidding.evaluation.record",
      successMessage: "Technical evaluation submitted. Financial evaluation can start.",
      guard: (record) => {
        const pending = pendingTechnical(record);

        return pending.length > 0 ? `Technical results are still pending for ${names(pending)}.` : null;
      },
      notify: { roleCodes: ["twg_evaluator", "bac_secretariat"], title: "Technical evaluation closed — record the financial evaluation" },
    },
    {
      code: "complete_evaluation",
      label: "Complete evaluation",
      from: ["financial"],
      to: "completed",
      permission: "bidding.evaluation.complete",
      forbidSameActorAs: ["submit_technical"],
      successMessage: "Evaluation completed. The Bid Abstract can now be generated.",
      guard: (record) => {
        const pending = pendingFinancial(record);

        if (pending.length > 0) {
          return `Calculated bid prices are still pending for ${names(pending)}.`;
        }

        const responsive = record.bidders.filter((bidder) => bidderStanding(bidder, record.abc) === "responsive");

        return responsive.length === 0 ? "No responsive bid remains — declare a failed procurement instead." : null;
      },
      notify: { roleCodes: ["bac_secretariat"], title: "Evaluation completed — generate the Bid Abstract" },
    },
    {
      code: "record_ranking",
      label: "Record ranking",
      from: ["completed"],
      to: "ranked",
      permission: "bidding.ranking.record",
      confirmMessage: "The lowest calculated responsive bid is ranked first. Post-qualification of the rank 1 bidder starts immediately.",
      successMessage: "Ranking recorded. Post-qualification of the rank 1 bidder has started.",
      guard: (record) => {
        if (!record.abstractGeneratedAt) {
          return "Generate the Bid Abstract first (BAC Secretariat).";
        }

        return computeRanking(record).length === 0 ? "No responsive bid to rank." : null;
      },
      patch: (record, context) => ({
        ranking: computeRanking(record).map((entry, index) => (index === 0 ? { ...entry, postQual: "in_progress" as const } : entry)),
        rankedAt: context.at,
        rankedBy: context.actorName,
      }),
      notify: { roleCodes: ["twg_evaluator"], title: "Ranking recorded — post-qualify the rank 1 bidder" },
    },
    {
      code: "declare_failed",
      label: "Declare failed procurement",
      from: ["completeness", "technical", "financial", "completed", "ranked"],
      to: "failed",
      permission: "bidding.failed.declare",
      variant: "danger",
      requiresReason: true,
      reasonLabel: "Reason for declaring a failed procurement",
      successMessage: "Failed procurement declared and recorded.",
      guard: (record) => {
        const remaining = biddersInContention(record);

        return remaining > 0
          ? `${remaining} bidder${remaining === 1 ? " remains" : "s remain"} in contention. A failure is declared only when no bidder remains — the next-ranked bidder is always considered first.`
          : null;
      },
      patch: (_record, context) => ({ failedAt: context.at, failureReason: context.reason }),
      notify: { roleCodes: ["bac_secretariat", "hope"], title: "Procurement declared failed after evaluation" },
    },
  ],
});

/** Post-qualification per bidder, in rank order (FR-BID-008). */
export const postQualWorkflow = defineWorkflow<PostQualification>({
  id: "bidding.postqual",
  name: "Post-qualification",
  entityLabel: "Post-qualification",
  collection: "postQualifications",
  // Connected mode: saving the findings readies the record for the decision; the backend has no submit or return step.
  states: {
    in_progress: { label: "In progress", tone: "info", description: "The TWG is verifying legal, technical and financial documents and conducting site and stock verification." },
    for_decision: { label: PROCUREMENT_FROM_API ? "For decision" : "Findings submitted", tone: "info", description: "The TWG findings are with the BAC Chairperson for the pass or fail decision." },
    passed: { label: "Passed", tone: "success", description: "Post-qualified. The BAC may prepare its award recommendation, unless a protest is unresolved.", terminal: true },
    failed: { label: "Failed", tone: "danger", description: "Post-disqualified with a recorded reason. The next-ranked bidder is post-qualified.", terminal: true },
  },
  actions: connectedActions<PostQualification>([

    {
      code: "submit_findings",
      label: "Submit findings to the BAC Chair",
      from: ["in_progress"],
      to: "for_decision",
      permission: "bidding.postqual.conduct",
      successMessage: "Findings submitted for the BAC Chairperson's decision.",
      guard: (record) => {
        const pending = postQualPending(record);

        return pending > 0 ? `Assess every checklist item first (${pending} pending).` : null;
      },
      notify: { roleCodes: ["bac_chair"], title: "Post-qualification findings ready for decision" },
    },
    {
      code: "return_findings",
      label: "Return to TWG",
      from: ["for_decision"],
      to: "in_progress",
      permission: "bidding.postqual.decide",
      variant: "secondary",
      requiresReason: true,
      reasonLabel: "What should the TWG verify further?",
      successMessage: "Returned to the TWG for further verification.",
      notify: { roleCodes: ["twg_evaluator"], title: "Post-qualification returned for further verification" },
    },
    {
      code: "pass",
      label: "Declare passed",
      from: ["for_decision"],
      to: "passed",
      permission: "bidding.postqual.decide",
      forbidSameActorAs: ["submit_findings"],
      confirmMessage: "The bidder is declared post-qualified. The BAC may then prepare its award recommendation in the Award module.",
      successMessage: "Post-qualification passed.",
      guard: (record) => {
        const failed = postQualFailedItems(record);

        return failed > 0 ? `${failed} checklist item${failed === 1 ? "" : "s"} failed. Declare a failure with the reason, or return the findings to the TWG.` : null;
      },
      patch: (_record, context) => ({ decidedAt: context.at, decidedBy: context.actorName }),
      notify: { roleCodes: ["bac_secretariat"], title: "Post-qualification passed — award recommendation may be prepared" },
    },
    {
      code: "fail",
      label: "Declare failed",
      from: ["for_decision"],
      to: "failed",
      permission: "bidding.postqual.decide",
      variant: "danger",
      requiresReason: true,
      reasonLabel: "Reason for post-disqualification",
      forbidSameActorAs: ["submit_findings"],
      successMessage: "Post-qualification failed. The next-ranked bidder will be post-qualified.",
      patch: (_record, context) => ({ decidedAt: context.at, decidedBy: context.actorName, decisionReason: context.reason }),
      notify: { roleCodes: ["twg_evaluator", "bac_secretariat"], title: "Post-qualification failed — next-ranked bidder to be post-qualified" },
    },
  ], { drop: ["submit_findings", "return_findings"] }),
});

/** Protests and motions for reconsideration (FR-BID-009). */
export const protestWorkflow = defineWorkflow<BidProtest>({
  id: "bidding.protest",
  name: "Protest / motion for reconsideration",
  entityLabel: "Protest / MR",
  collection: "bidProtests",
  states: {
    filed: { label: "Filed", tone: "warning", description: "Recorded by the BAC Secretariat. The award recommendation for this activity is blocked." },
    under_review: { label: "Under review", tone: "info", description: "Taken up for review. Award steps for this activity remain suspended." },
    resolved: { label: "Resolved", tone: "success", description: "Decision recorded with its basis. This protest no longer blocks the award.", terminal: true },
  },
  actions: connectedActions<BidProtest>([
    {
      code: "take_up",
      label: "Take up for review",
      from: ["filed"],
      to: "under_review",
      permission: "bidding.protest.resolve",
      successMessage: "Protest taken up for review.",
      notify: { roleCodes: ["legal_officer"], title: "Protest under review — legal support requested" },
    },
    {
      code: "grant",
      label: "Grant",
      from: ["under_review"],
      to: "resolved",
      permission: "bidding.protest.resolve",
      requiresReason: true,
      reasonLabel: "Basis of the decision",
      confirmTitle: "Grant this filing?",
      confirmMessage: "The contested finding will be reconsidered. Record the basis of the decision; the evaluation is then corrected through a versioned entry.",
      successMessage: "Granted and resolved.",
      patch: (_record, context) => ({ decision: "granted" as const, decisionReason: context.reason, resolvedAt: context.at, resolvedBy: context.actorName }),
      notify: { roleCodes: ["bac_secretariat"], title: "Protest resolved — granted" },
    },
    {
      code: "deny",
      label: "Deny",
      from: ["under_review"],
      to: "resolved",
      permission: "bidding.protest.resolve",
      variant: "secondary",
      requiresReason: true,
      reasonLabel: "Basis of the decision",
      confirmTitle: "Deny this filing?",
      confirmMessage: "The contested finding stands. Record the basis of the decision; the filing will no longer block the award.",
      successMessage: "Denied and resolved. It no longer blocks the award.",
      patch: (_record, context) => ({ decision: "denied" as const, decisionReason: context.reason, resolvedAt: context.at, resolvedBy: context.actorName }),
      notify: { roleCodes: ["bac_secretariat"], title: "Protest resolved — denied" },
    },
  // Connected mode: a filed protest is decided directly; the backend has no separate "take up" step.
  ], { drop: ["take_up"], from: { grant: ["filed", "under_review"], deny: ["filed", "under_review"] } }),
});
