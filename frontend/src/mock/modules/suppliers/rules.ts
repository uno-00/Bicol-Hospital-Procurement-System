import { PROCUREMENT_FROM_API } from "@/config/env";
import { compareAmounts, fromCentavos, toCentavos } from "@/lib/decimal";
import { loadedCollection } from "@/mock/loaded-collections";
import { formatDate } from "@/lib/format";
import { daysFromToday } from "@/mock/clock";
import type { SupplierBase } from "@/mock/types";
import type { SupplierDocument, SupplierProfile, SupplierStatus } from "./types";

/**
 * Supplier business rules: the required-document checklist, document states,
 * approval / participation gates and bid-security amounts. Every period and
 * amount here is a sample value pending BRHMC confirmation (questions A9, A10).
 */

export interface DocumentRequirement {
  code: string;
  label: string;
  shortLabel: string;
  description: string;
  validity: string;
  /** An expiry ("valid until") date is required on upload. */
  expires: boolean;
  appliesTo: "all" | string[];
}

/** Days before expiry when a document is flagged. Sample value — pending BRHMC confirmation. */
export const EXPIRY_WARNING_DAYS = 30;

/** Default blacklisting period. Sample value — pending BRHMC confirmation (A10). */
export const BLACKLIST_PERIOD_DAYS = 365;

/** Notice given before suspension for an expired document. Sample value — pending BRHMC confirmation (A9). */
export const SUSPENSION_NOTICE_DAYS = 14;

/** Target for completing a registration review. Sample value — pending BRHMC confirmation. */
export const REVIEW_TARGET_DAYS = 7;

/** Clarification requests close this many calendar days before the bid deadline. Sample value — pending BRHMC confirmation. */
export const CLARIFICATION_CUTOFF_DAYS = 10;

export const FDA_REGULATED_CATEGORIES = [
  "Medical Equipment",
  "Medical & Surgical Supplies",
  "Laboratory Equipment & Reagents",
  "Surgical Instruments",
  "Pharmaceuticals",
  "Medical Gases",
  "Imaging & Biomedical Services",
];

export const PRODUCT_REGISTRATION_CATEGORIES = ["Pharmaceuticals", "Medical Gases", "Laboratory Equipment & Reagents"];

export const SUPPLIER_CATEGORIES = [
  "Medical Equipment",
  "Medical & Surgical Supplies",
  "Laboratory Equipment & Reagents",
  "Surgical Instruments",
  "Pharmaceuticals",
  "Medical Gases",
  "Imaging & Biomedical Services",
  "Hospital Furniture & Fixtures",
  "Linen & Garments",
  "IT Equipment",
  "Transport Equipment",
  "Facilities & Engineering Supplies",
];

