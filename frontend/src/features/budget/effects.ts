import { BUDGET_FROM_API } from "@/config/env";
import { compareAmounts, subtractAmounts } from "@/lib/decimal";
import { formatMoney } from "@/lib/format";
import { addRecord, newId, nowIso, updateRecord, type Actor } from "@/mock/actions";
import { committedForCaf, nextLedgerNumber, reservedForPr } from "@/mock/modules/budget/balances";
import { BUDGET_FY, DIVISION_IDS, FUND_IDS, LEDGER_TYPE_META, divisionOf } from "@/mock/modules/budget/constants";
import { ANNUAL_ALLOCATION_BY_DIVISION } from "@/mock/modules/budget/data-cafs";
import { appItemsFrom } from "@/mock/modules/budget/data-plans";
import { appItemIdFor, currentApp, currentPpmp, findPpmpItem, inFlightApp } from "@/mock/modules/budget/selectors";
import type { Allocation, Caf, FinalApp, FinalPpmp, Fund, LedgerEntry } from "@/mock/modules/budget/types";
import { documentRef } from "@/mock/seed-helpers";
import { getMockState } from "@/mock/store";
import type { HistoryEntry } from "@/mock/types";
import type { PurchaseRequestLite } from "./external";

/**
 * Follow-ups of Budget actions that touch more than one record: ledger
 * postings on CAF issue, supersession and release; the replacement CAF; the
 * previous version of a Final PPMP or APP. Call from event handlers only —
 * they read the live store and the real clock.
 */

export type BudgetActor = Actor;

function snapshot() {
  const { collections } = getMockState();

  return {
    funds: (collections.funds ?? []) as unknown as Fund[],
    allocations: (collections.allocations ?? []) as unknown as Allocation[],
    ledger: (collections.ledgerEntries ?? []) as unknown as LedgerEntry[],
    finalPpmps: (collections.finalPpmps ?? []) as unknown as FinalPpmp[],
    finalApps: (collections.finalApps ?? []) as unknown as FinalApp[],
    cafs: (collections.cafs ?? []) as unknown as Caf[],
  };
}

function historyItem(actor: BudgetActor, action: string, extra: Partial<HistoryEntry> = {}): HistoryEntry {
  return { id: newId("his"), at: nowIso(), actorId: actor.id, actorName: actor.name, actorRole: actor.roleName, action, ...extra };
}

export function newHistoryEntry(actor: BudgetActor, action: string, extra: Partial<HistoryEntry> = {}): HistoryEntry {
  return historyItem(actor, action, extra);
}

type LedgerInput = Omit<LedgerEntry, "id" | "entryNo" | "postedAt" | "postedById" | "postedByName">;

export function postLedgerEntry(input: LedgerInput, actor: BudgetActor): LedgerEntry {
  const { ledger } = snapshot();
  const entry: LedgerEntry = {
    ...input,
    id: newId("led"),
    entryNo: nextLedgerNumber(ledger, input.fiscalYear),
    postedAt: nowIso(),
    postedById: actor.id,
    postedByName: actor.name,
  };

  addRecord("ledgerEntries", entry, actor, `${LEDGER_TYPE_META[entry.type].label} ${entry.entryNo}: ${formatMoney(entry.amount)} — ${entry.description}`);

  return entry;
}

function ledgerBase(caf: Caf): Omit<LedgerInput, "type" | "amount" | "description"> {
  return {
    fiscalYear: caf.fiscalYear,
    divisionId: caf.divisionId,
    officeId: caf.officeId,
    fundId: caf.fundId,
    prId: caf.prId,
    prNo: caf.prNo,
    cafId: caf.id,
    cafNo: caf.number ?? undefined,
    projectKey: caf.projectKey,
  };
}

/** After "Issue CAF": convert the PR's reservation into a commitment. */
export function afterCafIssued(cafId: string, actor: BudgetActor): void {
  const { cafs, ledger } = snapshot();
  const caf = cafs.find((candidate) => candidate.id === cafId);

  if (!caf || caf.status !== "issued") {
    return;
  }

  const held = reservedForPr(ledger, caf.prId, caf.fundId);

  if (compareAmounts(held, caf.amount) < 0) {
    postLedgerEntry(
      { ...ledgerBase(caf), cafId: undefined, cafNo: undefined, type: "reservation", amount: subtractAmounts(caf.amount, held), description: `Reserved for ${caf.prNo} on issue of ${caf.number ?? "the CAF"}` },
      actor,
    );
  }

  postLedgerEntry({ ...ledgerBase(caf), type: "commitment", amount: caf.amount, description: `Committed on issue of ${caf.number ?? "the CAF"}` }, actor);
}

