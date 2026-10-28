import { PLANNING_FROM_API } from "@/config/env";
import { sumAmounts } from "@/lib/decimal";
import { DEMO_TODAY } from "@/mock/clock";
import { getMockState } from "@/mock/store";
import type { MockRecord } from "@/mock/types";
import { defineWorkflow, type WorkflowActionDef, type WorkflowDef } from "@/mock/workflow";
import {
  APP_ACTIONS,
  buildAppItems,
  CALL_ACTIONS,
  computeRanking,
  DBM_ACTIONS,
  dbmReadiness,
  hasCallIssuance,
  isFullyScored,
  PPMP_ACTIONS,
  PROPOSAL_ACTIONS,
  proposalMissing,
  RANKING_ACTIONS,
  roundAmount,
  selectionRoundIds,
} from "./logic";
import type { Bp202Package, BudgetCall, DbmPackage, IndicativeApp, IndicativePpmp, Proposal, RankingEntry, RankingRound } from "./types";

/**
 * Planning workflows. Guards read other planning collections at the moment an
 * action is evaluated (the Budget Call must be open, the HoPE selection must
 * exist, the package components must be ready).
 *
 * The module index refers to these definitions through getters so that this
 * file may import the store without an initialisation cycle.
 */

function read<T>(collection: string): T[] {
  return (getMockState().collections[collection] ?? []) as unknown as T[];
}

/** Same workflow with one action adjusted at run time (e.g. a patch carrying form input). */
export function withAction<R extends MockRecord>(workflow: WorkflowDef<R>, code: string, override: Partial<WorkflowActionDef<R>>): WorkflowDef<R> {
  return { ...workflow, actions: workflow.actions.map((action) => (action.code === code ? { ...action, ...override } : action)) };
}

/* ------------------------------------------------------------------ */

export const budgetCallWorkflow = defineWorkflow<BudgetCall>({
  id: "planning.budget_call",
  name: "Budget Call",
  entityLabel: "Budget Call",
  collection: "budgetCalls",
  states: {
    draft: { label: "Draft", tone: "neutral", description: "Being configured by the Budget Officer. Proponents cannot submit under it yet." },
    open: { label: "Open", tone: "info", description: "Accepting project proposals until the closing date." },
    closed: { label: "Closed", tone: "neutral", description: "No new submissions. Proposals already submitted continue through review.", terminal: true },
  },
  actions: [
    {
      code: "open",
      label: CALL_ACTIONS.open,
      from: ["draft"],
      to: "open",
      permission: "planning.budget_call.open",
      confirmMessage: "Proponents and division heads are notified and can start preparing and submitting proposals under this call.",
      guard: (call) => {
        if (call.instructions.length === 0) return "Add the submission instructions before opening the call.";
        if (call.closesOn <= call.opensOn) return "The closing date must be after the opening date.";
        if (!hasCallIssuance(call)) return "Attach the Budget Call memorandum or policy under Documents before opening the call.";

        // Only one Budget Call is active at a time, whatever its fiscal year.
        const other = read<BudgetCall>("budgetCalls").find((item) => item.id !== call.id && item.status === "open");

        return other ? `${other.title} (${other.number}) is still open. Close it before opening this call.` : null;
      },
      patch: (_call, context) => ({ openedAt: context.at }),
      notify: { roleCodes: ["end_user", "division_head"], title: "Budget Call open for submissions" },
      successMessage: "Budget Call opened. Proponents have been notified.",
    },
    {
      code: "close",
      label: CALL_ACTIONS.close,
      from: ["open"],
      to: "closed",
      permission: "planning.budget_call.close",
      variant: "secondary",
      confirmMessage: "Drafts and returned proposals can no longer be submitted under this call. Proposals already submitted continue through review.",
      patch: (_call, context) => ({ closedAt: context.at }),
      notify: { roleCodes: ["end_user", "division_head"], title: "Budget Call closed" },
      successMessage: "Budget Call closed.",
    },
  ],
});

/* ------------------------------------------------------------------ */

