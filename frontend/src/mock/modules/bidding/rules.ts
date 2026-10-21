import { compareAmounts, sumAmounts } from "@/lib/decimal";
import { DEMO_NOW, toDate } from "@/mock/clock";
import { BAC_ROSTER, SAMPLE_QUORUM, type BacMember } from "./constants";
import type { BidEvaluation, BidOpening, EvaluationBidder, PostQualification, RankingEntry } from "./types";

/**
 * Pure business rules shared by the workflows (as guards) and the screens.
 * They read only the record passed in — never the store — so they are safe to
 * evaluate while rendering.
 */

/** The demo clock, or the prototype-only simulated time for this opening. */
export function effectiveNowMs(opening: Pick<BidOpening, "simulatedNow">): number {
  return opening.simulatedNow ? toDate(opening.simulatedNow).getTime() : DEMO_NOW.getTime();
}

export function deadlinePassed(opening: Pick<BidOpening, "bidDeadline" | "simulatedNow">): boolean {
  return toDate(opening.bidDeadline).getTime() <= effectiveNowMs(opening);
}

export function presentCount(opening: Pick<BidOpening, "attendance">): number {
  return opening.attendance.filter((entry) => entry.present).length;
}

const MEMBER_ROLE_LABELS: Record<string, string> = {
  chairperson: "Chairperson",
  vice_chairperson: "Vice-Chairperson",
  member: "Member",
  provisional_member: "Provisional member",
};

/** Who is counted for the quorum: the BAC seated today in connected mode, the sample roster otherwise. */
export function openingRoster(opening: Pick<BidOpening, "roster">): BacMember[] {
  if (opening.roster) {
    return opening.roster.map((member) => ({ id: member.memberId, userId: member.memberId, name: member.name, position: MEMBER_ROLE_LABELS[member.role] ?? member.role }));
  }

  return BAC_ROSTER;
}

/** The quorum rule: configured in connected mode (null until BRHMC sets it, open item 7), the sample value otherwise. */
export function quorumOf(opening: Pick<BidOpening, "roster" | "quorum">): { required: number | null; of: number } {
  if (opening.roster) {
    return { required: opening.quorum?.members ?? null, of: opening.roster.length };
  }

  return SAMPLE_QUORUM;
}

export function quorumMet(opening: Pick<BidOpening, "attendance" | "roster" | "quorum">): boolean {
  const { required } = quorumOf(opening);

  return required !== null && presentCount(opening) >= required;
}

export function videoSatisfied(opening: Pick<BidOpening, "video">): boolean {
  return !opening.video.required || Boolean(opening.video.reference?.trim());
}

/** Calculated bid price = amount as read + arithmetic corrections (only once the financial result is recorded). */
export function calculatedOf(bidder: EvaluationBidder): string | undefined {
  return bidder.financial.calculatedAmount;
}

export function correctionTotal(bidder: EvaluationBidder): string {
  return sumAmounts(bidder.financial.corrections.map((correction) => correction.amount));
}

export type BidderStanding = "pending" | "failed_completeness" | "ineligible" | "failed_technical" | "failed_financial" | "over_abc" | "responsive";

/** Where a bidder stands in the evaluation, in the order the checks apply. */
export function bidderStanding(bidder: EvaluationBidder, abc: string): BidderStanding {
  if (bidder.completeness.result === "incomplete") return "failed_completeness";
  if (bidder.eligibility?.result === "ineligible") return "ineligible";
  if (bidder.technical.result === "fail") return "failed_technical";

  const calculated = calculatedOf(bidder);

  if (calculated !== undefined && compareAmounts(calculated, abc) > 0) return "over_abc";
  if (bidder.financial.result === "fail") return "failed_financial";
  // Connected mode also needs the BAC's eligibility confirmation; the sample data has no such finding.
  if (bidder.eligibility && bidder.eligibility.result !== "eligible") return "pending";
  if (bidder.completeness.result === "complete" && bidder.technical.result === "pass" && calculated !== undefined) return "responsive";

  return "pending";
}

export const STANDING_LABELS: Record<BidderStanding, string> = {
  pending: "Under evaluation",
  failed_completeness: "Incomplete — failed",
  ineligible: "Ineligible",
  failed_technical: "Technically non-responsive",
  failed_financial: "Financially non-responsive",
  over_abc: "Exceeds ABC — disqualified",
  responsive: "Responsive",
};

export function pendingCompleteness(evaluation: BidEvaluation): EvaluationBidder[] {
  return evaluation.bidders.filter((bidder) => bidder.completeness.result === "pending");
}

export function pendingTechnical(evaluation: BidEvaluation): EvaluationBidder[] {
  return evaluation.bidders.filter((bidder) => bidder.completeness.result === "complete" && bidder.technical.result === "pending");
}

export function pendingFinancial(evaluation: BidEvaluation): EvaluationBidder[] {
  return evaluation.bidders.filter((bidder) => bidder.completeness.result === "complete" && bidder.technical.result === "pass" && bidder.financial.calculatedAmount === undefined);
}

/** Lowest calculated responsive bid ranks first; ties keep the earlier submission (sample rule). */
export function computeRanking(evaluation: BidEvaluation): RankingEntry[] {
  return evaluation.bidders
    .filter((bidder) => bidderStanding(bidder, evaluation.abc) === "responsive")
    .map((bidder, index) => ({ bidder, index }))
    .sort((a, b) => compareAmounts(a.bidder.financial.calculatedAmount ?? "0", b.bidder.financial.calculatedAmount ?? "0") || a.index - b.index)
    .map(({ bidder }, position) => ({
      rank: position + 1,
      submissionId: bidder.submissionId,
      supplierId: bidder.supplierId,
      calculatedAmount: bidder.financial.calculatedAmount ?? "0.00",
      postQual: "not_started" as const,
    }));
}

/** Bidders still in contention: responsive (or not yet decided) and not post-disqualified. */
export function biddersInContention(evaluation: BidEvaluation): number {
  if (evaluation.status === "ranked") {
    return (evaluation.ranking ?? []).filter((entry) => entry.postQual !== "failed").length;
  }

  return evaluation.bidders.filter((bidder) => {
    const standing = bidderStanding(bidder, evaluation.abc);

    return standing === "pending" || standing === "responsive";
  }).length;
}

export function postQualPending(record: PostQualification): number {
  return record.checklist.filter((item) => item.result === "pending").length;
}

export function postQualFailedItems(record: PostQualification): number {
  return record.checklist.filter((item) => item.result === "fail").length;
}

/** Deterministic, sample-only bid security check: a declaration or a positive amount. */
export function hasBidSecurity(security: { form: string; amount: string } | null): boolean {
  return security !== null && (security.form.toLowerCase().includes("declaration") || compareAmounts(security.amount, "0") > 0);
}