/** After "Supersede CAF": reverse the commitment and prepare the replacement. Returns the replacement's id. */
export function afterCafSuperseded(cafId: string, actor: BudgetActor): string | undefined {
  const { cafs, ledger } = snapshot();
  const caf = cafs.find((candidate) => candidate.id === cafId);

  if (!caf || caf.status !== "superseded" || caf.supersededById) {
    return undefined;
  }

  const reason = [...caf.history].reverse().find((entry) => entry.actionCode === "supersede")?.reason ?? "";
  const committed = committedForCaf(ledger, caf.id);
  const at = nowIso();
  const replacement: Caf = {
    ...caf,
    id: newId("caf"),
    number: null,
    status: "prepared",
    amountLocked: false,
    preparedById: actor.id,
    preparedByName: actor.name,
    preparedAt: at,
    issuedById: undefined,
    issuedAt: undefined,
    supersedesId: caf.id,
    supersededById: undefined,
    supersessionReason: undefined,
    commitmentReleasedAt: undefined,
    documents: [],
    history: [historyItem(actor, `Prepared as replacement for ${caf.number ?? "the superseded CAF"}`, { actionCode: "prepare", toStatus: "prepared", note: reason ? `Reason for supersession: ${reason}` : undefined })],
    createdAt: at,
    updatedAt: at,
  };

  addRecord("cafs", replacement, actor, `Prepared replacement CAF for ${caf.prNo} (supersedes ${caf.number ?? caf.id})`);
  updateRecord<Caf>("cafs", caf.id, { supersededById: replacement.id, supersessionReason: reason }, actor, `Linked ${caf.number ?? caf.id} to its replacement`);

  if (compareAmounts(committed, "0") > 0) {
    postLedgerEntry(
      { ...ledgerBase(caf), type: "reversal", amount: committed, description: `Commitment reversed — ${caf.number ?? "CAF"} superseded; amount held again as a reservation` },
      actor,
    );
  }

  return replacement.id;
}

/** Return the commitment of a CAF whose procurement ended without an award to the available balance. */
export function releaseCommitment(cafId: string, reason: string, actor: BudgetActor): string | void {
  const { cafs, ledger } = snapshot();
  const caf = cafs.find((candidate) => candidate.id === cafId);

  if (!caf || caf.status !== "issued") {
    return "Only an issued CAF has a commitment to release.";
  }

  if (caf.commitmentReleasedAt) {
    return "The commitment on this CAF was already released.";
  }

  const committed = committedForCaf(ledger, caf.id);

  if (compareAmounts(committed, "0") <= 0) {
    return "Nothing is committed on this CAF.";
  }

  postLedgerEntry({ ...ledgerBase(caf), type: "release", amount: committed, description: `Commitment released on ${caf.number ?? "CAF"} — ${reason}` }, actor);
  updateRecord<Caf>("cafs", caf.id, { commitmentReleasedAt: nowIso() }, actor, `Released ${formatMoney(committed)} commitment on ${caf.number ?? caf.id}`, {
    historyAction: "Released commitment",
    reason,
    auditAction: "budget.caf.release_commitment",
  });
}

function fundForPr(funds: Fund[], finalPpmps: FinalPpmp[], pr: PurchaseRequestLite): string {
  const planned = findPpmpItem(finalPpmps, pr.ppmpItemId)?.item.fundId;

  if (planned) {
    return planned;
  }

  const byTitle = funds.find((fund) => fund.fiscalYear === (pr.fiscalYear ?? BUDGET_FY) && pr.fundSource !== undefined && fund.title === pr.fundSource);

  return byTitle?.id ?? FUND_IDS.mooe;
}

/** Division, fund and allocation a CAF for this Purchase Request is charged to (pure; pass the collections). */
export function resolveCafFunding(pr: PurchaseRequestLite, data: { funds: Fund[]; finalPpmps: FinalPpmp[]; allocations: Allocation[] }) {
  const divisionId = divisionOf(pr.officeId);
  const fundId = fundForPr(data.funds, data.finalPpmps, pr);
  const allocationId =
    ANNUAL_ALLOCATION_BY_DIVISION[divisionId] ?? data.allocations.find((allocation) => allocation.officeId === divisionId && allocation.kind === "annual")?.id ?? "";

  return { divisionId, fundId, allocationId };
}

function cafDraftFromPr(pr: PurchaseRequestLite) {
  return resolveCafFunding(pr, snapshot());
}

