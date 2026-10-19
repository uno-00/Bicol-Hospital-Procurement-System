"use client";

import { apiPatch, apiPost, apiPut, apiUpload, errorMessage } from "@/lib/api/client";
import { officeCodeOf, refreshPlanning } from "@/lib/api/planning-sync";
import type { BudgetCall, DbmPackage, IndicativeApp, IndicativePpmp, Proposal, RankingRound } from "@/mock/modules/planning/types";

/**
 * Phase 1 actions sent to the backend. Every command reloads the Phase 1
 * records afterwards, so the screens always show what the server holds.
 * The backend checks permissions, office scope, status and business rules;
 * a refusal comes back as a readable message.
 */

export type CommandResult<T = undefined> = { ok: true; value: T } | { ok: false; error: string };

async function run<T>(action: () => Promise<T>): Promise<CommandResult<T>> {
  try {
    const value = await action();
    await refreshPlanning();

    return { ok: true, value };
  } catch (error) {
    await refreshPlanning();

    return { ok: false, error: errorMessage(error) };
  }
}

/** Server-side fields the workspace adds to each record. */
type Versioned = { recordVersion?: number; workflowRecordVersion?: number };

function versionOf(record: unknown): number | undefined {
  return (record as Versioned).recordVersion;
}

function workflowVersionOf(record: unknown): number | undefined {
  return (record as Versioned).workflowRecordVersion;
}

/* ------------------------------------------------------------------ */
/* Budget Call                                                         */
/* ------------------------------------------------------------------ */

export interface BudgetCallInput {
  fiscalYear: number;
  title: string;
  opensOn: string;
  closesOn: string;
  instructions: string[];
  instructionsHtml?: string;
  eligibility?: string[];
  eligibilityHtml?: string;
}

function budgetCallDetails(input: Partial<BudgetCallInput>) {
  return {
    ...(input.instructions !== undefined ? { instructions: input.instructions } : {}),
    ...(input.instructionsHtml !== undefined ? { instructionsHtml: input.instructionsHtml } : {}),
    ...(input.eligibility !== undefined ? { eligibility: input.eligibility } : {}),
    ...(input.eligibilityHtml !== undefined ? { eligibilityHtml: input.eligibilityHtml } : {}),
  };
}

export function createBudgetCall(input: BudgetCallInput): Promise<CommandResult<string>> {
  return run(async () => {
    const created = await apiPost<{ id: string }>("/planning/budget-calls", {
      fiscal_year: input.fiscalYear,
      title: input.title,
      opens_on: input.opensOn,
      closes_on: input.closesOn,
      instructions: input.instructions.join("\n"),
      details: budgetCallDetails(input),
    });

    return created.id;
  });
}

export function updateBudgetCall(call: BudgetCall, input: Partial<BudgetCallInput>): Promise<CommandResult> {
  return run(async () => {
    await apiPatch(
      `/planning/budget-calls/${call.id}`,
      {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.opensOn !== undefined ? { opens_on: input.opensOn } : {}),
        ...(input.closesOn !== undefined ? { closes_on: input.closesOn } : {}),
        ...(input.instructions !== undefined ? { instructions: input.instructions.join("\n") } : {}),
        details: budgetCallDetails(input),
      },
      versionOf(call),
    );

    return undefined;
  });
}

export function uploadBudgetCallDocument(call: BudgetCall, kind: string, reviewBy: string | undefined, file: File): Promise<CommandResult> {
  return run(async () => {
    await apiUpload(`/planning/budget-calls/${call.id}/documents`, { kind, review_by: reviewBy, file });

    return undefined;
  });
}

/** Approves a document waiting for review (any Phase 1 record). */
export function approveDocument(documentId: string): Promise<CommandResult> {
  return run(async () => {
    await apiPost(`/planning/attachments/${documentId}/approve`);

    return undefined;
  });
}

/* ------------------------------------------------------------------ */
/* Workflow actions                                                    */
/* ------------------------------------------------------------------ */

/**
 * Runs a status action on a Phase 1 record. Action codes are those of the
 * screens' workflow definitions; this maps them to the backend endpoints.
 */
