import { multiplyAmount, subtractAmounts, sumAmounts } from "@/lib/decimal";
import { PPMP_ITEMS_BY_ID, PPMP_SOURCE_ITEMS } from "@/mock/modules/procurement/ppmp-items";
import type { PpmpSourceItem, PrLineItem, ProcurementActivity, PurchaseRequest } from "@/mock/modules/procurement/types";
import { canSeeOffice } from "@/mock/people";
import type { ScopeType, Tone } from "@/mock/types";

/**
 * Pure helpers for purchase requests: totals, the remaining Final PPMP amount,
 * the CAF as recorded by the Budget Section, and the PR's next step. Reads of
 * other modules' collections are defensive — they may be empty.
 */

export const MARKET_METHODS = [
  "Request for quotations from suppliers",
  "Request for quotations and review of recent government contract prices (PhilGEPS award notices)",
  "Price monitoring against the DBM Procurement Service price list",
  "Canvass of manufacturer and distributor price lists",
];

export const UNITS = ["unit", "lot", "set", "piece", "box", "pack", "roll", "pair", "bottle", "vial", "kit", "rack", "month", "visit", "cylinder", "cubic metre"];

export function lineTotal(line: Pick<PrLineItem, "quantity" | "unitCost">): string {
  return multiplyAmount(line.unitCost || "0", Number.isFinite(line.quantity) ? line.quantity : 0);
}

export function linesTotal(lines: Array<Pick<PrLineItem, "quantity" | "unitCost">>): string {
  return sumAmounts(lines.map(lineTotal));
}

export function ppmpItemById(id: string | undefined): PpmpSourceItem | undefined {
  return id ? PPMP_ITEMS_BY_ID.get(id) : undefined;
}

/** Approved Final PPMP items the actor may raise a PR from (office scope). */
export function ppmpItemsInScope(actor: { officeId: string; scope: ScopeType }): PpmpSourceItem[] {
  return PPMP_SOURCE_ITEMS.filter((item) => canSeeOffice(actor, item.officeId));
}

/**
 * Amount already requested against a Final PPMP item. Rejected PRs and PRs
 * whose procurement activity was cancelled release their amount.
 */
export function ppmpRequested(itemId: string, prs: PurchaseRequest[], activities: ProcurementActivity[], excludePrId?: string): string {
  const cancelled = new Set(activities.filter((activity) => activity.status === "cancelled").map((activity) => activity.id));

  return sumAmounts(
    prs
      .filter((pr) => pr.ppmpItemId === itemId && pr.id !== excludePrId && pr.status !== "rejected" && !(pr.activityId && cancelled.has(pr.activityId)))
      .map((pr) => pr.total),
  );
}

export function ppmpRemaining(item: PpmpSourceItem, prs: PurchaseRequest[], activities: ProcurementActivity[], excludePrId?: string): string {
  return subtractAmounts(item.amount, ppmpRequested(item.id, prs, activities, excludePrId));
}

/** Minimal, defensively read view of the Budget module's CAF record. */
export interface CafLite {
  id: string;
  status?: unknown;
  number?: unknown;
  prId?: unknown;
  issuedAt?: unknown;
}