/** Sample checklist — pending BRHMC (A9). */
export const DOCUMENT_REQUIREMENTS: DocumentRequirement[] = [
  {
    code: "philgeps",
    label: "PhilGEPS Certificate of Registration (Platinum)",
    shortLabel: "PhilGEPS certificate",
    description: "Current Platinum membership certificate issued by PhilGEPS.",
    validity: "One year from issue",
    expires: true,
    appliesTo: "all",
  },
  {
    code: "sec_dti",
    label: "SEC, DTI or CDA certificate of registration",
    shortLabel: "SEC / DTI / CDA registration",
    description: "SEC registration for corporations and partnerships, DTI business name registration for sole proprietors, or CDA registration for cooperatives.",
    validity: "SEC: no expiry · DTI: five years",
    expires: false,
    appliesTo: "all",
  },
  {
    code: "mayors_permit",
    label: "Mayor's or business permit",
    shortLabel: "Mayor's permit",
    description: "Current permit from the city or municipality of the principal place of business.",
    validity: "Calendar year, or as stated on the permit",
    expires: true,
    appliesTo: "all",
  },
  {
    code: "bir_cor",
    label: "BIR Certificate of Registration (Form 2303)",
    shortLabel: "BIR registration (2303)",
    description: "Certificate of registration issued by the BIR Revenue District Office.",
    validity: "No expiry",
    expires: false,
    appliesTo: "all",
  },
  {
    code: "tax_clearance",
    label: "BIR tax clearance for bidding purposes",
    shortLabel: "Tax clearance",
    description: "Tax clearance issued for bidding purposes under current BIR rules.",
    validity: "One year from issue",
    expires: true,
    appliesTo: "all",
  },
  {
    code: "afs",
    label: "Audited financial statements, latest year (stamped received by BIR)",
    shortLabel: "Audited financial statements",
    description: "Complete audited statements with the independent auditor's report and the BIR or eFPS filing stamp.",
    validity: "Until the next annual filing deadline (15 April)",
    expires: true,
    appliesTo: "all",
  },
  {
    code: "omnibus",
    label: "Omnibus sworn statement (notarised)",
    shortLabel: "Omnibus sworn statement",
    description: "Annual statement kept on file. A bid-specific statement is still submitted with each bid where required.",
    validity: "One year from notarisation",
    expires: true,
    appliesTo: "all",
  },
  {
    code: "fda_lto",
    label: "FDA License to Operate (medical device or drug establishment)",
    shortLabel: "FDA License to Operate",
    description: "Required where applicable — distributors, importers and service providers of health products.",
    validity: "As stated on the license",
    expires: true,
    appliesTo: FDA_REGULATED_CATEGORIES,
  },
  {
    code: "product_reg",
    label: "FDA product registration (CPR / CMDN) of offered products",
    shortLabel: "FDA product registration",
    description: "Required where applicable — registered drugs, medical gases, reagents and analyzers offered to BRHMC.",
    validity: "As stated on each certificate",
    expires: true,
    appliesTo: PRODUCT_REGISTRATION_CATEGORIES,
  },
];

export const REQUIREMENTS_BY_CODE = new Map(DOCUMENT_REQUIREMENTS.map((requirement) => [requirement.code, requirement]));

/**
 * Connected mode: the list BRHMC configured (reference list supplier.required_documents),
 * one list for every supplier. Validity periods and category rules are not configured,
 * so none are shown or applied.
 */
function configuredRequirements(): DocumentRequirement[] {
  const items = loadedCollection("supplierRequirements") as unknown as Array<{ code: string; label: string }>;

  return items.map((item) => ({ code: item.code, label: item.label, shortLabel: item.label, description: "", validity: "", expires: false, appliesTo: "all" }));
}

export function requirementsFor(category: string): DocumentRequirement[] {
  if (PROCUREMENT_FROM_API) {
    return configuredRequirements();
  }

  return DOCUMENT_REQUIREMENTS.filter((requirement) => requirement.appliesTo === "all" || requirement.appliesTo.includes(category));
}

export function requirementLabel(code: string): string {
  if (PROCUREMENT_FROM_API) {
    return configuredRequirements().find((requirement) => requirement.code === code)?.shortLabel ?? code.replaceAll("_", " ");
  }

  return REQUIREMENTS_BY_CODE.get(code)?.shortLabel ?? code;
}

export type DocumentState = "missing" | "expired" | "needs_correction" | "pending" | "expiring" | "valid";

export interface ChecklistItem {
  requirement: DocumentRequirement;
  current?: SupplierDocument;
  /** Older versions, newest first. Approved versions are never overwritten. */
  previous: SupplierDocument[];
  state: DocumentState;
  daysToExpiry: number | null;
}

export function documentState(document: SupplierDocument | undefined): DocumentState {
  if (!document) {
    return "missing";
  }

  const days = document.expiresAt ? daysFromToday(document.expiresAt) : null;

  if (days !== null && days < 0) return "expired";
  if (document.validation === "needs_correction") return "needs_correction";
  if (document.validation === "pending") return "pending";
  if (days !== null && days <= EXPIRY_WARNING_DAYS) return "expiring";

  return "valid";
}

