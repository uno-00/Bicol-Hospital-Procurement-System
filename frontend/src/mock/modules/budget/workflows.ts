import { BUDGET_FROM_API } from "@/config/env";
import { compareAmounts, subtractAmounts, sumAmounts } from "@/lib/decimal";
import { formatMoney } from "@/lib/format";
import { officeName } from "@/mock/people";
import { SPINE_BY_KEY } from "@/mock/spine";
import { getMockState } from "@/mock/store";
import type { MockRecord } from "@/mock/types";
import { defineWorkflow, type WorkflowDef } from "@/mock/workflow";
import { allocatedInForce, balanceFor, fundUnallocated, itemsTotal, ledgerBuckets, maxAmount, nextCafNumber, reservedForPr, sumLines } from "./balances";
import { currentPpmp } from "./selectors";
import type { Allocation, Caf, FinalApp, FinalPpmp, Fund, LedgerEntry } from "./types";

/**
 * Budget workflows. Guards read the current store (they run when actions are
 * evaluated, never at module load) so availability checks always use live
 * ledger and allocation data.
 */

function current() {
  const { collections } = getMockState();

  return {
    funds: (collections.funds ?? []) as unknown as Fund[],
    allocations: (collections.allocations ?? []) as unknown as Allocation[],
    ledger: (collections.ledgerEntries ?? []) as unknown as LedgerEntry[],
    finalPpmps: (collections.finalPpmps ?? []) as unknown as FinalPpmp[],
    cafs: (collections.cafs ?? []) as unknown as Caf[],
  };
}

function fundTitle(funds: Fund[], fundId: string): string {
  return funds.find((fund) => fund.id === fundId)?.title ?? "the fund";
}

/**
 * The same workflow without its exceptional actions (revise a confirmed
 * allocation, supersede an issued CAF). Registered for the work queue so a
 * record only appears there when it is waiting on someone; the full workflow
 * runs on the record pages.
 */
export function queueView<R extends MockRecord>(workflow: WorkflowDef<R>, exceptional: string[]): WorkflowDef<R> {
  return { ...workflow, actions: workflow.actions.filter((action) => !exceptional.includes(action.code)) };
}

/* ------------------------------------------------------------------ Funds */

export const fundWorkflow = defineWorkflow<Fund>({
  id: "budget.fund",
  name: "Fund / GAA recording",
  entityLabel: "Fund",
  collection: "funds",
  states: {
    draft: { label: "Draft", tone: "neutral", description: "Prepared but not yet recorded. A fund is recorded once the appropriation is enacted or the income authority is approved." },
    recorded: { label: "Recorded", tone: "info", description: "Recorded with its legal basis and supporting documents; ready to be distributed to divisions." },
    allocated: { label: "Allocated", tone: "success", terminal: true, description: "Distributed to divisions through confirmed allocations. Balances are tracked in the reservation ledger." },
  },
  actions: [
    {
      code: "record",
      label: "Record fund",
      from: ["draft"],
      to: "recorded",
      permission: "budget.fund.record",
      confirmMessage: "Recording makes the fund available for division allocations. The amount, legal basis and documents are kept in the audit trail.",
      guard: (fund) => {
        if (fund.awaitingEnactment) {
          return `${fund.title} is awaiting enactment. Amend the legal basis, allotment reference and amount once it is enacted, then record it.`;
        }

        if (compareAmounts(fund.amount, "0") <= 0) {
          return "Enter the appropriated amount first.";
        }

        if (fund.legalBasis.trim() === "" || fund.allotmentRef.trim() === "" || fund.allotmentRef === "—") {
          return "Enter the legal basis and the allotment reference first.";
        }

        return null;
      },
      patch: (_fund, context) => ({ recordedById: context.actorId, recordedAt: context.at }),
      notify: { roleCodes: ["budget_officer"], title: "Fund recorded — ready for allocation" },
      successMessage: "Fund recorded. It can now be allocated to divisions.",
    },
    {
      code: "mark_allocated",
      label: "Mark as allocated",
      from: ["recorded"],
      to: "allocated",
      permission: "budget.fund.update",
      variant: "secondary",
      guard: (fund) => {
        const { allocations } = current();
        const drawn = sumAmounts(allocations.map((allocation) => sumLines(allocation.confirmedLines, fund.id)));

        return compareAmounts(drawn, "0") > 0 ? null : "No confirmed allocation draws on this fund yet.";
      },
    },
  ],
});

