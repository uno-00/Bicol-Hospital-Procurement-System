"use client";

import { useEffect, useSyncExternalStore } from "react";
import { BACKEND_ON, BUDGET_API_COLLECTIONS, BUDGET_FROM_API, PLANNING_API_COLLECTIONS, PLANNING_FROM_API, PROCUREMENT_FROM_API } from "@/config/env";
import { mapActivityAssignments, mapCommittees, mapMeetings, mapMyca, mapResolutions, mapTwgAssignments } from "@/lib/api/bac-sync";
import { ApiError, apiGet, errorMessage } from "@/lib/api/client";
import { signOut } from "@/mock/session";
import { bidderStanding } from "@/mock/modules/bidding/rules";
import type { EvaluationBidder } from "@/mock/modules/bidding/types";
import { emptySections } from "@/mock/modules/planning/logic";
import { OFFICES, USERS } from "@/mock/people";
import { setMockState } from "@/mock/store";
import type { AnyRecord } from "@/mock/types";

/**
 * Loads every Phase 1 record the signed-in user may see from the backend
 * (GET /planning/workspace) into the in-browser store, so the Phase 1
 * screens render real data. The backend sends offices by code and people
 * by email; both are mapped here to the directory the screens use.
 */

export const PLANNING_COLLECTIONS = PLANNING_API_COLLECTIONS;

type Workspace = {
  user: { email: string; permissions: string[] };
  collections: Record<(typeof PLANNING_COLLECTIONS)[number], Array<Record<string, unknown>>>;
};

interface SyncStatus {
  loading: boolean;
  loadedAt: string | null;
  error: string | null;
  /** A save that the backend refused, shown until dismissed. */
  actionError: string | null;
}

let status: SyncStatus = { loading: false, loadedAt: null, error: null, actionError: null };
const listeners = new Set<() => void>();
let inFlight: Promise<void> | null = null;

function setStatus(next: Partial<SyncStatus>): void {
  status = { ...status, ...next };
  listeners.forEach((listener) => listener());
}

const officeIdByCode = new Map(OFFICES.map((office) => [office.code, office.id]));
const userIdByEmail = new Map(USERS.map((user) => [user.email, user.id]));

/** Office code from the backend → office id of the screens' directory. */
export function officeIdOf(code: unknown): string | null {
  return typeof code === "string" && code !== "" ? (officeIdByCode.get(code) ?? code) : null;
}

/** Office id of the screens' directory → office code the backend knows. */
export function officeCodeOf(officeId: string | null | undefined): string | null {
  return OFFICES.find((office) => office.id === officeId)?.code ?? null;
}

/** User id of the screens' directory → the email the backend knows. Ids that are already emails pass through. */
export function emailOf(userId: string): string {
  return USERS.find((user) => user.id === userId)?.email ?? userId;
}

/** Email from the backend → user id of the screens' directory. */
export function userIdOf(email: unknown): string {
  return typeof email === "string" ? (userIdByEmail.get(email) ?? email) : "";
}

type Row = Record<string, unknown>;

function mapList(list: unknown, map: (row: Row) => Row): Row[] {
  return Array.isArray(list) ? (list as Row[]).map(map) : [];
}

function withHistory(row: Row): Row {
  return { ...row, history: mapList(row.history, (entry) => ({ ...entry, actorId: userIdOf(entry.actorId) })) };
}

function withOffice(row: Row, ...fields: string[]): Row {
  const next = { ...row };

  for (const field of fields) {
    next[field] = officeIdOf(row[field]);
  }

  return next;
}

/**
 * The server stores a blank text field of a planning section as null. The screens expect text, so
 * nulls go back to "" — except where null has its own meaning: HGDG eligibility not yet answered,
 * and an element score not yet worked out.
 */
function blanksOf(value: unknown, key = ""): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => (item === null ? (key === "scores" ? null : "") : blanksOf(item)));
  }

  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Row).map(([field, item]) => [field, item === null ? (field === "eligible" ? null : "") : blanksOf(item, field)]));
  }

  return value;
}

function proposal(row: Row): Row {
  const empty = emptySections();
  const sections = (row.sections ?? {}) as Record<string, Row>;

  return withHistory({
    ...withOffice(row, "officeId"),
    proponentId: userIdOf(row.proponentId),
    formDetails: row.formDetails ?? undefined,
    beneficiaries: row.beneficiaries ?? undefined,
    sections: {
      hgdg: { ...empty.hgdg, ...(blanksOf(sections.hgdg ?? {}) as Row) },
      marketScoping: { ...empty.marketScoping, ...(blanksOf(sections.marketScoping ?? {}) as Row) },
      tor: { ...empty.tor, ...(blanksOf(sections.tor ?? {}) as Row) },
      wfp: { ...empty.wfp, ...(blanksOf(sections.wfp ?? {}) as Row) },
    },
    discussion: mapList(row.discussion, (post) => ({ ...post, authorId: userIdOf(post.authorId) })),
  });
}

function mapWorkspace(workspace: Workspace): Record<string, AnyRecord[]> {
  const c = workspace.collections;

  const mapped: Record<string, Row[]> = {
    budgetCalls: mapList(c.budgetCalls, withHistory),
    proposals: mapList(c.proposals, proposal),
    indicativePpmps: mapList(c.indicativePpmps, (row) =>
      withHistory({ ...withOffice(row, "officeId", "divisionId"), lines: mapList(row.lines, (line) => withOffice(line, "officeId")) }),
    ),
    bp202Packages: mapList(c.bp202Packages, (row) =>
      withHistory({
        ...row,
        bp202Lines: mapList(row.bp202Lines, (line) => withOffice(line, "officeId")),
        wfpLines: mapList(row.wfpLines, (line) => withOffice(line, "officeId")),
      }),
    ),
    rankingRounds: mapList(c.rankingRounds, (row) => {
      const selection = row.selection as Row | null;

      return withHistory({
        ...row,
        entries: mapList(row.entries, (entry) => ({ ...withOffice(entry, "officeId"), decision: entry.decision ?? undefined, rank: entry.rank ?? undefined })),
        selection: selection ? { ...selection, decidedById: userIdOf(selection.decidedById) } : undefined,
      });
    }),
    indicativeApps: mapList(c.indicativeApps, (row) => withHistory({ ...row, items: mapList(row.items, (item) => withOffice(item, "officeId")) })),
    dbmPackages: mapList(c.dbmPackages, (row) => withHistory({ ...row, submission: row.submission ?? undefined })),
  };

  return mapped as unknown as Record<string, AnyRecord[]>;
}