export function checklistFor(profile: Pick<SupplierProfile, "category" | "documents">): ChecklistItem[] {
  return requirementsFor(profile.category).map((requirement) => {
    const versions = profile.documents.filter((document) => document.requirement === requirement.code).sort((a, b) => b.version - a.version);
    const current = versions[0];

    return {
      requirement,
      current,
      previous: versions.slice(1),
      state: documentState(current),
      daysToExpiry: current?.expiresAt ? daysFromToday(current.expiresAt) : null,
    };
  });
}

export interface DocumentReadiness {
  items: ChecklistItem[];
  total: number;
  missing: ChecklistItem[];
  expired: ChecklistItem[];
  needsCorrection: ChecklistItem[];
  pending: ChecklistItem[];
  expiring: ChecklistItem[];
  valid: ChecklistItem[];
  /** Pending items whose expiry also falls inside the warning window. */
  pendingExpiring: ChecklistItem[];
}

export function documentReadiness(profile: Pick<SupplierProfile, "category" | "documents">): DocumentReadiness {
  const items = checklistFor(profile);
  const of = (state: DocumentState) => items.filter((item) => item.state === state);

  return {
    items,
    total: items.length,
    missing: of("missing"),
    expired: of("expired"),
    needsCorrection: of("needs_correction"),
    pending: of("pending"),
    expiring: of("expiring"),
    valid: of("valid"),
    pendingExpiring: items.filter((item) => item.state === "pending" && item.daysToExpiry !== null && item.daysToExpiry <= EXPIRY_WARNING_DAYS),
  };
}

function names(items: ChecklistItem[]): string {
  return items.map((item) => item.requirement.shortLabel).join(", ");
}

function expiredNames(items: ChecklistItem[]): string {
  return items.map((item) => `${item.requirement.shortLabel} (expired ${formatDate(item.current?.expiresAt)})`).join(", ");
}

/** Registration approval gate: every required document present, unexpired and validated. */
export function approvalBlocker(profile: SupplierProfile): string | null {
  const readiness = documentReadiness(profile);
  const reasons: string[] = [];

  if (readiness.missing.length > 0) reasons.push(`Missing required documents: ${names(readiness.missing)}.`);
  if (readiness.expired.length > 0) reasons.push(`Expired documents cannot be accepted: ${expiredNames(readiness.expired)}.`);
  if (readiness.needsCorrection.length > 0) reasons.push(`Flagged for correction: ${names(readiness.needsCorrection)} — return the registration so the supplier can correct them.`);
  if (readiness.pending.length > 0) reasons.push(`Validate every required document first (${readiness.pending.length} awaiting validation: ${names(readiness.pending)}).`);

  return reasons.length > 0 ? reasons.join(" ") : null;
}

/** The supplier may resubmit once every flagged, missing or expired document has been replaced. */
export function resubmitBlocker(profile: SupplierProfile): string | null {
  const readiness = documentReadiness(profile);
  const reasons: string[] = [];

  if (readiness.missing.length > 0) reasons.push(`Upload the missing documents: ${names(readiness.missing)}.`);
  if (readiness.expired.length > 0) reasons.push(`Replace the expired documents: ${expiredNames(readiness.expired)}.`);
  if (readiness.needsCorrection.length > 0) reasons.push(`Upload corrected versions of: ${names(readiness.needsCorrection)}.`);

  return reasons.length > 0 ? reasons.join(" ") : null;
}

/** Reinstatement requires every required document to be current and validated. */
export function reinstatementBlocker(profile: SupplierProfile): string | null {
  const readiness = documentReadiness(profile);
  const reasons: string[] = [];

  if (readiness.missing.length > 0) reasons.push(`Missing required documents: ${names(readiness.missing)}.`);
  if (readiness.expired.length > 0) reasons.push(`Still expired: ${expiredNames(readiness.expired)}. Upload and validate a renewed version first.`);
  if (readiness.needsCorrection.length > 0) reasons.push(`Flagged for correction: ${names(readiness.needsCorrection)}.`);
  if (readiness.pending.length > 0) reasons.push(`Validate the renewed documents first: ${names(readiness.pending)}.`);

  return reasons.length > 0 ? reasons.join(" ") : null;
}

