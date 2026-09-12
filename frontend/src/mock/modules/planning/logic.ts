import { routes } from "@/config/routes";
import { compareAmounts, fromCentavos, isValidAmount, multiplyAmount, sumAmounts, toCentavos } from "@/lib/decimal";
import { formatMoney } from "@/lib/format";
import { DEMO_TODAY, toDate } from "@/mock/clock";
import { OFFICES, officeById, officeChain, officeName } from "@/mock/people";
import { SPINE_BY_KEY } from "@/mock/spine";
import type { Tone } from "@/mock/types";
import type {
  AppItem,
  AppSchedule,
  Bp202Line,
  Bp202Package,
  DbmComponents,
  ExpenseClass,
  IndicativeApp,
  IndicativePpmp,
  PpmpLine,
  Priority,
  Proposal,
  ProposalLineItem,
  ProposalSections,
  Quarter,
  RankingCriterion,
  RankingEntry,
  RankingRound,
  WfpLine,
  YearAmount,
} from "./types";

/**
 * Pure planning rules shared by the workflows, the seed data and the screens.
 * Nothing here reads the store, so it is safe to import anywhere.
 */

export const SAMPLE_LABEL = "Pending validation — to be confirmed by BRHMC";
export const SAMPLE_METHOD_LABEL = "Ranking criteria and weights are pending validation by BRHMC (Decision Register item 2)";

export const PROPOSAL_CATEGORIES = [
  "Medical Equipment",
  "Imaging Equipment",
  "Laboratory Equipment",
  "Laboratory Reagents",
  "Medical Supplies",
  "Medical Gases",
  "Surgical Instruments",
  "Drugs and Medicines",
  "Linen & Garments",
  "IT Equipment",
  "IT Software and Services",
  "Facilities Equipment",
  "Infrastructure and Repairs",
  "Transport Equipment",
  "Maintenance Services",
  "General Support Services",
];

export const EXPENSE_CLASS_LABELS: Record<ExpenseClass, string> = {
  MOOE: "Maintenance and Other Operating Expenses (MOOE)",
  CO: "Capital Outlay (CO)",
};

export const QUARTERS: Quarter[] = ["Q1", "Q2", "Q3", "Q4"];

export const QUARTER_LABELS: Record<Quarter, string> = {
  Q1: "Q1 (January–March)",
  Q2: "Q2 (April–June)",
  Q3: "Q3 (July–September)",
  Q4: "Q4 (October–December)",
};

/** A proponent's priority is a category, not a status: every tone is neutral. */
export const PRIORITY_META: Record<Priority, { label: string; tone: Tone }> = {
  high: { label: "High", tone: "neutral" },
  medium: { label: "Medium", tone: "neutral" },
  low: { label: "Low", tone: "neutral" },
};

export const FUND_SOURCES = ["GAA — Maintenance and Other Operating Expenses", "GAA — Capital Outlay", "Retained Hospital Income"];

export function defaultFundSource(expenseClass: ExpenseClass): string {
  return expenseClass === "MOOE" ? FUND_SOURCES[0] : FUND_SOURCES[1];
}

/** "GAA — Capital Outlay" → "GAA 2027 — Capital Outlay" (matches the Budget module's fund names). */
export function fundLabel(source: string, fiscalYear: number): string {
  if (source.startsWith("GAA —")) {
    return source.replace("GAA —", `GAA ${fiscalYear} —`);
  }

  if (source === "Retained Hospital Income") {
    return `Retained Hospital Income ${fiscalYear}`;
  }

  return source;
}

export const MARKET_METHODS = [
  "Request for indicative quotations",
  "Canvass of published price lists",
  "Reference to recent contract prices",
];

/** Action labels shared by the workflow definitions and the seeded history. */
export const CALL_ACTIONS = { open: "Open Budget Call", close: "Close Budget Call" } as const;

export const PROPOSAL_ACTIONS = {
  submit: "Submit for endorsement",
  resubmit: "Resubmit for endorsement",
  endorse: "Endorse",
  approve: "Approve proposal",
  return: "Return to proponent",
  reject: "Reject proposal",
} as const;

export const PPMP_ACTIONS = { consolidate: "Consolidate", revise: "Create revision" } as const;

export const RANKING_ACTIONS = { start_scoring: "Start scoring", complete: "Complete ranking", record_selection: "Record selection" } as const;

export const APP_ACTIONS = {
  generate: "Generate from selected projects",
  approve: "Approve Indicative APP",
  return: "Return for regeneration",
  lock: "Lock this version",
} as const;

export const DBM_ACTIONS = { prepare: "Mark ready for submission", record_submission: "Record external submission" } as const;

export type FieldErrors = Record<string, string>;

const DAY_MS = 86_400_000;

function daysBetween(from: string, to: string): number {
  return Math.round((toDate(to.slice(0, 10)).getTime() - toDate(from.slice(0, 10)).getTime()) / DAY_MS);
}

export function normalizeAmount(text: string): string {
  return isValidAmount(text) ? fromCentavos(toCentavos(text)) : text;
}

function averageAmount(values: string[]): string {
  if (values.length === 0) {
    return "0.00";
  }

  return fromCentavos(toCentavos(sumAmounts(values)) / BigInt(values.length));
}

/* ------------------------------------------------------------------ */
/* HGDG                                                                */
/* ------------------------------------------------------------------ */