// On the backend a fund shows as allocated as soon as a confirmed allocation draws on it.
if (BUDGET_FROM_API) {
  fundWorkflow.actions = fundWorkflow.actions.filter((action) => action.code !== "mark_allocated");
}

/* ------------------------------------------------------------ Allocations */

function allocationGate(allocation: Allocation): string | null {
  const { funds, allocations, ledger, finalPpmps } = current();

  if (!allocation.lines.some((line) => compareAmounts(line.amount, "0") > 0)) {
    return "Add at least one fund line with an amount.";
  }

  for (const line of allocation.lines) {
    const fund = funds.find((candidate) => candidate.id === line.fundId);

    if (!fund) {
      return "A fund line refers to a fund that no longer exists.";
    }

    if (fund.status === "draft") {
      return `${fund.title} is not recorded yet.`;
    }

    const unallocated = fundUnallocated(fund, allocations, allocation.id);

    if (compareAmounts(line.amount, unallocated) > 0) {
      return `The ${fund.title} line (${formatMoney(line.amount)}) exceeds the fund's unallocated balance of ${formatMoney(unallocated)}. Allocations never exceed authorised funds.`;
    }
  }

  const fundIds = Array.from(new Set([...allocation.lines, ...(allocation.confirmedLines ?? [])].map((line) => line.fundId)));
  const approvedPlan = currentPpmp(finalPpmps, allocation.officeId, allocation.fiscalYear);

  for (const fundId of fundIds) {
    const others = allocatedInForce(allocations, allocation.fiscalYear, allocation.officeId, fundId, allocation.id);
    const proposed = sumAmounts([others, sumLines(allocation.lines, fundId)]);
    const used = ledgerBuckets(ledger, { fiscalYear: allocation.fiscalYear, divisionId: allocation.officeId, fundId });
    const usedTotal = sumAmounts([used.reserved, used.committed]);

    if (compareAmounts(proposed, usedTotal) < 0) {
      return `${officeName(allocation.officeId, true)} already has ${formatMoney(usedTotal)} reserved or committed on ${fundTitle(funds, fundId)}. The allocation cannot go below that.`;
    }

    const planned = approvedPlan ? itemsTotal(approvedPlan.items, fundId) : "0.00";

    if (compareAmounts(proposed, planned) < 0) {
      return `${officeName(allocation.officeId, true)}'s approved Final PPMP ${approvedPlan?.number ?? ""} charges ${formatMoney(planned)} to ${fundTitle(funds, fundId)}. The allocation cannot go below the approved plan; revise the Final PPMP first.`;
    }
  }

  return null;
}

