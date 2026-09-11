import { routes } from "@/config/routes";
import { sumAmounts } from "@/lib/decimal";
import { documentRef } from "@/mock/seed-helpers";
import type { AuditEvent, DocumentRef, HistoryEntry, NotificationItem } from "@/mock/types";
import {
  APP_ACTIONS,
  appLabel,
  bp202Label,
  buildAgencyLines,
  buildAppItems,
  buildBp202,
  buildDivisionLines,
  CALL_ACTIONS,
  computeRanking,
  DBM_ACTIONS,
  eligibleForDivision,
  fyAmount,
  ppmpLabel,
  ppmpNumber,
  PPMP_ACTIONS,
  RANKING_ACTIONS,
  RANKING_CRITERIA,
  roundAmount,
  selectionRoundIds,
  TIE_BREAK_RULE,
} from "./logic";
import { h, t } from "./seed-builders";
import { PROPOSALS_FY2026 } from "./seed-fy2026";
import { PROPOSALS_FY2027 } from "./seed-fy2027";
import { PROPOSALS_FY2028 } from "./seed-fy2028";
import type {
  Bp202Package,
  BudgetCall,
  DbmComponents,
  DbmPackage,
  DbmSubmission,
  IndicativeApp,
  IndicativePpmp,
  PpmpLine,
  Proposal,
  Quarter,
  RankingEntry,
  RankingRound,
} from "./types";

/**
 * Budget Calls and the plans built from the proposals: Indicative PPMP
 * versions, BP202/WFP packages, ranking rounds with the HoPE selection,
 * Indicative APP versions and the DBM submission packages (tracked only).
 */

export const PROPOSALS: Proposal[] = [...PROPOSALS_FY2028, ...PROPOSALS_FY2027, ...PROPOSALS_FY2026];

const PROPOSALS_BY_ID = new Map(PROPOSALS.map((proposal) => [proposal.id, proposal]));

const PLANNER = "u-mercado";
const PLANNER_NAME = "Liza Mercado";
const BACSEC = "u-deguzman";
const BACSEC_NAME = "Carmela De Guzman";
const HOPE = "u-lim";
const HOPE_NAME = "Dr. Victoria Lim";

/* ------------------------------------------------------------------ */
/* Budget Calls                                                        */
/* ------------------------------------------------------------------ */

interface CallSpec {
  fy: number;
  opensOn: string;
  closesOn: string;
  created: string;
  opened?: string;
  closed?: string;
  memo: string;
  instructions: string[];
  eligibility: string[];
}

function budgetCall(spec: CallSpec): BudgetCall {
  const id = `bc-${spec.fy}`;
  const history: HistoryEntry[] = [h(`${id}-h1`, spec.created, PLANNER, "Created Budget Call", { to: "draft" })];

  if (spec.opened) history.push(h(`${id}-h2`, spec.opened, PLANNER, CALL_ACTIONS.open, { code: "open", from: "draft", to: "open" }));
  if (spec.closed) history.push(h(`${id}-h3`, spec.closed, PLANNER, CALL_ACTIONS.close, { code: "close", from: "open", to: "closed" }));

  return {
    id,
    status: spec.closed ? "closed" : spec.opened ? "open" : "draft",
    number: `BC-${spec.fy}`,
    title: `Budget Call for FY ${spec.fy}`,
    fiscalYear: spec.fy,
    opensOn: spec.opensOn,
    closesOn: spec.closesOn,
    openedAt: spec.opened,
    closedAt: spec.closed,
    instructions: spec.instructions,
    eligibility: spec.eligibility,
    createdByName: PLANNER_NAME,
    documents: [
      documentRef(`${id}-d1`, `${spec.memo} — Budget Call for FY ${spec.fy}.pdf`, "Budget Call memorandum", spec.created, PLANNER_NAME, { sizeKb: 512 }),
      documentRef(`${id}-d2`, `Project proposal template and HGDG checklist FY ${spec.fy}.xlsx`, "Template", spec.created, PLANNER_NAME, { sizeKb: 96 }),
    ],
    officeId: null,
    history,
    createdAt: spec.created,
    updatedAt: spec.closed ?? spec.opened ?? spec.created,
  };
}

function instructionsFor(fy: number, closing: string, priorities: string): string[] {
  return [
    "Prepare one proposal per project in BPMS and complete the four planning sections: HGDG design checklist, market scoping, Terms of Reference and Work and Financial Plan.",
    "Attach at least three indicative quotations from different suppliers, dated within 90 days of submission.",
    `Submit to your Division Head for endorsement by ${closing}. Endorsed proposals are reviewed by the Planning Unit in the order received.`,
    "Show the amount for each fiscal year for projects that span more than one year and flag them for a Multi-Year Contractual Authority (MYCA).",
    `FY ${fy} priority areas: ${priorities}.`,
  ];
}

function eligibilityFor(previousFy: number): string[] {
  return [
    "Departments, sections and units of BRHMC, through their Division Head",
    "Equipment of ₱50,000 or more per unit under Capital Outlay; supplies and services under MOOE",
    `Projects already in the locked FY ${previousFy} Indicative APP are not proposed again`,
  ];
}

