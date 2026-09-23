import { fromCentavos, multiplyAmount, sumAmounts, toCentavos } from "@/lib/decimal";
import { SUPPLIERS_BY_ID } from "@/mock/directory";
import { officeName, USERS_BY_ID } from "@/mock/people";
import { documentRef, historyEntry } from "@/mock/seed-helpers";
import { SPINE_BY_KEY } from "@/mock/spine";
import type { DocumentRef, HistoryEntry } from "@/mock/types";
import { defaultFundSource, HGDG_ELEMENTS, PROPOSAL_ACTIONS, quarterSplit, withSectionFlags } from "./logic";
import type { ExpenseClass, Priority, Proposal, ProposalStatus, Quarter } from "./types";

/**
 * Builders for readable planning seed data. Everything is computed once at
 * module load from plain specifications, with money summed in centavos.
 */

/** Staff without a demo account (fictional). */
export const STAFF: Record<string, { name: string; role: string }> = {
  "staff-ong": { name: "Dr. Samuel Ong", role: "End User / Proponent" },
  "staff-arce": { name: "Dr. Felicidad Arce", role: "End User / Proponent" },
  "staff-robles": { name: "Engr. Dante Robles", role: "End User / Proponent" },
  "staff-lagman": { name: "Paolo Lagman", role: "End User / Proponent" },
  "staff-tolentino": { name: "Rowena Tolentino, RPh", role: "End User / Proponent" },
  "staff-barcelona": { name: "Rowell Barcelona", role: "End User / Proponent" },
  "staff-buenaflor": { name: "Ma. Teresa Buenaflor", role: "End User / Proponent" },
  "staff-pascual": { name: "Arnel Pascual", role: "Division Head" },
  "staff-fajardo": { name: "Marites Fajardo, CPA", role: "Division Head" },
};

export function actorName(id: string): string {
  return USERS_BY_ID.get(id)?.name ?? STAFF[id]?.name ?? id;
}

export function t(date: string, time = "09:00"): string {
  return `${date}T${time}:00+08:00`;
}

export function h(id: string, at: string, actorId: string, action: string, options: Parameters<typeof historyEntry>[4] = {}): HistoryEntry {
  const staff = STAFF[actorId];

  return historyEntry(id, at, actorId, action, staff ? { ...options, actorName: staff.name, actorRole: staff.role } : options);
}

const DAY_MS = 86_400_000;

export function shiftDate(date: string, days: number): string {
  const base = new Date(`${date.slice(0, 10)}T00:00:00+08:00`).getTime();

  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date(base + days * DAY_MS));
}

/** percent% of an amount, rounded down to the nearest ₱100. */
export function pct(amount: string, percent: number): string {
  const cents = (toCentavos(amount) * BigInt(percent)) / BigInt(100);

  return fromCentavos((cents / BigInt(10000)) * BigInt(10000));
}

function supplierCode(id: string): string {
  const name = SUPPLIERS_BY_ID.get(id)?.tradeName ?? id;

  return name
    .split(/\s+/)
    .map((word) => word[0] ?? "")
    .join("")
    .toUpperCase()
    .slice(0, 4);
}

const HGDG_PATTERNS: number[][] = [
  [2, 2, 2, 2, 1, 2, 2, 1, 2, 2],
  [2, 1, 2, 2, 1, 1, 2, 1, 2, 1],
  [2, 1, 1, 2, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 0, 1, 1],
  [1, 1, 0, 1, 1, 0, 1, 0, 1, 0],
];

const GENDER_ISSUES = [
  "Women make up most of the patients who use this service, while female staff do most of the manual handling. The project records sex-disaggregated utilisation data and includes ergonomic training for all staff.",
  "Waiting times fall hardest on mothers with young children and on elderly patients. The project tracks turnaround times by sex and age group and keeps priority lanes for pregnant women, seniors and persons with disability.",
  "Privacy during examinations is a recurring concern of female patients. Procedures include chaperone protocols, gender-sensitive signage and sex-disaggregated monitoring of patient feedback.",
  "The service is used equally by women and men, but night-shift staff are predominantly women. Deliveries and maintenance are scheduled in daylight hours and service data is recorded by sex.",
  "Gender issues were identified only in general terms. The proponent will collect sex-disaggregated data during implementation and report it to the GAD Focal Point System.",
];