export const allocationWorkflow = defineWorkflow<Allocation>({
  id: "budget.allocation",
  name: "Division allocation",
  entityLabel: "Allocation",
  collection: "allocations",
  states: {
    draft: { label: "Draft", tone: "neutral", description: "Being prepared by the Planning Unit. Amounts are not yet in force." },
    for_confirmation: { label: "For confirmation", tone: "info", description: "Awaiting confirmation by the Budget Officer against the fund's unallocated balance." },
    confirmed: { label: "Confirmed", tone: "success", description: "In force. The division may prepare its Final PPMP and WFP within these amounts." },
    revision: { label: "Under revision", tone: "warning", description: "Opened for revision with a recorded reason. The last confirmed amounts stay in force until the revision is confirmed." },
  },
  actions: [
    {
      code: "submit",
      label: "Submit for confirmation",
      from: ["draft"],
      to: "for_confirmation",
      permission: "budget.allocation.create",
      guard: allocationGate,
      notify: { roleCodes: ["budget_officer"], title: "Allocation awaiting confirmation" },
    },
    {
      code: "confirm",
      label: "Confirm allocation",
      from: ["for_confirmation"],
      to: "confirmed",
      permission: "budget.allocation.confirm",
      forbidSameActorAs: ["submit", "resubmit"],
      guard: allocationGate,
      confirmMessage: "Confirming puts these amounts in force for the division and notifies the Division Head. The fund's available balance is checked again now.",
      patch: (allocation, context) => ({
        confirmedLines: allocation.lines,
        confirmedAmount: allocation.amount,
        confirmedById: context.actorId,
        confirmedAt: context.at,
      }),
      notify: { roleCodes: ["division_head", "planning_officer"], title: "Division allocation confirmed" },
      successMessage: "Allocation confirmed and the division notified.",
    },
    {
      code: "return",
      label: "Return for correction",
      from: ["for_confirmation"],
      to: "draft",
      permission: "budget.allocation.confirm",
      variant: "secondary",
      requiresReason: true,
      notify: { roleCodes: ["planning_officer"], title: "Allocation returned for correction" },
    },
    {
      code: "revise",
      label: "Open revision",
      from: ["confirmed"],
      to: "revision",
      permission: "budget.allocation.revise",
      variant: "secondary",
      requiresReason: true,
      reasonLabel: "Reason for revision",
      confirmMessage:
        "The confirmed amounts stay in force until the revised allocation is confirmed. The rule on who may revise a confirmed allocation is pending BRHMC confirmation (question B4).",
      notify: { roleCodes: ["planning_officer"], title: "Allocation opened for revision" },
      successMessage: "Revision opened. The Planning Unit has been asked to submit the revised amounts.",
    },
    {
      code: "resubmit",
      label: "Submit revised allocation",
      from: ["revision"],
      to: "for_confirmation",
      permission: "budget.allocation.create",
      guard: allocationGate,
      notify: { roleCodes: ["budget_officer"], title: "Revised allocation awaiting confirmation" },
    },
  ],
});

/* ------------------------------------------------------------ Final PPMP */

function ppmpGate(ppmp: FinalPpmp, perFund: boolean): string | null {
  if (ppmp.items.length === 0) {
    return "Add at least one item.";
  }

  const { allocations, funds } = current();
  const allocated = allocatedInForce(allocations, ppmp.fiscalYear, ppmp.officeId);
  const total = itemsTotal(ppmp.items);

  if (compareAmounts(allocated, "0") <= 0) {
    return "The division has no confirmed allocation for this fiscal year.";
  }

  if (compareAmounts(total, allocated) > 0) {
    return `The total of ${formatMoney(total)} exceeds ${officeName(ppmp.officeId, true)}'s confirmed allocation of ${formatMoney(allocated)} by ${formatMoney(subtractAmounts(total, allocated))}.`;
  }

  if (perFund) {
    for (const fundId of Array.from(new Set(ppmp.items.map((entry) => entry.fundId)))) {
      const fundTotal = itemsTotal(ppmp.items, fundId);
      const line = allocatedInForce(allocations, ppmp.fiscalYear, ppmp.officeId, fundId);

      if (compareAmounts(fundTotal, line) > 0) {
        return `Items charged to ${fundTitle(funds, fundId)} total ${formatMoney(fundTotal)}, above the division's allocation of ${formatMoney(line)} on that fund by ${formatMoney(subtractAmounts(fundTotal, line))}.`;
      }
    }
  }

  return null;
}