export const BUDGET_CALLS: BudgetCall[] = [
  budgetCall({
    fy: 2028,
    opensOn: "2026-09-01",
    closesOn: "2026-10-30",
    created: t("2026-08-24", "15:40"),
    opened: t("2026-09-01", "08:30"),
    memo: "BRHMC Memorandum No. 2026-118",
    instructions: instructionsFor(2028, "30 October 2026", "patient safety and critical care, licensing and accreditation compliance, infection prevention and control, and critical infrastructure"),
    eligibility: eligibilityFor(2027),
  }),
  budgetCall({
    fy: 2027,
    opensOn: "2026-01-15",
    closesOn: "2026-04-30",
    created: t("2026-01-08", "14:20"),
    opened: t("2026-01-15", "08:30"),
    closed: t("2026-04-30", "17:00"),
    memo: "BRHMC Memorandum No. 2026-006",
    instructions: instructionsFor(2027, "30 April 2026", "continuity of life-sustaining supplies, critical care equipment, licensing findings and backup power"),
    eligibility: eligibilityFor(2026),
  }),
  budgetCall({
    fy: 2026,
    opensOn: "2025-01-20",
    closesOn: "2025-04-30",
    created: t("2025-01-13", "10:00"),
    opened: t("2025-01-20", "08:30"),
    closed: t("2025-04-30", "17:00"),
    memo: "BRHMC Memorandum No. 2025-004",
    instructions: instructionsFor(2026, "30 April 2025", "diagnostic capacity, critical care, infection control and ageing equipment replacement"),
    eligibility: eligibilityFor(2025),
  }),
];

/* ------------------------------------------------------------------ */
/* Indicative PPMP                                                     */
/* ------------------------------------------------------------------ */

function ppmpId(fy: number, divisionId: string | null, version: number): string {
  return `ippmp-${fy}-${divisionId ? divisionId.replace("off-", "") : "agency"}-v${version}`;
}

function divisionLines(fy: number, divisionId: string, version: number, reschedule: Record<string, Quarter> = {}): PpmpLine[] {
  return buildDivisionLines(ppmpId(fy, divisionId, version), eligibleForDivision(PROPOSALS, fy, divisionId)).map((line) =>
    reschedule[line.proposalId] ? { ...line, schedule: reschedule[line.proposalId] } : line,
  );
}

interface PpmpSpec {
  fy: number;
  divisionId: string | null;
  version: number;
  lines: PpmpLine[];
  created: string;
  consolidated?: string;
  superseded?: string;
  supersedeReason?: string;
  previousVersionId?: string;
  revisionReason?: string;
  sourcePpmpIds?: string[];
}

function ppmp(spec: PpmpSpec): IndicativePpmp {
  const id = ppmpId(spec.fy, spec.divisionId, spec.version);
  const created = spec.version > 1 ? "Created controlled revision" : spec.divisionId ? "Assembled from approved proposals" : "Assembled from the consolidated division PPMPs";
  const history: HistoryEntry[] = [h(`${id}-h1`, spec.created, PLANNER, created, { to: "draft", note: spec.revisionReason ? `Revision of v${spec.version - 1}: ${spec.revisionReason}` : undefined })];

  if (spec.consolidated) history.push(h(`${id}-h2`, spec.consolidated, PLANNER, PPMP_ACTIONS.consolidate, { code: "consolidate", from: "draft", to: "consolidated" }));
  if (spec.superseded) history.push(h(`${id}-h3`, spec.superseded, PLANNER, PPMP_ACTIONS.revise, { code: "revise", from: "consolidated", to: "superseded", reason: spec.supersedeReason }));

  return {
    id,
    status: spec.superseded ? "superseded" : spec.consolidated ? "consolidated" : "draft",
    number: ppmpNumber(spec.fy, spec.divisionId),
    fiscalYear: spec.fy,
    budgetCallId: `bc-${spec.fy}`,
    scope: spec.divisionId ? "division" : "agency",
    divisionId: spec.divisionId,
    officeId: spec.divisionId,
    version: spec.version,
    previousVersionId: spec.previousVersionId,
    revisionReason: spec.revisionReason,
    lines: spec.lines,
    totalAmount: sumAmounts(spec.lines.map((line) => line.amount)),
    sourcePpmpIds: spec.sourcePpmpIds,
    consolidatedAt: spec.consolidated,
    consolidatedByName: spec.consolidated ? PLANNER_NAME : undefined,
    supersededAt: spec.superseded,
    createdByName: PLANNER_NAME,
    history,
    createdAt: spec.created,
    updatedAt: spec.superseded ?? spec.consolidated ?? spec.created,
  };
}

function agency(fy: number, version: number, divisions: IndicativePpmp[], created: string, consolidated: string): IndicativePpmp {
  return ppmp({
    fy,
    divisionId: null,
    version,
    lines: buildAgencyLines(ppmpId(fy, null, version), divisions),
    created,
    consolidated,
    sourcePpmpIds: divisions.map((division) => division.id),
  });
}

// FY 2026 — all consolidated in May 2025.
const MS_2026 = ppmp({ fy: 2026, divisionId: "off-medsvc", version: 1, lines: divisionLines(2026, "off-medsvc", 1), created: t("2025-05-12", "09:00"), consolidated: t("2025-05-16", "15:00") });
const NS_2026 = ppmp({ fy: 2026, divisionId: "off-nursing", version: 1, lines: divisionLines(2026, "off-nursing", 1), created: t("2025-05-12", "09:20"), consolidated: t("2025-05-16", "16:10") });
const HOPSS_2026 = ppmp({ fy: 2026, divisionId: "off-hopss", version: 1, lines: divisionLines(2026, "off-hopss", 1), created: t("2025-05-13", "10:00"), consolidated: t("2025-05-19", "10:30") });
const AGENCY_2026 = agency(2026, 1, [MS_2026, NS_2026, HOPSS_2026], t("2025-05-20", "09:15"), t("2025-05-23", "14:00"));