export function runPlanningAction(collection: string, record: { id: string }, actionCode: string, reason?: string): Promise<CommandResult> {
  const body = reason ? { reason } : {};

  return run(async () => {
    switch (collection) {
      case "budgetCalls":
        await apiPost(`/planning/budget-calls/${record.id}/${actionCode}`, {}, versionOf(record));
        break;
      case "proposals":
        await apiPost(`/planning/proposals/${record.id}/transitions/${actionCode === "resubmit" ? "submit" : actionCode}`, body, workflowVersionOf(record));
        break;
      case "indicativePpmps":
        if (actionCode === "revise") {
          await apiPost(`/planning/indicative-ppmp/${record.id}/revise`, { reason: reason ?? "" });
        } else {
          await apiPost(`/planning/indicative-ppmp/${record.id}/consolidate`, {}, versionOf(record));
        }
        break;
      case "rankingRounds":
        if (actionCode === "complete") {
          await apiPost(`/planning/rankings/${record.id}/complete`, {}, versionOf(record));
        }
        break;
      case "indicativeApps":
        await apiPost(
          `/planning/indicative-app/${record.id}/transitions/${actionCode === "return_review" ? "return" : actionCode}`,
          // HoPE approval passes the EPA check by a recorded confirmation (decision register, open item 1).
          actionCode === "approve" && reason ? { reason, override_reason: reason } : body,
          workflowVersionOf(record),
        );
        break;
      default:
        throw new Error("This action is not available here.");
    }

    return undefined;
  });
}

/* ------------------------------------------------------------------ */
/* Proposals                                                           */
/* ------------------------------------------------------------------ */

function proposalPayload(proposal: Proposal) {
  return {
    structure_type: proposal.structure === "multi" ? "multi_item" : "single",
    title: proposal.title,
    objective: proposal.objective,
    total_estimated_amount: proposal.estimatedAmount,
    requires_myca: proposal.requiresMyca,
    target_implementation_year: proposal.fiscalYear,
    items: proposal.lineItems.map((line) => ({
      title: line.description,
      estimated_amount: line.amount,
      unit: line.unit,
      quantity: line.quantity,
      unit_cost: line.unitCost,
      expense_class: line.expenseClass,
    })),
    year_amounts: proposal.yearAmounts.map((year) => ({ fiscal_year: year.fiscalYear, amount: year.amount })),
    sections: {
      hgdg: proposal.sections.hgdg,
      market_scoping: proposal.sections.marketScoping,
      tor: proposal.sections.tor,
      wfp: proposal.sections.wfp,
    },
    details: {
      justification: proposal.justification,
      beneficiaries: proposal.beneficiaries ?? null,
      category: proposal.category,
      expenseClasses: proposal.expenseClasses,
      expenseClass: proposal.expenseClass,
      targetQuarter: proposal.targetQuarter,
      priority: proposal.priority,
      formDetails: proposal.formDetails ?? null,
    },
  };
}

/** Creates a proposal from the wizard's record, and submits it when asked. Returns the new id. */
export function createProposal(proposal: Proposal, submit: boolean): Promise<CommandResult<{ id: string; submitted: boolean; submitError?: string }>> {
  return run(async () => {
    const created = await apiPost<{ id: string; workflow: { record_version: number } }>("/planning/proposals", {
      ...proposalPayload(proposal),
      budget_call_id: proposal.budgetCallId,
      office_code: officeCodeOf(proposal.officeId),
    });

    if (!submit) {
      return { id: created.id, submitted: false };
    }

    try {
      await apiPost(`/planning/proposals/${created.id}/transitions/submit`, {}, created.workflow.record_version);

      return { id: created.id, submitted: true };
    } catch (error) {
      return { id: created.id, submitted: false, submitError: errorMessage(error) };
    }
  });
}

/** Saves the whole proposal (details, items, amounts, sections) of a draft or returned proposal. */
export function updateProposal(proposal: Proposal): Promise<CommandResult> {
  return run(async () => {
    await apiPatch(`/planning/proposals/${proposal.id}`, proposalPayload(proposal), versionOf(proposal));

    return undefined;
  });
}

export function postDiscussion(proposalId: string, body: string, parentId: string | null, authorRole: string): Promise<CommandResult> {
  return run(async () => {
    await apiPost(`/planning/proposals/${proposalId}/discussion`, { body, parent_id: parentId, author_role: authorRole });

    return undefined;
  });
}

export function uploadProposalDocument(proposalId: string, kind: string, reviewBy: string | undefined, file: File): Promise<CommandResult> {
  return run(async () => {
    await apiUpload(`/planning/proposals/${proposalId}/documents`, { kind, review_by: reviewBy, file });

    return undefined;
  });
}

/* ------------------------------------------------------------------ */
/* Indicative PPMP and BP202 / WFP                                     */
/* ------------------------------------------------------------------ */