export const finalPpmpWorkflow = defineWorkflow<FinalPpmp>({
  id: "budget.final_ppmp",
  name: "Final PPMP and WFP",
  entityLabel: "Final PPMP",
  collection: "finalPpmps",
  states: {
    draft: { label: "Draft", tone: "neutral", description: "Being prepared by the division within the amount actually allocated." },
    submitted: { label: "Submitted", tone: "info", description: "Awaiting budget approval against the division's confirmed allocation." },
    approved: { label: "Approved", tone: "success", terminal: true, description: "Approved. Its items are eligible sources for the Final APP and for Purchase Requests." },
    returned: { label: "Returned", tone: "warning", description: "Returned to the division with a recorded reason. Correct and resubmit." },
  },
  actions: [
    {
      code: "submit",
      label: "Submit for budget approval",
      from: ["draft", "returned"],
      to: "submitted",
      permission: "budget.final_ppmp.manage",
      guard: (ppmp) => ppmpGate(ppmp, false),
      notify: { roleCodes: ["budget_officer"], title: "Final PPMP awaiting budget approval" },
    },
    {
      code: "approve",
      label: "Approve Final PPMP",
      from: ["submitted"],
      to: "approved",
      permission: "budget.final_ppmp.approve",
      forbidSameActorAs: ["submit"],
      guard: (ppmp) => ppmpGate(ppmp, true),
      confirmMessage: "Approval checks the total and every fund line against the division's confirmed allocation. A revision replaces the previous approved version, which is kept unchanged.",
      patch: (_ppmp, context) => ({ approvedById: context.actorId, approvedAt: context.at }),
      notify: { roleCodes: ["division_head", "bac_secretariat"], title: "Final PPMP approved" },
      successMessage: "Final PPMP approved. It is now the division's current version.",
    },
    {
      code: "return",
      label: "Return for correction",
      from: ["submitted"],
      to: "returned",
      permission: "budget.final_ppmp.approve",
      variant: "secondary",
      requiresReason: true,
      notify: { roleCodes: ["division_head"], title: "Final PPMP returned for correction" },
    },
  ],
});

/* -------------------------------------------------------------- Final APP */

function appSourcesGate(app: FinalApp): string | null {
  if (app.items.length === 0) {
    return "The APP has no items.";
  }

  const { finalPpmps } = current();

  for (const id of app.sourcePpmpIds) {
    const source = finalPpmps.find((candidate) => candidate.id === id);

    if (!source || source.status !== "approved") {
      return `Source ${source?.number ?? id} is not an approved Final PPMP.`;
    }
  }

  return null;
}

export const finalAppWorkflow = defineWorkflow<FinalApp>({
  id: "budget.final_app",
  name: "Final Consolidated APP",
  entityLabel: "Final APP",
  collection: "finalApps",
  states: {
    draft: { label: "Draft", tone: "neutral", description: "Consolidated by the BAC Secretariat from approved Final PPMPs; under BAC review." },
    for_approval: { label: "For HoPE approval", tone: "info", description: "Reviewed by the BAC and awaiting approval by the Head of Procuring Entity." },
    approved: { label: "Approved", tone: "info", description: "Approved by the HoPE. The BAC Secretariat locks it to make it the version of record." },
    locked: { label: "Locked", tone: "success", terminal: true, description: "Immutable version. Changes are made through a new controlled version; this one is never edited." },
  },
  actions: [
    {
      code: "submit",
      label: "Submit for HoPE approval",
      from: ["draft"],
      to: "for_approval",
      permission: "planning.app.generate",
      guard: appSourcesGate,
      notify: { roleCodes: ["hope"], title: "Final APP awaiting HoPE approval" },
    },
    {
      code: "approve",
      label: "Approve Final APP",
      from: ["for_approval"],
      to: "approved",
      permission: "planning.app.approve",
      forbidSameActorAs: ["submit"],
      guard: appSourcesGate,
      confirmMessage: "Approving records your decision on this version. The BAC Secretariat then locks it to make it the version of record.",
      patch: (_app, context) => ({ approvedById: context.actorId, approvedAt: context.at }),
      notify: { roleCodes: ["bac_secretariat"], title: "Final APP approved — ready to lock" },
    },
    {
      code: "return",
      label: "Return to BAC Secretariat",
      from: ["for_approval"],
      to: "draft",
      permission: "planning.app.approve",
      variant: "secondary",
      requiresReason: true,
      notify: { roleCodes: ["bac_secretariat"], title: "Final APP returned by the HoPE" },
    },
    {
      code: "lock",
      label: "Lock version",
      from: ["approved"],
      to: "locked",
      permission: "planning.app.lock",
      confirmMessage: "Locking makes this version immutable and the version of record. The previous locked version is kept unchanged and marked as superseded.",
      patch: (_app, context) => ({ lockedById: context.actorId, lockedAt: context.at }),
      notify: { roleCodes: ["planning_officer", "budget_officer", "procurement_officer"], title: "Final APP locked" },
      successMessage: "Version locked. It is now the Final APP of record.",
    },
  ],
});

/* -------------------------------------------------------------------- CAF */

