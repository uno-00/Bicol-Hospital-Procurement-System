import { richTextToPlain } from "@/components/ui/rich-text";
import { routes } from "@/config/routes";
import { compareAmounts, fromCentavos, isValidAmount, multiplyAmount, sumAmounts, toCentavos } from "@/lib/decimal";
import { formatMoney } from "@/lib/format";
import { DEMO_TODAY, toDate, manilaDate } from "@/mock/clock";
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
  HgdgResponse,
  IndicativeApp,
  IndicativePpmp,
  PpmpLine,
  Priority,
  Proposal,
  ProposalLineItem,
  ProposalSections,
  Quarter,
  Quotation,
  RankingCriterion,
  RankingEntry,
  RankingRound,
  TorPart,
  TorSection,
  WfpLine,
  YearAmount,
} from "./types";
import { OTHER_SUPPLIER } from "./types";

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

/** Capital Outlay is listed first: it is the section that carries equipment and works. */
export const EXPENSE_CLASSES: ExpenseClass[] = ["CO", "MOOE"];

export const EXPENSE_CLASS_SHORT: Record<ExpenseClass, string> = { MOOE: "MOOE", CO: "Capital Outlay" };

/** The classes charged by a set of line items, in the fixed CO, MOOE order. */
export function classesOf(lineItems: Array<Pick<ProposalLineItem, "expenseClass">>): ExpenseClass[] {
  return EXPENSE_CLASSES.filter((expenseClass) => lineItems.some((line) => line.expenseClass === expenseClass));
}

/** Estimate per expense class from the line items. */
export function classTotals(lineItems: Array<Pick<ProposalLineItem, "expenseClass" | "amount">>): Record<ExpenseClass, string> {
  return {
    CO: sumAmounts(lineItems.filter((line) => line.expenseClass === "CO").map((line) => line.amount)),
    MOOE: sumAmounts(lineItems.filter((line) => line.expenseClass === "MOOE").map((line) => line.amount)),
  };
}

/** The class carrying the larger share of the estimate — the one downstream plans list a mixed project under. */
export function primaryClass(lineItems: Array<Pick<ProposalLineItem, "expenseClass" | "amount">>, fallback: ExpenseClass = "MOOE"): ExpenseClass {
  const totals = classTotals(lineItems);

  if (lineItems.length === 0) return fallback;

  return compareAmounts(totals.CO, totals.MOOE) >= 0 && compareAmounts(totals.CO, "0") > 0 ? "CO" : "MOOE";
}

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

/** Section 3 of the Market Scoping Checklist, in the form's order. */
export const MARKET_ACTIVITIES = [
  {
    code: "consultations",
    label: "Consultations with suppliers / contractors / consultants/ professional associations or industry groups",
    documentation: "Highlights of consultations or meetings/ Proof of attendance/ Reports / Summaries/ Screenshots / Brochures / Publications/ Price quotations/ Canvass sheets/ Market Analysis Report or similar document/s",
  },
  { code: "summits", label: "Participation in summits, fora, or conferences", documentation: "Highlights of consultations or meetings/ Proof of Attendance/ Reports" },
  {
    code: "reports",
    label: "Review of technical, financial, or market/scientific reports",
    documentation: "Reports / Summaries/ Screenshots / Brochures / Publications, Market Analysis Report or similar document/ Online Product Reviews",
  },
  {
    code: "brochures",
    label: "Review of product or service brochures, marketing materials, industry journals and publications or related materials",
    documentation: "Reports / Summaries/ Screenshots / Brochures / Publications/ Online Product Reviews",
  },
  { code: "price_sourcing", label: "Price sourcing for quotations or cost estimates from suppliers, contractors, or consultants", documentation: "Price quotations/ Canvass sheets/ Online Product Reviews" },
  { code: "philgeps", label: "Use of data from PhilGEPS or agency websites", documentation: "Reports / Summaries/ Screenshots, Price quotations/ Canvass sheets/ PhilGEPS Postings/ Online Product Reviews" },
  { code: "other", label: "Other analogous market scoping activity/ies undertaken:", documentation: "" },
] as const;