export const HGDG_ELEMENTS = [
  "Participation of women and men in identifying the need",
  "Collection of sex-disaggregated data and gender information",
  "Analysis of the gender issues the project will address",
  "Gender equality goals, outcomes and outputs",
  "Activities that respond to the gender issues identified",
  "Gender-sensitive monitoring indicators and targets",
  "Monitoring and evaluation system covers GAD results",
  "Resources and budget for GAD-related activities",
  "Link to the agency's GAD agenda and plan",
  "Equal access for women, men and vulnerable patients",
];

export const HGDG_MAX_SCORE = HGDG_ELEMENTS.length * 2;

export const HGDG_RATINGS = [
  { value: 0, label: "0 — Not done" },
  { value: 1, label: "1 — Partly done" },
  { value: 2, label: "2 — Fully done" },
];

export function hgdgScore(scores: Array<number | null>): number {
  return scores.reduce<number>((total, value) => total + (value ?? 0), 0);
}

/** HGDG design-stage bands. The bands are sample values pending BRHMC confirmation. */
export function hgdgBand(score: number): { label: string; tone: Tone } {
  if (score >= 15) return { label: "Gender-responsive", tone: "success" };
  if (score >= 8) return { label: "Gender-sensitive", tone: "neutral" };
  if (score >= 4) return { label: "Promising GAD prospects", tone: "neutral" };

  return { label: "GAD is invisible", tone: "warning" };
}

export function validateHgdg(section: { genderIssue: string; scores: Array<number | null> }): FieldErrors {
  const errors: FieldErrors = {};
  const unrated = HGDG_ELEMENTS.length - section.scores.filter((value) => value !== null && value !== undefined).length;

  if (section.genderIssue.trim().length < 20) {
    errors.genderIssue = "Describe the gender issue or concern the project addresses (at least 20 characters).";
  }

  if (unrated > 0) {
    errors.scores = `Rate every checklist element — ${unrated} not rated yet.`;
  }

  return errors;
}

/* ------------------------------------------------------------------ */
/* Market scoping                                                      */
/* ------------------------------------------------------------------ */

/** Sample values — pending BRHMC confirmation. */
export const MIN_QUOTATIONS = 3;
export const QUOTATION_VALIDITY_DAYS = 90;

export function validateMarketScoping(
  section: { method: string; quotations: Array<{ supplierId: string; amount: string; quotedOn: string }> },
  referenceDate: string,
): FieldErrors {
  const errors: FieldErrors = {};

  if (!section.method) {
    errors.method = "Choose how the market was scoped.";
  }

  section.quotations.forEach((quotation, index) => {
    if (!quotation.supplierId) {
      errors[`q.${index}.supplierId`] = "Choose a supplier.";
    }

    if (!isValidAmount(quotation.amount) || compareAmounts(quotation.amount, "0") <= 0) {
      errors[`q.${index}.amount`] = "Enter the quoted amount.";
    }

    if (!quotation.quotedOn) {
      errors[`q.${index}.quotedOn`] = "Enter the quotation date.";
    } else if (daysBetween(quotation.quotedOn, referenceDate) < 0) {
      errors[`q.${index}.quotedOn`] = "The date cannot be in the future.";
    } else if (daysBetween(quotation.quotedOn, referenceDate) > QUOTATION_VALIDITY_DAYS) {
      errors[`q.${index}.quotedOn`] = `Older than ${QUOTATION_VALIDITY_DAYS} days.`;
    }
  });

  const suppliers = section.quotations.map((quotation) => quotation.supplierId).filter(Boolean);
  const stale = section.quotations.filter((quotation) => quotation.quotedOn && daysBetween(quotation.quotedOn, referenceDate) > QUOTATION_VALIDITY_DAYS).length;

  if (section.quotations.length < MIN_QUOTATIONS) {
    errors.quotations = `Attach at least ${MIN_QUOTATIONS} indicative quotations — ${section.quotations.length} so far.`;
  } else if (new Set(suppliers).size !== suppliers.length) {
    errors.quotations = "Each quotation must come from a different supplier.";
  } else if (stale > 0) {
    errors.quotations = `${stale} quotation${stale === 1 ? " is" : "s are"} older than ${QUOTATION_VALIDITY_DAYS} days — obtain updated quotations.`;
  } else if (Object.keys(errors).some((key) => key.startsWith("q."))) {
    errors.quotations = "Complete the details of every quotation.";
  }

  return errors;
}

export function quotationStats(quotations: Array<{ amount: string }>): { lowest: string; highest: string; average: string } | null {
  const amounts = quotations.map((quotation) => quotation.amount).filter((amount) => isValidAmount(amount) && compareAmounts(amount, "0") > 0);

  if (amounts.length === 0) {
    return null;
  }

  const sorted = [...amounts].sort(compareAmounts);

  return { lowest: normalizeAmount(sorted[0]), highest: normalizeAmount(sorted[sorted.length - 1]), average: averageAmount(amounts) };
}

/* ------------------------------------------------------------------ */
/* TOR and WFP                                                         */
/* ------------------------------------------------------------------ */

export function validateTor(section: { scope: string; deliverables: string[]; timeline: string; specifications: string }): FieldErrors {
  const errors: FieldErrors = {};

  if (section.scope.trim().length < 30) {
    errors.scope = "Describe the scope of work or supply (at least 30 characters).";
  }

  if (section.deliverables.filter((item) => item.trim() !== "").length === 0) {
    errors.deliverables = "List at least one deliverable.";
  }

  if (section.timeline.trim().length < 5) {
    errors.timeline = "State the delivery or implementation timeline.";
  }

  if (section.specifications.trim().length < 20) {
    errors.specifications = "Give the key technical specifications (at least 20 characters).";
  }

  return errors;
}