export type StepCode = "create" | "note" | "submit" | "resubmit" | "endorse" | "approve" | "return" | "reject";

export interface Step {
  code: StepCode;
  at: string;
  by: string;
  reason?: string;
  note?: string;
  action?: string;
}

export function step(code: StepCode, at: string, by: string, extra: Partial<Step> = {}): Step {
  return { code, at, by, ...extra };
}

/** create → submit → endorse → approve on the given dates. */
export function approvedFlow(proponent: string, endorser: string, dates: [string, string, string, string]): Step[] {
  return [
    step("create", t(dates[0], "09:10"), proponent),
    step("submit", t(dates[1], "14:05"), proponent),
    step("endorse", t(dates[2], "10:20"), endorser),
    step("approve", t(dates[3], "15:30"), "u-mercado"),
  ];
}

export interface TorSpec {
  scope: string;
  deliverables: string[];
  timeline: string;
  specs: string;
  warranty?: string;
}

export interface ProposalSpec {
  id: string;
  number: string;
  fy: number;
  callId: string;
  title: string;
  objective: string;
  justification: string;
  officeId: string;
  proponent: string;
  category: string;
  cls: ExpenseClass;
  items: Array<[string, string, number, string]>;
  years?: Array<[number, string]>;
  myca?: boolean;
  quarter: Quarter;
  priority: Priority;
  suppliers: [string, string, string];
  quotedOn?: string;
  quotePcts?: [number, number, number];
  hgdg?: number;
  gender?: string;
  tor?: TorSpec;
  spread?: "even" | Quarter;
  targets?: string;
  fund?: string;
  steps: Step[];
  /** Leave parts of a draft unfinished: fewer quotations, no TOR details, WFP missing or not matching, HGDG elements rated so far. */
  partial?: { quotes?: number; tor?: boolean; wfp?: "missing" | "mismatch"; hgdgRated?: number };
  spineKey?: string;
  deferredTo?: number;
  deferralNote?: string;
}

function defaultTor(spec: ProposalSpec): TorSpec {
  const office = officeName(spec.officeId);

  return spec.cls === "CO"
    ? {
        scope: `Supply, delivery, installation, testing and commissioning of: ${spec.title}. Includes user training and after-sales support.`,
        deliverables: [
          "All items delivered with complete accessories and manuals",
          "Installation, testing and commissioning report",
          "User and technical training with attendance records",
          "Warranty certificate",
        ],
        timeline: "Delivery and installation within 60 calendar days from receipt of the Notice to Proceed",
        specs: `Technical specifications prepared by the ${office} with the Biomedical Engineering Unit; FDA-registered where applicable; brand-neutral.`,
        warranty: "At least 1 year parts and labour",
      }
    : {
        scope: `Supply and delivery of: ${spec.title}, according to the approved delivery schedule.`,
        deliverables: [
          "Deliveries according to the approved schedule",
          "Certificate of conformity or analysis for every lot",
          "Replacement of defective or near-expiry items within 7 days",
        ],
        timeline: "Scheduled deliveries over the contract period",
        specs: `Specifications prepared by the ${office}; FDA-registered where applicable; at least 12 months' shelf life on delivery.`,
        warranty: "Replacement of defective items at no cost",
      };
}

function documentStatus(status: ProposalStatus): DocumentRef["status"] {
  if (status === "approved") return "approved";
  if (status === "draft" || status === "returned") return "draft";

  return "pending_review";
}