function submissionGate(proposal: Proposal): string | null {
  const missing = proposalMissing(proposal);

  if (missing.length > 0) {
    return `Complete these first: ${missing.join(", ")}.`;
  }

  const call = read<BudgetCall>("budgetCalls").find((item) => item.id === proposal.budgetCallId);

  if (!call || call.status !== "open") {
    return `${call?.title ?? "The Budget Call"} is not open for submissions.`;
  }

  return null;
}

export const proposalWorkflow = defineWorkflow<Proposal>({
  id: "planning.proposal",
  name: "Project proposal review",
  entityLabel: "Project proposal",
  collection: "proposals",
  states: {
    draft: { label: "Draft", tone: "neutral", description: "Being prepared by the proponent. Complete every planning section, then submit." },
    submitted: { label: "Submitted", tone: "info", description: "Awaiting endorsement by the Division Head." },
    endorsed: { label: "Endorsed", tone: "info", description: "Endorsed by the division; awaiting the Budget Officer's review and approval." },
    approved: { label: "Approved", tone: "success", description: "Approved. Eligible for the Indicative PPMP and the ranking round.", terminal: true },
    returned: { label: "Returned", tone: "warning", description: "Returned to the proponent with a reason. Correct and resubmit while the Budget Call is open." },
    rejected: { label: "Rejected", tone: "danger", description: "Rejected with a recorded reason. Kept for the record; not used downstream.", terminal: true },
  },
  actions: [
    {
      code: "submit",
      label: PROPOSAL_ACTIONS.submit,
      from: ["draft"],
      to: "submitted",
      permission: "planning.proposal.submit",
      confirmMessage: "The proposal is sent to your Division Head for endorsement. You cannot edit it while it is under review.",
      guard: submissionGate,
      patch: (_proposal, context) => ({ submittedAt: context.at }),
      notify: { roleCodes: ["division_head"], title: "Proposal awaiting endorsement" },
      successMessage: "Proposal submitted for endorsement.",
    },
    {
      code: "resubmit",
      label: PROPOSAL_ACTIONS.resubmit,
      from: ["returned"],
      to: "submitted",
      permission: "planning.proposal.submit",
      confirmMessage: "The corrected proposal goes back to your Division Head. The earlier return and its reason stay in the history.",
      guard: submissionGate,
      patch: (_proposal, context) => ({ submittedAt: context.at }),
      notify: { roleCodes: ["division_head"], title: "Corrected proposal awaiting endorsement" },
      successMessage: "Proposal resubmitted for endorsement.",
    },
    {
      code: "endorse",
      label: PROPOSAL_ACTIONS.endorse,
      from: ["submitted"],
      to: "endorsed",
      permission: "planning.proposal.endorse",
      forbidSameActorAs: ["submit", "resubmit"],
      confirmMessage: "The proposal moves to the Budget Officer for review and approval.",
      patch: (_proposal, context) => ({ endorsedAt: context.at }),
      notify: { roleCodes: ["budget_officer"], title: "Proposal endorsed — awaiting budget approval" },
      successMessage: "Proposal endorsed.",
    },
    {
      code: "approve",
      label: PROPOSAL_ACTIONS.approve,
      from: ["endorsed"],
      to: "approved",
      permission: "planning.proposal.approve",
      forbidSameActorAs: ["submit", "resubmit", "endorse"],
      confirmMessage: "The proposal becomes eligible for the Indicative PPMP and the ranking round. Approval does not mean it will be selected or funded.",
      patch: (_proposal, context) => ({ approvedAt: context.at }),
      successMessage: "Proposal approved.",
    },
    {
      code: "return",
      label: PROPOSAL_ACTIONS.return,
      from: ["submitted", "endorsed"],
      to: "returned",
      permission: "planning.proposal.return",
      variant: "secondary",
      requiresReason: true,
      reasonLabel: "What needs to be corrected?",
      forbidSameActorAs: ["submit", "resubmit", "endorse"],
      confirmMessage: "The proponent can correct and resubmit while the Budget Call is open. The version you are returning stays in the history.",
      successMessage: "Proposal returned to the proponent.",
    },
    {
      code: "reject",
      label: PROPOSAL_ACTIONS.reject,
      from: ["submitted", "endorsed"],
      to: "rejected",
      permission: "planning.proposal.reject",
      variant: "danger",
      requiresReason: true,
      reasonLabel: "Reason for rejection",
      forbidSameActorAs: ["submit", "resubmit", "endorse"],
      successMessage: "Proposal rejected.",
    },
  ],
});

