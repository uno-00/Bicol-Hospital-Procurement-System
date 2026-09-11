import { compareAmounts, fromCentavos, sumAmounts, toCentavos } from "@/lib/decimal";
import { daysFromToday } from "@/mock/clock";
import type { ActivityStage } from "@/mock/spine";
import { RATING_CRITERIA, SECURITY_FORMS } from "./config";
import type { Award, Contract, Delivery, Milestone, PaymentEntry, PerformanceSecurity } from "./types";

/**
 * Pure rules shared by the workflows, pages and dashboard cards. Nothing here
 * reads the real clock — "today" is always the demo date.
 */

// ------------------------------------------------------------ Numbering

/** Next number in a sequence such as NOA-2026-015 → NOA-2026-016. */
export function nextNumber(prefix: string, existing: Array<string | undefined>, width = 3): string {
  let max = 0;

  for (const value of existing) {
    if (value && value.startsWith(prefix)) {
      const parsed = Number.parseInt(value.slice(prefix.length), 10);

      if (!Number.isNaN(parsed) && parsed > max) {
        max = parsed;
      }
    }
  }

  return `${prefix}${String(max + 1).padStart(width, "0")}`;
}

// ------------------------------------------------------------- Awards

export function latestConflictCheck(award: Award) {
  return award.conflictChecks.length > 0 ? award.conflictChecks[award.conflictChecks.length - 1] : undefined;
}

export function savingsOf(abc: string, amount: string): { amount: string; percent: number } {
  const saved = fromCentavos(toCentavos(abc) - toCentavos(amount));
  const denominator = toCentavos(abc);
  const percent = denominator === BigInt(0) ? 0 : Number((toCentavos(saved) * BigInt(10000)) / denominator) / 100;

  return { amount: saved, percent };
}

export function stageForAward(award: Award): ActivityStage | null {
  switch (award.status) {
    case "recommended":
      return "recommended";
    case "approved":
      return "hope_approved";
    case "noa_issued":
      return "noa_issued";
    default:
      return null;
  }
}

// ---------------------------------------------------------- Contracts

export function stageForContract(contract: Contract): ActivityStage {
  switch (contract.status) {
    case "closed":
      return "closed";
    case "ntp_issued":
    case "implementing":
    case "completed":
      return "ntp_issued";
    case "signed":
      return "contracted";
    default:
      return "noa_issued";
  }
}

export function counterpartSignaturesDone(contract: Contract): boolean {
  return contract.signatures.filter((step) => step.role !== "hope").every((step) => Boolean(step.signedAt));
}

export function allSignaturesDone(contract: Contract): boolean {
  return contract.signatures.length > 0 && contract.signatures.every((step) => Boolean(step.signedAt));
}

/** The next unsigned rung of the ladder, in order. */
export function nextSignatureStep(contract: Contract) {
  return [...contract.signatures].sort((a, b) => a.order - b.order).find((step) => !step.signedAt);
}

/** The performance security currently relied on (latest entry that was not rejected). */
export function currentSecurity(contract: Contract): PerformanceSecurity | undefined {
  return [...contract.performanceSecurity].reverse().find((entry) => entry.status !== "rejected");
}

export function requiredSecurity(formCode: string, amount: string): string {
  const form = SECURITY_FORMS.find((candidate) => candidate.code === formCode);

  if (!form) {
    return "0.00";
  }

  return fromCentavos((toCentavos(amount) * BigInt(form.ratePercent)) / BigInt(100));
}

export function securityValidated(contract: Contract): boolean {
  const security = currentSecurity(contract);

  return security?.status === "validated" || security?.status === "released";
}

// ----------------------------------------------------- Implementation

export type DeliveryState = "for_inspection" | "awaiting_decision" | "accepted" | "rejected";

export function deliveryState(delivery: Delivery): DeliveryState {
  if (delivery.acceptance) {
    return delivery.acceptance.decision === "accepted" ? "accepted" : "rejected";
  }

  return delivery.inspection ? "awaiting_decision" : "for_inspection";
}

export type MilestoneState = "accepted" | "for_inspection" | "awaiting_decision" | "replacement_due" | "overdue" | "due_soon" | "upcoming";

export function milestoneState(contract: Contract, milestone: Milestone): MilestoneState {
  const deliveries = contract.deliveries.filter((delivery) => delivery.milestoneId === milestone.id);
  const states = deliveries.map(deliveryState);

  if (states.includes("accepted")) return "accepted";
  if (states.includes("awaiting_decision")) return "awaiting_decision";
  if (states.includes("for_inspection")) return "for_inspection";
  if (states.includes("rejected")) return "replacement_due";

  if (!contract.ntp) {
    return "upcoming";
  }

  const days = daysFromToday(milestone.dueDate);

  if (days < 0) return "overdue";
  if (days <= 14) return "due_soon";

  return "upcoming";
}

/** Sum of the milestone amounts — the priced delivery or service schedule. */
export function milestoneTotal(contract: Contract): string {
  return sumAmounts(contract.milestones.map((milestone) => milestone.amount));
}