// FY 2027 — the Nursing Service revised once before the agency consolidation;
// the HOPSS revision started on 9 Sep 2026 is still a draft.
const NS_REVISION = "The Nursing Service moved the nurse call upgrade from Q2 to Q3 to follow the ward-by-ward installation plan and the MYCA timeline.";
export const HOPSS_REVISION = "The Engineering Section asked to move the standby generator replacement from Q3 to Q2 after the August 2026 load test showed the old unit cannot carry the full load.";

const MS_2027 = ppmp({ fy: 2027, divisionId: "off-medsvc", version: 1, lines: divisionLines(2027, "off-medsvc", 1), created: t("2026-05-11", "09:00"), consolidated: t("2026-05-20", "14:30") });
const NS_2027_V1 = ppmp({
  fy: 2027,
  divisionId: "off-nursing",
  version: 1,
  lines: divisionLines(2027, "off-nursing", 1),
  created: t("2026-05-11", "09:30"),
  consolidated: t("2026-05-20", "15:10"),
  superseded: t("2026-05-25", "10:00"),
  supersedeReason: NS_REVISION,
});
const NS_2027_V2 = ppmp({
  fy: 2027,
  divisionId: "off-nursing",
  version: 2,
  lines: divisionLines(2027, "off-nursing", 2, { "prop-2027-0026": "Q3" }),
  created: t("2026-05-25", "10:05"),
  consolidated: t("2026-05-26", "16:00"),
  previousVersionId: NS_2027_V1.id,
  revisionReason: NS_REVISION,
});
const HOPSS_2027_V1 = ppmp({
  fy: 2027,
  divisionId: "off-hopss",
  version: 1,
  lines: divisionLines(2027, "off-hopss", 1),
  created: t("2026-05-12", "10:15"),
  consolidated: t("2026-05-21", "11:00"),
  superseded: t("2026-09-09", "15:20"),
  supersedeReason: HOPSS_REVISION,
});
const HOPSS_2027_V2 = ppmp({
  fy: 2027,
  divisionId: "off-hopss",
  version: 2,
  lines: divisionLines(2027, "off-hopss", 2, { "prop-2027-0019": "Q2" }),
  created: t("2026-09-09", "15:25"),
  previousVersionId: HOPSS_2027_V1.id,
  revisionReason: HOPSS_REVISION,
});
const AGENCY_2027 = agency(2027, 1, [MS_2027, NS_2027_V2, HOPSS_2027_V1], t("2026-05-27", "09:00"), t("2026-05-29", "15:30"));

export const INDICATIVE_PPMPS: IndicativePpmp[] = [
  HOPSS_2027_V2,
  AGENCY_2027,
  NS_2027_V2,
  NS_2027_V1,
  HOPSS_2027_V1,
  MS_2027,
  AGENCY_2026,
  HOPSS_2026,
  NS_2026,
  MS_2026,
];

/* ------------------------------------------------------------------ */
/* BP202 / WFP                                                         */
/* ------------------------------------------------------------------ */

function bp202(fy: number, version: number, source: IndicativePpmp, generated: string): Bp202Package {
  const id = `bp202-${fy}-v${version}`;

  return {
    id,
    status: "generated",
    number: `BP202-${fy}`,
    fiscalYear: fy,
    version,
    sourcePpmpId: source.id,
    sourcePpmpNumber: source.number,
    sourcePpmpVersion: source.version,
    ...buildBp202(id, source, PROPOSALS),
    generatedAt: generated,
    generatedByName: PLANNER_NAME,
    officeId: null,
    history: [h(`${id}-h1`, generated, PLANNER, "Generated BP202 and Work and Financial Plan", { note: `Generated from ${ppmpLabel(source)}.` })],
    createdAt: generated,
    updatedAt: generated,
  };
}

const BP202_2026 = bp202(2026, 1, AGENCY_2026, t("2025-05-27", "10:30"));
const BP202_2027 = bp202(2027, 1, AGENCY_2027, t("2026-06-03", "11:15"));

export const BP202_PACKAGES: Bp202Package[] = [BP202_2027, BP202_2026];

/* ------------------------------------------------------------------ */
/* Ranking rounds and HoPE selection                                   */
/* ------------------------------------------------------------------ */

type ScoreRow = [string, number | null, number | null, number | null, number | null];

function entriesFor(fy: number, rows: ScoreRow[], scoredAt: string): RankingEntry[] {
  return rows.map(([proposalId, ...scores]) => {
    const proposal = PROPOSALS_BY_ID.get(proposalId);

    if (!proposal) {
      throw new Error(`Unknown proposal ${proposalId}`);
    }

    const scored = scores.some((value) => value !== null);

    return {
      proposalId,
      proposalNo: proposal.number,
      title: proposal.title,
      officeId: proposal.officeId,
      amount: fyAmount(proposal, fy),
      scores: Object.fromEntries(RANKING_CRITERIA.map((criterion, index) => [criterion.code, scores[index] ?? null])),
      scoredByName: scored ? PLANNER_NAME : undefined,
      scoredAt: scored ? scoredAt : undefined,
    };
  });
}

function decide(entries: RankingEntry[], selected: (entry: RankingEntry) => boolean): RankingEntry[] {
  return entries.map((entry) => ({ ...entry, decision: selected(entry) ? "selected" : "not_selected" }));
}