/* ------------------------------------------------------------------ */

export const ppmpWorkflow = defineWorkflow<IndicativePpmp>({
  id: "planning.ppmp",
  name: "Indicative PPMP",
  entityLabel: "Indicative PPMP",
  collection: "indicativePpmps",
  states: {
    draft: { label: "Draft", tone: "neutral", description: "Being assembled from approved proposals. Lines can still be refreshed." },
    consolidated: { label: "Consolidated", tone: "success", description: "Consolidated and read-only. Any change needs a controlled revision (a new version)." },
    superseded: { label: "Superseded", tone: "neutral", description: "Replaced by a newer version. Kept unchanged for the record.", terminal: true },
  },
  actions: [
    {
      code: "consolidate",
      label: PPMP_ACTIONS.consolidate,
      from: ["draft"],
      to: "consolidated",
      permission: "planning.ppmp.consolidate",
      agencyWideOnly: (ppmp) => ppmp.scope === "agency",
      confirmMessage: "This version becomes read-only. Later changes need a controlled revision.",
      guard: (ppmp) => {
        if (ppmp.lines.length === 0) return "There are no lines yet. Refresh the lines from approved proposals first.";

        if (ppmp.scope !== "agency") {
          const proposals = read<Proposal>("proposals");
          const stale = ppmp.lines.filter((line) => proposals.find((proposal) => proposal.id === line.proposalId)?.status !== "approved");

          return stale.length > 0 ? `${stale.length} line(s) come from proposals that are no longer approved. Refresh the lines.` : null;
        }

        const drafts = read<IndicativePpmp>("indicativePpmps").filter((item) => item.fiscalYear === ppmp.fiscalYear && item.scope === "division" && item.status === "draft");

        return drafts.length > 0 ? `Consolidate the division PPMPs first: ${drafts.map((item) => item.number).join(", ")}.` : null;
      },
      patch: (ppmp, context) => ({ consolidatedAt: context.at, consolidatedByName: context.actorName, totalAmount: sumAmounts(ppmp.lines.map((line) => line.amount)) }),
      notify: { roleCodes: ["budget_officer", "bac_secretariat"], title: "Indicative PPMP consolidated" },
      successMessage: "Indicative PPMP consolidated.",
    },
    {
      code: "revise",
      label: PPMP_ACTIONS.revise,
      from: ["consolidated"],
      to: "superseded",
      permission: "planning.ppmp.revise",
      variant: "secondary",
      requiresReason: true,
      reasonLabel: "Reason for the revision",
      confirmTitle: "Create a controlled revision?",
      confirmMessage: "This version is kept unchanged and marked superseded. A new draft version is created with the same lines for you to change.",
      guard: (ppmp) => {
        if (ppmp.fiscalYear <= Number(DEMO_TODAY.slice(0, 4))) {
          return `FY ${ppmp.fiscalYear} is already under way. Changes are made in the Final PPMP and, where needed, a Supplemental APP.`;
        }

        return read<IndicativePpmp>("indicativePpmps").some((item) => item.previousVersionId === ppmp.id) ? "A newer version already exists." : null;
      },
      patch: (_ppmp, context) => ({ supersededAt: context.at }),
      successMessage: "Revision started.",
    },
  ],
});

/* ------------------------------------------------------------------ */

/** Backend ranking (BRHMC answers B2a, B2d): the HoPE enters a rank per project; no two projects share a rank. */
const API_RANKING_ACTIONS: WorkflowActionDef<RankingRound>[] = [
  {
    code: "complete",
    label: RANKING_ACTIONS.complete,
    from: ["scoring"],
    to: "completed",
    permission: "planning.ranking.complete",
    confirmMessage: "The order is frozen and can no longer change. The selection is recorded next.",
    guard: (round) => {
      const missing = round.entries.filter((entry) => !entry.rank).length;

      if (missing > 0) return `Enter a rank for every project first — ${missing} without a rank.`;

      const ranks = round.entries.map((entry) => entry.rank);

      return new Set(ranks).size !== ranks.length ? "Two projects share a rank. Each project needs its own rank." : null;
    },
    successMessage: "Ranking completed.",
  },
];