export function validateWfp(section: { quarters: string[]; physicalTargets: string; fundSource: string }, fiscalYearAmount: string): FieldErrors {
  const errors: FieldErrors = {};

  if (section.quarters.length !== 4 || section.quarters.some((value) => value.trim() !== "" && !isValidAmount(value))) {
    errors.quarters = "Enter a valid amount for each quarter (use 0 for none).";
  } else {
    const total = sumAmounts(section.quarters);

    if (compareAmounts(total, fiscalYearAmount) !== 0) {
      errors.quarters = `Quarterly amounts total ${formatMoney(total)}; they must equal the fiscal-year amount of ${formatMoney(fiscalYearAmount)}.`;
    }
  }

  if (section.physicalTargets.trim().length < 10) {
    errors.physicalTargets = "Describe the physical targets (at least 10 characters).";
  }

  if (!section.fundSource) {
    errors.fundSource = "Choose the expected fund source.";
  }

  return errors;
}

/** Split an amount across quarters: evenly (whole pesos, remainder in Q4) or all in one quarter. */
export function quarterSplit(amount: string, mode: "even" | Quarter): string[] {
  const cents = toCentavos(amount);

  if (mode === "even") {
    const base = (cents / BigInt(400)) * BigInt(100);
    const last = cents - base * BigInt(3);

    return [fromCentavos(base), fromCentavos(base), fromCentavos(base), fromCentavos(last)];
  }

  return QUARTERS.map((quarter) => (quarter === mode ? fromCentavos(cents) : "0.00"));
}

/* ------------------------------------------------------------------ */
/* Details, items and amounts                                          */
/* ------------------------------------------------------------------ */

export interface DetailsDraft {
  budgetCallId: string;
  title: string;
  objective: string;
  justification: string;
  officeId: string;
  category: string;
  expenseClass: ExpenseClass | "";
  targetQuarter: Quarter | "";
  priority: Priority | "";
}

export function validateDetails(draft: DetailsDraft): FieldErrors {
  const errors: FieldErrors = {};

  if (!draft.budgetCallId) errors.budgetCallId = "Choose the Budget Call this proposal answers.";
  if (draft.title.trim().length < 10) errors.title = "Enter a descriptive title (at least 10 characters).";
  if (draft.objective.trim().length < 30) errors.objective = "Describe the objective in at least 30 characters.";
  if (draft.justification.trim().length < 30) errors.justification = "Explain why the project is needed (at least 30 characters).";
  if (!draft.officeId) errors.officeId = "Choose the requesting office.";
  if (!draft.category) errors.category = "Choose a category.";
  if (!draft.expenseClass) errors.expenseClass = "Choose the expense class.";
  if (!draft.targetQuarter) errors.targetQuarter = "Choose the target quarter.";
  if (!draft.priority) errors.priority = "Choose the proponent's priority.";

  return errors;
}

export interface LineItemDraft {
  id: string;
  description: string;
  unit: string;
  quantity: string;
  unitCost: string;
}

export interface ItemsDraft {
  structure: "single" | "multi";
  lineItems: LineItemDraft[];
  multiYear: boolean;
  yearAmounts: YearAmount[];
  requiresMyca: boolean;
}

function validQuantity(text: string): boolean {
  return /^\d{1,7}$/.test(text.trim()) && Number(text) >= 1;
}

export function draftLineAmount(line: LineItemDraft): string | null {
  if (!validQuantity(line.quantity) || !isValidAmount(line.unitCost)) {
    return null;
  }

  return multiplyAmount(line.unitCost, Number(line.quantity));
}

export function draftItemsTotal(draft: ItemsDraft): string {
  return sumAmounts(draft.lineItems.map((line) => draftLineAmount(line) ?? "0"));
}

export function validateItems(draft: ItemsDraft): FieldErrors {
  const errors: FieldErrors = {};

  if (draft.lineItems.length === 0) {
    errors.lineItems = "Add at least one line item.";
  } else if (draft.structure === "single" && draft.lineItems.length > 1) {
    errors.lineItems = "A single-item proposal has exactly one line item. Switch to multi-item to add more.";
  } else if (draft.structure === "multi" && draft.lineItems.length < 2) {
    errors.lineItems = "A multi-item proposal needs at least two line items.";
  }

  draft.lineItems.forEach((line, index) => {
    if (line.description.trim().length < 3) errors[`line.${index}.description`] = "Describe the item.";
    if (!line.unit.trim()) errors[`line.${index}.unit`] = "Enter the unit.";
    if (!validQuantity(line.quantity)) errors[`line.${index}.quantity`] = "Whole number, 1 or more.";
    if (!isValidAmount(line.unitCost) || compareAmounts(line.unitCost, "0") <= 0) errors[`line.${index}.unitCost`] = "Enter a unit cost above zero.";
  });

  if (draft.multiYear) {
    const total = draftItemsTotal(draft);

    if (draft.yearAmounts.length < 2) {
      errors.yearAmounts = "A multi-year project spans at least two fiscal years.";
    } else if (draft.yearAmounts.some((year) => !isValidAmount(year.amount))) {
      errors.yearAmounts = "Enter a valid amount for every fiscal year.";
    } else if (compareAmounts(sumAmounts(draft.yearAmounts.map((year) => year.amount)), total) !== 0) {
      errors.yearAmounts = `Fiscal-year amounts total ${formatMoney(sumAmounts(draft.yearAmounts.map((year) => year.amount)))}; they must equal the estimate of ${formatMoney(total)}.`;
    }

    if (!draft.requiresMyca) {
      errors.requiresMyca = "Multi-year projects need a Multi-Year Contractual Authority — tick the MYCA flag.";
    }
  }

  return errors;
}