/** Section 4 of the Market Scoping Checklist (IRR of RA 12009, Section 10.4). */
export const MARKET_PARAMETERS = [
  { code: "cost", number: 1, label: "Project Cost Estimate", prompt: "Does the cost estimate align with current market prices?" },
  { code: "design", number: 2, label: "Project Design and Specification", prompt: "Does available supplier/s meet technical and financial requirements?" },
  { code: "technical", number: 3, label: "Technical Criteria", prompt: "Does the market support the proposed technical requirements?" },
  { code: "lead_time", number: 4, label: "Delivery Lead Time", prompt: "Are the timelines for delivery feasible?" },
  { code: "storage", number: 5, label: "Storage and Warehousing Requirements", prompt: "Can the storage/ warehousing needs be met considering specific conditions like temperature, humidity, and handling?" },
  { code: "risks", number: 6, label: "Identified Risk/s", prompt: "Were there any market risks identified? (e.g., limited suppliers, price volatility)" },
] as const;

export const MARKET_CONSIDERED_OPTIONS = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
  { value: "na", label: "Not Applicable" },
] as const;

/** The activity-based method summary, or the legacy single method, for the submission rule. */
export function marketMethodOf(activities: string[], otherActivity: string, fallback: string): string {
  const labels = MARKET_ACTIVITIES.filter((activity) => activities.includes(activity.code)).map((activity) => (activity.code === "other" ? otherActivity.trim() || activity.label : activity.label));

  return labels.length > 0 ? labels.join("; ") : fallback;
}

/** PLAN LEVEL boxes of the Work and Financial Plan form, in the form's order. */
export const WFP_PLAN_LEVELS = ["Draft Budget", "NEP Level", "GAA Level", "Realignment"];

/** Document kinds of a Budget Call. The first two are the issuance the call is opened under. */
export const BUDGET_CALL_DOCUMENT_KINDS = ["Budget Call memorandum", "Policy", "Template", "Advisory"];

/** Whether the call carries its memorandum or policy — required before it can be opened. */
export function hasCallIssuance(call: { documents: Array<{ kind: string; status: string }> }): boolean {
  return call.documents.some((document) => /memorandum|policy/i.test(document.kind) && document.status !== "rejected");
}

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

export type HgdgStage = "identification" | "design";

export interface HgdgChecklistItem {
  /** Key of the answer and remark stored for this item, e.g. "6.2". */
  code: string;
  text: string;
}

export interface HgdgChecklistElement {
  number: number;
  stage: HgdgStage;
  title: string;
  /** An element with one item is answered as a whole. */
  items: HgdgChecklistItem[];
}

/**
 * The HGDG checklist on file: Box 5 (project identification, elements 1–3)
 * and Box 6 (project design, elements 4–10). Every element scores up to 2,
 * shared equally by its items. The form on file numbers some rows out of
 * order and repeats the monitoring row; the elements are numbered 1 to 10 here.
 */