export const rankingWorkflow = defineWorkflow<RankingRound>({
  id: "planning.ranking",
  name: "Project ranking and HoPE selection",
  entityLabel: "Ranking round",
  collection: "rankingRounds",
  states: {
    draft: { label: "Draft", tone: "neutral", description: "Criteria configured and eligible projects listed. Scoring has not started." },
    scoring: PLANNING_FROM_API
      ? { label: "Ranking", tone: "info", description: "The HoPE records the rank of each project. Two projects cannot share a rank." }
      : { label: "Scoring", tone: "info", description: "Authorised ranking users are recording scores against the criteria." },
    completed: { label: "Awaiting HoPE selection", tone: "info", description: "Ranking completed. The HoPE reviews the ranked list and records the selection." },
    selection_recorded: { label: "Selection recorded", tone: "success", description: "The HoPE's selection is recorded. Selected and non-selected projects are both preserved.", terminal: true },
  },
  actions: PLANNING_FROM_API ? API_RANKING_ACTIONS : [
    {
      code: "start_scoring",
      label: RANKING_ACTIONS.start_scoring,
      from: ["draft"],
      to: "scoring",
      permission: "planning.ranking.create",
      confirmMessage: "Ranking users can start recording scores for every eligible project.",
      guard: (round) => (round.entries.length < 2 ? "At least two eligible projects are needed to rank." : null),
      patch: (_round, context) => ({ scoringStartedAt: context.at }),
      successMessage: "Scoring started.",
    },
    {
      code: "complete",
      label: RANKING_ACTIONS.complete,
      from: ["scoring"],
      to: "completed",
      permission: "planning.ranking.complete",
      confirmMessage: "Ranks are computed from the weighted scores and scoring is closed. The HoPE is notified to record the selection.",
      guard: (round) => {
        const remaining = round.entries.filter((entry) => !isFullyScored(entry, round.criteria)).length;

        return remaining > 0 ? `Score every project first — ${remaining} not fully scored.` : null;
      },
      patch: (round, context) => ({
        entries: computeRanking(round.entries, round.criteria, round.ceiling),
        completedAt: context.at,
        completedByName: context.actorName,
      }),
      notify: { roleCodes: ["hope"], title: "Ranked projects ready for your selection" },
      successMessage: "Ranking completed. The HoPE has been notified.",
    },
    {
      code: "record_selection",
      label: RANKING_ACTIONS.record_selection,
      from: ["completed"],
      to: "selection_recorded",
      permission: "planning.selection.record",
      forbidSameActorAs: ["complete"],
      confirmTitle: "Record the recommended selection?",
      confirmMessage:
        "The projects recommended within the funding envelope, in rank order, are recorded as selected; the others stay on record as not selected. To select differently, use the selection panel on the ranking round page, where a reason is required.",
      // Default: the HoPE accepts the recommendation. The selection panel replaces this guard and patch with the HoPE's own choice.
      guard: (round) => (round.entries.some((entry) => entry.recommended) ? null : "No project fits the funding envelope. Choose the projects in the selection panel and give the reason."),
      patch: (round, context) => {
        const entries = round.entries.map((entry): RankingEntry => ({ ...entry, decision: entry.recommended ? "selected" : "not_selected" }));
        const selected = (entry: RankingEntry) => entry.decision === "selected";

        return {
          entries,
          selection: {
            decidedAt: context.at,
            decidedById: context.actorId,
            decidedByName: context.actorName,
            deviates: false,
            selectedCount: entries.filter(selected).length,
            selectedAmount: roundAmount(entries, selected),
          },
        };
      },
      notify: { roleCodes: ["bac_secretariat", "planning_officer"], title: "HoPE selection recorded" },
      successMessage: "Selection recorded.",
    },
  ],
});

/* ------------------------------------------------------------------ */

/**
 * The backend's Indicative APP route (BRHMC answer B3): the BAC Secretariat
 * submits, the Budget Officer reviews, the HoPE approves and the BAC
 * Secretariat locks. The backend enforces every step; these definitions only
 * decide which buttons to show.
 */