export function itemsFromDraft(draft: ItemsDraft, fiscalYear: number) {
  const lineItems: ProposalLineItem[] = draft.lineItems.map((line) => ({
    id: line.id,
    description: line.description.trim(),
    unit: line.unit.trim(),
    quantity: Number(line.quantity),
    unitCost: normalizeAmount(line.unitCost),
    amount: multiplyAmount(line.unitCost, Number(line.quantity)),
  }));
  const estimatedAmount = sumAmounts(lineItems.map((line) => line.amount));
  const yearAmounts: YearAmount[] = draft.multiYear
    ? draft.yearAmounts.map((year) => ({ fiscalYear: year.fiscalYear, amount: normalizeAmount(year.amount) }))
    : [{ fiscalYear, amount: estimatedAmount }];

  return { structure: draft.structure, lineItems, estimatedAmount, yearAmounts, requiresMyca: draft.requiresMyca };
}

export function draftFromItems(proposal: Pick<Proposal, "structure" | "lineItems" | "yearAmounts" | "requiresMyca">): ItemsDraft {
  return {
    structure: proposal.structure,
    lineItems: proposal.lineItems.map((line) => ({ id: line.id, description: line.description, unit: line.unit, quantity: String(line.quantity), unitCost: line.unitCost })),
    multiYear: proposal.yearAmounts.length > 1,
    yearAmounts: proposal.yearAmounts.map((year) => ({ ...year })),
    requiresMyca: proposal.requiresMyca,
  };
}

/** Amount for a fiscal year (the proposal's own year by default). */
export function fyAmount(proposal: Pick<Proposal, "yearAmounts" | "fiscalYear" | "estimatedAmount">, fiscalYear = proposal.fiscalYear): string {
  const year = proposal.yearAmounts.find((item) => item.fiscalYear === fiscalYear);

  if (year) {
    return year.amount;
  }

  return proposal.yearAmounts.length === 0 && fiscalYear === proposal.fiscalYear ? proposal.estimatedAmount : "0.00";
}

/* ------------------------------------------------------------------ */
/* Completeness (submission gate)                                      */
/* ------------------------------------------------------------------ */

export function emptySections(): ProposalSections {
  return {
    hgdg: { complete: false, genderIssue: "", scores: HGDG_ELEMENTS.map(() => null), notes: "" },
    marketScoping: { complete: false, method: "", quotations: [], notes: "" },
    tor: { complete: false, scope: "", deliverables: [], timeline: "", specifications: "", warranty: "" },
    wfp: { complete: false, quarters: ["0.00", "0.00", "0.00", "0.00"], physicalTargets: "", fundSource: "" },
  };
}

/** Quotations are checked against the submission date once submitted, otherwise against today. */
export function quotationReferenceDate(proposal: Pick<Proposal, "status" | "submittedAt">): string {
  return proposal.submittedAt && proposal.status !== "draft" && proposal.status !== "returned" ? proposal.submittedAt.slice(0, 10) : DEMO_TODAY;
}

function amountsIssue(proposal: Proposal): string | null {
  if (proposal.lineItems.length === 0) return "Add at least one line item.";
  if (compareAmounts(sumAmounts(proposal.lineItems.map((line) => line.amount)), proposal.estimatedAmount) !== 0) return "Line items do not add up to the estimate.";
  if (proposal.yearAmounts.length === 0) return "Add the fiscal-year breakdown.";
  if (compareAmounts(sumAmounts(proposal.yearAmounts.map((year) => year.amount)), proposal.estimatedAmount) !== 0) return "Fiscal-year amounts do not add up to the estimate.";
  if (!proposal.yearAmounts.some((year) => year.fiscalYear === proposal.fiscalYear)) return `No amount for FY ${proposal.fiscalYear}.`;
  if (proposal.yearAmounts.length > 1 && !proposal.requiresMyca) return "Multi-year project without the MYCA flag.";

  return null;
}

export type CompletenessKey = "details" | "amounts" | "hgdg" | "marketScoping" | "tor" | "wfp";

export interface CompletenessItem {
  key: CompletenessKey;
  label: string;
  complete: boolean;
  started: boolean;
  hint: string;
}

function firstError(errors: FieldErrors): string {
  const summary = Object.entries(errors).find(([key]) => !key.includes("."));

  return summary?.[1] ?? Object.values(errors)[0] ?? "";
}