/** Next Inspection and Acceptance Report number across every contract, e.g. IAR-2026-0230. */
export function nextIarNumber(contracts: Contract[]): string {
  return nextNumber(
    "IAR-2026-",
    contracts.flatMap((contract) => contract.deliveries.map((delivery) => delivery.inspection?.iarNo)),
    4,
  );
}

/** Next variation number of a contract: CTR-2026-003 → VO-2026-003-02. */
export function nextVariationNumber(contract: Contract): string {
  return nextNumber(`VO-${contract.number.replace(/^CTR-/, "")}-`, contract.variations.map((variation) => variation.number), 2);
}

export function milestoneProgress(contract: Contract): { accepted: number; total: number; percent: number } {
  const total = contract.milestones.length;
  const accepted = contract.milestones.filter((milestone) => milestoneState(contract, milestone) === "accepted").length;

  return { accepted, total, percent: total === 0 ? 0 : Math.round((accepted / total) * 100) };
}

export function nextMilestone(contract: Contract): Milestone | undefined {
  return [...contract.milestones]
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .find((milestone) => milestoneState(contract, milestone) !== "accepted");
}

export function deliveriesToInspect(contract: Contract): Delivery[] {
  return contract.deliveries.filter((delivery) => {
    const state = deliveryState(delivery);

    return state === "for_inspection" || state === "awaiting_decision";
  });
}

// ------------------------------------------------------------ Payments

export function paymentForDelivery(contract: Contract, deliveryId: string): PaymentEntry | undefined {
  return contract.payments.find((payment) => payment.deliveryId === deliveryId);
}

export function acceptedDeliveriesWithoutPayment(contract: Contract): Delivery[] {
  return contract.deliveries.filter((delivery) => deliveryState(delivery) === "accepted" && !paymentForDelivery(contract, delivery.id));
}

export function paymentTotals(contract: Contract): { paid: string; inProcess: string; recorded: string; balance: string } {
  const paid = sumAmounts(contract.payments.filter((payment) => payment.status === "paid_recorded").map((payment) => payment.amount));
  const inProcess = sumAmounts(contract.payments.filter((payment) => payment.status !== "paid_recorded").map((payment) => payment.amount));
  const recorded = sumAmounts([paid, inProcess]);

  return { paid, inProcess, recorded, balance: fromCentavos(toCentavos(contract.amount) - toCentavos(recorded)) };
}

export function paymentsPending(contract: Contract): PaymentEntry[] {
  return contract.payments.filter((payment) => payment.status !== "paid_recorded");
}

// ---------------------------------------------------------- Variations

export function cumulativeVariation(contract: Contract): string {
  return sumAmounts(contract.variations.map((variation) => variation.costImpact));
}

export function variationWithinLimit(contract: Contract, extraCost: string, limitPercent: number): boolean {
  const cap = (toCentavos(contract.originalAmount) * BigInt(limitPercent)) / BigInt(100);
  const total = toCentavos(cumulativeVariation(contract)) + toCentavos(extraCost);
  const absolute = total < BigInt(0) ? -total : total;

  return absolute <= cap;
}

// ------------------------------------------------------ Close-out & rating

export function weightedRating(scores: Record<string, number>): string {
  const totalWeight = RATING_CRITERIA.reduce((sum, criterion) => sum + criterion.weight, 0);
  const weighted = RATING_CRITERIA.reduce((sum, criterion) => sum + (scores[criterion.code] ?? 0) * criterion.weight, 0);

  return (Math.round((weighted / totalWeight) * 100) / 100).toFixed(2);
}

export interface CloseoutCheck {
  code: string;
  label: string;
  done: boolean;
  automatic: boolean;
}

/** Evidence required before close-out (FR-CON-008). Automatic checks are derived from the record. */
export function closeoutAutoChecks(contract: Contract): CloseoutCheck[] {
  const deliveriesOk = contract.milestones.length > 0 && contract.milestones.every((milestone) => milestoneState(contract, milestone) === "accepted");
  const paymentsOk = contract.deliveries
    .filter((delivery) => deliveryState(delivery) === "accepted")
    .every((delivery) => paymentForDelivery(contract, delivery.id)?.status === "paid_recorded");

  return [
    { code: "all_accepted", label: "Every milestone has an accepted deliverable", done: deliveriesOk, automatic: true },
    { code: "payments", label: "Payment status of every accepted deliverable recorded by Accounting as paid", done: paymentsOk, automatic: true },
    { code: "rating", label: "Supplier performance rated by the end-user office", done: contract.rating !== null, automatic: true },
  ];
}

export function closeoutBlockers(contract: Contract, manualCodes: string[]): string[] {
  const blockers = closeoutAutoChecks(contract)
    .filter((check) => !check.done)
    .map((check) => check.label);

  if (!contract.closeout) {
    blockers.push("Close-out checklist not yet prepared by the Procurement Unit");
  } else {
    const missing = manualCodes.filter((code) => !contract.closeout?.confirmed.includes(code));

    if (missing.length > 0) {
      blockers.push("Close-out checklist has unconfirmed items");
    }
  }

  return blockers;
}

export function amountWithin(amount: string, ceiling: string): boolean {
  return compareAmounts(amount, ceiling) <= 0;
}