const API_APP_ACTIONS: WorkflowActionDef<IndicativeApp>[] = [
  {
    code: "submit",
    label: "Submit for budget review",
    from: ["draft", "returned"],
    to: "submitted",
    permission: "planning.app.generate",
    confirmMessage: "The Budget Officer reviews the plan before it goes to the HoPE for approval.",
    successMessage: "Indicative APP submitted for budget review.",
  },
  {
    code: "review",
    label: "Mark as reviewed",
    from: ["submitted"],
    to: "reviewed",
    permission: "planning.app.review",
    forbidSameActorAs: ["submit"],
    confirmMessage: "The HoPE is notified that the plan is ready for approval.",
    successMessage: "Indicative APP reviewed. The HoPE has been notified.",
  },
  {
    code: "return_review",
    label: "Return to the BAC Secretariat",
    from: ["submitted"],
    to: "returned",
    permission: "planning.app.review",
    variant: "secondary",
    requiresReason: true,
    reasonLabel: "What should change?",
    successMessage: "Returned to the BAC Secretariat.",
  },
  {
    code: "approve",
    label: APP_ACTIONS.approve,
    from: ["reviewed"],
    to: "approved",
    permission: "planning.app.approve",
    forbidSameActorAs: ["submit"],
    requiresReason: true,
    reasonLabel: "Confirm the Early Procurement Activity (EPA) check",
    overridesGate: true,
    confirmMessage: "Approval needs a recorded confirmation of the EPA check until BRHMC defines the rule under RA 12009.",
    successMessage: "Indicative APP approved.",
  },
  {
    code: "return",
    label: APP_ACTIONS.return,
    from: ["reviewed"],
    to: "returned",
    permission: "planning.app.approve",
    variant: "secondary",
    requiresReason: true,
    reasonLabel: "What should change?",
    successMessage: "Returned to the BAC Secretariat.",
  },
  {
    code: "lock",
    label: APP_ACTIONS.lock,
    from: ["approved"],
    to: "locked",
    permission: "planning.app.lock",
    confirmMessage: "This version becomes permanently read-only. A change later needs a new version with a reason.",
    successMessage: "Indicative APP locked.",
  },
];