export const HGDG_CHECKLIST: HgdgChecklistElement[] = [
  {
    number: 1,
    stage: "identification",
    title: "Involvement of women and men",
    items: [
      { code: "1.1", text: "Participation of women and men in beneficiary groups in problem identification" },
      { code: "1.2", text: "Participation of women and men in beneficiary groups in project design" },
    ],
  },
  { number: 2, stage: "identification", title: "Collection of sex-disaggregated data and gender-related information", items: [{ code: "2", text: "Collection of sex-disaggregated data and gender-related information" }] },
  {
    number: 3,
    stage: "identification",
    title: "Conduct of gender analysis and identification of gender issues",
    items: [
      { code: "3.1", text: "Analysis of gender gaps and inequalities related to gender roles, perspectives and needs, or access to and control of resources" },
      { code: "3.2", text: "Analysis of constraints and opportunities related to women and men’s participation in the project" },
    ],
  },
  { number: 4, stage: "design", title: "Gender equality goals, outcomes and outputs", items: [{ code: "4", text: "Does the project have clearly stated gender equality goals, objectives, outcomes or outputs?" }] },
  { number: 5, stage: "design", title: "Matching of strategies with gender issues", items: [{ code: "5", text: "Do the strategies and activities match the gender issues and gender equality goals identified?" }] },
  {
    number: 6,
    stage: "design",
    title: "Gender analysis of likely impacts of the project",
    items: [
      { code: "6.1", text: "Are women and girl children among the direct or indirect beneficiaries?" },
      { code: "6.2", text: "Has the project considered its long-term impact on women’s socioeconomic status and empowerment?" },
      { code: "6.3", text: "Has the project included strategies for avoiding or minimizing negative impact on women’s status and welfare?" },
    ],
  },
  { number: 7, stage: "design", title: "Monitoring targets and indicators", items: [{ code: "7", text: "Does the project include gender equality targets and indicators to measure gender equality outputs and outcomes?" }] },
  { number: 8, stage: "design", title: "Sex-disaggregated database requirement", items: [{ code: "8", text: "Sex-disaggregated database requirement" }] },
  {
    number: 9,
    stage: "design",
    title: "Resources",
    items: [
      { code: "9.1", text: "Is the project’s budget allotment sufficient for gender equality promotion or integration? Or, will the project tap counterpart funds from LGUs or partners for its GAD efforts?" },
      { code: "9.2", text: "Does the project have the expertise in promoting gender equality and women’s empowerment? Or, does the project commit itself to investing project staff time in building capacities within the project to integrate GAD or promote gender equality?" },
    ],
  },
  {
    number: 10,
    stage: "design",
    title: "Relationship with the agency’s GAD efforts",
    items: [
      { code: "10.1", text: "Will the project build on or strengthen the agency, PCW or government’s commitment to the empowerment of women?" },
      { code: "10.2", text: "Will the project build on the initiatives or actions of other organizations in the area?" },
      { code: "10.3", text: "Does the project have an exit plan that will ensure the sustainability of GAD efforts and benefits?" },
    ],
  },
];

export const HGDG_STAGE_LABELS: Record<HgdgStage, string> = { identification: "Box 5 — GAD checklist for project identification", design: "Box 6 — GAD checklist for designing the project" };

export const HGDG_ELEMENTS = HGDG_CHECKLIST.map((element) => element.title);

const HGDG_ELEMENT_MAX = 2;

export const HGDG_MAX_SCORE = HGDG_CHECKLIST.length * HGDG_ELEMENT_MAX;

export const HGDG_RESPONSES: Array<{ value: HgdgResponse; label: string }> = [
  { value: "no", label: "No" },
  { value: "partly", label: "Partly" },
  { value: "yes", label: "Yes" },
];

const RESPONSE_SHARE: Record<HgdgResponse, number> = { no: 0, partly: 0.5, yes: 1 };