function withUsers(row: Row, ...fields: string[]): Row {
  const next = { ...row };

  for (const field of fields) {
    next[field] = row[field] ? userIdOf(row[field]) : undefined;
  }

  return next;
}

/** Phase 2 records: offices by code and people by email, mapped to the screens' directory. */
function mapBudgetWorkspace(workspace: { collections: Record<string, Row[]> }): Record<string, AnyRecord[]> {
  const c = workspace.collections;

  const mapped: Record<string, Row[]> = {
    funds: mapList(c.funds, (row) => withHistory(withUsers(row, "recordedById"))),
    allocations: mapList(c.allocations, (row) => withHistory(withUsers(withOffice(row, "officeId"), "preparedById", "confirmedById"))),
    finalPpmps: mapList(c.finalPpmps, (row) =>
      withHistory({
        ...withUsers(withOffice(row, "officeId"), "preparedById", "approvedById"),
        supersededById: row.supersededById ?? undefined,
        supersedesId: row.supersedesId ?? undefined,
        items: mapList(row.items, (item) => withOffice(item, "officeId")),
      }),
    ),
    finalApps: mapList(c.finalApps, (row) =>
      withHistory({
        ...withUsers(row, "preparedById", "approvedById", "lockedById"),
        supersededById: row.supersededById ?? undefined,
        supersedesId: row.supersedesId ?? undefined,
        items: mapList(row.items, (item) => withOffice(item, "officeId", "divisionId")),
      }),
    ),
    ledgerEntries: mapList(c.ledgerEntries, (row) => withUsers(withOffice(row, "divisionId", "officeId"), "postedById")),
    cafs: mapList(c.cafs, (row) =>
      withHistory({
        ...withUsers(withOffice(row, "officeId", "divisionId"), "preparedById", "issuedById"),
        number: row.number ?? null,
        supersedesId: row.supersedesId ?? undefined,
        supersededById: row.supersededById ?? undefined,
        commitmentReleasedAt: row.commitmentReleasedAt ?? undefined,
      }),
    ),
  };

  return mapped as unknown as Record<string, AnyRecord[]>;
}

function lastHistory(row: Row, code: string): Row | undefined {
  return [...((row.history as Row[] | undefined) ?? [])].reverse().find((entry) => entry.actionCode === code);
}

const EMPTY_MARKET_STUDY = { method: "", quotations: [], conductedByName: "", conductedOn: "", notes: "" };
const EMPTY_TOR = { scope: "", specifications: "", deliveryPeriod: "", deliveryPlace: "", warranty: "", brandNeutral: false };