export function liftBlacklistBlocker(profile: SupplierProfile): string | null {
  if (profile.blacklistUntil && daysFromToday(profile.blacklistUntil) > 0) {
    return `The blacklisting period runs until ${formatDate(profile.blacklistUntil)} (period pending validation, A10).`;
  }

  return reinstatementBlocker(profile);
}

/** Eligibility gate applied when a supplier joins an opportunity or submits a bid (docs/diagrams/04). */
export function participationBlocker(profile: SupplierProfile | undefined): string | null {
  if (!profile) return "Your supplier record could not be found.";
  if (profile.status === "suspended") return "Your company is suspended and cannot join opportunities or submit bids.";
  if (profile.status === "blacklisted") return "Your company is blacklisted and cannot take part in BRHMC procurement.";
  if (profile.status !== "approved") return "Only approved suppliers can join opportunities and submit bids.";

  const readiness = documentReadiness(profile);
  const reasons: string[] = [];

  if (readiness.missing.length > 0) reasons.push(`Missing documents: ${names(readiness.missing)}.`);
  if (readiness.expired.length > 0) reasons.push(`Expired documents: ${expiredNames(readiness.expired)}.`);
  if (readiness.needsCorrection.length > 0) reasons.push(`Documents needing correction: ${names(readiness.needsCorrection)}.`);

  return reasons.length > 0 ? reasons.join(" ") : null;
}

/** Portal capabilities follow the company's standing (src/mock/supplier-session.ts). */
export function portalBaseStatus(status: SupplierStatus): SupplierBase["status"] {
  return status === "under_review" || status === "registering" ? "pending" : status;
}

export type SecurityFormCode = "declaration" | "cash" | "bank" | "surety";

export interface SecurityForm {
  code: SecurityFormCode;
  label: string;
  percent: number;
  description: string;
}

/** Bid security forms and percentages of the ABC. Sample values — pending BRHMC confirmation. */
export const BID_SECURITY_FORMS: SecurityForm[] = [
  { code: "declaration", label: "Bid Securing Declaration", percent: 0, description: "Sworn declaration; no amount is posted. Withdrawing a bid or refusing to accept an award leads to suspension from bidding." },
  { code: "cash", label: "Cash, cashier's or manager's check", percent: 2, description: "Issued by a universal or commercial bank." },
  { code: "bank", label: "Bank draft, guarantee or irrevocable letter of credit", percent: 2, description: "Issued by a universal or commercial bank." },
  { code: "surety", label: "Surety bond", percent: 5, description: "Callable on demand, issued by a surety or insurance company certified by the Insurance Commission." },
];

/** percent% of an amount, in decimal strings (rounded half up to the centavo). */
export function percentOfAmount(amount: string, percent: number): string {
  const scaled = toCentavos(amount) * BigInt(Math.round(percent * 100));
  const divisor = BigInt(10000);

  return fromCentavos((scaled + divisor / BigInt(2)) / divisor);
}

const FEE_BRACKETS: Array<[string, string]> = [
  ["500000.00", "500.00"],
  ["1000000.00", "1000.00"],
  ["5000000.00", "5000.00"],
  ["10000000.00", "10000.00"],
  ["50000000.00", "25000.00"],
  ["500000000.00", "50000.00"],
];

/** Fee for the bidding documents by ABC bracket. Sample schedule — pending BRHMC confirmation. */
export function biddingDocumentsFee(abc: string, negotiated = false): string {
  if (negotiated) {
    return "0.00";
  }

  for (const [ceiling, fee] of FEE_BRACKETS) {
    if (compareAmounts(abc, ceiling) <= 0) {
      return fee;
    }
  }

  return "75000.00";
}