function twoPlaces(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Score of one item: its share of the element's 2 points — 0.67 for a Yes in a three-item element. */
export function hgdgItemScore(element: HgdgChecklistElement, response: HgdgResponse | undefined): number | null {
  return response ? twoPlaces((HGDG_ELEMENT_MAX / element.items.length) * RESPONSE_SHARE[response]) : null;
}

/** Score of an element, or null until every item in it is answered. Three Yes answers score exactly 2. */
export function hgdgElementScore(element: HgdgChecklistElement, responses: Record<string, HgdgResponse>): number | null {
  let share = 0;

  for (const item of element.items) {
    const response = responses[item.code];

    if (!response) return null;

    share += RESPONSE_SHARE[response];
  }

  return twoPlaces((HGDG_ELEMENT_MAX * share) / element.items.length);
}

/** One score per element, in checklist order — what the record keeps in `scores`. */
export function hgdgScoresOf(responses: Record<string, HgdgResponse>): Array<number | null> {
  return HGDG_CHECKLIST.map((element) => hgdgElementScore(element, responses));
}

/** Answers of a record: as saved, or read back from element scores of 0, 1 or 2 kept by earlier records. */
export function hgdgResponsesOf(section: { responses?: Record<string, HgdgResponse>; scores: Array<number | null> }): Record<string, HgdgResponse> {
  if (section.responses) return section.responses;

  const responses: Record<string, HgdgResponse> = {};

  HGDG_CHECKLIST.forEach((element, index) => {
    const score = section.scores[index];
    const response = score === 0 ? "no" : score === 1 ? "partly" : score === 2 ? "yes" : undefined;

    if (response) element.items.forEach((item) => (responses[item.code] = response));
  });

  return responses;
}

export function hgdgScore(scores: Array<number | null>): number {
  return twoPlaces(scores.reduce<number>((total, value) => total + (value ?? 0), 0));
}

/** Total of one stage: Box 5 (identification) or Box 6 (design). */
export function hgdgStageScore(scores: Array<number | null>, stage: HgdgStage): number {
  return hgdgScore(scores.filter((_, index) => HGDG_CHECKLIST[index]?.stage === stage));
}

export interface HgdgBand {
  label: string;
  tone: Tone;
  /** Percent of the year's project budget that may be attributed to the GAD budget. */
  attribution: number;
}

/** The HGDG Score Chart of the guidelines on file. */
export function hgdgBand(score: number): HgdgBand {
  if (score >= 20) return { label: "Fully gender-responsive", tone: "success", attribution: 100 };
  if (score >= 15) return { label: "Gender-responsive", tone: "success", attribution: 75 };
  if (score >= 8) return { label: "Gender-sensitive", tone: "neutral", attribution: 50 };
  if (score >= 4) return { label: "Promising GAD prospects (conditional pass)", tone: "neutral", attribution: 25 };

  return { label: "GAD is invisible", tone: "warning", attribution: 0 };
}

/** The amount of the year's budget that may be attributed to the GAD budget at this score. */
export function hgdgAttributedAmount(score: number, fiscalYearAmount: string): string {
  return fromCentavos((toCentavos(fiscalYearAmount) * BigInt(hgdgBand(score).attribution)) / BigInt(100));
}

export function validateHgdg(section: { eligible: boolean | null; genderIssue: string; scores: Array<number | null> }): FieldErrors {
  const errors: FieldErrors = {};
  const unrated = HGDG_ELEMENTS.length - section.scores.filter((value) => value !== null && value !== undefined).length;

  // HGDG is not mandatory: left unanswered, or answered No, there is no checklist to complete.
  if (!section.eligible) {
    return errors;
  }

  if (section.genderIssue.trim().length < 20) {
    errors.genderIssue = "Describe the gender issue or concern the project addresses (at least 20 characters).";
  }

  if (unrated > 0) {
    errors.scores = `Answer every checklist item — ${unrated} ${unrated === 1 ? "element is" : "elements are"} not complete yet.`;
  }

  return errors;
}

/* ------------------------------------------------------------------ */
/* Market scoping                                                      */
/* ------------------------------------------------------------------ */

/** Sample values — pending BRHMC confirmation. */
export const MIN_QUOTATIONS = 3;
export const QUOTATION_VALIDITY_DAYS = 90;

/** The registry id, or the typed name for a supplier outside the registry — what "different suppliers" is checked against. */
export function quotationSupplierKey(quotation: Pick<Quotation, "supplierId" | "supplierName">): string {
  return quotation.supplierId === OTHER_SUPPLIER ? `other:${(quotation.supplierName ?? "").trim().toLowerCase()}` : quotation.supplierId;
}

export function validateMarketScoping(
  section: { method: string; quotations: Array<Pick<Quotation, "supplierId" | "supplierName" | "amount" | "quotedOn" | "attachment">> },
  referenceDate: string,
): FieldErrors {
  const errors: FieldErrors = {};

  if (!section.method) {
    errors.method = "Choose how the market was scoped.";
  }

  section.quotations.forEach((quotation, index) => {
    if (!quotation.supplierId) {
      errors[`q.${index}.supplierId`] = "Choose a supplier.";
    } else if (quotation.supplierId === OTHER_SUPPLIER && (quotation.supplierName ?? "").trim().length < 3) {
      errors[`q.${index}.supplierName`] = "Enter the supplier's name.";
    }

    if (!quotation.attachment) {
      errors[`q.${index}.attachment`] = "Upload the quotation (PDF or image).";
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

  const suppliers = section.quotations.filter((quotation) => quotation.supplierId).map(quotationSupplierKey);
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

/** The headings a new TOR starts with. The proponent can rename, reorder, remove or add to them. */
export const DEFAULT_TOR_HEADINGS = [
  "I. Scope of work or supply",
  "II. Deliverables",
  "III. Delivery or implementation timeline",
  "IV. Key technical specifications",
  "V. Warranty",
];

let torPartSeq = 0;

export function newTorPart(heading = "", content = ""): TorPart {
  torPartSeq += 1;

  return { id: `tp-${Date.now().toString(36)}-${torPartSeq}`, heading, content };
}

const asRichText = (text: string) => (text.trim() === "" || text.trim().startsWith("<") ? text : `<p>${text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</p>`);

/** The TOR's parts in order. An older TOR with the five fixed fields reads as five parts. */
export function torPartsOf(section: Partial<TorSection>): TorPart[] {
  if (section.parts && section.parts.length > 0) {
    // The server stores a blank heading or content as null.
    return section.parts.map((part) => ({ id: part.id, heading: part.heading ?? "", content: part.content ?? "" }));
  }

  const deliverables = (section.deliverables ?? []).filter((item) => item.trim() !== "");
  const legacy = [
    section.scope ?? "",
    deliverables.length > 0 ? `<ul>${deliverables.map((item) => `<li>${item.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</li>`).join("")}</ul>` : "",
    asRichText(section.timeline ?? ""),
    section.specifications ?? "",
    asRichText(section.warranty ?? ""),
  ];

  return DEFAULT_TOR_HEADINGS.map((heading, index) => ({ id: `tp-legacy-${index + 1}`, heading, content: legacy[index] }));
}

/** The content of the first part whose heading matches, as formatted text ("" when there is none). */
export function torPartText(section: Partial<TorSection>, heading: RegExp): string {
  return torPartsOf(section).find((part) => heading.test(part.heading) && richTextToPlain(part.content) !== "")?.content ?? "";
}

/**
 * A TOR needs a title and at least one part, and every part needs both a heading and content.
 * Errors are keyed "title", "parts", and "heading-<id>" / "content-<id>" for one part.
 */
export function validateTor(section: Partial<TorSection>, fallbackTitle = ""): FieldErrors {
  const errors: FieldErrors = {};
  const parts = (section.parts?.length === 0 ? [] : torPartsOf(section)).filter((part) => part.heading.trim() !== "" || richTextToPlain(part.content) !== "");

  // Older TORs have no title of their own; the proposal title stands in.
  if ((section.title || fallbackTitle).trim().length < 5) {
    errors.title = "Give the TOR a title (at least 5 characters), usually the project title.";
  }

  if (parts.length === 0) {
    errors.parts = "Add at least one section with a heading and its content.";
  }

  for (const part of parts) {
    if (part.heading.trim() === "") {
      errors[`heading-${part.id}`] = "Give this section a heading.";
    }

    if (richTextToPlain(part.content) === "") {
      errors[`content-${part.id}`] = "Write the content of this section, or remove it.";
    }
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
  /** BP Form 202 item 9 — optional. */
  beneficiaries: string;
  officeId: string;
  category: string;
  expenseClasses: ExpenseClass[];
  targetQuarter: Quarter | "";
  priority: Priority | "";
}

export function validateDetails(draft: DetailsDraft): FieldErrors {
  const errors: FieldErrors = {};

  if (!draft.budgetCallId) errors.budgetCallId = "Choose the Budget Call this proposal answers.";
  if (draft.title.trim().length < 10) errors.title = "Enter a descriptive title (at least 10 characters).";
  if (richTextToPlain(draft.objective).length < 30) errors.objective = "Describe the objective in at least 30 characters.";
  if (richTextToPlain(draft.justification).length < 30) errors.justification = "Explain why the project is needed (at least 30 characters).";
  if (!draft.officeId) errors.officeId = "Choose the requesting office.";
  if (!draft.category) errors.category = "Choose a category.";
  if (draft.expenseClasses.length === 0) errors.expenseClasses = "Choose at least one expense class.";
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
  expenseClass: ExpenseClass;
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

export function validateItems(draft: ItemsDraft, expenseClasses: ExpenseClass[] = classesOf(draft.lineItems)): FieldErrors {
  const errors: FieldErrors = {};
  const missing = expenseClasses.filter((expenseClass) => !draft.lineItems.some((line) => line.expenseClass === expenseClass));

  if (draft.lineItems.length === 0) {
    errors.lineItems = "Add at least one line item.";
  } else if (missing.length > 0) {
    errors.lineItems = `Add at least one ${missing.map((expenseClass) => EXPENSE_CLASS_SHORT[expenseClass]).join(" and one ")} item, or remove the class from the project details.`;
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
    expenseClass: line.expenseClass,
  }));
  const estimatedAmount = sumAmounts(lineItems.map((line) => line.amount));
  const yearAmounts: YearAmount[] = draft.multiYear
    ? draft.yearAmounts.map((year) => ({ fiscalYear: year.fiscalYear, amount: normalizeAmount(year.amount) }))
    : [{ fiscalYear, amount: estimatedAmount }];

  return { structure: draft.structure, lineItems, estimatedAmount, yearAmounts, requiresMyca: draft.requiresMyca, expenseClasses: classesOf(lineItems), expenseClass: primaryClass(lineItems) };
}

export function draftFromItems(proposal: Pick<Proposal, "structure" | "lineItems" | "yearAmounts" | "requiresMyca" | "expenseClass">): ItemsDraft {
  return {
    structure: proposal.structure,
    lineItems: proposal.lineItems.map((line) => ({ id: line.id, description: line.description, unit: line.unit, quantity: String(line.quantity), unitCost: line.unitCost, expenseClass: line.expenseClass ?? proposal.expenseClass })),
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

/**
 * The fiscal-year amount split by expense class, in proportion to the line
 * items of each class (a multi-year project charges each year in the same
 * proportion as its items).
 */
export function fyClassAmounts(proposal: Pick<Proposal, "yearAmounts" | "fiscalYear" | "estimatedAmount" | "lineItems" | "expenseClass">, fiscalYear = proposal.fiscalYear): Record<ExpenseClass, string> {
  const total = fyAmount(proposal, fiscalYear);
  const totals = classTotals(proposal.lineItems);
  const estimate = sumAmounts([totals.CO, totals.MOOE]);

  if (compareAmounts(estimate, "0") <= 0) {
    return { CO: proposal.expenseClass === "CO" ? total : "0.00", MOOE: proposal.expenseClass === "MOOE" ? total : "0.00" };
  }

  if (compareAmounts(estimate, total) === 0) {
    return totals;
  }

  const co = fromCentavos((toCentavos(total) * toCentavos(totals.CO)) / toCentavos(estimate));

  return { CO: co, MOOE: fromCentavos(toCentavos(total) - toCentavos(co)) };
}

/* ------------------------------------------------------------------ */
/* Completeness (submission gate)                                      */
/* ------------------------------------------------------------------ */

export function emptySections(): ProposalSections {
  // eligible starts unanswered so the question is asked before the checklist is shown.
  return {
    hgdg: { complete: false, eligible: null, genderIssue: "", scores: HGDG_ELEMENTS.map(() => null), notes: "" },
    marketScoping: { complete: false, method: "", quotations: [], notes: "" },
    tor: { complete: false, scope: "", deliverables: [], timeline: "", specifications: "", warranty: "" },
    wfp: { complete: false, quarters: ["0.00", "0.00", "0.00", "0.00"], physicalTargets: "", fundSource: "" },
  };
}

/** Quotations are checked against the submission date once submitted, otherwise against today. */
export function quotationReferenceDate(proposal: Pick<Proposal, "status" | "submittedAt">): string {
  return proposal.submittedAt && proposal.status !== "draft" && proposal.status !== "returned" ? manilaDate(proposal.submittedAt) : DEMO_TODAY;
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
    beneficiaries: proposal.beneficiaries ?? "",
    officeId: proposal.officeId,
    category: proposal.category,
    expenseClasses: proposal.expenseClasses ?? [proposal.expenseClass],
    targetQuarter: proposal.targetQuarter,
    priority: proposal.priority,
  });
  const amounts = amountsIssue(proposal);
  const { hgdg, marketScoping, tor, wfp } = proposal.sections;
  const hgdgErrors = validateHgdg(hgdg);
  const marketErrors = validateMarketScoping(marketScoping, quotationReferenceDate(proposal));
  const torErrors = validateTor(tor, proposal.title);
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
      started: hgdg.eligible !== null || hgdg.genderIssue.trim() !== "" || hgdg.scores.some((value) => value !== null),
      hint:
        Object.keys(hgdgErrors).length > 0
          ? firstError(hgdgErrors)
          : hgdg.eligible
            ? `Score ${score} of ${HGDG_MAX_SCORE} · ${hgdgBand(score).label}`
            : hgdg.eligible === false
              ? "Not eligible for HGDG — no checklist needed"
              : "Optional — accomplish it when the project is gender-responsive",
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
      started: torPartsOf(tor).some((part) => richTextToPlain(part.content) !== ""),
      hint: Object.keys(torErrors).length === 0 ? `${torPartsOf(tor).filter((part) => richTextToPlain(part.content) !== "").length} sections` : firstError(torErrors),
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

/** Number of an office's own Indicative PPMP, e.g. IPPMP-2027-PATH. */
export function officePpmpNumber(fiscalYear: number, officeId: string): string {
  return `IPPMP-${fiscalYear}-${officeById(officeId)?.code ?? "OFFICE"}`;
}

export function ppmpLabel(ppmp: Pick<IndicativePpmp, "number" | "version">): string {
  return `${ppmp.number} · v${ppmp.version}`;
}

export function ppmpTitle(ppmp: Pick<IndicativePpmp, "fiscalYear" | "scope" | "divisionId" | "officeId">): string {
  return `Indicative PPMP FY ${ppmp.fiscalYear} — ${ppmp.scope === "agency" ? "Agency-wide" : ppmp.scope === "office" ? officeName(ppmp.officeId, true) : officeName(ppmp.divisionId, true)}`;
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

/** Approved, non-deferred proposals of a fiscal year filed by one office — the proponent's own plan. */
export function eligibleForOffice(proposals: Proposal[], fiscalYear: number, officeId: string): Proposal[] {
  return proposals.filter(
    (proposal) => proposal.fiscalYear === fiscalYear && proposal.status === "approved" && !proposal.deferredTo && proposal.officeId === officeId && compareAmounts(fyAmount(proposal), "0") > 0,
  );
}

function sortProposalsForPlan(proposals: Proposal[]): Proposal[] {
  return [...proposals].sort((a, b) => (OFFICE_ORDER.get(a.officeId) ?? 99) - (OFFICE_ORDER.get(b.officeId) ?? 99) || a.number.localeCompare(b.number));
}

/** One PPMP line for one expense class of a proposal. A project with both CO and MOOE items gives one line per class. */
export function lineFromProposal(id: string, lineNo: number, proposal: Proposal, expenseClass: ExpenseClass = proposal.expenseClass): PpmpLine {
  const classes = proposal.expenseClasses ?? [proposal.expenseClass];
  const mixed = classes.length > 1;
  const items = proposal.lineItems.filter((line) => (line.expenseClass ?? proposal.expenseClass) === expenseClass);
  const single = items.length === 1 ? items[0] : null;

  return {
    id,
    lineNo,
    proposalId: proposal.id,
    proposalNo: proposal.number,
    description: mixed ? `${proposal.title} — ${EXPENSE_CLASS_SHORT[expenseClass]}` : proposal.title,
    officeId: proposal.officeId,
    category: proposal.category,
    expenseClass,
    quantity: single ? single.quantity : 1,
    unit: single ? single.unit : "lot",
    amount: mixed ? fyClassAmounts(proposal)[expenseClass] : fyAmount(proposal),
    schedule: proposal.targetQuarter,
    requiresMyca: proposal.requiresMyca,
    fundSource: mixed ? defaultFundSource(expenseClass) : proposal.sections.wfp.fundSource || defaultFundSource(expenseClass),
  };
}

export function buildDivisionLines(ppmpId: string, proposals: Proposal[]): PpmpLine[] {
  return sortProposalsForPlan(proposals)
    .flatMap((proposal) => (proposal.expenseClasses ?? [proposal.expenseClass]).map((expenseClass) => [proposal, expenseClass] as const))
    .map(([proposal, expenseClass], index) => lineFromProposal(`${ppmpId}-l${index + 1}`, index + 1, proposal, expenseClass));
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

export function firstRanks(rounds: RankingRound[], fiscalYear: number): Map<string, number> {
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