/** Phase 3A records: Purchase Requests and procurement activities, mapped to the screens' shapes. */
function mapProcurementWorkspace(workspace: { collections: Record<string, Row[]> }): Record<string, AnyRecord[]> {
  const c = workspace.collections;

  const mapped: Record<string, Row[]> = {
    purchaseRequests: mapList(c.purchaseRequests, (row) => {
      const pr = withHistory(withUsers(withOffice(row, "officeId", "divisionId"), "requestedById"));

      return {
        ...pr,
        // The server stores blank text as null; the screens expect "".
        marketStudy: { ...EMPTY_MARKET_STUDY, ...((blanksOf(row.marketStudy) as Row | null) ?? {}) },
        tor: { ...EMPTY_TOR, ...((blanksOf(row.tor) as Row | null) ?? {}), brandNeutral: (row.tor as Row | null)?.brandNeutral === true },
        documents: row.documents ?? [],
        proposalId: row.proposalId ?? undefined,
        mycaId: row.mycaId ?? undefined,
        cafId: row.cafId ?? undefined,
        cafNo: row.cafNo ?? undefined,
        cafIssuedAt: row.cafIssuedAt ?? undefined,
        activityId: row.activityId ?? undefined,
        submittedAt: row.submittedAt ?? undefined,
        endorsedAt: row.endorsedAt ?? undefined,
        approvedAt: row.approvedAt ?? undefined,
        endorsedByName: lastHistory(pr, "endorse")?.actorName,
        approvedByName: lastHistory(pr, "approve")?.actorName,
        returnReason: row.status === "returned" ? lastHistory(pr, "return")?.reason ?? undefined : undefined,
        rejectReason: row.status === "rejected" ? lastHistory(pr, "reject")?.reason ?? undefined : undefined,
      };
    }),
    procurementModes: mapList(c.procurementModes, (row) => row),
    procurementActivities: mapList(c.procurementActivities, (row) => {
      const mode = (row.mode ?? {}) as Row;

      return withHistory({
        ...withOffice(row, "officeId"),
        modeCode: row.modeCode ?? undefined,
        modeLabel: row.modeLabel ?? undefined,
        mycaId: row.mycaId ?? undefined,
        bidDeadline: row.bidDeadline ?? undefined,
        openingAt: row.openingAt ?? undefined,
        postedAt: row.postedAt ?? undefined,
        philgepsRef: row.philgepsRef ?? undefined,
        mode: {
          ...mode,
          recommendation: mode.recommendation ?? { code: "", label: "Not requested yet", basis: [], ruleSet: "not configured", generatedAt: "" },
          requestedAt: mode.requestedAt ?? "",
          requestedByName: mode.requestedByName ?? "",
          decidedById: mode.decidedById ? userIdOf(mode.decidedById) : undefined,
          decidedCode: mode.decidedCode ?? undefined,
          decidedLabel: mode.decidedLabel ?? undefined,
          justification: mode.justification ?? undefined,
          decidedAt: mode.decidedAt ?? undefined,
          decidedByName: mode.decidedByName ?? undefined,
        },
        calendar: mapList(row.calendar, (event) => ({ ...event, actualAt: event.actualAt ?? undefined, note: event.note ?? undefined, venue: event.venue || undefined })),
        postings: mapList(row.postings, (posting) => ({ ...posting, reference: posting.reference ?? undefined, note: posting.note ?? undefined })),
        bulletins: mapList(row.bulletins, (bulletin) => ({ ...bulletin, previousDeadline: bulletin.previousDeadline ?? undefined, newDeadline: bulletin.newDeadline ?? undefined, deadlineReason: bulletin.deadlineReason ?? undefined })),
        clarifications: mapList(row.clarifications, (item) => ({ ...item, supplierId: item.supplierId ? String(item.supplierId) : undefined, answer: item.answer ?? undefined, answeredAt: item.answeredAt ?? undefined, answeredByName: item.answeredByName ?? undefined })),
      });
    }),
  };

  mapped.suppliers = mapList(c.suppliers, mapSupplier);
  mapped.supplierParticipations = mapList(c.supplierParticipations, (row) => ({
    ...row,
    projectKey: row.activityId,
    joinedBy: "",
    submittedAt: row.submittedAt ?? undefined,
    receiptNo: row.receiptNo ?? undefined,
    receiptHash: row.receiptHash ?? undefined,
    submissionId: row.submissionId ?? undefined,
    clarifications: [],
  }));
  mapped.supplierRequirements = mapList(c.supplierRequirements, (row) => ({ ...row, id: row.code }));
  mapped.bidSubmissions = mapList(c.bidSubmissions, (row) => ({
    ...row,
    bidAmount: row.bidAmount ?? undefined,
    withdrawnAt: row.withdrawnAt ?? undefined,
  }));
  mapped.bidOpenings = mapList(c.bidOpenings, (row) => ({
    ...withOffice(row, "officeId"),
    projectKey: row.activityId,
    bidDeadline: row.bidDeadline ?? "",
    openingAt: row.openingAt ?? "",
    attendance: mapList(row.attendance, (entry) => ({ ...entry, memberId: userIdOf(entry.memberId), note: entry.note ?? undefined })),
    roster: mapList(row.roster, (member) => ({ ...member, memberId: userIdOf(member.memberId) })),
    observers: mapList(row.observers, (observer) => ({ ...observer, recordedBy: userIdOf(observer.recordedBy) })),
    video: { required: Boolean((row.video as Row | null)?.required), reference: (row.video as Row | null)?.reference ?? undefined },
    receivedCount: row.receivedCount ?? undefined,
    intakeClosedAt: row.intakeClosedAt ?? undefined,
    openedAt: row.openedAt ?? undefined,
    openedBy: row.openedBy ? (USERS.find((user) => user.email === row.openedBy)?.name ?? row.openedBy) : undefined,
    readings: Array.isArray(row.readings) ? mapList(row.readings, (reading) => ({ ...reading, remarks: undefined })) : undefined,
    recordVersion: row.recordVersion ?? undefined,
    recordHash: row.recordHash ?? undefined,
    documents: [],
    history: [],
  }));

  mapped.bidEvaluations = mapList(c.bidEvaluations, (row) => mapEvaluation(row, c));
  const activityOf = (activityId: unknown) => ((c.procurementActivities ?? []) as Row[]).find((activity) => activity.id === activityId);
  mapped.postQualifications = mapList(c.postQualifications, (row) => {
    const activity = activityOf(row.activityId);
    const findings = (row.findings ?? null) as Row | null;
    const saved = Array.isArray(findings?.checklist) ? (findings.checklist as Row[]) : [];
    // The configured checklist (FR-BID-008); a saved item that is no longer configured stays as recorded.
    const configured = mapList(row.checklistItems, (item) => ({ id: item.id, label: item.label, group: postQualGroupOf(String(item.id)) }));
    const checklist = [
      ...configured.map((item) => {
        const recorded = saved.find((entry) => entry.id === item.id);

        return { ...item, result: recorded?.result ?? "pending", note: recorded?.note ?? undefined };
      }),
      ...saved.filter((entry) => !configured.some((item) => item.id === entry.id)),
    ];

    return {
      id: row.id,
      status: row.status === "in_progress" && findings ? "for_decision" : row.status,
      activityId: row.activityId,
      activityRef: activity?.referenceNo ?? "",
      projectKey: row.activityId,
      title: activity?.title ?? "",
      officeId: officeIdOf(activity?.officeId),
      evaluationId: row.activityId,
      submissionId: row.submissionId,
      supplierId: row.supplierId,
      rank: row.rank,
      calculatedAmount: row.calculatedAmount,
      noticeSentAt: row.createdAt ?? "",
      documentsDueAt: "",
      twgLeadId: userIdOf(row.twgLead),
      checklist,
      siteVisit: (findings?.siteVisit as Row | undefined) ?? undefined,
      summary: (findings?.summary as string | undefined) ?? undefined,
      decidedAt: row.decidedAt ?? undefined,
      decidedBy: row.decidedBy ? (USERS.find((user) => user.email === row.decidedBy)?.name ?? row.decidedBy) : undefined,
      decisionReason: row.decisionReason ?? undefined,
      recordVersion: row.recordVersion,
      documents: [],
      history: [],
      createdAt: row.createdAt ?? "",
      updatedAt: row.decidedAt ?? row.createdAt ?? "",
    };
  });
  mapped.bidProtests = mapList(c.bidProtests, (row) => {
    const activity = activityOf(row.activityId);

    return {
      ...row,
      activityRef: activity?.referenceNo ?? "",
      title: activity?.title ?? "",
      officeId: officeIdOf(activity?.officeId),
      supplierId: row.supplierId ?? "",
      receivedBy: USERS.find((user) => user.email === row.receivedBy)?.name ?? row.receivedBy,
      decision: row.decision ?? undefined,
      decisionReason: row.decisionReason ?? undefined,
      resolvedAt: row.resolvedAt ?? undefined,
      resolvedBy: row.resolvedBy ? (USERS.find((user) => user.email === row.resolvedBy)?.name ?? row.resolvedBy) : undefined,
      documents: [],
      history: [],
      createdAt: row.filedAt,
      updatedAt: row.resolvedAt ?? row.filedAt,
    };
  });

  mapped.awards = mapList(c.awards, (row) => mapAward(row, c, mapped));
  mapped.contracts = mapList(c.contracts, (row) => mapContract(row, c, mapped));
  mapped.bacCommittees = mapCommittees(c.bacCommittees, new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date()));
  mapped.twgAssignments = mapTwgAssignments(c.twgAssignments, (c.procurementActivities ?? []) as Row[]);
  mapped.activityAssignments = mapActivityAssignments(c.twgAssignments);
  mapped.bacMeetings = mapMeetings(c.bacMeetings);
  mapped.bacResolutions = mapResolutions(c.bacResolutions);
  mapped.mycaRequests = mapMyca(c.mycaRequests, officeIdOf);

  return mapped as unknown as Record<string, AnyRecord[]>;
}