/** Prepare a CAF from an approved Purchase Request and hold its amount if no reservation exists yet. */
export function prepareCafFromPr(pr: PurchaseRequestLite, input: { objectOfExpenditure: string; purpose: string }, actor: BudgetActor): string {
  const { ledger } = snapshot();
  const { divisionId, fundId, allocationId } = cafDraftFromPr(pr);
  const at = nowIso();
  const id = newId("caf");
  const caf: Caf = {
    id,
    number: null,
    title: pr.title,
    fiscalYear: pr.fiscalYear ?? BUDGET_FY,
    officeId: pr.officeId,
    divisionId,
    prId: pr.id,
    prNo: pr.number,
    ppmpItemId: pr.ppmpItemId,
    appItemId: pr.appItemId,
    projectKey: pr.projectKey,
    allocationId,
    fundId,
    objectOfExpenditure: input.objectOfExpenditure,
    amount: pr.total,
    amountLocked: false,
    purpose: input.purpose,
    requestedByName: pr.requestedByName ?? "—",
    preparedById: actor.id,
    preparedByName: actor.name,
    preparedAt: at,
    status: "prepared",
    documents: [documentRef(newId("doc"), `Funding validation — ${pr.number}.pdf`, "Funding validation evidence", at, actor.name, { sizeKb: 92 })],
    history: [historyItem(actor, `Prepared CAF from ${pr.number}`, { actionCode: "prepare", toStatus: "prepared" })],
    createdAt: at,
    updatedAt: at,
  };

  addRecord("cafs", caf, actor, `Prepared CAF from ${pr.number} (${formatMoney(pr.total)})`);

  if (compareAmounts(reservedForPr(ledger, pr.id), "0") <= 0) {
    postLedgerEntry({ ...ledgerBase(caf), cafId: undefined, cafNo: undefined, type: "reservation", amount: pr.total, description: `Reserved for ${pr.number} when the CAF was prepared` }, actor);
  }

  return id;
}

/** After a Final PPMP revision is approved, the version it replaces is kept unchanged and marked superseded. */
export function afterPpmpApproved(ppmpId: string, actor: BudgetActor): string | undefined {
  if (BUDGET_FROM_API) {
    // The backend marks the previous version superseded; nothing to write here.
    return undefined;
  }

  const { finalPpmps } = snapshot();
  const ppmp = finalPpmps.find((candidate) => candidate.id === ppmpId);

  if (!ppmp || ppmp.status !== "approved") {
    return undefined;
  }

  const previous = ppmp.supersedesId
    ? finalPpmps.find((candidate) => candidate.id === ppmp.supersedesId)
    : currentPpmp(
        finalPpmps.filter((candidate) => candidate.id !== ppmp.id),
        ppmp.officeId,
        ppmp.fiscalYear,
      );

  if (!previous || previous.supersededById || previous.id === ppmp.id) {
    return undefined;
  }

  updateRecord<FinalPpmp>("finalPpmps", previous.id, { supersededById: ppmp.id }, actor, `${previous.number} superseded by ${ppmp.number}`, { historyAction: `Superseded by ${ppmp.number}` });

  return previous.number;
}

/** After a Final APP version is locked, the previous version of record is kept unchanged and marked superseded. */
export function afterAppLocked(appId: string, actor: BudgetActor): string | undefined {
  if (BUDGET_FROM_API) {
    // The backend marks the previous version superseded; nothing to write here.
    return undefined;
  }

  const { finalApps } = snapshot();
  const app = finalApps.find((candidate) => candidate.id === appId);

  if (!app || app.status !== "locked") {
    return undefined;
  }

  const previous = app.supersedesId
    ? finalApps.find((candidate) => candidate.id === app.supersedesId)
    : currentApp(
        finalApps.filter((candidate) => candidate.id !== app.id),
        app.fiscalYear,
      );

  if (!previous || previous.supersededById || previous.id === app.id) {
    return undefined;
  }

  updateRecord<FinalApp>("finalApps", previous.id, { supersededById: app.id }, actor, `${previous.number} superseded by ${app.number}`, { historyAction: `Superseded by ${app.number}` });

  return previous.number;
}

