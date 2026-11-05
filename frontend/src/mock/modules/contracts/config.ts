import type { Tone } from "@/mock/types";
import type { AwardStatus, BidOutcome, CheckAnswer, PaymentStatus, SignatoryRole, SecurityStatus, VariationType } from "./types";

/**
 * Configurable values for award and contract administration. Every legal or
 * policy value here is a placeholder: the real values come from the approved
 * BRHMC policy configuration (docs/09 decision register, QUESTIONS D1/D2/D4/B6).
 */

export const PENDING_LABEL = "Pending BRHMC validation";

/** Short stage guidance shown on the award detail header. */
export const AWARD_STAGE_HINT: Record<AwardStatus, string> = {
  recommended: "BAC has recommended this bidder. Record the conflict-of-interest check and HoPE approval before issuing the Notice of Award.",
  approved: "HoPE has approved the recommendation. Issue the Notice of Award and record the supplier's conforme.",
  declined: "The award recommendation was declined. No Notice of Award may be issued for this bidder.",
  noa_issued: "Notice of Award issued. Prepare the contract and continue through signing, NTP and implementation.",
};

/** D1 — electronic signatures are not yet accepted; each rung is an in-system recorded approval. */
export const SIGNATURE_HONESTY = "Recorded approval — not a digital signature";

/** B6 — payment status is recorded, never claimed as a bank disbursement. */
export const PAYMENT_HONESTY = "Recorded by Accounting — the system does not disburse or confirm bank payment";

export const TRACKED_ONLY = "Recorded by staff — not transmitted";

/** D2 — placeholder signing order until Legal confirms the required sequence and signatories. */
export const SIGNING_ORDER: Array<{ role: SignatoryRole; label: string; capture: "in_system" | "signed_copy"; hint: string }> = [
  { role: "supplier", label: "Supplier's authorised representative", capture: "signed_copy", hint: "Signs the printed contract; the Procurement Unit records the signed copy." },
  { role: "end_user_head", label: "End-user head", capture: "signed_copy", hint: "Signs as the implementing office; recorded by the Procurement Unit." },
  { role: "hope", label: "Head of the Procuring Entity", capture: "in_system", hint: "The HoPE records the approval in the system, which completes the ladder." },
];

export const SIGNATORY_LABEL: Record<SignatoryRole, string> = {
  supplier: "Supplier's authorised representative",
  end_user_head: "End-user head",
  hope: "Head of the Procuring Entity",
};

/** Performance security forms and rates (placeholder values patterned on the procurement rules). */
export const SECURITY_FORMS: Array<{ code: string; label: string; ratePercent: number }> = [
  { code: "cash", label: "Cash, cashier's or manager's check", ratePercent: 5 },
  { code: "bank_guarantee", label: "Bank draft/guarantee or irrevocable letter of credit", ratePercent: 5 },
  { code: "surety_bond", label: "Surety bond callable upon demand", ratePercent: 30 },
];

export function securityForm(code: string) {
  return SECURITY_FORMS.find((form) => form.code === code);
}

export const SECURITY_STATUS: Record<SecurityStatus, { label: string; tone: Tone }> = {
  received: { label: "Received — pending validation", tone: "info" },
  validated: { label: "Validated", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
  released: { label: "Released", tone: "neutral" },
};

/** Day counts written into the Notice of Award (placeholder values). */
export const NOA_TERMS = { performanceSecurityDays: 10, contractSigningDays: 10 };

/** Cumulative variation limit as a percentage of the original contract amount (placeholder until validated). */
export const VARIATION_LIMIT_PERCENT = 10;

/** D4 — placeholder conflict-of-interest and beneficial-ownership checklist. */
export const CONFLICT_CHECKLIST: Array<{ code: string; label: string }> = [
  { code: "relationship", label: "No relationship up to the third civil degree between the bidder's owners or officers and the HoPE, BAC, TWG, Secretariat or end-user head" },
  { code: "bo_declared", label: "Beneficial ownership information declared by the bidder and reviewed" },
  { code: "bo_match", label: "No beneficial owner is a BRHMC official or employee, or a relative of one" },
  { code: "blacklist", label: "Bidder and its beneficial owners are not blacklisted or suspended (supplier record and blacklist checked)" },
  { code: "sworn", label: "Omnibus sworn statement and conflict-of-interest declaration on file and consistent" },
  { code: "prior_role", label: "No official involved in this procurement worked for or advised the bidder within the past year" },
];

export const CHECK_ANSWER: Record<CheckAnswer, { label: string; tone: Tone }> = {
  clear: { label: "Clear", tone: "success" },
  flagged: { label: "Flagged", tone: "danger" },
  not_applicable: { label: "Not applicable", tone: "neutral" },
};

/** Supplier performance rating method (placeholder weights, FR-CON-009). */
export const RATING_CRITERIA: Array<{ code: string; label: string; weight: number; description: string }> = [
  { code: "quality", label: "Quality", weight: 40, description: "Goods and services met the technical specifications." },
  { code: "timeliness", label: "Timeliness", weight: 30, description: "Deliveries and services were on schedule." },
  { code: "compliance", label: "Compliance", weight: 20, description: "Contract terms, documents and warranties were complied with." },
  { code: "responsiveness", label: "Responsiveness", weight: 10, description: "Supplier acted promptly on requests, complaints and replacements." },
];

export const RATING_SCALE: Array<{ value: number; label: string }> = [
  { value: 5, label: "5 — Excellent" },
  { value: 4, label: "4 — Very satisfactory" },
  { value: 3, label: "3 — Satisfactory" },
  { value: 2, label: "2 — Needs improvement" },
  { value: 1, label: "1 — Poor" },
];

export const PAYMENT_STATUS: Record<PaymentStatus, { label: string; tone: Tone }> = {
  processing: { label: "Processing", tone: "info" },
  voucher_prepared: { label: "Voucher prepared", tone: "info" },
  paid_recorded: { label: "Paid per Accounting records", tone: "success" },
};

export const PAYMENT_ORDER: PaymentStatus[] = ["processing", "voucher_prepared", "paid_recorded"];

export const VARIATION_TYPE: Record<VariationType, string> = {
  time_extension: "Time extension",
  variation_order: "Variation order",
  scope_clarification: "Scope clarification",
};

export const BID_OUTCOME: Record<BidOutcome, { label: string; tone: Tone }> = {
  recommended: { label: "Recommended for award", tone: "success" },
  responsive: { label: "Responsive", tone: "neutral" },
  post_qual_failed: { label: "Failed post-qualification", tone: "danger" },
  non_responsive: { label: "Not responsive", tone: "danger" },
  disqualified: { label: "Disqualified", tone: "danger" },
};

/** Close-out checklist items confirmed by the Procurement Unit (automatic checks are derived). */
export const CLOSEOUT_MANUAL: Array<{ code: string; label: string }> = [
  { code: "final_iar", label: "Final Inspection and Acceptance Report filed (COA GAM Appendix 62)" },
  { code: "security_release", label: "Performance security released only after the Certificate of Final Acceptance (IRR Sec. 68.6)" },
  { code: "warranty", label: "Warranty security posted: retention money or special bank guarantee of 1% to 5% (IRR Sec. 90.1)" },
  { code: "records", label: "Contract file complete and forwarded for records retention" },
];

export const FUND_SOURCES = [
  "GAA 2026 — Maintenance and Other Operating Expenses",
  "GAA 2026 — Capital Outlay",
  "Retained Hospital Income 2026",
];