const nameOf = (email: unknown) => (typeof email === "string" ? (USERS.find((user) => user.email === email)?.name ?? email) : undefined);

/**
 * A backend award → the screens' award record. The bid lines, the post-
 * qualification summary, the protest standing and the recommendation come
 * from the activity's other records; nothing here is typed in by hand.
 */
function mapAward(row: Row, c: Record<string, Row[]>, mapped: Record<string, Row[]>): Row {
  const activity = ((c.procurementActivities ?? []) as Row[]).find((item) => item.id === row.activityId);
  const evaluation = (mapped.bidEvaluations ?? []).find((item) => item.activityId === row.activityId);
  const postQuals = (mapped.postQualifications ?? []).filter((item) => item.activityId === row.activityId);
  const passed = postQuals.find((item) => item.submissionId === row.submissionId);
  const protests = (mapped.bidProtests ?? []).filter((item) => item.activityId === row.activityId);
  const opening = (mapped.bidOpenings ?? []).find((item) => item.activityId === row.activityId);
  const contract = ((c.contracts ?? []) as Row[]).find((item) => item.awardId === row.id);
  const history = (Array.isArray(activity?.history) ? activity.history : []) as Row[];
  const recommended = [...history].reverse().find((entry) => entry.toStatus === "recommended");
  const ranking = (evaluation?.ranking ?? []) as Row[];
  const check = Array.isArray(row.conflictCheck) ? (row.conflictCheck as Row[]) : null;
  const pending = protests.some((protest) => protest.status !== "resolved");
  const decided = row.status === "approved" || row.status === "noa_issued";

  return {
    id: row.id,
    status: row.status,
    // An award is identified by the BAC resolution behind it; the NOA has its own number.
    number: row.resolutionNo ?? activity?.referenceNo ?? row.id,
    title: activity?.title ?? "",
    projectKey: row.activityId,
    activityId: row.activityId,
    activityRef: activity?.referenceNo ?? "",
    prNo: Array.isArray(activity?.prNos) ? (activity.prNos as string[])[0] : undefined,
    officeId: officeIdOf(activity?.officeId),
    category: activity?.category ?? "",
    modeLabel: activity?.modeLabel ?? "",
    fundSource: "",
    abc: activity?.abc ?? "0.00",
    amount: row.amount,
    supplierId: row.supplierId,
    openingDate: opening?.openedAt ?? "",
    bids: ((evaluation?.bidders ?? []) as Row[]).map((bidder) => {
      const rank = ranking.find((entry) => entry.submissionId === bidder.submissionId);
      const postQual = postQuals.find((item) => item.submissionId === bidder.submissionId);
      const standing = bidderStanding(bidder as unknown as EvaluationBidder, String(activity?.abc ?? "0"));

      return {
        supplierId: bidder.supplierId,
        bidAmount: bidder.amountAsRead,
        calculatedAmount: (bidder.financial as Row).calculatedAmount ?? bidder.amountAsRead,
        rank: rank ? rank.rank : null,
        outcome: bidder.submissionId === row.submissionId ? "recommended" : postQual?.status === "failed" ? "post_qual_failed" : standing === "responsive" ? "responsive" : "non_responsive",
        note: postQual?.status === "failed" ? postQual.decisionReason : undefined,
      };
    }),
    postQualification: { completedAt: passed?.decidedAt ?? "", summary: passed?.summary ?? "Passed post-qualification.", leadName: nameOf(emailOf(String(passed?.twgLeadId ?? ""))) ?? "" },
    // The backend keeps the bare number (e.g. 2027-015); letters and lists read it as a resolution.
    bacResolutionNo: row.resolutionNo ? (/^BAC Resolution/i.test(String(row.resolutionNo)) ? String(row.resolutionNo) : `BAC Resolution No. ${row.resolutionNo}`) : "",
    bacResolutionDate: row.resolutionDate ?? "",
    recommendation: row.resolutionSummary ?? "",
    recommendedAt: recommended?.at ?? row.createdAt ?? "",
    recommendedByName: recommended?.actorName ?? nameOf(row.recordedBy) ?? "",
    protest: { status: protests.length === 0 ? "none" : pending ? "pending" : "resolved", summary: protests.map((protest) => protest.referenceNo).join(", ") || undefined },
    conflictChecks: check
      ? [
          {
            id: `cc-${row.id}`,
            version: 1,
            recordedAt: row.conflictCheckedAt ?? "",
            recordedById: userIdOf(row.conflictCheckedBy),
            recordedByName: nameOf(row.conflictCheckedBy) ?? "",
            items: check.map((item) => ({ code: item.item, answer: item.answer, note: item.note ?? undefined })),
            conclusion: check.some((item) => item.answer === "flagged") ? "conflict_found" : "no_conflict",
            remarks: "",
          },
        ]
      : [],
    conflictItems: row.conflictItems ?? [],
    approvedAt: decided ? (row.decidedAt ?? undefined) : undefined,
    approvedByName: decided ? nameOf(row.decidedBy) : undefined,
    declinedAt: row.status === "declined" ? (row.decidedAt ?? undefined) : undefined,
    declinedByName: row.status === "declined" ? nameOf(row.decidedBy) : undefined,
    declineReason: row.declineReason ?? undefined,
    noaNo: row.noaNo ?? undefined,
    noaIssuedAt: row.noaIssuedAt ?? undefined,
    noaIssuedByName: nameOf(row.noaIssuedBy),
    noaReceivedAt: row.noaReceivedAt ?? undefined,
    noaReceivedBy: row.noaReceivedBy ?? undefined,
    philgepsNotice: row.philgepsNotice ?? undefined,
    contractId: contract?.id ?? undefined,
    recordVersion: row.recordVersion,
    documents: [],
    history: history.filter((entry) => ["recommend", "approve_award", "decline_award", "issue_noa"].includes(String(entry.actionCode))).map((entry) => ({ ...entry, actorId: userIdOf(entry.actorId) })),
    createdAt: row.createdAt ?? "",
    updatedAt: row.noaIssuedAt ?? row.decidedAt ?? row.createdAt ?? "",
  };
}