export function proposalCompleteness(proposal: Proposal): CompletenessItem[] {
  const details = validateDetails({
    budgetCallId: proposal.budgetCallId,
    title: proposal.title,
    objective: proposal.objective,
    justification: proposal.justification,
    officeId: proposal.officeId,
    category: proposal.category,
    expenseClass: proposal.expenseClass,
    targetQuarter: proposal.targetQuarter,
    priority: proposal.priority,
  });
  const amounts = amountsIssue(proposal);
  const { hgdg, marketScoping, tor, wfp } = proposal.sections;
  const hgdgErrors = validateHgdg(hgdg);
  const marketErrors = validateMarketScoping(marketScoping, quotationReferenceDate(proposal));
  const torErrors = validateTor(tor);
  const wfpErrors = validateWfp(wfp, fyAmount(proposal));
  const score = hgdgScore(hgdg.scores);
  const stats = quotationStats(marketScoping.quotations);

  return [
    { key: "details", label: "Project details", complete: Object.keys(details).length === 0, started: true, hint: Object.keys(details).length === 0 ? "Title, objective and justification" : firstError(details) },
    { key: "amounts", label: "Items and amounts", complete: amounts === null, started: proposal.lineItems.length > 0, hint: amounts ?? `${proposal.lineItems.length} line item${proposal.lineItems.length === 1 ? "" : "s"} · ${formatMoney(proposal.estimatedAmount)}` },
    {
      key: "hgdg",
      label: "HGDG",
      complete: Object.keys(hgdgErrors).length === 0,
      started: hgdg.genderIssue.trim() !== "" || hgdg.scores.some((value) => value !== null),
      hint: Object.keys(hgdgErrors).length === 0 ? `Score ${score} of ${HGDG_MAX_SCORE} · ${hgdgBand(score).label}` : firstError(hgdgErrors),
    },
    {
      key: "marketScoping",
      label: "Market scoping",
      complete: Object.keys(marketErrors).length === 0,
      started: marketScoping.quotations.length > 0,
      hint: Object.keys(marketErrors).length === 0 && stats ? `${marketScoping.quotations.length} quotations · average ${formatMoney(stats.average)}` : firstError(marketErrors),
    },
    {
      key: "tor",
      label: "Terms of Reference",
      complete: Object.keys(torErrors).length === 0,
      started: tor.scope.trim() !== "",
      hint: Object.keys(torErrors).length === 0 ? `${tor.deliverables.length} deliverable${tor.deliverables.length === 1 ? "" : "s"} · ${tor.timeline}` : firstError(torErrors),
    },
    {
      key: "wfp",
      label: "Work and Financial Plan",
      complete: Object.keys(wfpErrors).length === 0,
      started: wfp.physicalTargets.trim() !== "" || wfp.quarters.some((value) => compareAmounts(value || "0", "0") !== 0),
      hint: Object.keys(wfpErrors).length === 0 ? `Quarterly plan matches the FY ${proposal.fiscalYear} amount` : firstError(wfpErrors),
    },
  ];
}

export function proposalMissing(proposal: Proposal): string[] {
  return proposalCompleteness(proposal)
    .filter((item) => !item.complete)
    .map((item) => item.label);
}

export function sectionsDone(proposal: Proposal): number {
  return proposalCompleteness(proposal).filter((item) => ["hgdg", "marketScoping", "tor", "wfp"].includes(item.key) && item.complete).length;
}

/** Recompute the stored completion flags after an edit. */
export function withSectionFlags(proposal: Proposal): ProposalSections {
  const items = new Map(proposalCompleteness(proposal).map((item) => [item.key, item.complete]));

  return {
    hgdg: { ...proposal.sections.hgdg, complete: items.get("hgdg") ?? false },
    marketScoping: { ...proposal.sections.marketScoping, complete: items.get("marketScoping") ?? false },
    tor: { ...proposal.sections.tor, complete: items.get("tor") ?? false },
    wfp: { ...proposal.sections.wfp, complete: items.get("wfp") ?? false },
  };
}

/* ------------------------------------------------------------------ */
/* Numbering and offices                                               */
/* ------------------------------------------------------------------ */

export function nextNumber(prefix: string, existing: string[], width = 4): string {
  let max = 0;

  for (const value of existing) {
    if (value.startsWith(prefix)) {
      const numeric = Number(value.slice(prefix.length));

      if (Number.isFinite(numeric) && numeric > max) {
        max = numeric;
      }
    }
  }

  return `${prefix}${String(max + 1).padStart(width, "0")}`;
}

/** Services that prepare a division Indicative PPMP. Departments roll up to their parent service. */
export const DIVISION_IDS = ["off-medsvc", "off-nursing", "off-hopss", "off-finance", "off-omcc"];

export function divisionOf(officeId: string | null | undefined): string | null {
  if (!officeId) {
    return null;
  }

  const division = officeChain(officeId).find((office) => office.parentId === "off-brhmc");

  return division && DIVISION_IDS.includes(division.id) ? division.id : null;
}

const OFFICE_ORDER = new Map(OFFICES.map((office, index) => [office.id, index]));

/* ------------------------------------------------------------------ */
/* Indicative PPMP                                                     */
/* ------------------------------------------------------------------ */

export function ppmpNumber(fiscalYear: number, divisionId: string | null): string {
  return `IPPMP-${fiscalYear}-${divisionId ? (officeById(divisionId)?.code ?? "DIV") : "AGENCY"}`;
}

export function ppmpLabel(ppmp: Pick<IndicativePpmp, "number" | "version">): string {
  return `${ppmp.number} · v${ppmp.version}`;
}

export function ppmpTitle(ppmp: Pick<IndicativePpmp, "fiscalYear" | "scope" | "divisionId">): string {
  return `Indicative PPMP FY ${ppmp.fiscalYear} — ${ppmp.scope === "agency" ? "Agency-wide" : officeName(ppmp.divisionId, true)}`;
}

export function latestVersion<T extends { version: number }>(items: T[]): T | undefined {
  return items.reduce<T | undefined>((latest, item) => (!latest || item.version > latest.version ? item : latest), undefined);
}