export interface CafInfo {
  state: "issued" | "prepared" | "superseded" | "none";
  number?: string;
  issuedAt?: string;
  /** Id of the Budget module's CAF record, when it exists (for linking). */
  cafRecordId?: string;
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

/** The CAF for a PR: the Budget Section's live record first, then what this module last recorded. */
export function cafFor(pr: PurchaseRequest, cafs: CafLite[]): CafInfo {
  const live = cafs.filter((caf) => caf && caf.prId === pr.id);
  const issued = live.find((caf) => caf.status === "issued");

  if (issued) {
    return { state: "issued", number: text(issued.number) ?? pr.cafNo, issuedAt: text(issued.issuedAt) ?? pr.cafIssuedAt, cafRecordId: issued.id };
  }

  if (pr.cafNo && pr.cafIssuedAt) {
    const recorded = live.find((caf) => caf.id === pr.cafId);

    return { state: "issued", number: pr.cafNo, issuedAt: pr.cafIssuedAt, cafRecordId: recorded?.id };
  }

  const prepared = live.find((caf) => caf.status === "prepared");

  if (prepared) {
    return { state: "prepared", cafRecordId: prepared.id };
  }

  if (live.some((caf) => caf.status === "superseded")) {
    return { state: "superseded" };
  }

  return { state: "none" };
}

export interface PrNextStep {
  label: string;
  tone: Tone;
  detail: string;
}

/** Where the PR stands in plain words, including what happens after approval. */
export function prNextStep(pr: PurchaseRequest, caf: CafInfo, activity: ProcurementActivity | undefined): PrNextStep {
  switch (pr.status) {
    case "draft":
      return { label: "Draft", tone: "neutral", detail: "Complete the items, market study and TOR, then submit to the division head." };
    case "submitted":
      return { label: "Awaiting division endorsement", tone: "info", detail: "The division head reviews the request against the approved PPMP item." };
    case "endorsed":
      return { label: "Awaiting Procurement Unit approval", tone: "info", detail: "The Procurement Unit checks completeness before approving." };
    case "returned":
      return { label: "Returned for correction", tone: "warning", detail: "Make the corrections noted in the return reason, then resubmit." };
    case "rejected":
      return { label: "Rejected", tone: "danger", detail: "The request cannot proceed. The reason is recorded permanently." };
    case "approved":
      if (activity?.status === "cancelled") {
        return {
          label: `Activity ${activity.referenceNo} cancelled`,
          tone: "danger",
          detail: "The procurement was cancelled with a recorded reason. The requested amount is released back to the Final PPMP item.",
        };
      }

      if (activity) {
        return { label: `Procurement activity ${activity.referenceNo}`, tone: "info", detail: "Procurement is under way. Follow the activity for the mode decision, calendar and bids." };
      }

      if (caf.state === "issued") {
        return { label: `CAF issued — ${caf.number ?? ""}`.trim(), tone: "success", detail: "Funds are certified. The BAC Secretariat can open the procurement activity." };
      }

      return {
        label: "Approved — awaiting CAF",
        tone: "info",
        detail: caf.state === "prepared" ? "The Budget Section has prepared the CAF; it is not yet issued." : "The Budget Section has been asked to issue the Certificate of Availability of Funds.",
      };
  }
}

/** Next PR number in the fiscal year's series, e.g. PR-2026-0056. */
export function nextPrNumber(prs: PurchaseRequest[], fiscalYear: number): { id: string; number: string } {
  const prefix = `PR-${fiscalYear}-`;
  const highest = prs.reduce((max, pr) => {
    if (!pr.number?.startsWith(prefix)) {
      return max;
    }

    const value = Number(pr.number.slice(prefix.length));

    return Number.isFinite(value) && value > max ? value : max;
  }, 0);
  const serial = String(highest + 1).padStart(4, "0");

  return { id: `pr-${fiscalYear}-${serial}`, number: `${prefix}${serial}` };
}

/** The parts of the Budget module's Final APP and fund records the PR picker reads, on the backend. */
export interface FinalAppSource {
  number?: string;
  status: string;
  supersededById?: string;
  fiscalYear: number;
  items: Array<{ id: string; ppmpItemId: string; officeId: string | null; description: string; category: string; abc: string; quarter: string; fundId: string }>;
}

/**
 * Backend mode: the lines a PR can be raised from are the lines of the locked
 * Final APP of record — each one a line of a division's current approved Final
 * PPMP. The server checks the lineage again when the PR is saved and submitted.
 */
export function apiPpmpSourceItems(actor: { officeId: string; scope: ScopeType }, finalApps: FinalAppSource[], funds: Array<{ id: string; title: string }>): PpmpSourceItem[] {
  const fundTitle = new Map(funds.map((fund) => [fund.id, fund.title]));

  return finalApps
    .filter((app) => app.status === "locked" && !app.supersededById)
    .flatMap((app) =>
      app.items.map((item, index) => ({
        id: item.ppmpItemId,
        reference: `${app.number ?? `Final APP ${app.fiscalYear}`} · line ${index + 1}`,
        title: item.description,
        officeId: item.officeId ?? "",
        category: item.category,
        fundSource: fundTitle.get(item.fundId) ?? "",
        amount: item.abc,
        appItemId: item.id,
        proposalId: "",
        proposalNo: "",
        schedule: item.quarter,
      })),
    )
    .filter((item) => canSeeOffice(actor, item.officeId));
}