export const appWorkflow = defineWorkflow<IndicativeApp>({
  id: "planning.app",
  name: "Indicative APP",
  entityLabel: "Indicative APP",
  collection: "indicativeApps",
  states: {
    draft: { label: "Draft", tone: "neutral", description: PLANNING_FROM_API ? "Generated from the HoPE-selected projects. Submit it for budget review." : "Awaiting generation from the HoPE-selected projects." },
    generated: { label: "Generated", tone: "info", description: "Generated from the selected projects; awaiting HoPE approval." },
    submitted: { label: "For budget review", tone: "info", description: "Waiting for the Budget Officer's review." },
    reviewed: { label: "For HoPE approval", tone: "info", description: "Reviewed by the Budget Officer; waiting for the HoPE's approval." },
    returned: { label: "Returned", tone: "warning", description: "Returned to the BAC Secretariat with a reason. Submit it again once corrected." },
    approved: { label: "Approved", tone: "success", description: "Approved by the HoPE. The BAC Secretariat can lock this version." },
    locked: { label: "Locked", tone: "success", description: "Locked and read-only. Any change needs a new version.", terminal: true },
  },
  actions: PLANNING_FROM_API ? API_APP_ACTIONS : [
    {
      code: "generate",
      label: APP_ACTIONS.generate,
      from: ["draft"],
      to: "generated",
      permission: "planning.app.generate",
      confirmMessage: "Items are built only from approved proposals the HoPE selected. Free-form items cannot be added.",
      guard: (app) => {
        const rounds = read<RankingRound>("rankingRounds");
        const pending = rounds.filter((round) => round.fiscalYear === app.fiscalYear && round.status !== "selection_recorded");

        if (pending.length > 0) {
          return `Wait for the HoPE selection in ${pending.map((round) => round.number).join(", ")} so the plan reflects the final selection.`;
        }

        return buildAppItems(app.id, app.fiscalYear, read<Proposal>("proposals"), rounds).length === 0 ? `No HoPE selection is recorded for FY ${app.fiscalYear} yet.` : null;
      },
      patch: (app, context) => {
        const rounds = read<RankingRound>("rankingRounds");
        const items = buildAppItems(app.id, app.fiscalYear, read<Proposal>("proposals"), rounds);

        return {
          items,
          totalAbc: sumAmounts(items.map((item) => item.abc)),
          sourceRoundIds: selectionRoundIds(rounds, app.fiscalYear),
          generatedAt: context.at,
          generatedByName: context.actorName,
        };
      },
      notify: { roleCodes: ["hope"], title: "Indicative APP awaiting your approval" },
      successMessage: "Indicative APP generated. The HoPE has been notified.",
    },
    {
      code: "approve",
      label: APP_ACTIONS.approve,
      from: ["generated"],
      to: "approved",
      permission: "planning.app.approve",
      forbidSameActorAs: ["generate"],
      confirmMessage: "The BAC Secretariat can then lock this version. After locking, changes need a new version.",
      patch: (_app, context) => ({ approvedAt: context.at, approvedByName: context.actorName }),
      notify: { roleCodes: ["bac_secretariat"], title: "Indicative APP approved — ready to lock" },
      successMessage: "Indicative APP approved.",
    },
    {
      code: "return",
      label: APP_ACTIONS.return,
      from: ["generated"],
      to: "draft",
      permission: "planning.app.approve",
      variant: "secondary",
      requiresReason: true,
      reasonLabel: "What should change?",
      forbidSameActorAs: ["generate"],
      successMessage: "Returned to the BAC Secretariat for regeneration.",
    },
    {
      code: "lock",
      label: APP_ACTIONS.lock,
      from: ["approved"],
      to: "locked",
      permission: "planning.app.lock",
      confirmMessage: "This version becomes permanently read-only. A change later needs a new version with a reason.",
      patch: (_app, context) => ({ lockedAt: context.at, lockedByName: context.actorName }),
      notify: { roleCodes: ["planning_officer", "budget_officer"], title: "Indicative APP locked" },
      successMessage: "Indicative APP locked.",
    },
  ],
});

/* ------------------------------------------------------------------ */

function packageReadiness(pkg: DbmPackage) {
  return dbmReadiness(pkg.fiscalYear, read<IndicativePpmp>("indicativePpmps"), read<Bp202Package>("bp202Packages"), read<IndicativeApp>("indicativeApps"));
}

export const dbmWorkflow = defineWorkflow<DbmPackage>({
  id: "planning.dbm_package",
  name: "DBM submission package",
  entityLabel: "DBM submission package",
  collection: "dbmPackages",
  states: {
    preparing: { label: "Preparing", tone: "neutral", description: "Components are being assembled: agency Indicative PPMP, BP202/WFP and the locked Indicative APP." },
    ready: { label: "Ready for submission", tone: "info", description: "Complete. Staff submit it to DBM through the official channel, then record the reference here." },
    submission_recorded: { label: "Submission recorded", tone: "success", description: "Staff recorded the external DBM reference. The system itself transmitted nothing.", terminal: true },
  },
  actions: [
    {
      code: "prepare",
      label: DBM_ACTIONS.prepare,
      from: ["preparing"],
      to: "ready",
      permission: "planning.dbm_package.prepare",
      confirmMessage: "The current component versions are frozen into this package.",
      guard: (pkg) => {
        const { missing } = packageReadiness(pkg);

        return missing.length > 0 ? `Not ready: ${missing.join("; ")}.` : null;
      },
      patch: (pkg, context) => ({ components: packageReadiness(pkg).components ?? undefined, readyAt: context.at, readyByName: context.actorName }),
      successMessage: "Package marked ready for submission.",
    },
    {
      code: "record_submission",
      label: DBM_ACTIONS.record_submission,
      from: ["ready"],
      to: "submission_recorded",
      permission: "planning.dbm_package.record_submission",
      // The submission form supplies the external reference (it replaces this guard and adds the patch).
      guard: () => "Enter the external reference and submission date in the “Record external submission” form.",
      notify: { roleCodes: ["hope", "budget_officer"], title: "DBM submission recorded by staff" },
      successMessage: "External submission recorded.",
    },
  ],
});