const SIGNATORY_ROLES = new Set(["supplier", "end_user_head", "hope"]);

/**
 * A backend contract → the screens' contract record: the signature ladder from
 * the configured order, the implementation records (milestones, deliveries with
 * their inspection and acceptance, payments, variations as versions), close-out
 * and the rating. Amounts the backend does not compute (the required
 * performance security, milestone amounts) are left empty.
 */
function mapContract(row: Row, c: Record<string, Row[]>, mapped: Record<string, Row[]>): Row {
  const activity = ((c.procurementActivities ?? []) as Row[]).find((item) => item.id === row.activityId);
  const award = (mapped.awards ?? []).find((item) => item.id === row.awardId);
  const terms = (row.currentTerms ?? {}) as Row;
  const ladder = Array.isArray(row.signatureLadder) ? (row.signatureLadder as string[]) : [];
  const signatures = (Array.isArray(row.signatures) ? row.signatures : []) as Row[];
  const security = (row.performanceSecurity ?? null) as Row | null;
  const ntp = (row.ntp ?? null) as Row | null;
  const closeout = (row.closeout ?? null) as Row | null;
  const rating = (Array.isArray(row.ratings) ? (row.ratings as Row[]) : [])[0];
  const versions = (Array.isArray(row.versions) ? row.versions : []) as Row[];
  const signedAt = row.status === "draft" || row.status === "for_signature" ? undefined : ([...signatures].reverse()[0]?.signedAt ?? undefined);
  const legal = (row.legalReview ?? null) as Row | null;

  return withHistory({
    id: row.id,
    status: row.status,
    number: row.number,
    title: row.title,
    projectKey: row.activityId,
    awardId: row.awardId,
    noaNo: award?.noaNo ?? row.noaNumber ?? "",
    activityId: row.activityId,
    activityRef: activity?.referenceNo ?? row.activityRef ?? "",
    officeId: officeIdOf(activity?.officeId ?? row.officeId),
    supplierId: row.supplierId,
    supplierName: row.supplierName ?? undefined,
    category: activity?.category ?? "",
    fundSource: "",
    abc: activity?.abc ?? row.abc ?? "0.00",
    originalAmount: row.amount,
    amount: terms.amount ?? row.amount,
    contractDays: 0,
    completionDate: terms.completionDueOn ?? "",
    deliveryTerms: [row.terms, row.deliveryPeriod].filter(Boolean).join(" · "),
    warranty: "",
    endUserHead: { name: "", title: "" },
    signatures: ladder.map((role, index) => {
      const signed = signatures.find((entry) => entry.role === role);

      return {
        order: index + 1,
        role: SIGNATORY_ROLES.has(role) ? role : "hope",
        signatoryName: signed?.name ?? "",
        signatoryTitle: role === "supplier" ? String(row.supplierName ?? "Supplier") : role === "end_user_head" ? "End-user head" : "Head of the Procuring Entity",
        signedAt: signed?.signedAt ?? undefined,
        recordedAt: signed?.signedAt ?? undefined,
        recordedByName: nameOf(signed?.recordedBy),
        capture: signed?.evidence ? "signed_copy" : "in_system",
        note: signed?.evidence ?? undefined,
      };
    }),
    signedAt,
    legalReview: legal ? { clearedAt: legal.at, clearedByName: nameOf(legal.by) ?? "", notes: legal.remarks ?? "" } : undefined,
    performanceSecurity: security
      ? [
          {
            id: `ps-${row.id}`,
            form: security.form,
            issuer: "",
            referenceNo: security.reference,
            amount: security.amount,
            requiredAmount: "",
            receivedAt: security.receivedAt,
            validUntil: "",
            status: security.validatedAt ? "validated" : "received",
            recordedById: "",
            recordedByName: "",
            validatedAt: security.validatedAt ?? undefined,
            validatedByName: nameOf(security.validatedBy),
          },
        ]
      : [],
    ntp: ntp
      ? { number: ntp.number, issuedAt: ntp.issuedAt, issuedByName: nameOf(ntp.issuedBy) ?? "", contractDays: 0, receivedAt: ntp.receivedAt ?? undefined, receivedBy: ntp.receivedBy ?? undefined, receiptRecordedByName: ntp.receiptRecordedByName ?? undefined }
      : null,
    philgepsNotice: row.philgepsNotice ?? undefined,
    securityMinimums: row.securityMinimums ?? null,
    milestones: mapList(row.milestones, (milestone) => ({
      id: milestone.id,
      sequence: milestone.sequence,
      title: milestone.title,
      deliverable: milestone.deliverable,
      dueDate: milestone.dueOn ?? "",
      amount: "",
      responsible: milestone.responsible ?? "",
    })),
    deliveries: mapList(row.deliveries, (delivery) => {
      const inspection = [...((delivery.inspections ?? []) as Row[])].reverse()[0];
      const acceptance = [...((delivery.acceptances ?? []) as Row[])].reverse()[0];

      return {
        id: delivery.id,
        milestoneId: delivery.milestoneId ?? "",
        drNo: delivery.reference,
        deliveredAt: delivery.deliveredOn ?? "",
        description: delivery.description,
        quantity: "",
        receivedByName: "",
        recordedByName: nameOf(delivery.recordedBy) ?? "",
        inspection: inspection
          ? { iarNo: "", inspectedAt: inspection.inspectedOn ?? "", inspectorName: nameOf(inspection.by) ?? "", result: inspection.result === "passed" ? "conforming" : "deficient", findings: inspection.findings ?? "", backendResult: inspection.result }
          : null,
        acceptance: acceptance ? { decision: acceptance.decision, decidedAt: acceptance.at ?? "", decidedByName: nameOf(acceptance.by) ?? "", reason: acceptance.reason ?? undefined } : null,
      };
    }),
    payments: mapList(row.payments, (payment) => {
      const events = (Array.isArray(payment.events) ? payment.events : []) as Row[];

      return {
        id: payment.id,
        deliveryId: payment.deliveryId ?? "",
        billingRef: payment.reference,
        amount: payment.amount,
        status: payment.status,
        dvNo: events.find((event) => event.status === "voucher_prepared")?.evidence ?? undefined,
        paidRef: events.find((event) => event.status === "paid_recorded")?.evidence ?? undefined,
        recordedAt: payment.createdAt ?? events[0]?.at ?? "",
        recordedByName: nameOf(payment.by) ?? "",
        updates: events.map((event) => ({ status: event.status, at: event.at, byName: nameOf(event.by) ?? "", note: [event.evidence, event.note].filter(Boolean).join(" — ") || undefined })),
      };
    }),
    versions: [
      { version: 1, basis: "Original signed contract", amount: row.amount, completionDate: "", effectiveAt: signedAt ?? "", recordedByName: "", current: versions.length === 0 },
      ...versions.map((version, index) => ({
        version: version.version,
        basis: version.reason ?? "",
        amount: version.amount,
        completionDate: version.completionDueOn ?? "",
        effectiveAt: version.at ?? "",
        recordedByName: nameOf(version.by) ?? "",
        current: index === versions.length - 1,
      })),
    ],
    variations: mapList(row.variations, (variation) => ({
      id: variation.id,
      number: `Version ${variation.version ?? ""}`.trim(),
      version: variation.version ?? 0,
      type: variation.type,
      title: variation.description,
      reason: variation.reason ?? "",
      costImpact: variation.amountChange ?? "0.00",
      timeImpactDays: Number(variation.daysChange ?? 0),
      milestoneIds: [],
      extendsCompletion: Number(variation.daysChange ?? 0) > 0,
      authorityRef: variation.authorityReference ?? "",
      approvedAt: variation.at ?? "",
      approvedByName: "",
      recordedAt: variation.at ?? "",
      recordedByName: nameOf(variation.by) ?? "",
    })),
    completedAt: undefined,
    closeout: closeout
      ? {
          confirmed: [],
          remarks: [closeout.evidence, closeout.remarks].filter(Boolean).join(" — "),
          preparedAt: closeout.at ?? "",
          preparedByName: nameOf(closeout.by) ?? "",
          warrantyKind: closeout.warrantyKind ?? undefined,
          warrantyUntil: closeout.warrantyUntil ?? undefined,
          retentionPercent: closeout.retentionPercent ?? undefined,
        }
      : null,
    closedAt: closeout?.at ?? undefined,
    ratingMethod: row.ratingMethod ?? null,
    rating: rating ? { scores: rating.scores ?? {}, overall: rating.overall, comments: rating.remarks ?? "", ratedAt: rating.at ?? "", ratedById: userIdOf(rating.by), ratedByName: nameOf(rating.by) ?? "" } : null,
    documents: [],
    history: row.history ?? [],
    recordVersion: row.recordVersion,
    createdAt: signedAt ?? "",
    updatedAt: closeout?.at ?? signedAt ?? "",
  });
}