const SCORES_2026: ScoreRow[] = [
  ["prop-2026-0002", 5, 5, 5, 5],
  ["prop-2026-0001", 5, 5, 5, 4],
  ["prop-2026-0009", 5, 5, 4, 4],
  ["prop-2026-0007", 5, 5, 4, 3],
  ["prop-2026-0005", 5, 4, 4, 4],
  ["prop-2026-0023", 4, 5, 4, 4],
  ["prop-2026-0021", 4, 4, 5, 4],
  ["prop-2026-0011", 5, 4, 4, 3],
  ["prop-2026-0017", 4, 5, 4, 3],
  ["prop-2026-0010", 4, 4, 4, 4],
  ["prop-2026-0015", 4, 4, 3, 4],
  ["prop-2026-0019", 4, 3, 4, 4],
  ["prop-2026-0013", 3, 5, 4, 3],
  ["prop-2026-0024", 3, 4, 4, 4],
  ["prop-2026-0012", 4, 3, 4, 3],
  ["prop-2026-0003", 4, 3, 3, 3],
  ["prop-2026-0014", 3, 3, 4, 3],
  ["prop-2026-0006", 4, 2, 3, 3],
  ["prop-2026-0018", 2, 2, 4, 3],
];

const SCORES_2027: ScoreRow[] = [
  ["prop-2027-0009", 5, 5, 5, 4],
  ["prop-2027-0006", 5, 5, 4, 4],
  ["prop-2027-0014", 5, 4, 5, 4],
  ["prop-2027-0019", 4, 5, 4, 4],
  ["prop-2027-0011", 5, 4, 4, 3],
  ["prop-2027-0002", 4, 4, 4, 4],
  ["prop-2027-0031", 4, 3, 4, 5],
  ["prop-2027-0022", 3, 4, 4, 4],
  ["prop-2027-0026", 4, 4, 2, 3],
  ["prop-2027-0008", 3, 3, 4, 3],
  ["prop-2027-0017", 3, 2, 3, 3],
];

export const SELECTION_REASON_2027 =
  "Selected PROP-2027-0026 Nurse Call and Patient Monitoring Network Upgrade (rank 9) in place of PROP-2027-0022 Network Switches and Wireless Access Points Refresh (rank 8). The Pavilion B nurse call failure is an open finding from the March 2026 DOH licensing inspection and a patient-safety risk; the network refresh can be phased under the FY 2027 IT maintenance budget. The Planning Unit will reflect the difference from the envelope in the NEP ceilings.";

const RR_2026_01_ENTRIES = decide(computeRanking(entriesFor(2026, SCORES_2026, t("2025-06-04", "16:00")), RANKING_CRITERIA, "53600000.00"), (entry) => entry.recommended === true);
const RR_2027_01_ENTRIES = decide(
  computeRanking(entriesFor(2027, SCORES_2027, t("2026-06-05", "17:10")), RANKING_CRITERIA, "40500000.00"),
  (entry) => (entry.recommended === true && entry.proposalId !== "prop-2027-0022") || entry.proposalId === "prop-2027-0026",
);

const RR_2026_01: RankingRound = {
  id: "rr-2026-01",
  status: "selection_recorded",
  number: "RR-2026-01",
  title: "FY 2026 project ranking",
  purpose: "Rank the approved FY 2026 proposals for the HoPE's selection into the Indicative APP.",
  fiscalYear: 2026,
  budgetCallId: "bc-2026",
  criteria: RANKING_CRITERIA,
  tieBreak: TIE_BREAK_RULE,
  ceiling: "53600000.00",
  entries: RR_2026_01_ENTRIES,
  createdByName: PLANNER_NAME,
  scoringStartedAt: t("2025-05-28", "08:45"),
  completedAt: t("2025-06-06", "11:20"),
  completedByName: PLANNER_NAME,
  selection: {
    decidedAt: t("2025-06-11", "10:00"),
    decidedById: HOPE,
    decidedByName: HOPE_NAME,
    deviates: false,
    selectedCount: RR_2026_01_ENTRIES.filter((entry) => entry.decision === "selected").length,
    selectedAmount: roundAmount(RR_2026_01_ENTRIES, (entry) => entry.decision === "selected"),
  },
  officeId: null,
  history: [
    h("rr-2026-01-h1", t("2025-05-26", "09:30"), PLANNER, "Created ranking round", { to: "draft", note: "19 approved FY 2026 proposals listed as eligible." }),
    h("rr-2026-01-h2", t("2025-05-28", "08:45"), PLANNER, RANKING_ACTIONS.start_scoring, { code: "start_scoring", from: "draft", to: "scoring" }),
    h("rr-2026-01-h3", t("2025-06-04", "16:00"), PLANNER, "Recorded scores", { note: "All 19 projects scored against the four criteria." }),
    h("rr-2026-01-h4", t("2025-06-06", "11:20"), PLANNER, RANKING_ACTIONS.complete, { code: "complete", from: "scoring", to: "completed" }),
    h("rr-2026-01-h5", t("2025-06-11", "10:00"), HOPE, RANKING_ACTIONS.record_selection, {
      code: "record_selection",
      from: "completed",
      to: "selection_recorded",
      note: "Selection follows the rank order within the funding envelope.",
    }),
  ],
  createdAt: t("2025-05-26", "09:30"),
  updatedAt: t("2025-06-11", "10:00"),
};

// Completed on 10 Sep 2026 — the HoPE's selection is the next step.
const RR_2026_02_ENTRIES = computeRanking(
  entriesFor(
    2026,
    [
      ["prop-2026-0003", 4, 4, 4, 3],
      ["prop-2026-0014", 3, 3, 4, 4],
      ["prop-2026-0006", 4, 3, 3, 3],
      ["prop-2026-0018", 2, 3, 4, 3],
    ],
    t("2026-09-08", "15:30"),
  ),
  RANKING_CRITERIA,
  "4500000.00",
);

