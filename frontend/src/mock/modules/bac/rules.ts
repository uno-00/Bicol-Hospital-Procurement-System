import { daysFromToday } from "@/mock/clock";
import { formatDate } from "@/lib/format";
import type { Tone } from "@/mock/types";
import type { MycaApplicability, MycaRequest } from "./types";

/**
 * Placeholder business rules of the BAC & MYCA module. Every value here is a
 * sample standing in for a decision BRHMC has not yet confirmed (docs/
 * QUESTIONS-FOR-BRHMC.md — G4 MYCA; BAC structure and quorum). The UI labels
 * them wherever they are used.
 */

export const SAMPLE_VALUE_NOTE = "Awaiting BRHMC confirmation";

export const MYCA_RULE_NOTE = "Applicability rule awaiting BRHMC confirmation (G4)";

export const MYCA_RULE: {
  id: string;
  title: string;
  summary: string;
  questions: Array<{ key: keyof MycaApplicability; label: string; requiredAnswer: boolean }>;
} = {
  id: "myca-applicability-v1",
  title: "When is a MYCA required?",
  summary:
    "A Multi-Year Contract Authority is needed before procurement when a contract is implemented over more than one fiscal year and its cost is charged against the appropriations of more than one fiscal year. Recurring annual services funded each year are excluded.",
  questions: [
    { key: "spansFiscalYears", label: "Implementation or delivery extends beyond 31 December of the first fiscal year", requiredAnswer: true },
    { key: "chargedToMultipleYears", label: "Payments will be charged against the appropriations of more than one fiscal year", requiredAnswer: true },
    { key: "recurringAnnualService", label: "The item is a recurring annual service normally funded each year from MOOE", requiredAnswer: false },
  ],
};

export function mycaRequired(answers: MycaApplicability): boolean {
  return MYCA_RULE.questions.every((question) => answers[question.key] === question.requiredAnswer);
}

/** BAC composition check used when recording a new Office Order. */
export const BAC_MIN_VOTING_MEMBERS = 5;
export const BAC_MAX_VOTING_MEMBERS = 7;
export const TWG_MIN_MEMBERS = 3;

export const QUORUM_RULE_TEXT = "Majority of the voting members in the composition in force on the meeting date";

export function quorumRequired(votingMembers: number): number {
  return Math.floor(votingMembers / 2) + 1;
}

export const COI_DECLARATION_TEXT =
  "I declare that I am not related by consanguinity or affinity up to the third civil degree to any bidder, its officers, directors or beneficial owners, and that I have no financial or other interest in the outcome of this procurement. I will inform the BAC immediately if a conflict arises while the procurement is under way.";

export const TWG_SCOPES = [
  "Technical specifications review",
  "Market scoping and ABC validation",
  "Eligibility and completeness check",
  "Technical evaluation",
  "Financial evaluation",
  "Post-qualification",
];

export interface MycaGateResult {
  result: "pass" | "blocked" | "not_required";
  label: string;
  tone: Tone;
  detail: string;
}

/** Days before the end of validity from which a recorded MYCA is flagged. */
export const MYCA_EXPIRY_WARNING_DAYS = 90;

export type MycaValidityState = "valid" | "expiring" | "expired" | "not_yet_valid" | "not_issued";

export interface MycaValidity {
  state: MycaValidityState;
  label: string;
  tone: Tone;
  /** Days until the end of validity (negative once expired); undefined until recorded. */
  daysLeft?: number;
}

/** Validity of the recorded authority relative to today. Only a recorded issuance counts. */
export function mycaValidity(request: MycaRequest): MycaValidity {
  const issuance = request.status === "issued_recorded" ? request.issuance : undefined;

  if (!issuance) {
    return { state: "not_issued", label: request.status === "endorsed" ? "Awaiting DBM issuance" : "Not yet issued", tone: "neutral" };
  }

  const daysLeft = daysFromToday(issuance.validTo);

  if (daysFromToday(issuance.validFrom) > 0) {
    return { state: "not_yet_valid", label: `Takes effect ${formatDate(issuance.validFrom)}`, tone: "info", daysLeft };
  }

  if (daysLeft < 0) {
    return { state: "expired", label: `Expired ${formatDate(issuance.validTo)}`, tone: "danger", daysLeft };
  }

  if (daysLeft <= MYCA_EXPIRY_WARNING_DAYS) {
    return { state: "expiring", label: `Expires in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`, tone: "warning", daysLeft };
  }

  return { state: "valid", label: `Valid · ${daysLeft} days left`, tone: "success", daysLeft };
}

/**
 * The MYCA gate at Phase 3 (docs/diagrams/06): required and valid → pass;
 * required but missing, pending or expired → blocked; not required → pass.
 */
export function mycaGate(request: MycaRequest | undefined): MycaGateResult {
  if (!request) {
    return { result: "blocked", label: "Blocked — no MYCA on record", tone: "danger", detail: "The project needs a MYCA but no request has been filed." };
  }

  if (!mycaRequired(request.applicability)) {
    return { result: "not_required", label: "Not required", tone: "neutral", detail: "Under the applicability rule (awaiting BRHMC confirmation) this project does not need a MYCA." };
  }

  if (request.status !== "issued_recorded" || !request.issuance) {
    return { result: "blocked", label: "Blocked — MYCA not yet recorded", tone: "danger", detail: "Procurement cannot proceed until the DBM-issued MYCA is recorded with its evidence." };
  }

  if (daysFromToday(request.issuance.validFrom) > 0) {
    return { result: "blocked", label: "Blocked — not yet valid", tone: "warning", detail: `The recorded authority takes effect on ${formatDate(request.issuance.validFrom)}.` };
  }

  if (daysFromToday(request.issuance.validTo) < 0) {
    return { result: "blocked", label: "Blocked — MYCA expired", tone: "danger", detail: `The recorded authority expired on ${formatDate(request.issuance.validTo)}.` };
  }

  return { result: "pass", label: "Pass — valid MYCA", tone: "success", detail: `Valid until ${formatDate(request.issuance.validTo)}. Procurement may proceed.` };
}