/** A configured post-qualification item's group, from its code prefix (legal., technical., financial.); anything else is verification. */
function postQualGroupOf(code: string): string {
  const prefix = code.split(".")[0];

  return ["legal", "technical", "financial"].includes(prefix) ? prefix : "verification";
}

type Entry = { result: string; data?: Row | null; version: number; reason?: string | null; recordedBy?: string | null; recordedAt?: string | null } | null;

/**
 * A backend evaluation → the screens' evaluation record. The backend keeps
 * versioned findings per bid and has no evaluation sub-stages, so the stage
 * shown is derived from what has been recorded.
 */
function mapEvaluation(row: Row, c: Record<string, Row[]>): Row {
  const submissions = (c.bidSubmissions ?? []) as Row[];
  const postQuals = (c.postQualifications ?? []) as Row[];
  const bidders = mapList(row.bidders, (bidder) => {
    const completeness = bidder.completeness as Entry;
    const eligibility = bidder.eligibility as Entry;
    const technical = bidder.technical as Entry;
    const financial = bidder.financial as Entry;
    const submission = submissions.find((item) => item.id === bidder.submissionId);

    return {
      submissionId: bidder.submissionId,
      supplierId: bidder.supplierId,
      receiptNo: bidder.receiptNo,
      amountAsRead: bidder.amountAsRead,
      bidSecurity: submission?.bidSecurity ?? null,
      completeness: completeness
        ? { result: completeness.result, missing: (completeness.data?.missing as string[] | undefined) ?? [], notes: (completeness.data?.notes as string | undefined) ?? completeness.reason ?? undefined, recordedBy: completeness.recordedBy ?? undefined, recordedAt: completeness.recordedAt ?? undefined }
        : { result: "pending", missing: [] },
      eligibility: eligibility
        ? { result: eligibility.result, notes: (eligibility.data?.notes as string | undefined) ?? eligibility.reason ?? undefined, recordedBy: eligibility.recordedBy ?? undefined, recordedAt: eligibility.recordedAt ?? undefined }
        : { result: "pending" },
      technical: technical
        ? { result: technical.result, items: (technical.data?.items as Row[] | undefined) ?? [], recordedBy: technical.recordedBy ?? undefined, recordedAt: technical.recordedAt ?? undefined, version: technical.version }
        : { result: "pending", items: [], version: 0 },
      financial: financial
        ? {
            calculatedAmount: financial.data?.calculated_amount,
            corrections: (financial.data?.corrections as Row[] | undefined) ?? [],
            notes: (financial.data?.notes as string | undefined) ?? undefined,
            recordedBy: financial.recordedBy ?? undefined,
            recordedAt: financial.recordedAt ?? undefined,
            result: financial.result,
          }
        : { corrections: [] },
    };
  });
  const state = String(row.activityState ?? "");
  const usable = (bidder: Row) => (bidder.completeness as Row).result === "complete" && (bidder.eligibility as Row).result === "eligible";
  const status =
    state === "failed" || state === "cancelled"
      ? "failed"
      : Array.isArray(row.ranking)
        ? "ranked"
        : state === "opened"
          ? "opened"
          : bidders.some((bidder) => (bidder.completeness as Row).result === "pending" || ((bidder.completeness as Row).result === "complete" && (bidder.eligibility as Row).result === "pending"))
            ? "completeness"
            : bidders.some((bidder) => usable(bidder) && (bidder.technical as Row).result === "pending")
              ? "technical"
              : bidders.some((bidder) => usable(bidder) && (bidder.technical as Row).result === "pass" && (bidder.financial as Row).calculatedAmount === undefined)
                ? "financial"
                : "completed";
  const standingOf = (submissionId: unknown) => {
    const postQual = postQuals.find((item) => item.submissionId === submissionId);

    return postQual ? (postQual.status === "passed" || postQual.status === "failed" || postQual.status === "for_decision" ? postQual.status : "in_progress") : "not_started";
  };
  const twgIds = Array.isArray(row.twgMemberIds) ? (row.twgMemberIds as string[]) : [];

  return {
    id: row.id,
    status,
    activityId: row.activityId,
    activityRef: row.activityRef,
    projectKey: row.activityId,
    title: row.title,
    officeId: officeIdOf(row.officeId),
    abc: row.abc,
    modeLabel: row.modeLabel ?? "",
    openedAt: row.openedAt ?? "",
    twgMemberIds: twgIds.map(userIdOf),
    twgMembers: twgIds.map((email) => USERS.find((user) => user.email === email)?.name ?? email),
    specifications: row.specifications ?? [],
    completenessItems: row.completenessItems ?? [],
    bidders,
    abstractNo: row.abstractNo ?? undefined,
    abstractGeneratedAt: row.abstractGeneratedAt ?? undefined,
    abstractStale: Boolean(row.abstractStale),
    ranking: Array.isArray(row.ranking)
      ? (row.ranking as Row[]).map((entry) => ({ rank: entry.rank, submissionId: entry.submission_id, supplierId: String(entry.supplier_id), calculatedAmount: entry.calculated_amount ?? "0.00", postQual: standingOf(entry.submission_id) }))
      : undefined,
    rankingVersion: row.rankingVersion ?? undefined,
    rankedAt: row.rankedAt ?? undefined,
    rankedBy: row.rankedBy ? (USERS.find((user) => user.email === row.rankedBy)?.name ?? row.rankedBy) : undefined,
    activityState: state,
    documents: [],
    history: [],
    createdAt: row.openedAt ?? "",
    updatedAt: row.openedAt ?? "",
  };
}