const RR_2026_02: RankingRound = {
  id: "rr-2026-02",
  status: "completed",
  number: "RR-2026-02",
  title: "FY 2026 Unfunded Priority List",
  purpose: "Re-rank the approved FY 2026 projects that were not selected, so the HoPE can choose which to fund from procurement savings through a supplemental Indicative APP.",
  fiscalYear: 2026,
  budgetCallId: null,
  criteria: RANKING_CRITERIA,
  tieBreak: TIE_BREAK_RULE,
  ceiling: "4500000.00",
  entries: RR_2026_02_ENTRIES,
  createdByName: PLANNER_NAME,
  scoringStartedAt: t("2026-09-02", "09:10"),
  completedAt: t("2026-09-10", "16:00"),
  completedByName: PLANNER_NAME,
  officeId: null,
  history: [
    h("rr-2026-02-h1", t("2026-09-01", "14:00"), PLANNER, "Created ranking round", { to: "draft", note: "The four approved projects not selected in RR-2026-01 listed as eligible." }),
    h("rr-2026-02-h2", t("2026-09-02", "09:10"), PLANNER, RANKING_ACTIONS.start_scoring, { code: "start_scoring", from: "draft", to: "scoring" }),
    h("rr-2026-02-h3", t("2026-09-08", "15:30"), PLANNER, "Recorded scores", { note: "All four projects scored against the four criteria." }),
    h("rr-2026-02-h4", t("2026-09-10", "16:00"), PLANNER, RANKING_ACTIONS.complete, { code: "complete", from: "scoring", to: "completed" }),
  ],
  createdAt: t("2026-09-01", "14:00"),
  updatedAt: t("2026-09-10", "16:00"),
};

// Scoring under way — the Planning Unit can continue scoring live.
const RR_2027_02: RankingRound = {
  id: "rr-2027-02",
  status: "scoring",
  number: "RR-2027-02",
  title: "FY 2027 Unfunded Priority List",
  purpose: "Re-rank the approved FY 2027 projects that were not selected, as the hospital's list of unfunded priorities should additional funds be provided under GAA 2027.",
  fiscalYear: 2027,
  budgetCallId: null,
  criteria: RANKING_CRITERIA,
  tieBreak: TIE_BREAK_RULE,
  ceiling: "3500000.00",
  entries: entriesFor(
    2027,
    [
      ["prop-2027-0022", 3, 4, 4, 4],
      ["prop-2027-0017", 3, 2, null, null],
    ],
    t("2026-09-09", "14:20"),
  ),
  createdByName: PLANNER_NAME,
  scoringStartedAt: t("2026-09-07", "10:00"),
  officeId: null,
  history: [
    h("rr-2027-02-h1", t("2026-09-04", "11:00"), PLANNER, "Created ranking round", { to: "draft", note: "The two approved projects not selected in RR-2027-01 listed as eligible." }),
    h("rr-2027-02-h2", t("2026-09-07", "10:00"), PLANNER, RANKING_ACTIONS.start_scoring, { code: "start_scoring", from: "draft", to: "scoring" }),
    h("rr-2027-02-h3", t("2026-09-09", "14:20"), PLANNER, "Recorded scores", { note: "One project fully scored; one still to be scored." }),
  ],
  createdAt: t("2026-09-04", "11:00"),
  updatedAt: t("2026-09-09", "14:20"),
};

const RR_2027_01: RankingRound = {
  id: "rr-2027-01",
  status: "selection_recorded",
  number: "RR-2027-01",
  title: "FY 2027 project ranking",
  purpose: "Rank the approved FY 2027 proposals for the HoPE's selection into the Indicative APP.",
  fiscalYear: 2027,
  budgetCallId: "bc-2027",
  criteria: RANKING_CRITERIA,
  tieBreak: TIE_BREAK_RULE,
  ceiling: "40500000.00",
  entries: RR_2027_01_ENTRIES,
  createdByName: PLANNER_NAME,
  scoringStartedAt: t("2026-05-27", "08:30"),
  completedAt: t("2026-06-09", "14:00"),
  completedByName: PLANNER_NAME,
  selection: {
    decidedAt: t("2026-06-15", "11:30"),
    decidedById: HOPE,
    decidedByName: HOPE_NAME,
    deviates: true,
    reason: SELECTION_REASON_2027,
    selectedCount: RR_2027_01_ENTRIES.filter((entry) => entry.decision === "selected").length,
    selectedAmount: roundAmount(RR_2027_01_ENTRIES, (entry) => entry.decision === "selected"),
  },
  officeId: null,
  history: [
    h("rr-2027-01-h1", t("2026-05-25", "10:00"), PLANNER, "Created ranking round", { to: "draft", note: "11 approved FY 2027 proposals listed as eligible." }),
    h("rr-2027-01-h2", t("2026-05-27", "08:30"), PLANNER, RANKING_ACTIONS.start_scoring, { code: "start_scoring", from: "draft", to: "scoring" }),
    h("rr-2027-01-h3", t("2026-06-05", "17:10"), PLANNER, "Recorded scores", { note: "All 11 projects scored against the four criteria." }),
    h("rr-2027-01-h4", t("2026-06-09", "14:00"), PLANNER, RANKING_ACTIONS.complete, { code: "complete", from: "scoring", to: "completed" }),
    h("rr-2027-01-h5", t("2026-06-15", "11:30"), HOPE, RANKING_ACTIONS.record_selection, { code: "record_selection", from: "completed", to: "selection_recorded", reason: SELECTION_REASON_2027 }),
  ],
  createdAt: t("2026-05-25", "10:00"),
  updatedAt: t("2026-06-15", "11:30"),
};