/** Approved, non-deferred proposals of a fiscal year belonging to a division (department proposals roll up). */
export function eligibleForDivision(proposals: Proposal[], fiscalYear: number, divisionId: string): Proposal[] {
  return proposals.filter(
    (proposal) =>
      proposal.fiscalYear === fiscalYear &&
      proposal.status === "approved" &&
      !proposal.deferredTo &&
      divisionOf(proposal.officeId) === divisionId &&
      compareAmounts(fyAmount(proposal), "0") > 0,
  );
}

function sortProposalsForPlan(proposals: Proposal[]): Proposal[] {
  return [...proposals].sort((a, b) => (OFFICE_ORDER.get(a.officeId) ?? 99) - (OFFICE_ORDER.get(b.officeId) ?? 99) || a.number.localeCompare(b.number));
}

export function lineFromProposal(id: string, lineNo: number, proposal: Proposal): PpmpLine {
  const single = proposal.lineItems.length === 1 ? proposal.lineItems[0] : null;

  return {
    id,
    lineNo,
    proposalId: proposal.id,
    proposalNo: proposal.number,
    description: proposal.title,
    officeId: proposal.officeId,
    category: proposal.category,
    expenseClass: proposal.expenseClass,
    quantity: single ? single.quantity : 1,
    unit: single ? single.unit : "lot",
    amount: fyAmount(proposal),
    schedule: proposal.targetQuarter,
    requiresMyca: proposal.requiresMyca,
    fundSource: proposal.sections.wfp.fundSource || defaultFundSource(proposal.expenseClass),
  };
}

export function buildDivisionLines(ppmpId: string, proposals: Proposal[]): PpmpLine[] {
  return sortProposalsForPlan(proposals).map((proposal, index) => lineFromProposal(`${ppmpId}-l${index + 1}`, index + 1, proposal));
}

/** Latest consolidated division PPMP of each division for the fiscal year. */
export function consolidatedDivisionPpmps(ppmps: IndicativePpmp[], fiscalYear: number): IndicativePpmp[] {
  return DIVISION_IDS.map((divisionId) =>
    latestVersion(ppmps.filter((ppmp) => ppmp.fiscalYear === fiscalYear && ppmp.scope === "division" && ppmp.divisionId === divisionId && ppmp.status === "consolidated")),
  ).filter((ppmp): ppmp is IndicativePpmp => ppmp !== undefined);
}

export function buildAgencyLines(ppmpId: string, divisionPpmps: IndicativePpmp[]): PpmpLine[] {
  return divisionPpmps
    .flatMap((ppmp) => ppmp.lines)
    .map((line, index) => ({ ...line, id: `${ppmpId}-l${index + 1}`, lineNo: index + 1 }));
}

/* ------------------------------------------------------------------ */
/* BP202 / WFP                                                         */
/* ------------------------------------------------------------------ */

export function bp202Label(pkg: Pick<Bp202Package, "number" | "version">): string {
  return `${pkg.number} · v${pkg.version}`;
}

export function buildBp202(packageId: string, ppmp: IndicativePpmp, proposals: Proposal[]) {
  const byId = new Map(proposals.map((proposal) => [proposal.id, proposal]));

  const bp202Lines: Bp202Line[] = ppmp.lines.map((line, index) => {
    const proposal = byId.get(line.proposalId);

    return {
      id: `${packageId}-b${index + 1}`,
      lineNo: index + 1,
      proposalId: line.proposalId,
      proposalNo: line.proposalNo,
      description: line.description,
      officeId: line.officeId,
      expenseClass: line.expenseClass,
      category: line.category,
      amounts: proposal?.yearAmounts ?? [{ fiscalYear: ppmp.fiscalYear, amount: line.amount }],
      currentYearAmount: line.amount,
      requiresMyca: line.requiresMyca,
    };
  });

  const wfpLines: WfpLine[] = ppmp.lines.map((line, index) => {
    const proposal = byId.get(line.proposalId);
    const planned = proposal?.sections.wfp.quarters ?? [];
    const matches = planned.length === 4 && compareAmounts(sumAmounts(planned), line.amount) === 0;

    return {
      id: `${packageId}-w${index + 1}`,
      lineNo: index + 1,
      proposalId: line.proposalId,
      proposalNo: line.proposalNo,
      description: line.description,
      officeId: line.officeId,
      expenseClass: line.expenseClass,
      quarters: matches ? planned.map((value) => normalizeAmount(value || "0")) : quarterSplit(line.amount, line.schedule),
      total: line.amount,
      physicalTargets: proposal?.sections.wfp.physicalTargets ?? "",
    };
  });

  const mooe = sumAmounts(bp202Lines.filter((line) => line.expenseClass === "MOOE").map((line) => line.currentYearAmount));
  const co = sumAmounts(bp202Lines.filter((line) => line.expenseClass === "CO").map((line) => line.currentYearAmount));

  return { bp202Lines, wfpLines, totals: { mooe, co, total: sumAmounts([mooe, co]) } };
}

/* ------------------------------------------------------------------ */
/* Ranking                                                             */
/* ------------------------------------------------------------------ */