const FILE_TYPES = new Set(["pdf", "docx", "xlsx", "jpg", "png"]);

/**
 * A backend supplier → the screens' supplier profile. Registration and
 * eligibility are separate on the server; the screens show one status, so an
 * approved supplier that is suspended or blacklisted shows that instead.
 */
/** IRR Sec. 82 owners from the server, in the screens' shape. */
export function mapOwners(list: unknown): Row[] {
  return mapList(list, (owner) => ({
    id: String(owner.name ?? ""),
    name: owner.name ?? "",
    nationality: owner.nationality ?? "",
    ownershipPercent: String(owner.ownership_percent ?? ""),
    control: owner.control ?? "",
    position: owner.position ?? "",
    tinMasked: owner.tin_masked ?? "",
    relationshipToBrhmc: owner.relationship_to_brhmc ?? "",
  }));
}

export function mapSupplier(row: Row): Row {
  const registration = String(row.status);
  const eligibility = String(row.eligibilityStatus);
  const status = registration === "pending" ? "registering" : registration === "approved" && eligibility !== "eligible" ? eligibility : registration;
  const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : "—");

  return withHistory({
    id: row.id,
    status,
    officeId: null,
    history: row.history ?? [],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    recordVersion: row.recordVersion,
    number: row.number,
    name: row.legalName,
    tradeName: row.tradeName ?? undefined,
    tin: row.tin,
    address: row.address,
    city: row.city ?? "",
    province: row.province ?? "",
    category: text(row.category),
    lineOfBusiness: text(row.lineOfBusiness),
    philgepsRef: text(row.philgepsRef),
    contactName: row.contactName,
    contactPosition: row.contactPosition ?? undefined,
    email: row.contactEmail,
    phone: text(row.contactPhone),
    registeredAt: row.createdAt,
    organizationType: row.organizationType,
    secDtiNo: text(row.secDtiNo),
    yearEstablished: row.yearEstablished ?? "—",
    website: row.website ?? undefined,
    submittedAt: row.submittedAt ?? "",
    approvedAt: row.approvedAt ?? undefined,
    returnReason: registration === "returned" ? row.reviewNote ?? undefined : undefined,
    returnedAt: row.returnedAt ?? undefined,
    rejectedAt: row.rejectedAt ?? undefined,
    decisionReason: registration === "rejected" ? row.reviewNote ?? undefined : row.eligibilityReason ?? undefined,
    suspendedAt: eligibility === "suspended" ? row.suspendedAt ?? undefined : undefined,
    blacklistedAt: eligibility === "blacklisted" ? row.blacklistedAt ?? undefined : undefined,
    blacklistUntil: eligibility === "blacklisted" ? row.eligibilityUntil ?? undefined : undefined,
    profileVersion: row.recordVersion,
    inDirectory: false,
    beneficialOwners: mapOwners(row.beneficialOwners),
    beneficialOwnershipDeclaredAt: row.beneficialOwnershipDeclaredAt ?? undefined,
    documents: mapList(row.documents, (document) => {
      const extension = String(document.fileName ?? "").split(".").pop()?.toLowerCase() ?? "";

      return {
        id: document.id,
        requirement: document.type,
        version: document.version,
        fileName: document.fileName,
        fileType: FILE_TYPES.has(extension) ? extension : "pdf",
        sizeKb: Math.max(1, Math.round(Number(document.sizeBytes ?? 0) / 1024)),
        referenceNo: document.referenceNo || "—",
        issuedAt: document.issuedOn ?? "",
        expiresAt: document.validUntil ?? null,
        uploadedAt: document.uploadedAt,
        uploadedBy: row.legalName,
        uploadedVia: "portal",
        sha256: document.sha256 ?? "",
        validation: document.validation,
        validatedAt: document.reviewedAt ?? undefined,
        validatedBy: document.reviewedBy ?? undefined,
        validationNote: document.reviewNote ?? undefined,
      };
    }),
    performance: mapList(row.ratings, (rating) => {
      const scores = (rating.scores ?? {}) as Record<string, number>;

      return {
        id: rating.id,
        contractNo: rating.contractNo ?? "—",
        contractId: rating.contractId ?? undefined,
        projectTitle: rating.projectTitle ?? "—",
        period: `Rated ${String(rating.ratedAt ?? "").slice(0, 10)}`,
        overall: Number(rating.overall),
        quality: 0,
        timeliness: 0,
        compliance: 0,
        responsiveness: 0,
        scores: Object.fromEntries(Object.entries(scores).map(([key, value]) => [key, Number(value)])),
        scaleMax: rating.scaleMax ?? undefined,
        ratedBy: rating.ratedBy ?? "",
        ratedAt: rating.ratedAt,
        remarks: rating.remarks ?? "",
      };
    }),
  });
}