export const RANKING_ROUNDS: RankingRound[] = [RR_2027_02, RR_2026_02, RR_2027_01, RR_2026_01];

/* ------------------------------------------------------------------ */
/* Indicative APP                                                      */
/* ------------------------------------------------------------------ */

interface AppSpec {
  fy: number;
  version: number;
  created: string;
  generated?: string;
  approved?: string;
  locked?: string;
  previousVersionId?: string;
  revisionReason?: string;
}

function indicativeApp(spec: AppSpec): IndicativeApp {
  const id = `iapp-${spec.fy}-v${spec.version}`;
  const items = spec.generated ? buildAppItems(id, spec.fy, PROPOSALS, RANKING_ROUNDS) : [];
  const history: HistoryEntry[] = [
    h(`${id}-h1`, spec.created, BACSEC, spec.version > 1 ? "Created new version" : "Created Indicative APP draft", { to: "draft", note: spec.revisionReason }),
  ];

  if (spec.generated) history.push(h(`${id}-h2`, spec.generated, BACSEC, APP_ACTIONS.generate, { code: "generate", from: "draft", to: "generated", note: `${items.length} items from the HoPE-selected projects.` }));
  if (spec.approved) history.push(h(`${id}-h3`, spec.approved, HOPE, APP_ACTIONS.approve, { code: "approve", from: "generated", to: "approved" }));
  if (spec.locked) history.push(h(`${id}-h4`, spec.locked, BACSEC, APP_ACTIONS.lock, { code: "lock", from: "approved", to: "locked" }));

  return {
    id,
    status: spec.locked ? "locked" : spec.approved ? "approved" : spec.generated ? "generated" : "draft",
    number: `IAPP-${spec.fy}`,
    title: `Indicative Annual Procurement Plan FY ${spec.fy}`,
    fiscalYear: spec.fy,
    version: spec.version,
    previousVersionId: spec.previousVersionId,
    revisionReason: spec.revisionReason,
    sourceRoundIds: spec.generated ? selectionRoundIds(RANKING_ROUNDS, spec.fy) : [],
    items,
    totalAbc: sumAmounts(items.map((item) => item.abc)),
    createdByName: BACSEC_NAME,
    generatedAt: spec.generated,
    generatedByName: spec.generated ? BACSEC_NAME : undefined,
    approvedAt: spec.approved,
    approvedByName: spec.approved ? HOPE_NAME : undefined,
    lockedAt: spec.locked,
    lockedByName: spec.locked ? BACSEC_NAME : undefined,
    officeId: null,
    history,
    createdAt: spec.created,
    updatedAt: spec.locked ?? spec.approved ?? spec.generated ?? spec.created,
  };
}

const IAPP_2026_V1 = indicativeApp({ fy: 2026, version: 1, created: t("2025-06-12", "09:00"), generated: t("2025-06-16", "10:30"), approved: t("2025-06-19", "15:00"), locked: t("2025-06-20", "09:40") });
const IAPP_2026_V2 = indicativeApp({
  fy: 2026,
  version: 2,
  created: t("2026-09-02", "10:15"),
  previousVersionId: IAPP_2026_V1.id,
  revisionReason: "Supplemental version for the projects the HoPE selects from the FY 2026 Unfunded Priority List (RR-2026-02), to be funded from procurement savings.",
});
const IAPP_2027_V1 = indicativeApp({ fy: 2027, version: 1, created: t("2026-06-16", "09:00"), generated: t("2026-06-22", "10:00"), approved: t("2026-06-26", "14:30"), locked: t("2026-06-29", "09:15") });

export const INDICATIVE_APPS: IndicativeApp[] = [IAPP_2026_V2, IAPP_2027_V1, IAPP_2026_V1];

/* ------------------------------------------------------------------ */
/* DBM submission packages (tracked only)                              */
/* ------------------------------------------------------------------ */

function components(ppmpRecord: IndicativePpmp, bp202Record: Bp202Package, app: IndicativeApp): DbmComponents {
  return { ppmpId: ppmpRecord.id, ppmpLabel: ppmpLabel(ppmpRecord), bp202Id: bp202Record.id, bp202Label: bp202Label(bp202Record), appId: app.id, appLabel: appLabel(app) };
}

interface DbmSpec {
  fy: number;
  created: string;
  ready?: string;
  components?: DbmComponents;
  submission?: DbmSubmission;
  documents: DocumentRef[];
}