/** Sample methodology — pending BRHMC (Decision Register item 2). */
export const RANKING_CRITERIA: RankingCriterion[] = [
  { code: "patient_care", label: "Patient-care impact", weight: 35, description: "Effect on patient outcomes, safety and access to services." },
  { code: "urgency", label: "Urgency and compliance", weight: 25, description: "Licensing, accreditation or safety requirement; risk to operations if deferred." },
  { code: "readiness", label: "Implementation readiness", weight: 20, description: "Specifications, quotations, site and staff ready for procurement." },
  { code: "cost_effectiveness", label: "Cost-effectiveness", weight: 20, description: "Value for money against the expected benefit and lifecycle cost." },
];

export const SCORE_SCALE = [
  { value: 1, label: "1 — Very low" },
  { value: 2, label: "2 — Low" },
  { value: 3, label: "3 — Moderate" },
  { value: 4, label: "4 — High" },
  { value: 5, label: "5 — Very high" },
];

export const TIE_BREAK_RULE = "Equal weighted scores: the higher urgency and compliance score ranks first; if still equal, the lower amount ranks first.";

export function scoredCount(entry: RankingEntry, criteria: RankingCriterion[]): number {
  return criteria.filter((criterion) => typeof entry.scores[criterion.code] === "number").length;
}

export function isFullyScored(entry: RankingEntry, criteria: RankingCriterion[]): boolean {
  return scoredCount(entry, criteria) === criteria.length;
}

/** Weighted score on a 0–100 scale (scores 1–5, weights totalling 100). */
export function weightedScoreOf(entry: RankingEntry, criteria: RankingCriterion[]): number | null {
  if (!isFullyScored(entry, criteria)) {
    return null;
  }

  const raw = criteria.reduce((total, criterion) => total + (entry.scores[criterion.code] ?? 0) * criterion.weight, 0);

  return Math.round((raw / 5) * 10) / 10;
}

/** Rank by weighted score, apply the tie-break and mark what fits the funding envelope. */
export function computeRanking(entries: RankingEntry[], criteria: RankingCriterion[], ceiling: string): RankingEntry[] {
  const urgency = criteria.find((criterion) => criterion.code === "urgency")?.code ?? "urgency";
  const scored = entries.map((entry) => ({ ...entry, weightedScore: weightedScoreOf(entry, criteria) ?? 0 }));

  scored.sort(
    (a, b) =>
      b.weightedScore - a.weightedScore ||
      (b.scores[urgency] ?? 0) - (a.scores[urgency] ?? 0) ||
      compareAmounts(a.amount, b.amount) ||
      a.proposalNo.localeCompare(b.proposalNo),
  );

  let remaining = toCentavos(ceiling);

  return scored.map((entry, index) => {
    const cost = toCentavos(entry.amount);
    const fits = cost <= remaining;

    if (fits) {
      remaining -= cost;
    }

    return { ...entry, rank: index + 1, recommended: fits };
  });
}

export function roundAmount(entries: RankingEntry[], predicate: (entry: RankingEntry) => boolean): string {
  return sumAmounts(entries.filter(predicate).map((entry) => entry.amount));
}

export interface DecisionInfo {
  decision: "selected" | "not_selected";
  rank?: number;
  roundId: string;
  roundNumber: string;
  decidedAt: string;
}

/** The HoPE's latest recorded decision per proposal for a fiscal year (later rounds override earlier ones). */
export function latestDecisions(rounds: RankingRound[], fiscalYear: number): Map<string, DecisionInfo> {
  const decided = rounds
    .filter((round) => round.fiscalYear === fiscalYear && round.status === "selection_recorded" && round.selection)
    .sort((a, b) => (a.selection?.decidedAt ?? "").localeCompare(b.selection?.decidedAt ?? ""));
  const map = new Map<string, DecisionInfo>();

  for (const round of decided) {
    for (const entry of round.entries) {
      if (entry.decision) {
        map.set(entry.proposalId, { decision: entry.decision, rank: entry.rank, roundId: round.id, roundNumber: round.number, decidedAt: round.selection?.decidedAt ?? "" });
      }
    }
  }

  return map;
}

function firstRanks(rounds: RankingRound[], fiscalYear: number): Map<string, number> {
  const decided = rounds
    .filter((round) => round.fiscalYear === fiscalYear && round.status === "selection_recorded" && round.selection)
    .sort((a, b) => (a.selection?.decidedAt ?? "").localeCompare(b.selection?.decidedAt ?? ""));
  const map = new Map<string, number>();

  for (const round of decided) {
    for (const entry of round.entries) {
      if (entry.rank !== undefined && !map.has(entry.proposalId)) {
        map.set(entry.proposalId, entry.rank);
      }
    }
  }

  return map;
}

/* ------------------------------------------------------------------ */
/* Indicative APP                                                      */
/* ------------------------------------------------------------------ */

/** Indicative mode threshold used when generating the APP — sample value pending BRHMC confirmation. */
export const INDICATIVE_MODE_THRESHOLD = "1000000.00";

export function indicativeModeFor(abc: string, spineKey?: string): { code: string; label: string } {
  const spine = spineKey ? SPINE_BY_KEY.get(spineKey) : undefined;

  if (spine?.modeCode && spine.modeLabel) {
    return { code: spine.modeCode, label: spine.modeLabel.replace(" (recommended)", "") };
  }

  return compareAmounts(abc, INDICATIVE_MODE_THRESHOLD) > 0
    ? { code: "competitive_bidding", label: "Competitive Bidding" }
    : { code: "small_value", label: "Negotiated — Small Value Procurement" };
}

function monthOf(fiscalYear: number, month: number): string {
  return `${fiscalYear}-${String(month).padStart(2, "0")}`;
}