/** Reloads Phase 1 from the backend. Concurrent calls share one request. */
export function refreshPlanning(): Promise<void> {
  if (!BACKEND_ON) {
    return Promise.resolve();
  }

  inFlight ??= (async () => {
    setStatus({ loading: true });

    try {
      const collections: Record<string, AnyRecord[]> = {};

      if (PLANNING_FROM_API) {
        Object.assign(collections, mapWorkspace(await apiGet<Workspace>("/planning/workspace")));
      }

      if (BUDGET_FROM_API) {
        Object.assign(collections, mapBudgetWorkspace(await apiGet<{ collections: Record<string, Row[]> }>("/budget/workspace")));
      }

      if (PROCUREMENT_FROM_API) {
        Object.assign(collections, mapProcurementWorkspace(await apiGet<{ collections: Record<string, Row[]> }>("/procurement/workspace")));
      }

      setMockState((state) => ({ ...state, collections: { ...state.collections, ...collections } }));
      setStatus({ loading: false, loadedAt: new Date().toISOString(), error: null });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        // The server session has ended: sign out here too and go back to sign-in.
        setStatus({ loading: false, error: null });
        signOut();
        window.location.href = "/";

        return;
      }

      setStatus({ loading: false, error: errorMessage(error) });
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}

/** Empties the Phase 1 collections, e.g. after signing out. */
export function clearPlanning(): void {
  if (!BACKEND_ON) {
    return;
  }

  setMockState((state) => ({
    ...state,
    collections: { ...state.collections, ...Object.fromEntries([...(PLANNING_FROM_API ? PLANNING_API_COLLECTIONS : []), ...(BUDGET_FROM_API ? BUDGET_API_COLLECTIONS : [])].map((name) => [name, []])) },
  }));
}

export function usePlanningSyncStatus(): SyncStatus {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);

      return () => listeners.delete(listener);
    },
    () => status,
    () => status,
  );
}

/** Loads Phase 1 from the backend when the signed-in user changes and when the window regains focus. */
export function usePlanningBackend(userId: string | undefined): void {
  useEffect(() => {
    if (!BACKEND_ON || !userId) {
      return;
    }

    void refreshPlanning();

    const onFocus = () => void refreshPlanning();
    window.addEventListener("focus", onFocus);

    return () => window.removeEventListener("focus", onFocus);
  }, [userId]);
}

/** Shows a refused save (one whose screen does not show its own message). */
export function reportPlanningError(message: string | null): void {
  setStatus({ actionError: message });
}