function dbmPackage(spec: DbmSpec): DbmPackage {
  const id = `dbm-${spec.fy}`;
  const history: HistoryEntry[] = [h(`${id}-h1`, spec.created, PLANNER, "Created submission package", { to: "preparing" })];

  if (spec.ready) history.push(h(`${id}-h2`, spec.ready, PLANNER, DBM_ACTIONS.prepare, { code: "prepare", from: "preparing", to: "ready", note: spec.components ? `${spec.components.ppmpLabel}, ${spec.components.bp202Label} and ${spec.components.appLabel} frozen into the package.` : undefined }));
  if (spec.submission) {
    history.push(
      h(`${id}-h3`, spec.submission.recordedAt, PLANNER, DBM_ACTIONS.record_submission, {
        code: "record_submission",
        from: "ready",
        to: "submission_recorded",
        note: `Submitted by staff on ${spec.submission.submittedOn} through ${spec.submission.channel}; reference ${spec.submission.externalRef}.`,
      }),
    );
  }

  return {
    id,
    status: spec.submission ? "submission_recorded" : spec.ready ? "ready" : "preparing",
    number: `DBM-${spec.fy}`,
    title: `FY ${spec.fy} budget proposal package`,
    fiscalYear: spec.fy,
    purpose: "Agency-wide Indicative PPMP, BP202 and Work and Financial Plan, and the locked Indicative APP, submitted by staff to DBM through the official channel.",
    components: spec.components,
    readyAt: spec.ready,
    readyByName: spec.ready ? PLANNER_NAME : undefined,
    submission: spec.submission,
    createdByName: PLANNER_NAME,
    documents: spec.documents,
    officeId: null,
    history,
    createdAt: spec.created,
    updatedAt: spec.submission?.recordedAt ?? spec.ready ?? spec.created,
  };
}

const OSBPS = "DBM Online Submission of Budget Proposals System (OSBPS)";

function submittedDocuments(fy: number, ref: string, ready: string, recorded: string): DocumentRef[] {
  return [
    documentRef(`dbm-${fy}-d1`, `Transmittal letter — FY ${fy} budget proposal.pdf`, "Transmittal letter", ready, PLANNER_NAME, { sizeKb: 148 }),
    documentRef(`dbm-${fy}-d2`, `BP Form 202 — FY ${fy}.xlsx`, "BP Form 202", ready, PLANNER_NAME, { sizeKb: 236 }),
    documentRef(`dbm-${fy}-d3`, `Indicative APP FY ${fy}.pdf`, "Indicative APP", ready, PLANNER_NAME, { sizeKb: 612 }),
    documentRef(`dbm-${fy}-d4`, `DBM acknowledgement — ${ref}.pdf`, "Submission acknowledgement", recorded, PLANNER_NAME, { sizeKb: 84 }),
  ];
}

export const DBM_PACKAGES: DbmPackage[] = [
  dbmPackage({ fy: 2028, created: t("2026-09-01", "09:10"), documents: [] }),
  dbmPackage({
    fy: 2027,
    created: t("2026-05-04", "10:00"),
    ready: t("2026-07-06", "15:30"),
    components: components(AGENCY_2027, BP202_2027, IAPP_2027_V1),
    submission: {
      externalRef: "OSBPS-FY2027-BRHMC-0388",
      submittedOn: "2026-07-08",
      channel: OSBPS,
      receivedBy: "DBM Budget and Management Bureau — Health Sector",
      remarks: "Acknowledgement e-mail received on 8 Jul 2026; printed copy filed with the Budget Section.",
      recordedAt: t("2026-07-09", "09:45"),
      recordedByName: PLANNER_NAME,
    },
    documents: submittedDocuments(2027, "OSBPS-FY2027-BRHMC-0388", t("2026-07-06", "15:20"), t("2026-07-09", "09:40")),
  }),
  dbmPackage({
    fy: 2026,
    created: t("2025-05-05", "09:00"),
    ready: t("2025-06-27", "14:00"),
    components: components(AGENCY_2026, BP202_2026, IAPP_2026_V1),
    submission: {
      externalRef: "OSBPS-FY2026-BRHMC-0417",
      submittedOn: "2025-07-02",
      channel: OSBPS,
      receivedBy: "DBM Budget and Management Bureau — Health Sector",
      remarks: "Acknowledgement e-mail received on 2 Jul 2025; printed copy filed with the Budget Section.",
      recordedAt: t("2025-07-03", "10:20"),
      recordedByName: PLANNER_NAME,
    },
    documents: submittedDocuments(2026, "OSBPS-FY2026-BRHMC-0417", t("2025-06-27", "13:50"), t("2025-07-03", "10:15")),
  }),
];

/* ------------------------------------------------------------------ */
/* Notifications and audit                                             */
/* ------------------------------------------------------------------ */

function notice(id: string, at: string, title: string, body: string, href: string, recipients: { roles?: string[]; users?: string[] }, tone: NotificationItem["tone"] = "brand"): NotificationItem {
  return { id, at, title, body, href, tone, module: "planning", recipientRoleCodes: recipients.roles, recipientUserIds: recipients.users, readBy: [] };
}