function cafIssueGate(caf: Caf): string | null {
  if (compareAmounts(caf.amount, "0") <= 0) {
    return "The certified amount must be greater than zero.";
  }

  const { allocations, ledger, funds } = current();
  const allocation = allocations.find((candidate) => candidate.id === caf.allocationId);

  if (!allocation?.confirmedLines) {
    return "The linked division allocation is not confirmed.";
  }

  const balance = balanceFor(allocations, ledger, caf.fiscalYear, caf.divisionId, caf.fundId);
  const held = maxAmount(reservedForPr(ledger, caf.prId, caf.fundId), "0.00");
  const needed = subtractAmounts(caf.amount, held);

  if (compareAmounts(needed, balance.available) > 0) {
    return `Allocation balance is not enough: ${officeName(caf.divisionId, true)} has ${formatMoney(balance.available)} available on ${fundTitle(funds, caf.fundId)}${compareAmounts(held, "0") > 0 ? `, plus ${formatMoney(held)} already reserved for ${caf.prNo}` : ""}.`;
  }

  return null;
}

export const cafWorkflow = defineWorkflow<Caf>({
  id: "budget.caf",
  name: "Certificate of Availability of Funds",
  entityLabel: "CAF",
  collection: "cafs",
  states: {
    prepared: { label: "Prepared", tone: "info", description: "Prepared from an approved Purchase Request. Awaiting issue by the Budget Officer." },
    issued: { label: "Issued", tone: "success", description: "Numbered and issued. The certified amount is locked and procurement may proceed." },
    superseded: { label: "Superseded", tone: "neutral", terminal: true, description: "Replaced through the authorised process. This certificate is kept unchanged for the record." },
  },
  actions: [
    {
      code: "issue",
      label: "Issue CAF",
      from: ["prepared"],
      to: "issued",
      permission: "budget.caf.issue",
      // On the backend the server checks the PR, the fund and the allocation when the CAF is issued.
      guard: BUDGET_FROM_API ? undefined : cafIssueGate,
      confirmTitle: "Issue the CAF and lock the amount?",
      confirmMessage: "The system assigns the next CAF number and locks the certified amount, which can no longer be edited. Corrections are made only by superseding the CAF.",
      patch: (caf, context) => ({
        number: nextCafNumber(current().cafs, caf.fiscalYear),
        issuedById: context.actorId,
        issuedAt: context.at,
        amountLocked: true,
      }),
      notify: { roleCodes: ["bac_secretariat", "procurement_officer"], title: "CAF issued — procurement may proceed" },
      successMessage: "CAF issued. The amount is locked and the commitment posted to the ledger.",
    },
    {
      code: "supersede",
      label: "Supersede CAF",
      from: ["issued"],
      to: "superseded",
      permission: "budget.caf.supersede",
      variant: "danger",
      requiresReason: true,
      reasonLabel: "Reason for supersession",
      confirmTitle: "Supersede this CAF?",
      confirmMessage:
        "The issued certificate is kept unchanged and marked superseded. A replacement CAF is prepared with the same funding details for review and issue; the commitment returns to a reservation until then.",
      guard: (caf) => {
        if (caf.supersededById) {
          return "This CAF has already been superseded.";
        }

        if (BUDGET_FROM_API) {
          return caf.commitmentReleasedAt ? "The commitment on this CAF was released when the procurement was cancelled." : null;
        }

        if (caf.commitmentReleasedAt) {
          return "The commitment on this CAF was released after the procurement ended. Any new procurement needs a fresh CAF instead.";
        }

        const stage = caf.projectKey ? SPINE_BY_KEY.get(caf.projectKey)?.stage : undefined;

        return stage === "closed" ? "The contract funded by this CAF is closed out; the certificate can no longer be superseded." : null;
      },
      successMessage: "CAF superseded. A replacement has been prepared.",
    },
  ],
});

/** Registered with the work queue: allocations waiting on someone (not every confirmed allocation). */
export const allocationQueueWorkflow = queueView(allocationWorkflow, ["revise"]);

/** Registered with the work queue: CAFs waiting on issue (not every issued CAF). */
export const cafQueueWorkflow = queueView(cafWorkflow, ["supersede"]);