export function buildProposal(spec: ProposalSpec): Proposal {
  const lineItems = spec.items.map(([description, unit, quantity, unitCost], index) => ({
    id: `${spec.id}-li${index + 1}`,
    description,
    unit,
    quantity,
    unitCost,
    amount: multiplyAmount(unitCost, quantity),
    expenseClass: spec.cls,
  }));
  const estimatedAmount = sumAmounts(lineItems.map((line) => line.amount));
  const yearAmounts = spec.years ? spec.years.map(([fiscalYear, amount]) => ({ fiscalYear, amount })) : [{ fiscalYear: spec.fy, amount: estimatedAmount }];
  const fyAmt = yearAmounts.find((year) => year.fiscalYear === spec.fy)?.amount ?? estimatedAmount;
  const createdAt = spec.steps[0].at;
  const quotedOn = spec.quotedOn ?? shiftDate(createdAt, -6);
  const percents = spec.quotePcts ?? [97, 100, 104];
  const quoteCount = spec.partial?.quotes ?? 3;
  const tor = spec.tor ?? defaultTor(spec);
  const torIncomplete = spec.partial?.tor === false;
  const spread = spec.spread ?? (spec.cls === "MOOE" ? "even" : spec.quarter);
  const pattern = HGDG_PATTERNS[spec.hgdg ?? 1] ?? HGDG_PATTERNS[1];
  const hgdgRated = spec.partial?.hgdgRated ?? HGDG_ELEMENTS.length;

  let quarters = quarterSplit(fyAmt, spread);
  let physicalTargets =
    spec.targets ??
    (spread === "even"
      ? "Quarterly deliveries according to the approved delivery schedule, with no stock-outs at the requesting unit."
      : `All items delivered, installed where required and accepted by the end of ${spec.quarter} ${spec.fy}.`);

  if (spec.partial?.wfp === "missing") {
    quarters = ["0.00", "0.00", "0.00", "0.00"];
    physicalTargets = "";
  } else if (spec.partial?.wfp === "mismatch") {
    quarters = quarterSplit(lineItems[0]?.amount ?? fyAmt, spec.quarter);
  }

  // History and status from the steps.
  let state: ProposalStatus = "draft";
  let submittedAt: string | undefined;
  let endorsedAt: string | undefined;
  let approvedAt: string | undefined;

  const history: HistoryEntry[] = spec.steps.map((entry, index) => {
    const id = `${spec.id}-h${index + 1}`;

    if (entry.code === "create") {
      return h(id, entry.at, entry.by, "Created draft proposal", { to: "draft", note: entry.note });
    }

    if (entry.code === "note") {
      return h(id, entry.at, entry.by, entry.action ?? "Updated planning sections", { note: entry.note });
    }

    const from = state;
    const to: ProposalStatus =
      entry.code === "submit" || entry.code === "resubmit" ? "submitted" : entry.code === "endorse" ? "endorsed" : entry.code === "approve" ? "approved" : entry.code === "return" ? "returned" : "rejected";

    state = to;

    if (entry.code === "submit" || entry.code === "resubmit") submittedAt = entry.at;
    if (entry.code === "endorse") endorsedAt = entry.at;
    if (entry.code === "approve") approvedAt = entry.at;

    return h(id, entry.at, entry.by, PROPOSAL_ACTIONS[entry.code], { code: entry.code, from, to, reason: entry.reason, note: entry.note });
  });

  const updatedAt = spec.steps[spec.steps.length - 1].at;

  const base: Proposal = {
    id: spec.id,
    status: state,
    number: spec.number,
    budgetCallId: spec.callId,
    fiscalYear: spec.fy,
    title: spec.title,
    objective: spec.objective,
    justification: spec.justification,
    officeId: spec.officeId,
    proponentId: USERS_BY_ID.has(spec.proponent) ? spec.proponent : null,
    proponentName: actorName(spec.proponent),
    category: spec.category,
    expenseClasses: [spec.cls],
    expenseClass: spec.cls,
    structure: lineItems.length > 1 ? "multi" : "single",
    lineItems,
    estimatedAmount,
    yearAmounts,
    requiresMyca: spec.myca ?? false,
    targetQuarter: spec.quarter,
    priority: spec.priority,
    sections: {
      hgdg: {
        complete: false,
        eligible: hgdgRated === 0 ? null : true,
        genderIssue: hgdgRated === 0 ? "" : (spec.gender ?? GENDER_ISSUES[spec.hgdg ?? 1] ?? GENDER_ISSUES[1]),
        scores: HGDG_ELEMENTS.map((_, index) => (index < hgdgRated ? (pattern[index] ?? 1) : null)),
        notes: hgdgRated < HGDG_ELEMENTS.length ? "" : `Reviewed with the GAD Focal Point System on ${shiftDate(createdAt, 2)}.`,
        updatedAt: createdAt,
        updatedBy: actorName(spec.proponent),
      },
      marketScoping: {
        complete: false,
        method: "Request for indicative quotations",
        quotations: spec.suppliers.slice(0, quoteCount).map((supplierId, index) => ({
          id: `${spec.id}-q${index + 1}`,
          supplierId,
          amount: pct(estimatedAmount, percents[index] ?? 100),
          quotedOn: shiftDate(quotedOn, -index * 2),
          reference: `${supplierCode(supplierId)}-${spec.number.slice(-9)}-${index + 1}`,
          attachment: { name: `Quotation-${supplierCode(supplierId)}-${spec.number.slice(-4)}.pdf`, fileType: "pdf" as const, sizeKb: 180 + index * 35, uploadedAt: t(shiftDate(quotedOn, -index * 2), "10:30"), uploadedBy: actorName(spec.proponent) },
        })),
        notes: quoteCount >= 3 ? "Estimate set close to the average of the indicative quotations, rounded up for price movement." : "Waiting for the remaining quotations.",
        updatedAt: createdAt,
        updatedBy: actorName(spec.proponent),
      },
      tor: {
        complete: false,
        scope: tor.scope,
        deliverables: torIncomplete ? [] : tor.deliverables,
        timeline: torIncomplete ? "" : tor.timeline,
        specifications: torIncomplete ? "" : tor.specs,
        warranty: torIncomplete ? "" : (tor.warranty ?? ""),
        updatedAt: createdAt,
        updatedBy: actorName(spec.proponent),
      },
      wfp: {
        complete: false,
        quarters,
        physicalTargets,
        fundSource: spec.partial?.wfp === "missing" ? "" : (spec.fund ?? defaultFundSource(spec.cls)),
        updatedAt: createdAt,
        updatedBy: actorName(spec.proponent),
      },
    },
    documents: [],
    submittedAt,
    endorsedAt,
    approvedAt,
    deferredTo: spec.deferredTo,
    deferralNote: spec.deferralNote,
    spineKey: spec.spineKey,
    history,
    createdAt,
    updatedAt,
  } as Proposal;

  const sections = withSectionFlags(base);
  const uploader = actorName(spec.proponent);
  const docStatus = documentStatus(state);
  const docAt = shiftDate(createdAt, 1);
  const documents: DocumentRef[] = [documentRef(`${spec.id}-d1`, `${spec.number} Project Proposal.pdf`, "Project proposal", t(docAt, "10:00"), uploader, { sizeKb: 384, status: docStatus })];

  if (sections.hgdg.complete) documents.push(documentRef(`${spec.id}-d2`, "HGDG Design Checklist.xlsx", "HGDG checklist", t(docAt, "10:05"), uploader, { sizeKb: 64, status: docStatus }));
  if (sections.marketScoping.complete || quoteCount > 0) documents.push(documentRef(`${spec.id}-d3`, "Indicative Quotations.pdf", "Market scoping", t(docAt, "10:10"), uploader, { sizeKb: 1240, status: docStatus }));
  if (sections.tor.complete) documents.push(documentRef(`${spec.id}-d4`, "Terms of Reference.docx", "Terms of Reference", t(docAt, "10:15"), uploader, { sizeKb: 212, status: docStatus }));
  if (sections.wfp.complete) documents.push(documentRef(`${spec.id}-d5`, "Work and Financial Plan.xlsx", "Work and Financial Plan", t(docAt, "10:20"), uploader, { sizeKb: 88, status: docStatus }));

  return { ...base, sections, documents };
}

/** Fill the fixed facts of a FY 2026 spine project (ids, number, title, office, category). */
export function fromSpine(key: string): Pick<ProposalSpec, "id" | "number" | "fy" | "title" | "officeId" | "category" | "spineKey"> {
  const project = SPINE_BY_KEY.get(key);

  if (!project) {
    throw new Error(`Unknown spine project ${key}`);
  }

  return { id: project.proposalId, number: project.proposalNo, fy: project.fiscalYear, title: project.title, officeId: project.officeId, category: project.category, spineKey: key };
}
