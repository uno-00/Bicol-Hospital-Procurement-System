"use client";

import { apiFetch, apiPatch, apiPost, apiUpload, errorMessage } from "@/lib/api/client";
import { officeCodeOf, refreshPlanning } from "@/lib/api/planning-sync";
import type { Allocation, AllocationLine, FinalApp, FinalPpmp, Fund } from "@/mock/modules/budget/types";

/**
 * Phase 2 actions sent to the backend. The backend checks permissions,
 * office scope, fund balances under lock and the workflow; the records
 * reload afterwards so the screens show what the server holds.
 */

export type BudgetResult<T = void> = { ok: true; value: T } | { ok: false; error: string };

async function run<T>(action: () => Promise<T>): Promise<BudgetResult<T>> {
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

/* ------------------------------------------------------------------ Funds */

export interface FundInput {
  title: string;
  source: string;
  classification: string;
  classCode: string;
  legalBasis: string;
  allotmentRef: string;
  amount: string;
  awaitingEnactment: boolean;
  availableUntil?: string;
  description: string;
}

function fundBody(input: FundInput) {
  return {
    title: input.title,
    source: input.source,
    classification: input.classification,
    class_code: input.classCode,
    legal_basis: input.legalBasis,
    allotment_ref: input.allotmentRef,
    amount: input.amount,
    awaiting_enactment: input.awaitingEnactment,
    available_until: input.availableUntil || null,
    description: input.description,
  };
}

export function createFund(fiscalYear: number, input: FundInput): Promise<BudgetResult<string>> {
  return run(async () => (await apiPost<{ id: string }>("/budget/funds", { fiscal_year: fiscalYear, ...fundBody(input) })).id);
}

export function amendFund(fund: Fund, input: FundInput): Promise<BudgetResult> {
  return run(async () => {
    await apiPatch(`/budget/funds/${fund.id}`, fundBody(input), versionOf(fund));
  });
}

export function uploadBudgetDocument(kind: "funds" | "finalPpmps" | "finalApps", recordId: string, documentKind: string, file: File): Promise<BudgetResult> {
  const path = { funds: "funds", finalPpmps: "final-ppmps", finalApps: "final-apps" }[kind];

  return run(async () => {
    await apiUpload(`/budget/${path}/${recordId}/documents`, { kind: documentKind, file });
  });
}

/* --------------------------------------------------------- Workflow actions */

/** Runs a status action on a Phase 2 record, by the screens' collection name and action code. */
export function runBudgetAction(collection: string, record: { id: string }, actionCode: string, reason?: string): Promise<BudgetResult> {
  const body = reason ? { reason } : {};

  return run(async () => {
    switch (collection) {
      case "funds":
        if (actionCode !== "record") throw new Error("A fund shows as allocated once a confirmed allocation draws on it.");
        await apiPost(`/budget/funds/${record.id}/record`, {}, versionOf(record));
        break;
      case "allocations":
        await apiPost(`/budget/allocations/${record.id}/transitions/${actionCode}`, body, workflowVersionOf(record));
        break;
      case "finalPpmps":
        await apiPost(`/budget/final-ppmps/${record.id}/transitions/${actionCode}`, body, workflowVersionOf(record));
        break;
      case "finalApps":
        await apiPost(`/budget/final-apps/${record.id}/transitions/${actionCode}`, body, workflowVersionOf(record));
        break;
      case "cafs": {
        const caf = record as { id: string; objectOfExpenditure?: string };

        if (actionCode === "issue") {
          await apiPost(`/budget/cafs/${caf.id}/issue`, {}, versionOf(record));
        } else if (actionCode === "supersede") {
          await apiPost(`/budget/cafs/${caf.id}/supersede`, { reason: reason ?? "", object_of_expenditure: caf.objectOfExpenditure ?? "" });
        } else {
          throw new Error("This CAF action is not available here yet.");
        }
        break;
      }
      default:
        throw new Error("This action is not available here yet.");
    }
  });
}

/* ------------------------------------------------------------ Allocations */

export interface AllocationInput {
  title: string;
  kind: Allocation["kind"];
  purpose: string;
  requestedAmount: string;
  lines: AllocationLine[];
}

function allocationBody(input: AllocationInput) {
  return {
    title: input.title,
    kind: input.kind,
    purpose: input.purpose,
    requested_amount: input.requestedAmount,
    lines: input.lines.map((line) => ({ fund_id: line.fundId, amount: line.amount })),
  };
}

export function createAllocation(fiscalYear: number, divisionId: string, input: AllocationInput): Promise<BudgetResult<string>> {
  return run(async () => (await apiPost<{ id: string }>("/budget/allocations", { fiscal_year: fiscalYear, office_code: officeCodeOf(divisionId), ...allocationBody(input) })).id);
}

export function updateAllocation(allocation: Allocation, input: AllocationInput): Promise<BudgetResult> {
  return run(async () => {
    await apiPatch(`/budget/allocations/${allocation.id}`, allocationBody(input), versionOf(allocation));
  });
}

/* ------------------------------------------------------------- Final PPMP */

export function prepareFinalPpmp(fiscalYear: number, divisionId: string): Promise<BudgetResult<string>> {
  return run(async () => (await apiPost<{ id: string }>("/budget/final-ppmps", { fiscal_year: fiscalYear, office_code: officeCodeOf(divisionId) })).id);
}

export function reviseFinalPpmp(ppmp: FinalPpmp, note: string): Promise<BudgetResult<string>> {
  return run(async () => (await apiPost<{ id: string }>(`/budget/final-ppmps/${ppmp.id}/revise`, { note })).id);
}

export function updateFinalPpmpItem(ppmp: FinalPpmp, itemId: string, changes: { fundId?: string; quarter?: string; quantity?: number; unitCost?: string; description?: string }): Promise<BudgetResult> {
  return run(async () => {
    await apiPatch(
      `/budget/final-ppmps/${ppmp.id}/items/${itemId}`,
      {
        ...(changes.fundId !== undefined ? { fund_id: changes.fundId } : {}),
        ...(changes.quarter !== undefined ? { quarter: changes.quarter } : {}),
        ...(changes.quantity !== undefined ? { quantity: changes.quantity } : {}),
        ...(changes.unitCost !== undefined ? { unit_cost: changes.unitCost } : {}),
        ...(changes.description !== undefined ? { description: changes.description } : {}),
      },
      versionOf(ppmp),
    );
  });
}

export function removeFinalPpmpItem(ppmp: FinalPpmp, itemId: string, reason: string): Promise<BudgetResult> {
  return run(async () => {
    await apiFetch(`/budget/final-ppmps/${ppmp.id}/items/${itemId}`, { method: "DELETE", body: JSON.stringify({ reason }), version: versionOf(ppmp) });
  });
}

/* -------------------------------------------------------------- Final APP */

export function consolidateFinalApp(fiscalYear: number, note: string): Promise<BudgetResult<string>> {
  return run(async () => (await apiPost<{ id: string }>("/budget/final-apps", { fiscal_year: fiscalYear, note: note || null })).id);
}

export type { FinalApp };