/** Planned procurement milestones from the target quarter. */
export function scheduleFor(fiscalYear: number, quarter: Quarter): AppSchedule {
  const start = (QUARTERS.indexOf(quarter) * 3) + 1;

  return {
    posting: monthOf(fiscalYear, start),
    opening: monthOf(fiscalYear, start + 1),
    award: monthOf(fiscalYear, start + 2),
    signing: monthOf(fiscalYear, start + 2),
  };
}

export function appLabel(app: Pick<IndicativeApp, "number" | "version">): string {
  return `${app.number} · v${app.version}`;
}

export function selectionRoundIds(rounds: RankingRound[], fiscalYear: number): string[] {
  return rounds.filter((round) => round.fiscalYear === fiscalYear && round.status === "selection_recorded").map((round) => round.id);
}

/** APP items from the approved proposals the HoPE selected (latest decision per proposal). */
export function buildAppItems(appId: string, fiscalYear: number, proposals: Proposal[], rounds: RankingRound[]): AppItem[] {
  const decisions = latestDecisions(rounds, fiscalYear);
  const ranks = firstRanks(rounds, fiscalYear);

  return proposals
    .filter((proposal) => proposal.fiscalYear === fiscalYear && proposal.status === "approved" && decisions.get(proposal.id)?.decision === "selected")
    .sort((a, b) => (ranks.get(a.id) ?? 999) - (ranks.get(b.id) ?? 999) || a.number.localeCompare(b.number))
    .map((proposal, index) => {
      const mode = indicativeModeFor(proposal.estimatedAmount, proposal.spineKey);
      const spine = proposal.spineKey ? SPINE_BY_KEY.get(proposal.spineKey) : undefined;

      return {
        id: `${appId}-item-${String(index + 1).padStart(2, "0")}`,
        itemNo: index + 1,
        proposalId: proposal.id,
        proposalNo: proposal.number,
        title: proposal.title,
        officeId: proposal.officeId,
        category: proposal.category,
        expenseClass: proposal.expenseClass,
        abc: proposal.estimatedAmount,
        fyAmount: fyAmount(proposal, fiscalYear),
        modeCode: mode.code,
        modeLabel: mode.label,
        fundSource: proposal.sections.wfp.fundSource || defaultFundSource(proposal.expenseClass),
        schedule: scheduleFor(fiscalYear, proposal.targetQuarter),
        requiresMyca: proposal.requiresMyca,
        rank: ranks.get(proposal.id),
        finalAppItemId: spine?.appItemId,
      };
    });
}

/* ------------------------------------------------------------------ */
/* DBM package readiness                                               */
/* ------------------------------------------------------------------ */

export interface ReadinessItem {
  key: "ppmp" | "bp202" | "app";
  label: string;
  ok: boolean;
  detail: string;
  href?: string;
}

export function dbmReadiness(
  fiscalYear: number,
  ppmps: IndicativePpmp[],
  bp202s: Bp202Package[],
  apps: IndicativeApp[],
): { items: ReadinessItem[]; components: DbmComponents | null; missing: string[] } {
  const ppmp = latestVersion(ppmps.filter((item) => item.fiscalYear === fiscalYear && item.scope === "agency"));
  const bp202 = latestVersion(bp202s.filter((item) => item.fiscalYear === fiscalYear));
  const app = latestVersion(apps.filter((item) => item.fiscalYear === fiscalYear));

  const ppmpOk = ppmp?.status === "consolidated";
  const bp202Ok = bp202?.status === "generated" && ppmp !== undefined && bp202.sourcePpmpId === ppmp.id;
  const appOk = app?.status === "locked";

  const items: ReadinessItem[] = [
    {
      key: "ppmp",
      label: "Indicative PPMP (agency-wide)",
      ok: ppmpOk,
      detail: ppmp ? (ppmpOk ? `${ppmpLabel(ppmp)} consolidated` : `${ppmpLabel(ppmp)} is still ${ppmp.status}`) : `No agency-wide Indicative PPMP for FY ${fiscalYear} yet`,
      href: ppmp ? routes.indicativePpmpDetail(ppmp.id) : routes.indicativePpmp,
    },
    {
      key: "bp202",
      label: "BP202 and Work and Financial Plan",
      ok: bp202Ok,
      detail: bp202
        ? bp202Ok
          ? `${bp202Label(bp202)} generated from ${ppmp ? ppmpLabel(ppmp) : "the agency PPMP"}`
          : `${bp202Label(bp202)} was generated from an older PPMP version — regenerate it`
        : `No BP202/WFP generated for FY ${fiscalYear} yet`,
      href: `${routes.bp202}?fy=${fiscalYear}`,
    },
    {
      key: "app",
      label: "Indicative APP",
      ok: appOk,
      detail: app ? (appOk ? `${appLabel(app)} locked` : `${appLabel(app)} is not locked yet (${app.status})`) : `No Indicative APP for FY ${fiscalYear} yet`,
      href: app ? routes.indicativeAppDetail(app.id) : routes.indicativeApp,
    },
  ];

  const components =
    ppmpOk && bp202Ok && appOk && ppmp && bp202 && app
      ? { ppmpId: ppmp.id, ppmpLabel: ppmpLabel(ppmp), bp202Id: bp202.id, bp202Label: bp202Label(bp202), appId: app.id, appLabel: appLabel(app) }
      : null;

  return { items, components, missing: items.filter((item) => !item.ok).map((item) => item.detail) };
}