export function createPpmp(budgetCallId: string, scope: "office" | "division" | "agency", officeId: string | null): Promise<CommandResult<string>> {
  return run(async () => {
    const created = await apiPost<{ id: string }>("/planning/indicative-ppmp", {
      budget_call_id: budgetCallId,
      scope,
      ...(scope === "agency" ? {} : { office_code: officeCodeOf(officeId) }),
    });

    return created.id;
  });
}

/** Rebuilds the lines of a draft PPMP from the current approved proposals or division PPMPs. */
export function refreshPpmpLines(ppmp: IndicativePpmp): Promise<CommandResult> {
  return run(async () => {
    await apiPost(`/planning/indicative-ppmp/${ppmp.id}/refresh`, {}, versionOf(ppmp));

    return undefined;
  });
}

export function consolidatePpmp(ppmp: IndicativePpmp): Promise<CommandResult> {
  return runPlanningAction("indicativePpmps", ppmp, "consolidate");
}

export function revisePpmp(ppmp: IndicativePpmp, reason: string): Promise<CommandResult<string>> {
  return run(async () => {
    const created = await apiPost<{ id: string }>(`/planning/indicative-ppmp/${ppmp.id}/revise`, { reason });

    return created.id;
  });
}

export function generateBp202(budgetCallId: string): Promise<CommandResult<string>> {
  return run(async () => {
    const created = await apiPost<{ id: string }>(`/planning/budget-calls/${budgetCallId}/bp202-wfp/generate`);

    return created.id;
  });
}

/* ------------------------------------------------------------------ */
/* Ranking and HoPE selection                                          */
/* ------------------------------------------------------------------ */

export function createRanking(budgetCallId: string): Promise<CommandResult<string>> {
  return run(async () => {
    const created = await apiPost<{ id: string }>(`/planning/budget-calls/${budgetCallId}/ranking`);

    return created.id;
  });
}

export function recordRanks(round: RankingRound, ranks: Array<{ proposalId: string; rank: number | null }>): Promise<CommandResult> {
  return run(async () => {
    await apiPut(
      `/planning/rankings/${round.id}/entries`,
      { entries: ranks.map((entry) => ({ project_proposal_id: entry.proposalId, rank: entry.rank })) },
      versionOf(round),
    );

    return undefined;
  });
}

export function recordSelections(round: RankingRound, decisions: Array<{ proposalId: string; decision: "selected" | "not_selected"; reason?: string }>): Promise<CommandResult> {
  return run(async () => {
    await apiPost(`/planning/rankings/${round.id}/selections`, {
      decisions: decisions.map((item) => ({ project_proposal_id: item.proposalId, decision: item.decision, reason: item.reason || null })),
    });

    return undefined;
  });
}

/* ------------------------------------------------------------------ */
/* Indicative APP and DBM package                                      */
/* ------------------------------------------------------------------ */

export function generateApp(budgetCallId: string): Promise<CommandResult<string>> {
  return run(async () => {
    const created = await apiPost<{ id: string }>(`/planning/budget-calls/${budgetCallId}/indicative-app`);

    return created.id;
  });
}

export function reviseApp(app: IndicativeApp, reason: string): Promise<CommandResult<string>> {
  return run(async () => {
    const created = await apiPost<{ id: string }>(`/planning/indicative-app/${app.id}/revise`, { reason });

    return created.id;
  });
}

export function prepareDbmPackage(appId: string, title: string, purpose: string): Promise<CommandResult<string>> {
  return run(async () => {
    const created = await apiPost<{ id: string }>(`/planning/indicative-app/${appId}/dbm-package`, { title, purpose });

    return created.id;
  });
}

export function uploadDbmDocument(pkg: DbmPackage, kind: string, file: File): Promise<CommandResult> {
  return run(async () => {
    await apiUpload(`/planning/dbm-packages/${pkg.id}/documents`, { kind, file });

    return undefined;
  });
}

export interface DbmSubmissionInput {
  externalRef: string;
  submittedOn: string;
  channel: string;
  receivedBy: string;
  remarks: string;
  evidence: File;
}

export function recordDbmSubmission(pkg: DbmPackage, input: DbmSubmissionInput): Promise<CommandResult> {
  return run(async () => {
    await apiUpload(
      `/planning/dbm-packages/${pkg.id}/external-submission`,
      {
        external_reference: input.externalRef,
        submitted_on: input.submittedOn,
        channel: input.channel,
        received_by: input.receivedBy,
        remarks: input.remarks,
        evidence: input.evidence,
      },
      versionOf(pkg),
    );

    return undefined;
  });
}