/** Remove a line from a draft or returned Final PPMP revision (e.g. re-phase it to the next fiscal year). */
export function removePpmpItem(ppmpId: string, itemId: string, reason: string, actor: BudgetActor): string | void {
  const { finalPpmps } = snapshot();
  const ppmp = finalPpmps.find((candidate) => candidate.id === ppmpId);
  const item = ppmp?.items.find((entry) => entry.id === itemId);

  if (!ppmp || !item) {
    return "The item could not be found.";
  }

  if (ppmp.status !== "draft" && ppmp.status !== "returned") {
    return "Only a draft or returned Final PPMP can be changed.";
  }

  if (item.projectKey) {
    return "This line already carries a Purchase Request and cannot be removed.";
  }

  const prs = ((getMockState().collections.purchaseRequests ?? []) as unknown as PurchaseRequestLite[]).filter((pr) => pr.ppmpItemId === itemId && pr.status !== "rejected");
  const funded = snapshot().cafs.filter((caf) => caf.ppmpItemId === itemId);

  if (prs.length > 0 || funded.length > 0) {
    return `This line already carries ${prs[0]?.number ?? funded[0]?.prNo ?? "a Purchase Request"} and cannot be removed.`;
  }

  updateRecord<FinalPpmp>("finalPpmps", ppmp.id, (record) => ({ items: record.items.filter((entry) => entry.id !== itemId) }), actor, `Removed ${item.id.toUpperCase()} from ${ppmp.number}`, {
    historyAction: `Removed ${item.id.toUpperCase()} — ${item.description} (${formatMoney(item.amount)})`,
    reason,
  });
}

export type ConsolidationPlan = { ok: boolean; reason?: string; sources: FinalPpmp[]; previous?: FinalApp; version: number };

/** Whether a new Final APP version can be consolidated from the current approved Final PPMPs. */
export function consolidationPlan(finalPpmps: FinalPpmp[], finalApps: FinalApp[], fiscalYear = BUDGET_FY): ConsolidationPlan {
  const sources = DIVISION_IDS.map((divisionId) => currentPpmp(finalPpmps, divisionId, fiscalYear)).filter((ppmp): ppmp is FinalPpmp => ppmp !== undefined);
  const previous = currentApp(finalApps, fiscalYear);
  const version = finalApps.filter((app) => app.fiscalYear === fiscalYear).reduce((max, app) => Math.max(max, app.version), 0) + 1;
  const pending = inFlightApp(finalApps, fiscalYear);

  if (pending) {
    return { ok: false, reason: `${pending.number} is still in progress. Finish or return it before consolidating another version.`, sources, previous, version };
  }

  if (sources.length === 0) {
    return { ok: false, reason: "No division has an approved Final PPMP yet.", sources, previous, version };
  }

  if (previous && [...previous.sourcePpmpIds].sort().join("|") === sources.map((ppmp) => ppmp.id).sort().join("|")) {
    return { ok: false, reason: `No approved Final PPMP has changed since ${previous.number}.`, sources, previous, version };
  }

  return { ok: true, sources, previous, version };
}

/** Consolidate a draft Final APP version from the current approved Final PPMPs. Returns its id, or an error message. */
export function consolidateFinalApp(note: string, actor: BudgetActor): { id?: string; error?: string } {
  const { finalPpmps, finalApps } = snapshot();
  const plan = consolidationPlan(finalPpmps, finalApps);

  if (!plan.ok) {
    return { error: plan.reason };
  }

  const taken = new Set(finalApps.flatMap((app) => app.items.map((entry) => entry.id)));
  const ids: Record<string, string> = {};

  for (const source of plan.sources) {
    for (const entry of source.items) {
      const id = appItemIdFor(entry.id, finalApps, taken);

      ids[entry.id] = id;
      taken.add(id);
    }
  }

  const at = nowIso();
  const app: FinalApp = {
    id: newId("fapp"),
    number: `FAPP-${BUDGET_FY}-V${plan.version}`,
    title: `Final Consolidated APP FY ${BUDGET_FY}`,
    fiscalYear: BUDGET_FY,
    version: plan.version,
    items: appItemsFrom(plan.sources, {}, ids),
    sourcePpmpIds: plan.sources.map((ppmp) => ppmp.id),
    revisionNote: note,
    preparedById: actor.id,
    supersedesId: plan.previous?.id,
    status: "draft",
    officeId: null,
    documents: [],
    history: [historyItem(actor, "Consolidated Final APP from approved Final PPMPs", { actionCode: "create", toStatus: "draft", note: plan.previous ? `Controlled revision of ${plan.previous.number}.` : undefined })],
    createdAt: at,
    updatedAt: at,
  };

  addRecord("finalApps", app, actor, `Consolidated ${app.number} from ${plan.sources.length} approved Final PPMPs`);

  return { id: app.id };
}