export const PLANNING_NOTIFICATIONS: NotificationItem[] = [
  notice("ntf-pln-001", t("2026-09-01", "08:30"), "Budget Call for FY 2028 is open", "Prepare and submit your FY 2028 project proposals in BPMS by 30 October 2026.", routes.budgetCall("bc-2028"), { roles: ["end_user", "division_head"] }),
  notice("ntf-pln-002", t("2026-09-02", "09:10"), "FY 2026 Unfunded Priority List — scoring started", "RR-2026-02 re-ranks four approved projects that were not selected. You will be asked to record the selection once the ranking is completed.", routes.rankingRound("rr-2026-02"), { roles: ["hope"] }, "info"),
  notice(
    "ntf-pln-012",
    t("2026-09-10", "16:00"),
    "Ranked projects ready for your selection",
    "Liza Mercado completed RR-2026-02 — FY 2026 Unfunded Priority List. Two projects fit the ₱4.5M envelope in rank order; record your selection.",
    routes.rankingRound("rr-2026-02"),
    { roles: ["hope"] },
  ),
  notice("ntf-pln-003", t("2026-09-07", "10:40"), "Proposal endorsed — awaiting planning approval", "Arnel Pascual endorsed PROP-2028-0002 — Fire Detection and Alarm System Upgrade, Main Building.", routes.proposal("prop-2028-0002"), { roles: ["planning_officer"] }),
  notice("ntf-pln-004", t("2026-09-08", "14:05"), "Proposal endorsed — awaiting planning approval", "Leonora Bañez, RN endorsed PROP-2028-0005 — Supply and Delivery of Medical Oxygen (FY 2028).", routes.proposal("prop-2028-0005"), { roles: ["planning_officer"] }),
  notice("ntf-pln-005", t("2026-09-08", "14:30"), "Proposal awaiting endorsement", "Dr. Joel Morales submitted PROP-2028-0014 — CT Scanner Replacement (128-Slice) with Shielding Retrofit and Installation.", routes.proposal("prop-2028-0014"), { users: ["u-castillo"] }),
  notice("ntf-pln-006", t("2026-09-08", "16:40"), "Proposal awaiting endorsement", "Dr. Felicidad Arce submitted PROP-2028-0010 — Video Bronchoscopy System.", routes.proposal("prop-2028-0010"), { users: ["u-castillo"] }),
  notice("ntf-pln-007", t("2026-09-09", "14:30"), "Proposal awaiting endorsement", "Dr. Andrea Villanueva submitted PROP-2028-0007 — Automated Blood Culture System.", routes.proposal("prop-2028-0007"), { users: ["u-castillo"] }),
  notice("ntf-pln-008", t("2026-09-09", "15:25"), "Indicative PPMP revision started", `Liza Mercado started IPPMP-2027-HOPSS v2: ${HOPSS_REVISION}`, routes.indicativePpmpDetail(HOPSS_2027_V2.id), { roles: ["budget_officer"] }, "info"),
  notice("ntf-pln-009", t("2026-09-09", "16:20"), "Proposal endorsed — awaiting planning approval", "Dr. Ramon Castillo endorsed PROP-2028-0003 — Clinical Chemistry Reagents and Consumables (FY 2028).", routes.proposal("prop-2028-0003"), { roles: ["planning_officer"] }),
  notice("ntf-pln-010", t("2026-09-10", "09:15"), "Proposal awaiting endorsement", "Grace Umali, RN submitted PROP-2028-0009 — Neonatal Incubators and Phototherapy Units.", routes.proposal("prop-2028-0009"), { users: ["u-banez"] }),
  notice(
    "ntf-pln-011",
    t("2026-09-10", "11:32"),
    "Proposal returned for correction: PROP-2028-0012",
    "Dr. Ramon Castillo returned the Digital Mammography System proposal: add a third indicative quotation and the room shielding assessment, then resubmit.",
    routes.proposal("prop-2028-0012"),
    { users: ["u-morales"] },
    "warning",
  ),
];

function audit(id: string, at: string, actorId: string, actorName: string, action: string, entityType: string, entityId: string, entityLabel: string, summary: string, extra: Partial<AuditEvent> = {}): AuditEvent {
  return { id, at, actorId, actorName, action, entityType, entityId, entityLabel, officeId: null, summary, ipAddress: "10.20.4.33", ...extra };
}

export const PLANNING_AUDIT: AuditEvent[] = [
  audit("aud-pln-001", t("2026-09-01", "08:30"), PLANNER, PLANNER_NAME, "planning.budget_call.open", "budgetCalls", "bc-2028", "BC-2028", "Open Budget Call: BC-2028"),
  audit("aud-pln-002", t("2026-06-15", "11:30"), HOPE, HOPE_NAME, "planning.ranking.record_selection", "rankingRounds", "rr-2027-01", "RR-2027-01", "Record selection: RR-2027-01 — 9 projects, deviates from the rank order", { reason: SELECTION_REASON_2027, ipAddress: "10.20.2.11" }),
  audit("aud-pln-003", t("2026-06-29", "09:15"), BACSEC, BACSEC_NAME, "planning.app.lock", "indicativeApps", "iapp-2027-v1", "IAPP-2027", "Lock this version: IAPP-2027 · v1", { ipAddress: "10.20.4.21" }),
  audit("aud-pln-004", t("2026-07-09", "09:45"), PLANNER, PLANNER_NAME, "planning.dbm_package.record_submission", "dbmPackages", "dbm-2027", "DBM-2027", "Record external submission: DBM-2027 — OSBPS-FY2027-BRHMC-0388, submitted by staff on 8 Jul 2026"),
  audit("aud-pln-005", t("2026-09-09", "15:20"), PLANNER, PLANNER_NAME, "planning.ppmp.revise", "indicativePpmps", HOPSS_2027_V1.id, "IPPMP-2027-HOPSS", "Create revision: IPPMP-2027-HOPSS · v1 superseded by v2", { reason: HOPSS_REVISION, officeId: "off-hopss" }),
  audit("aud-pln-006", t("2026-09-09", "16:20"), "u-castillo", "Dr. Ramon Castillo", "planning.proposal.endorse", "proposals", "prop-2028-0003", "PROP-2028-0003", "Endorse: PROP-2028-0003", { officeId: "off-path", ipAddress: "10.20.3.18" }),
  audit(
    "aud-pln-007",
    t("2026-09-10", "11:32"),
    "u-castillo",
    "Dr. Ramon Castillo",
    "planning.proposal.return",
    "proposals",
    "prop-2028-0012",
    "PROP-2028-0012",
    "Return to proponent: PROP-2028-0012",
    { officeId: "off-rad", ipAddress: "10.20.3.18", reason: "Market scoping has only two indicative quotations; at least three are required. Please also attach the room shielding assessment to the Terms of Reference, then resubmit." },
  ),
];
