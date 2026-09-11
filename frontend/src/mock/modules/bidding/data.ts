import { routes } from "@/config/routes";
import { sumAmounts } from "@/lib/decimal";
import { SUPPLIER_ACCOUNTS, supplierById } from "@/mock/directory";
import { userName } from "@/mock/people";
import { documentRef, historyEntry as h } from "@/mock/seed-helpers";
import { SPINE_BY_KEY, type SpineProject } from "@/mock/spine";
import type { AuditEvent, HistoryEntry, NotificationItem } from "@/mock/types";
import { BAC_ROSTER, COMPLETENESS_ITEMS, OPENING_VENUE, SPEC_TEMPLATES, TWG_NAMES, postQualChecklist } from "./constants";
import type {
  BidEvaluation,
  BidOpening,
  BidProtest,
  BidSubmission,
  ChecklistItemDef,
  EvaluationBidder,
  FinancialCorrection,
  ItemResult,
  OpeningObserver,
  PostQualification,
  RankingEntry,
  SubmissionStatus,
} from "./types";

/**
 * FY 2026 bidding sample data, consistent with SPINE (src/mock/spine.ts):
 * the winning calculated bid of every awarded project equals the SPINE
 * contract amount. Every company and person is fictional.
 */

function spine(key: string): SpineProject {
  const project = SPINE_BY_KEY.get(key);

  if (!project) {
    throw new Error(`Unknown SPINE project “${key}”.`);
  }

  return project;
}

const HEMA = spine("hema");
const DR = spine("dr");
const LINEN = spine("linen");
const SURGICAL = spine("surgical");
const PPE = spine("ppe");
const CTMAINT = spine("ctmaint");
const OXYGEN = spine("oxygen");
const REAGENTS = spine("reagents");
const AMBULANCE = spine("ambulance");
const ICUBEDS = spine("icubeds");

function supplierActor(supplierId: string): { id: string; name: string; role: string } {
  const account = SUPPLIER_ACCOUNTS.find((item) => item.supplierId === supplierId);
  const supplier = supplierById(supplierId);
  const company = supplier?.tradeName ?? supplier?.name ?? supplierId;

  return { id: account?.id ?? supplierId, name: account?.name ?? company, role: `Supplier — ${company}` };
}

function lastAt(history: HistoryEntry[], fallback: string): string {
  return history.reduce((latest, entry) => (entry.at > latest ? entry.at : latest), fallback);
}

/* ------------------------------------------------------------------------ */
/* Sealed bid submissions                                                    */
/* ------------------------------------------------------------------------ */

interface SubmissionSeed {
  id: string;
  activityId: string;
  supplierId: string;
  receiptNo: string;
  receiptHash: string;
  submittedAt: string;
  bidSecurity: BidSubmission["bidSecurity"];
  documentsCount: number;
  status: SubmissionStatus;
  bidAmount?: string;
  openedAt?: string;
  openedBy?: string;
  outcome?: { at: string; actorId: string; action: string; reason?: string };
  withdrawnAt?: string;
  remarks?: string;
}

function submission(seed: SubmissionSeed): BidSubmission {
  const actor = supplierActor(seed.supplierId);
  const history: HistoryEntry[] = [
    h(`his-${seed.id}-1`, seed.submittedAt, actor.id, "Sealed bid submitted through the Supplier Portal; receipt issued", {
      actorName: actor.name,
      actorRole: actor.role,
      to: "submitted",
      note: `Receipt ${seed.receiptNo}. Contents sealed — the amount is not stored in readable form.`,
    }),
  ];

  if (seed.withdrawnAt) {
    history.push(
      h(`his-${seed.id}-w`, seed.withdrawnAt, actor.id, "Bid withdrawn by written notice before the deadline", {
        actorName: actor.name,
        actorRole: actor.role,
        from: "submitted",
        to: "withdrawn",
        reason: seed.remarks,
      }),
    );
  }

  if (seed.openedAt) {
    history.push(h(`his-${seed.id}-2`, seed.openedAt, seed.openedBy ?? "u-bautista", "Opened at the authorised bid opening — amount read and recorded", { from: "submitted", to: "opened" }));
  }

  if (seed.outcome) {
    history.push(h(`his-${seed.id}-3`, seed.outcome.at, seed.outcome.actorId, seed.outcome.action, { from: "opened", to: seed.status, reason: seed.outcome.reason }));
  }

  return {
    id: seed.id,
    status: seed.status,
    activityId: seed.activityId,
    supplierId: seed.supplierId,
    submittedAt: seed.submittedAt,
    receiptNo: seed.receiptNo,
    receiptHash: seed.receiptHash,
    bidSecurity: seed.bidSecurity,
    sealed: seed.bidAmount === undefined,
    ...(seed.bidAmount !== undefined ? { bidAmount: seed.bidAmount } : {}),
    documentsCount: seed.documentsCount,
    officeId: null,
    ...(seed.withdrawnAt ? { withdrawnAt: seed.withdrawnAt } : {}),
    ...(seed.remarks ? { remarks: seed.remarks } : {}),
    history,
    createdAt: seed.submittedAt,
    updatedAt: lastAt(history, seed.submittedAt),
  };
}

const OPENED_AT = {
  hema: "2026-09-03T10:34:00+08:00",
  linen: "2026-06-23T10:38:00+08:00",
  surgical: "2026-07-07T10:41:00+08:00",
  ppe: "2026-08-27T14:06:00+08:00",
  ctmaint: "2026-06-16T10:36:00+08:00",
  oxygen: "2025-12-15T10:37:00+08:00",
  reagents: "2025-12-09T10:33:00+08:00",
};

export const BID_SUBMISSIONS: BidSubmission[] = [
  // Digital Radiography — receiving, deadline 22 Sep 2026 10:00. Sealed: no amounts anywhere in the store.
  submission({ id: "bsub-2026-015-01", activityId: "act-2026-015", supplierId: "sup-tabaco", receiptNo: "RCPT-2026-015-0001", receiptHash: "2434b1c4a508817dc2bbb15fff8ee24dc8b0a0037b04cf1fa14d822ef73cd6f5", submittedAt: "2026-09-02T14:12:08+08:00", bidSecurity: { form: "Bank guarantee", amount: "248000.00" }, documentsCount: 31, status: "submitted" }),
  submission({ id: "bsub-2026-015-02", activityId: "act-2026-015", supplierId: "sup-isarog", receiptNo: "RCPT-2026-015-0002", receiptHash: "f38f0c7451c1951d25ccbcb5e036896a8dadf020f9825cfc7282a868a92dca05", submittedAt: "2026-09-04T10:20:41+08:00", bidSecurity: { form: "Cashier's check", amount: "248000.00" }, documentsCount: 24, status: "withdrawn", withdrawnAt: "2026-09-08T15:02:00+08:00", remarks: "Letter of withdrawal dated 8 Sep 2026: the principal withdrew its distributor authorisation for the Bicol Region. Package returned unopened." }),
  submission({ id: "bsub-2026-015-03", activityId: "act-2026-015", supplierId: "sup-pacific", receiptNo: "RCPT-2026-015-0003", receiptHash: "79522d0bcf5305227517b09a0cc487f034a077b9b24a20f89b350a01f310721c", submittedAt: "2026-09-07T09:48:17+08:00", bidSecurity: { form: "Surety bond", amount: "620000.00" }, documentsCount: 28, status: "submitted" }),
  submission({ id: "bsub-2026-015-04", activityId: "act-2026-015", supplierId: "sup-mayon", receiptNo: "RCPT-2026-015-0004", receiptHash: "f9f9397e2c874f84fe715818d9d8ff43a62434dc0c54b9b59f3e094cf93df980", submittedAt: "2026-09-09T16:05:52+08:00", bidSecurity: { form: "Bid Securing Declaration", amount: "0.00" }, documentsCount: 33, status: "submitted" }),
  submission({ id: "bsub-2026-015-05", activityId: "act-2026-015", supplierId: "sup-bicoldx", receiptNo: "RCPT-2026-015-0005", receiptHash: "5e200d1c5117b0659ccbef47102b16088518598f098321de745ae88fefa2fb8b", submittedAt: "2026-09-10T11:37:26+08:00", bidSecurity: { form: "Irrevocable letter of credit", amount: "248000.00" }, documentsCount: 29, status: "submitted" }),

  // Hematology analyzer — opened 3 Sep 2026, technical evaluation under way.
  submission({ id: "bsub-2026-012-01", activityId: "act-2026-012", supplierId: "sup-bicoldx", receiptNo: "RCPT-2026-012-0001", receiptHash: "33164c95e6bea094c9f1a2c991794a5d0992d98fc6e3299ad0a1f0a199b484d6", submittedAt: "2026-08-27T15:22:10+08:00", bidSecurity: { form: "Bid Securing Declaration", amount: "0.00" }, documentsCount: 27, status: "responsive", bidAmount: "4538000.00", openedAt: OPENED_AT.hema, outcome: { at: "2026-09-09T16:20:00+08:00", actorId: "u-reyes", action: "Technical evaluation: passed every specification" } }),
  submission({ id: "bsub-2026-012-02", activityId: "act-2026-012", supplierId: "sup-mayon", receiptNo: "RCPT-2026-012-0002", receiptHash: "39386c24a8a7f5e56b8c45096692eb1541069601aaa05ea0700b5a83002e00df", submittedAt: "2026-09-01T11:04:33+08:00", bidSecurity: { form: "Cashier's check", amount: "97000.00" }, documentsCount: 30, status: "opened", bidAmount: "4612500.00", openedAt: OPENED_AT.hema }),
  submission({ id: "bsub-2026-012-03", activityId: "act-2026-012", supplierId: "sup-tabaco", receiptNo: "RCPT-2026-012-0003", receiptHash: "6ae11ac06a8d951e5a1aa3c87fcb6c78c4478ff29558e1a81ed8ef74fd7cb2d9", submittedAt: "2026-09-02T17:41:05+08:00", bidSecurity: { form: "Surety bond", amount: "242500.00" }, documentsCount: 26, status: "non_responsive", bidAmount: "4725900.00", openedAt: OPENED_AT.hema, outcome: { at: "2026-09-08T11:20:00+08:00", actorId: "u-reyes", action: "Technical evaluation: non-responsive", reason: "Offered analyzer is rated 60 samples per hour (CBC + DIFF), below the 80 samples per hour minimum." }, remarks: "Non-responsive: throughput below specification." }),

  // Hospital linen — opened 23 Jun 2026; rank 1 post-disqualified, rank 2 under post-qualification.
  submission({ id: "bsub-2026-008-01", activityId: "act-2026-008", supplierId: "sup-isarog", receiptNo: "RCPT-2026-008-0001", receiptHash: "da1749a99eab41ae9fcce03e188734aad0062ee3a198aaa47ee4ffdb42a84c8c", submittedAt: "2026-06-19T13:30:12+08:00", bidSecurity: { form: "Bid Securing Declaration", amount: "0.00" }, documentsCount: 22, status: "responsive", bidAmount: "1078450.00", openedAt: OPENED_AT.linen, outcome: { at: "2026-08-14T15:00:00+08:00", actorId: "u-reyes", action: "Technical evaluation: passed (fabric test reports compliant)" } }),
  submission({ id: "bsub-2026-008-02", activityId: "act-2026-008", supplierId: "sup-legazpilinen", receiptNo: "RCPT-2026-008-0002", receiptHash: "54ee691a6c7e12e94b9748de6743794e9a4e2414693b07dcc1dea5122b6d8274", submittedAt: "2026-06-22T09:15:47+08:00", bidSecurity: { form: "Cashier's check", amount: "23000.00" }, documentsCount: 21, status: "disqualified", bidAmount: "1036800.00", openedAt: OPENED_AT.linen, outcome: { at: "2026-09-04T16:10:00+08:00", actorId: "u-bautista", action: "Post-disqualified at post-qualification", reason: "Mayor's permit expired 30 Jun 2026; no renewed permit submitted within the post-qualification period." }, remarks: "Post-disqualified: expired Mayor's permit. Motion for reconsideration MR-2026-004 pending." }),
  submission({ id: "bsub-2026-008-03", activityId: "act-2026-008", supplierId: "sup-mayon", receiptNo: "RCPT-2026-008-0003", receiptHash: "d94282c0e253378c5dac43adcb7d662480f0b9fea67283bebb78360f950b40c4", submittedAt: "2026-06-22T16:52:29+08:00", bidSecurity: { form: "Surety bond", amount: "57500.00" }, documentsCount: 23, status: "responsive", bidAmount: "1121900.00", openedAt: OPENED_AT.linen, outcome: { at: "2026-08-14T15:00:00+08:00", actorId: "u-reyes", action: "Technical evaluation: passed (fabric test reports compliant)" } }),

  // Surgical instrument sets — opened 7 Jul 2026; awarded to Pacific Healthcare at ₱2,087,400.00.
  submission({ id: "bsub-2026-009-01", activityId: "act-2026-009", supplierId: "sup-pacific", receiptNo: "RCPT-2026-009-0001", receiptHash: "a23c6ce6902d3be2af7a61585c894c631930d893dfe5ec82ff7d196796ab0e1d", submittedAt: "2026-07-03T10:11:54+08:00", bidSecurity: { form: "Bank guarantee", amount: "43000.00" }, documentsCount: 25, status: "responsive", bidAmount: "2089900.00", openedAt: OPENED_AT.surgical, outcome: { at: "2026-07-14T16:30:00+08:00", actorId: "u-reyes", action: "Technical evaluation: passed every specification" } }),
  submission({ id: "bsub-2026-009-02", activityId: "act-2026-009", supplierId: "sup-mayon", receiptNo: "RCPT-2026-009-0002", receiptHash: "0d23740ee05a8502fc31200e7f254e9f8537c42981e3159b955543633c162606", submittedAt: "2026-07-06T14:26:03+08:00", bidSecurity: { form: "Surety bond", amount: "107500.00" }, documentsCount: 24, status: "non_responsive", bidAmount: "2139750.00", openedAt: OPENED_AT.surgical, outcome: { at: "2026-07-14T16:30:00+08:00", actorId: "u-reyes", action: "Technical evaluation: non-responsive", reason: "No mill certificate; the bid states “surgical-grade steel” without the AISI 410/420 grade required." }, remarks: "Non-responsive: material certificate. Protest PRT-2026-001 denied 29 Jul 2026." }),
  submission({ id: "bsub-2026-009-03", activityId: "act-2026-009", supplierId: "sup-isarog", receiptNo: "RCPT-2026-009-0003", receiptHash: "49f7c4ca08c2d75cc25be7d9015d6aafc98538083adf768b859c38fad89cc771", submittedAt: "2026-07-06T17:03:38+08:00", bidSecurity: { form: "Bid Securing Declaration", amount: "0.00" }, documentsCount: 22, status: "responsive", bidAmount: "2112000.00", openedAt: OPENED_AT.surgical, outcome: { at: "2026-07-14T16:30:00+08:00", actorId: "u-reyes", action: "Technical evaluation: passed every specification" } }),

  // PPE — Small Value Procurement, three quotations opened 27 Aug 2026 (no bid security required).
  submission({ id: "bsub-2026-031-01", activityId: "act-2026-031", supplierId: "sup-isarog", receiptNo: "RCPT-2026-031-0001", receiptHash: "21ab556a8b3d78e4ed2578f727a3a1fd5eb80d527038e4627a5003005b7fdaf2", submittedAt: "2026-08-24T09:40:15+08:00", bidSecurity: null, documentsCount: 9, status: "responsive", bidAmount: "912500.00", openedAt: OPENED_AT.ppe, openedBy: "u-navarro", outcome: { at: "2026-08-28T15:00:00+08:00", actorId: "u-reyes", action: "Technical evaluation: passed every specification" } }),
  submission({ id: "bsub-2026-031-02", activityId: "act-2026-031", supplierId: "sup-mayon", receiptNo: "RCPT-2026-031-0002", receiptHash: "720c982c5dc9eac546568de7abed343078b6392d737e2db5ecacd710e653d081", submittedAt: "2026-08-26T15:18:44+08:00", bidSecurity: null, documentsCount: 8, status: "responsive", bidAmount: "948000.00", openedAt: OPENED_AT.ppe, openedBy: "u-navarro", outcome: { at: "2026-08-28T15:00:00+08:00", actorId: "u-reyes", action: "Technical evaluation: passed every specification" } }),
  submission({ id: "bsub-2026-031-03", activityId: "act-2026-031", supplierId: "sup-pacific", receiptNo: "RCPT-2026-031-0003", receiptHash: "de3f63e4d575e4ce29a43054aef18013de3c8a2664f63a75b46cd20c75379b26", submittedAt: "2026-08-27T08:57:21+08:00", bidSecurity: null, documentsCount: 9, status: "responsive", bidAmount: "965300.00", openedAt: OPENED_AT.ppe, openedBy: "u-navarro", outcome: { at: "2026-08-28T15:00:00+08:00", actorId: "u-reyes", action: "Technical evaluation: passed every specification" } }),

  // CT scanner maintenance — opened 16 Jun 2026; awarded to TMEC at ₱1,398,000.00.
  submission({ id: "bsub-2026-007-01", activityId: "act-2026-007", supplierId: "sup-tabaco", receiptNo: "RCPT-2026-007-0001", receiptHash: "8d46ac0a37a2ee0f740ef35dae7ed671b4858835840deeece6d3f56da0f9992f", submittedAt: "2026-06-12T11:45:36+08:00", bidSecurity: { form: "Cashier's check", amount: "29000.00" }, documentsCount: 20, status: "responsive", bidAmount: "1398000.00", openedAt: OPENED_AT.ctmaint, outcome: { at: "2026-06-26T14:00:00+08:00", actorId: "u-reyes", action: "Technical evaluation: passed every specification" } }),
  submission({ id: "bsub-2026-007-02", activityId: "act-2026-007", supplierId: "sup-mayon", receiptNo: "RCPT-2026-007-0002", receiptHash: "30ba0bfd3523d8d9994d81315d21aec0f1912aff195587e0608ac5f0bb946692", submittedAt: "2026-06-15T16:20:09+08:00", bidSecurity: { form: "Bid Securing Declaration", amount: "0.00" }, documentsCount: 19, status: "responsive", bidAmount: "1425600.00", openedAt: OPENED_AT.ctmaint, outcome: { at: "2026-06-26T14:00:00+08:00", actorId: "u-reyes", action: "Technical evaluation: passed every specification" } }),

  // Medical oxygen — opened 15 Dec 2025 (early procurement); awarded to AlbayOx at ₱5,988,000.00.
  submission({ id: "bsub-2026-001-01", activityId: "act-2026-001", supplierId: "sup-albayox", receiptNo: "RCPT-2026-001-0001", receiptHash: "0815a0a3b5d913f224b7489ce2e013bceb43903717bac3a51498cec4d2c5924c", submittedAt: "2025-12-11T10:05:27+08:00", bidSecurity: { form: "Bank guarantee", amount: "124000.00" }, documentsCount: 26, status: "responsive", bidAmount: "5988000.00", openedAt: OPENED_AT.oxygen, outcome: { at: "2025-12-22T15:30:00+08:00", actorId: "u-reyes", action: "Technical evaluation: passed every specification" } }),
  submission({ id: "bsub-2026-001-02", activityId: "act-2026-001", supplierId: "sup-isarog", receiptNo: "RCPT-2026-001-0002", receiptHash: "cfedc150ac7bc0e4b32383b3d6d8400ef0c46267c47cbbfe4b888b185d5cec52", submittedAt: "2025-12-12T15:38:50+08:00", bidSecurity: { form: "Bid Securing Declaration", amount: "0.00" }, documentsCount: 18, status: "non_responsive", bidAmount: "6090000.00", openedAt: OPENED_AT.oxygen, outcome: { at: "2025-12-22T15:30:00+08:00", actorId: "u-reyes", action: "Technical evaluation: non-responsive", reason: "The bid offers cylinder supply only; no liquid oxygen tank is provided on loan as required." }, remarks: "Non-responsive: liquid oxygen tank not offered." }),

  // Clinical chemistry reagents — opened 9 Dec 2025; awarded to BicolDx at ₱3,118,750.00.
  submission({ id: "bsub-2026-002-01", activityId: "act-2026-002", supplierId: "sup-bicoldx", receiptNo: "RCPT-2026-002-0001", receiptHash: "967a976ef6c9425126d38bcf1d8e96f8bf41ef7a81f8090d0ef3df74e5559cc0", submittedAt: "2025-12-05T09:12:44+08:00", bidSecurity: { form: "Bid Securing Declaration", amount: "0.00" }, documentsCount: 23, status: "responsive", bidAmount: "3121250.00", openedAt: OPENED_AT.reagents, outcome: { at: "2025-12-15T14:00:00+08:00", actorId: "u-reyes", action: "Technical evaluation: passed every specification" } }),
  submission({ id: "bsub-2026-002-02", activityId: "act-2026-002", supplierId: "sup-mayon", receiptNo: "RCPT-2026-002-0002", receiptHash: "cb99ee0330ce8ad52ee2c06e94a18edfaac85a31400e440364ecb3f5c9ad8c10", submittedAt: "2025-12-08T14:47:19+08:00", bidSecurity: { form: "Cashier's check", amount: "65000.00" }, documentsCount: 21, status: "responsive", bidAmount: "3187200.00", openedAt: OPENED_AT.reagents, outcome: { at: "2025-12-15T14:00:00+08:00", actorId: "u-reyes", action: "Technical evaluation: passed every specification" } }),
];

function submissionsOf(activityId: string): BidSubmission[] {
  return BID_SUBMISSIONS.filter((item) => item.activityId === activityId);
}

function submissionById(id: string): BidSubmission {
  const found = BID_SUBMISSIONS.find((item) => item.id === id);

  if (!found) {
    throw new Error(`Unknown submission “${id}”.`);
  }

  return found;
}

/* ------------------------------------------------------------------------ */
/* Bid openings                                                              */
/* ------------------------------------------------------------------------ */

function attendance(absent: Record<string, string> = {}, recorded = true): BidOpening["attendance"] {
  return BAC_ROSTER.map((member) => ({ memberId: member.id, present: recorded && !(member.id in absent), note: absent[member.id] }));
}

const VILLAREAL = (at: string): OpeningObserver => ({ id: `obs-villareal-${at.slice(0, 10)}`, name: "Nestor Villareal", organization: "Bicol Citizens for Good Governance (CSO)", kind: "cso", userId: "u-villareal", signedInAt: at, recordedBy: "Carmela De Guzman" });
const TAN = (at: string): OpeningObserver => ({ id: `obs-tan-${at.slice(0, 10)}`, name: "Gloria Tan", organization: "COA Audit Team (Resident), BRHMC", kind: "coa", userId: "u-tan", signedInAt: at, recordedBy: "Carmela De Guzman" });

function readingsFor(activityId: string, remarks: Record<string, string> = {}): BidOpening["readings"] {
  return submissionsOf(activityId)
    .filter((item) => item.bidAmount !== undefined)
    .map((item) => ({
      submissionId: item.id,
      supplierId: item.supplierId,
      receiptNo: item.receiptNo,
      submittedAt: item.submittedAt,
      bidSecurity: item.bidSecurity,
      amountAsRead: item.bidAmount ?? "0.00",
      documentsCount: item.documentsCount,
      remarks: remarks[item.supplierId],
    }));
}

interface OpenedSeed {
  project: SpineProject;
  bidDeadline: string;
  openingAt: string;
  openedAt: string;
  openedBy?: string;
  postedAt: string;
  absent?: Record<string, string>;
  observers: OpeningObserver[];
  video: BidOpening["video"];
  readingRemarks?: Record<string, string>;
  extraHistory?: HistoryEntry[];
}

function openedOpening(seed: OpenedSeed): BidOpening {
  const { project } = seed;
  const suffix = project.activityId?.slice(-3) ?? project.key;
  const received = submissionsOf(project.activityId ?? "").filter((item) => item.status !== "withdrawn");
  const presentCount = BAC_ROSTER.length - Object.keys(seed.absent ?? {}).length;
  const opener = seed.openedBy ?? "u-bautista";
  const history: HistoryEntry[] = [
    h(`his-bop${suffix}-1`, seed.postedAt, "u-deguzman", "Opening scheduled with the posting of the Invitation to Bid", { to: "scheduled" }),
    ...seed.observers.map((observer, index) => h(`his-bop${suffix}-o${index}`, observer.signedInAt, "u-deguzman", `Recorded observer attendance: ${observer.name} (${observer.organization})`)),
    h(`his-bop${suffix}-2`, seed.bidDeadline, "u-deguzman", "Close bid intake", { code: "close_intake", from: "scheduled", to: "intake_closed", note: `${received.length} sealed submission${received.length === 1 ? "" : "s"} received by the deadline; no late submissions.` }),
    h(`his-bop${suffix}-3`, seed.bidDeadline.replace(/T\d\d:\d\d/, (value) => value.replace(/:\d\d$/, ":20")), "u-deguzman", `Recorded BAC attendance (${presentCount} of ${BAC_ROSTER.length} present)`),
    ...(seed.extraHistory ?? []),
    h(`his-bop${suffix}-4`, seed.openedAt, opener, "Open bids", { code: "open_bids", from: "intake_closed", to: "opened", note: "Identity re-confirmed (step-up). Amounts read aloud and recorded in the Bid Opening record." }),
  ];

  return {
    id: `bop-${project.activityId?.replace("act-", "") ?? project.key}`,
    status: "opened",
    activityId: project.activityId ?? "",
    activityRef: project.activityRef ?? "",
    projectKey: project.key,
    title: project.title,
    officeId: project.officeId,
    abc: project.abc,
    modeLabel: project.modeLabel ?? "Competitive Bidding",
    bidDeadline: seed.bidDeadline,
    openingAt: seed.openingAt,
    venue: OPENING_VENUE,
    attendance: attendance(seed.absent),
    observers: seed.observers,
    video: seed.video,
    receivedCount: received.length,
    intakeClosedAt: seed.bidDeadline,
    openedAt: seed.openedAt,
    openedBy: userName(opener),
    readings: readingsFor(project.activityId ?? "", seed.readingRemarks),
    recordVersion: 1,
    supersessions: [],
    documents: [
      documentRef(`doc-bop${suffix}-1`, `Minutes of Bid Opening — ${project.activityRef}.pdf`, "Minutes of opening", seed.openedAt, "Carmela De Guzman", { sizeKb: 612 }),
      documentRef(`doc-bop${suffix}-2`, `Abstract of Bids as Read — ${project.activityRef}.pdf`, "Abstract as read", seed.openedAt, "Carmela De Guzman", { sizeKb: 284 }),
      documentRef(`doc-bop${suffix}-3`, `Attendance and Observer Sign-in Sheet — ${project.activityRef}.pdf`, "Attendance sheet", seed.openedAt, "Carmela De Guzman", { sizeKb: 198 }),
    ],
    history: history.sort((a, b) => a.at.localeCompare(b.at)),
    createdAt: seed.postedAt,
    updatedAt: seed.openedAt,
  };
}

export const BID_OPENINGS: BidOpening[] = [
  {
    id: "bop-2026-015",
    status: "scheduled",
    activityId: "act-2026-015",
    activityRef: DR.activityRef ?? "",
    projectKey: DR.key,
    title: DR.title,
    officeId: DR.officeId,
    abc: DR.abc,
    modeLabel: DR.modeLabel ?? "Competitive Bidding",
    bidDeadline: "2026-09-22T10:00:00+08:00",
    openingAt: "2026-09-22T10:30:00+08:00",
    venue: OPENING_VENUE,
    attendance: attendance({}, false),
    observers: [],
    video: { required: true },
    documents: [
      documentRef("doc-bop015-1", "Invitation to Bid — BRHMC-CB-2026-015.pdf", "Invitation to bid", "2026-08-28T09:00:00+08:00", "Carmela De Guzman", { sizeKb: 356 }),
      documentRef("doc-bop015-2", "Bid Bulletin No. 1 — BRHMC-CB-2026-015.pdf", "Bid bulletin", "2026-09-08T15:00:00+08:00", "Carmela De Guzman", { sizeKb: 241 }),
      documentRef("doc-bop015-3", "Invitation to Observers — 22 Sep 2026 Opening.pdf", "Observer invitation", "2026-09-09T10:15:00+08:00", "Carmela De Guzman", { sizeKb: 142 }),
    ],
    history: [
      h("his-bop015-1", "2026-08-28T09:00:00+08:00", "u-deguzman", "Opening scheduled with the posting of the Invitation to Bid", { to: "scheduled", note: "Original deadline 18 Sep 2026, 10:00 AM." }),
      h("his-bop015-2", "2026-09-08T15:00:00+08:00", "u-deguzman", "Deadline moved to 22 Sep 2026, 10:00 AM by Bid Bulletin No. 1", { reason: "Material amendment: detector size clarified to 43 × 43 cm and DICOM worklist requirement added; bidders given additional time." }),
      h("his-bop015-3", "2026-09-09T10:15:00+08:00", "u-deguzman", "Invitations sent to observers (CSO and COA) for the 22 Sep opening"),
    ],
    createdAt: "2026-08-28T09:00:00+08:00",
    updatedAt: "2026-09-10T11:37:26+08:00",
  },
  {
    id: "bop-2026-016",
    status: "scheduled",
    activityId: "act-2026-016",
    activityRef: AMBULANCE.activityRef ?? "",
    projectKey: AMBULANCE.key,
    title: AMBULANCE.title,
    officeId: AMBULANCE.officeId,
    abc: AMBULANCE.abc,
    modeLabel: AMBULANCE.modeLabel ?? "Competitive Bidding",
    bidDeadline: "2026-09-30T10:00:00+08:00",
    openingAt: "2026-09-30T10:30:00+08:00",
    venue: OPENING_VENUE,
    attendance: attendance({}, false),
    observers: [],
    video: { required: true },
    documents: [documentRef("doc-bop016-1", "Invitation to Bid — BRHMC-CB-2026-016.pdf", "Invitation to bid", "2026-09-09T09:30:00+08:00", "Carmela De Guzman", { sizeKb: 331 })],
    history: [
      h("his-bop016-1", "2026-09-09T09:30:00+08:00", "u-deguzman", "Opening scheduled with the posting of the Invitation to Bid", { to: "scheduled", note: "Pre-bid conference on 17 Sep 2026, 9:00 AM." }),
    ],
    createdAt: "2026-09-09T09:30:00+08:00",
    updatedAt: "2026-09-09T09:30:00+08:00",
  },
  openedOpening({
    project: HEMA,
    postedAt: "2026-08-10T09:00:00+08:00",
    bidDeadline: "2026-09-03T10:00:00+08:00",
    openingAt: "2026-09-03T10:30:00+08:00",
    openedAt: OPENED_AT.hema,
    absent: { "bac-pascual": "On official travel — DOH Center for Health Development meeting, Legazpi City" },
    observers: [VILLAREAL("2026-09-03T10:12:00+08:00"), TAN("2026-09-03T10:18:00+08:00")],
    video: { required: true, reference: "BAC-VID-2026-0903-01 (BAC Secretariat NAS; file hash recorded)" },
  }),
  openedOpening({
    project: LINEN,
    postedAt: "2026-06-02T09:00:00+08:00",
    bidDeadline: "2026-06-23T10:00:00+08:00",
    openingAt: "2026-06-23T10:30:00+08:00",
    openedAt: OPENED_AT.linen,
    observers: [VILLAREAL("2026-06-23T10:09:00+08:00"), { id: "obs-dychangco-2026-06-23", name: "Remedios Dychangco", organization: "Albay Chamber of Commerce and Industry", kind: "private_sector", signedInAt: "2026-06-23T10:14:00+08:00", recordedBy: "Carmela De Guzman" }],
    video: { required: true, reference: "BAC-VID-2026-0623-01 (BAC Secretariat NAS; file hash recorded)" },
    readingRemarks: { "sup-mayon": "Arithmetic discrepancy noted on item 3 for the TWG" },
  }),
  openedOpening({
    project: SURGICAL,
    postedAt: "2026-06-15T09:00:00+08:00",
    bidDeadline: "2026-07-07T10:00:00+08:00",
    openingAt: "2026-07-07T10:30:00+08:00",
    openedAt: OPENED_AT.surgical,
    absent: { "bac-belmonte": "On duty — Emergency Room coverage" },
    observers: [VILLAREAL("2026-07-07T10:05:00+08:00"), TAN("2026-07-07T10:11:00+08:00")],
    video: { required: true, reference: "BAC-VID-2026-0707-01 (BAC Secretariat NAS; file hash recorded)" },
    readingRemarks: { "sup-pacific": "Price schedule total differs from bid form; referred to the TWG" },
  }),
  openedOpening({
    project: PPE,
    postedAt: "2026-08-17T09:00:00+08:00",
    bidDeadline: "2026-08-27T13:00:00+08:00",
    openingAt: "2026-08-27T14:00:00+08:00",
    openedAt: OPENED_AT.ppe,
    openedBy: "u-navarro",
    absent: { "bac-fajardo": "On leave (approved)", "bac-bautista": "Presiding at a HoPE meeting; Vice-Chairperson presided" },
    observers: [],
    video: { required: false },
    readingRemarks: { "sup-isarog": "Quotation; bid security not required for Small Value Procurement" },
  }),
  openedOpening({
    project: CTMAINT,
    postedAt: "2026-05-25T09:00:00+08:00",
    bidDeadline: "2026-06-16T10:00:00+08:00",
    openingAt: "2026-06-16T10:30:00+08:00",
    openedAt: OPENED_AT.ctmaint,
    observers: [VILLAREAL("2026-06-16T10:08:00+08:00")],
    video: { required: true, reference: "BAC-VID-2026-0616-01 (BAC Secretariat NAS; file hash recorded)" },
  }),
  openedOpening({
    project: OXYGEN,
    postedAt: "2025-11-24T09:00:00+08:00",
    bidDeadline: "2025-12-15T10:00:00+08:00",
    openingAt: "2025-12-15T10:30:00+08:00",
    openedAt: OPENED_AT.oxygen,
    absent: { "bac-navarro": "On official business — PhilGEPS training, Manila" },
    observers: [VILLAREAL("2025-12-15T10:06:00+08:00"), TAN("2025-12-15T10:15:00+08:00")],
    video: { required: true, reference: "BAC-VID-2025-1215-01 (BAC Secretariat NAS; file hash recorded)" },
  }),
  openedOpening({
    project: REAGENTS,
    postedAt: "2025-11-17T09:00:00+08:00",
    bidDeadline: "2025-12-09T10:00:00+08:00",
    openingAt: "2025-12-09T10:30:00+08:00",
    openedAt: OPENED_AT.reagents,
    observers: [VILLAREAL("2025-12-09T10:04:00+08:00")],
    video: { required: true, reference: "BAC-VID-2025-1209-01 (BAC Secretariat NAS; file hash recorded)" },
    readingRemarks: { "sup-bicoldx": "Price schedule total differs from bid form; referred to the TWG" },
  }),
  {
    id: "bop-2026-010",
    status: "failed",
    activityId: "act-2026-010",
    activityRef: ICUBEDS.activityRef ?? "",
    projectKey: ICUBEDS.key,
    title: ICUBEDS.title,
    officeId: ICUBEDS.officeId,
    abc: ICUBEDS.abc,
    modeLabel: ICUBEDS.modeLabel ?? "Competitive Bidding",
    bidDeadline: "2026-08-18T10:00:00+08:00",
    openingAt: "2026-08-18T10:30:00+08:00",
    venue: OPENING_VENUE,
    attendance: attendance({ "bac-navarro": "On official business — site inspection, Daraga annex" }),
    observers: [VILLAREAL("2026-08-18T10:07:00+08:00")],
    video: { required: true, reference: "BAC-VID-2026-0818-01 (BAC Secretariat NAS; file hash recorded)" },
    receivedCount: 0,
    intakeClosedAt: "2026-08-18T10:00:00+08:00",
    failedAt: "2026-08-18T10:45:00+08:00",
    failureReason:
      "No bids were received by the 18 Aug 2026, 10:00 AM deadline. The BAC declares a failure of bidding; the BAC Secretariat will review the ABC and the specifications with the Nursing Service before re-bidding.",
    documents: [
      documentRef("doc-bop010-1", "Certification of No Submissions — BRHMC-CB-2026-010.pdf", "Certification", "2026-08-18T10:05:00+08:00", "Carmela De Guzman", { sizeKb: 118 }),
      documentRef("doc-bop010-2", "Minutes — Declaration of Failure of Bidding, 18 Aug 2026.pdf", "Minutes of opening", "2026-08-18T15:30:00+08:00", "Carmela De Guzman", { sizeKb: 402 }),
    ],
    history: [
      h("his-bop010-1", "2026-07-27T09:00:00+08:00", "u-deguzman", "Opening scheduled with the posting of the Invitation to Bid", { to: "scheduled" }),
      h("his-bop010-2", "2026-08-18T10:00:00+08:00", "u-deguzman", "Close bid intake", { code: "close_intake", from: "scheduled", to: "intake_closed", note: "No sealed submissions were received by the deadline." }),
      h("his-bop010-3", "2026-08-18T10:07:00+08:00", "u-deguzman", "Recorded observer attendance: Nestor Villareal (Bicol Citizens for Good Governance (CSO))"),
      h("his-bop010-4", "2026-08-18T10:20:00+08:00", "u-deguzman", "Recorded BAC attendance (4 of 5 present)"),
      h("his-bop010-5", "2026-08-18T10:45:00+08:00", "u-bautista", "Declare failed (no bids)", {
        code: "declare_failed",
        from: "intake_closed",
        to: "failed",
        reason: "No bids were received by the 18 Aug 2026, 10:00 AM deadline. The BAC declares a failure of bidding; the BAC Secretariat will review the ABC and the specifications with the Nursing Service before re-bidding.",
      }),
    ],
    createdAt: "2026-07-27T09:00:00+08:00",
    updatedAt: "2026-08-18T10:45:00+08:00",
  },
];

/* ------------------------------------------------------------------------ */
/* Evaluations                                                               */
/* ------------------------------------------------------------------------ */

const SVP_COMPLETENESS_ITEMS: ChecklistItemDef[] = [
  { id: "svp-permit", label: "Mayor's / business permit" },
  { id: "svp-philgeps", label: "PhilGEPS registration number" },
  { id: "svp-omnibus", label: "Omnibus Sworn Statement" },
  { id: "svp-quotation", label: "Signed price quotation form" },
];

interface BidderSeed {
  submissionId: string;
  completenessAt: string;
  completenessBy?: string;
  completeness?: "complete" | "incomplete";
  missing?: string[];
  completenessNotes?: string;
  specs: string;
  technical: ItemResult;
  techItems?: Record<string, { result: ItemResult; note?: string }>;
  techDefault?: ItemResult;
  techAt?: string;
  techBy?: string;
  financial?: { at: string; by?: string; corrections?: FinancialCorrection[]; notes?: string };
}

function evalBidder(seed: BidderSeed): EvaluationBidder {
  const item = submissionById(seed.submissionId);
  const amount = item.bidAmount ?? "0.00";
  const specs = SPEC_TEMPLATES[seed.specs] ?? [];
  const defaultResult = seed.techDefault ?? (seed.technical === "pending" ? "pending" : "pass");
  const corrections = seed.financial?.corrections ?? [];

  return {
    submissionId: item.id,
    supplierId: item.supplierId,
    receiptNo: item.receiptNo,
    amountAsRead: amount,
    bidSecurity: item.bidSecurity,
    completeness: {
      result: seed.completeness ?? "complete",
      missing: seed.missing ?? [],
      notes: seed.completenessNotes,
      recordedBy: userName(seed.completenessBy ?? "u-deguzman"),
      recordedAt: seed.completenessAt,
    },
    technical: {
      result: seed.technical,
      items: specs.map((spec) => ({ specId: spec.id, result: seed.techItems?.[spec.id]?.result ?? defaultResult, note: seed.techItems?.[spec.id]?.note })),
      recordedBy: seed.techAt ? userName(seed.techBy ?? "u-reyes") : undefined,
      recordedAt: seed.techAt,
      version: 1,
    },
    financial: seed.financial
      ? {
          calculatedAmount: sumAmounts([amount, ...corrections.map((correction) => correction.amount)]),
          corrections,
          notes: seed.financial.notes,
          recordedBy: userName(seed.financial.by ?? "u-reyes"),
          recordedAt: seed.financial.at,
        }
      : { corrections: [] },
  };
}

function rankingOf(entries: Array<[string, RankingEntry["postQual"]]>, bidders: EvaluationBidder[]): RankingEntry[] {
  return entries.map(([submissionId, postQual], index) => {
    const bidder = bidders.find((candidate) => candidate.submissionId === submissionId);

    return { rank: index + 1, submissionId, supplierId: bidder?.supplierId ?? "", calculatedAmount: bidder?.financial.calculatedAmount ?? "0.00", postQual };
  });
}

interface RankedEvalSeed {
  project: SpineProject;
  openedAt: string;
  bidders: EvaluationBidder[];
  completenessItems?: ChecklistItemDef[];
  milestones: { completenessClosed: string; technicalSubmitted: string; completed: string; abstract: string; ranked: string };
  ranking: Array<[string, RankingEntry["postQual"]]>;
  extraHistory?: HistoryEntry[];
}

function rankedEvaluation(seed: RankedEvalSeed): BidEvaluation {
  const { project, milestones } = seed;
  const suffix = project.activityId?.replace("act-", "") ?? project.key;
  const abstractNo = `BA-${suffix}`;
  const history: HistoryEntry[] = [
    h(`his-bev${suffix}-1`, seed.openedAt, "u-deguzman", "Evaluation opened after the authorised bid opening", { to: "completeness" }),
    h(`his-bev${suffix}-2`, milestones.completenessClosed, "u-deguzman", "Close completeness check", { code: "close_completeness", from: "completeness", to: "technical" }),
    h(`his-bev${suffix}-3`, milestones.technicalSubmitted, "u-reyes", "Submit technical results", { code: "submit_technical", from: "technical", to: "financial" }),
    h(`his-bev${suffix}-4`, milestones.completed, "u-bautista", "Complete evaluation", { code: "complete_evaluation", from: "financial", to: "completed" }),
    h(`his-bev${suffix}-5`, milestones.abstract, "u-deguzman", `Generated Bid Abstract ${abstractNo}`),
    h(`his-bev${suffix}-6`, milestones.ranked, "u-bautista", "Record ranking", { code: "record_ranking", from: "completed", to: "ranked", note: "Lowest calculated responsive bid ranked first." }),
    ...(seed.extraHistory ?? []),
  ].sort((a, b) => a.at.localeCompare(b.at));

  return {
    id: `bev-${suffix}`,
    status: "ranked",
    activityId: project.activityId ?? "",
    activityRef: project.activityRef ?? "",
    projectKey: project.key,
    title: project.title,
    officeId: project.officeId,
    abc: project.abc,
    modeLabel: project.modeLabel ?? "Competitive Bidding",
    openedAt: seed.openedAt,
    twgMemberIds: ["u-reyes"],
    twgMembers: TWG_NAMES[project.key] ?? [],
    specifications: SPEC_TEMPLATES[project.key] ?? [],
    completenessItems: seed.completenessItems ?? COMPLETENESS_ITEMS,
    bidders: seed.bidders,
    abstractNo,
    abstractGeneratedAt: milestones.abstract,
    abstractGeneratedBy: "Carmela De Guzman",
    ranking: rankingOf(seed.ranking, seed.bidders),
    rankedAt: milestones.ranked,
    rankedBy: "Dr. Eduardo Bautista",
    documents: [
      documentRef(`doc-bev${suffix}-1`, `TWG Evaluation Report — ${project.activityRef}.pdf`, "TWG report", milestones.technicalSubmitted, "Mark Anthony Reyes", { sizeKb: 884 }),
      documentRef(`doc-bev${suffix}-2`, `Bid Abstract ${abstractNo} (as calculated).pdf`, "Bid Abstract", milestones.abstract, "Carmela De Guzman", { sizeKb: 256 }),
    ],
    history,
    createdAt: seed.openedAt,
    updatedAt: lastAt(history, seed.openedAt),
  };
}

const HEMA_BIDDERS: EvaluationBidder[] = [
  evalBidder({
    submissionId: "bsub-2026-012-01",
    completenessAt: "2026-09-03T14:40:00+08:00",
    specs: "hema",
    technical: "pass",
    techItems: { "hema-service": { result: "pass", note: "Service centre in Naga City; 3-hour response committed in writing." } },
    techAt: "2026-09-09T16:20:00+08:00",
  }),
  evalBidder({
    submissionId: "bsub-2026-012-02",
    completenessAt: "2026-09-03T14:40:00+08:00",
    specs: "hema",
    technical: "pending",
    techDefault: "pass",
    techItems: {
      "hema-lis": { result: "pending", note: "Awaiting the LIS interface certificate requested on 10 Sep 2026." },
      "hema-service": { result: "pending" },
      "hema-warranty": { result: "pending" },
    },
    techAt: "2026-09-10T15:05:00+08:00",
  }),
  evalBidder({
    submissionId: "bsub-2026-012-03",
    completenessAt: "2026-09-03T14:40:00+08:00",
    specs: "hema",
    technical: "fail",
    techItems: { "hema-throughput": { result: "fail", note: "Offered model is rated 60 samples per hour (CBC + DIFF) in the manufacturer's brochure, below the 80 samples per hour minimum." } },
    techAt: "2026-09-08T11:20:00+08:00",
  }),
];

const LINEN_BIDDERS: EvaluationBidder[] = [
  evalBidder({ submissionId: "bsub-2026-008-02", completenessAt: "2026-06-23T14:30:00+08:00", specs: "linen", technical: "pass", techAt: "2026-08-14T15:00:00+08:00", financial: { at: "2026-08-18T11:00:00+08:00" } }),
  evalBidder({
    submissionId: "bsub-2026-008-01",
    completenessAt: "2026-06-23T14:30:00+08:00",
    specs: "linen",
    technical: "pass",
    techItems: { "lin-shrink": { result: "pass", note: "Test report: 2.1% shrinkage after 5 washes." } },
    techAt: "2026-08-14T15:00:00+08:00",
    financial: { at: "2026-08-18T11:00:00+08:00" },
  }),
  evalBidder({
    submissionId: "bsub-2026-008-03",
    completenessAt: "2026-06-23T14:30:00+08:00",
    specs: "linen",
    technical: "pass",
    techAt: "2026-08-14T15:00:00+08:00",
    financial: {
      at: "2026-08-18T11:00:00+08:00",
      corrections: [{ id: "cor-008-03-1", description: "Item 3, patient gowns (600 pcs): ₱412.00 × 600 = ₱247,200.00; the bid form showed ₱244,800.00", amount: "2400.00" }],
    },
  }),
];

const SURGICAL_BIDDERS: EvaluationBidder[] = [
  evalBidder({
    submissionId: "bsub-2026-009-01",
    completenessAt: "2026-07-07T14:50:00+08:00",
    specs: "surgical",
    technical: "pass",
    techAt: "2026-07-14T16:30:00+08:00",
    financial: {
      at: "2026-07-21T10:30:00+08:00",
      corrections: [{ id: "cor-009-01-1", description: "Item 12, needle holders (20 pcs): ₱1,250.00 × 20 = ₱25,000.00; the price schedule showed ₱27,500.00", amount: "-2500.00" }],
    },
  }),
  evalBidder({
    submissionId: "bsub-2026-009-02",
    completenessAt: "2026-07-07T14:50:00+08:00",
    specs: "surgical",
    technical: "fail",
    techItems: { "srg-material": { result: "fail", note: "No mill certificate; the bid states “surgical-grade steel” without the AISI 410/420 grade." } },
    techAt: "2026-07-14T16:30:00+08:00",
  }),
  evalBidder({ submissionId: "bsub-2026-009-03", completenessAt: "2026-07-07T14:50:00+08:00", specs: "surgical", technical: "pass", techAt: "2026-07-14T16:30:00+08:00", financial: { at: "2026-07-21T10:30:00+08:00" } }),
];

const PPE_BIDDERS: EvaluationBidder[] = ["bsub-2026-031-01", "bsub-2026-031-02", "bsub-2026-031-03"].map((submissionId) =>
  evalBidder({ submissionId, completenessAt: "2026-08-27T15:10:00+08:00", specs: "ppe", technical: "pass", techAt: "2026-08-28T15:00:00+08:00", financial: { at: "2026-08-28T16:30:00+08:00" } }),
);

const CT_BIDDERS: EvaluationBidder[] = ["bsub-2026-007-01", "bsub-2026-007-02"].map((submissionId) =>
  evalBidder({ submissionId, completenessAt: "2026-06-16T14:20:00+08:00", specs: "ctmaint", technical: "pass", techAt: "2026-06-26T14:00:00+08:00", financial: { at: "2026-07-03T10:00:00+08:00" } }),
);

const OXYGEN_BIDDERS: EvaluationBidder[] = [
  evalBidder({ submissionId: "bsub-2026-001-01", completenessAt: "2025-12-15T14:00:00+08:00", specs: "oxygen", technical: "pass", techAt: "2025-12-22T15:30:00+08:00", financial: { at: "2025-12-29T10:00:00+08:00" } }),
  evalBidder({
    submissionId: "bsub-2026-001-02",
    completenessAt: "2025-12-15T14:00:00+08:00",
    specs: "oxygen",
    technical: "fail",
    techItems: { "oxy-tank": { result: "fail", note: "The bid offers cylinder supply only; no liquid oxygen tank is provided on loan." } },
    techAt: "2025-12-22T15:30:00+08:00",
  }),
];

const REAGENT_BIDDERS: EvaluationBidder[] = [
  evalBidder({
    submissionId: "bsub-2026-002-01",
    completenessAt: "2025-12-09T14:10:00+08:00",
    specs: "reagents",
    technical: "pass",
    techAt: "2025-12-15T14:00:00+08:00",
    financial: {
      at: "2025-12-18T11:00:00+08:00",
      corrections: [{ id: "cor-002-01-1", description: "Item 7, HbA1c reagent (25 kits): ₱4,900.00 × 25 = ₱122,500.00; the price schedule showed ₱125,000.00", amount: "-2500.00" }],
    },
  }),
  evalBidder({ submissionId: "bsub-2026-002-02", completenessAt: "2025-12-09T14:10:00+08:00", specs: "reagents", technical: "pass", techAt: "2025-12-15T14:00:00+08:00", financial: { at: "2025-12-18T11:00:00+08:00" } }),
];

export const BID_EVALUATIONS: BidEvaluation[] = [
  {
    id: "bev-2026-012",
    status: "technical",
    activityId: "act-2026-012",
    activityRef: HEMA.activityRef ?? "",
    projectKey: HEMA.key,
    title: HEMA.title,
    officeId: HEMA.officeId,
    abc: HEMA.abc,
    modeLabel: HEMA.modeLabel ?? "Competitive Bidding",
    openedAt: OPENED_AT.hema,
    twgMemberIds: ["u-reyes"],
    twgMembers: TWG_NAMES.hema,
    dueAt: "2026-09-17T17:00:00+08:00",
    specifications: SPEC_TEMPLATES.hema,
    completenessItems: COMPLETENESS_ITEMS,
    bidders: HEMA_BIDDERS,
    documents: [
      documentRef("doc-bev012-1", "Abstract of Bids as Read — BRHMC-CB-2026-012.pdf", "Abstract as read", "2026-09-03T15:00:00+08:00", "Carmela De Guzman", { sizeKb: 262 }),
      documentRef("doc-bev012-2", "TWG Technical Evaluation Worksheet — Hematology Analyzer.xlsx", "TWG worksheet", "2026-09-10T15:05:00+08:00", "Mark Anthony Reyes", { status: "draft", sizeKb: 148 }),
      documentRef("doc-bev012-3", "Request for LIS Interface Certificate — Mayon Medical.pdf", "Clarification request", "2026-09-10T15:20:00+08:00", "Mark Anthony Reyes", { sizeKb: 96 }),
    ],
    history: [
      h("his-bev012-1", "2026-09-03T10:36:00+08:00", "u-deguzman", "Evaluation opened after the authorised bid opening", { to: "completeness" }),
      h("his-bev012-2", "2026-09-03T14:40:00+08:00", "u-deguzman", "Recorded completeness findings — all 3 bids complete"),
      h("his-bev012-3", "2026-09-03T15:10:00+08:00", "u-deguzman", "Close completeness check", { code: "close_completeness", from: "completeness", to: "technical" }),
      h("his-bev012-4", "2026-09-08T11:20:00+08:00", "u-reyes", "Recorded technical results — Tabaco Medical Equipment Center: non-responsive", { note: "Throughput 60 samples per hour against the 80 samples per hour minimum." }),
      h("his-bev012-5", "2026-09-09T16:20:00+08:00", "u-reyes", "Recorded technical results — Bicol Diagnostics Solutions, Inc.: passed every specification"),
      h("his-bev012-6", "2026-09-10T15:05:00+08:00", "u-reyes", "Recorded partial technical results — Mayon Medical Supplies Corporation (6 of 9 specifications)", { note: "LIS interface certificate requested from the bidder." }),
    ],
    createdAt: "2026-09-03T10:36:00+08:00",
    updatedAt: "2026-09-10T15:05:00+08:00",
  },
  rankedEvaluation({
    project: LINEN,
    openedAt: OPENED_AT.linen,
    bidders: LINEN_BIDDERS,
    milestones: { completenessClosed: "2026-06-23T15:30:00+08:00", technicalSubmitted: "2026-08-14T15:30:00+08:00", completed: "2026-08-19T10:00:00+08:00", abstract: "2026-08-20T11:00:00+08:00", ranked: "2026-08-21T14:00:00+08:00" },
    ranking: [
      ["bsub-2026-008-02", "failed"],
      ["bsub-2026-008-01", "in_progress"],
      ["bsub-2026-008-03", "not_started"],
    ],
    extraHistory: [
      h("his-bev008-t1", "2026-07-02T10:00:00+08:00", "u-reyes", "Fabric samples sent for independent shrinkage and colour-fastness testing", { note: "Test results expected in five to six weeks." }),
      h("his-bev008-p1", "2026-09-04T16:15:00+08:00", "u-bautista", "Rank 1 failed post-qualification — Legazpi Hospital Linens and Garments Co.", { note: "Next-ranked bidder moved to post-qualification." }),
      h("his-bev008-p2", "2026-09-04T16:16:00+08:00", "u-bautista", "Post-qualification of rank 2 started — Isarog Biomedical Trading"),
    ],
  }),
  rankedEvaluation({
    project: SURGICAL,
    openedAt: OPENED_AT.surgical,
    bidders: SURGICAL_BIDDERS,
    milestones: { completenessClosed: "2026-07-07T15:20:00+08:00", technicalSubmitted: "2026-07-14T17:00:00+08:00", completed: "2026-07-24T10:00:00+08:00", abstract: "2026-07-27T11:00:00+08:00", ranked: "2026-07-30T14:00:00+08:00" },
    ranking: [
      ["bsub-2026-009-01", "passed"],
      ["bsub-2026-009-03", "not_started"],
    ],
    extraHistory: [h("his-bev009-x1", "2026-07-29T16:05:00+08:00", "u-bautista", "Protest PRT-2026-001 resolved (denied) — ranking may be recorded")],
  }),
  rankedEvaluation({
    project: PPE,
    openedAt: OPENED_AT.ppe,
    bidders: PPE_BIDDERS,
    completenessItems: SVP_COMPLETENESS_ITEMS,
    milestones: { completenessClosed: "2026-08-27T15:20:00+08:00", technicalSubmitted: "2026-08-28T15:15:00+08:00", completed: "2026-08-31T09:30:00+08:00", abstract: "2026-08-31T10:30:00+08:00", ranked: "2026-08-31T11:00:00+08:00" },
    ranking: [
      ["bsub-2026-031-01", "passed"],
      ["bsub-2026-031-02", "not_started"],
      ["bsub-2026-031-03", "not_started"],
    ],
  }),
  rankedEvaluation({
    project: CTMAINT,
    openedAt: OPENED_AT.ctmaint,
    bidders: CT_BIDDERS,
    milestones: { completenessClosed: "2026-06-16T15:00:00+08:00", technicalSubmitted: "2026-06-26T14:30:00+08:00", completed: "2026-07-06T10:00:00+08:00", abstract: "2026-07-07T10:00:00+08:00", ranked: "2026-07-08T14:00:00+08:00" },
    ranking: [
      ["bsub-2026-007-01", "passed"],
      ["bsub-2026-007-02", "not_started"],
    ],
  }),
  rankedEvaluation({
    project: OXYGEN,
    openedAt: OPENED_AT.oxygen,
    bidders: OXYGEN_BIDDERS,
    milestones: { completenessClosed: "2025-12-15T14:30:00+08:00", technicalSubmitted: "2025-12-22T16:00:00+08:00", completed: "2025-12-29T11:00:00+08:00", abstract: "2025-12-29T14:00:00+08:00", ranked: "2026-01-05T10:00:00+08:00" },
    ranking: [["bsub-2026-001-01", "passed"]],
  }),
  rankedEvaluation({
    project: REAGENTS,
    openedAt: OPENED_AT.reagents,
    bidders: REAGENT_BIDDERS,
    milestones: { completenessClosed: "2025-12-09T14:40:00+08:00", technicalSubmitted: "2025-12-15T14:30:00+08:00", completed: "2025-12-19T10:00:00+08:00", abstract: "2025-12-19T14:00:00+08:00", ranked: "2025-12-22T10:00:00+08:00" },
    ranking: [
      ["bsub-2026-002-01", "passed"],
      ["bsub-2026-002-02", "not_started"],
    ],
  }),
];

/* ------------------------------------------------------------------------ */
/* Post-qualifications                                                       */
/* ------------------------------------------------------------------------ */

interface PassedPostQualSeed {
  project: SpineProject;
  submissionId: string;
  calculatedAmount: string;
  noticeSentAt: string;
  documentsDueAt: string;
  findingsAt: string;
  decidedAt: string;
  site: { date: string; location: string; findings: string };
}

function passedPostQual(seed: PassedPostQualSeed): PostQualification {
  const { project } = seed;
  const suffix = project.activityId?.replace("act-", "") ?? project.key;
  const item = submissionById(seed.submissionId);
  const allPassed = Object.fromEntries(postQualChecklist().map((entry) => [entry.id, { result: "pass" as const }]));
  const history: HistoryEntry[] = [
    h(`his-bpq${suffix}-1`, seed.noticeSentAt, "u-deguzman", "Notice of post-qualification sent to the bidder", { to: "in_progress", note: "Tracked by staff — not transmitted by the system." }),
    h(`his-bpq${suffix}-2`, seed.site.date, "u-reyes", "Site and stock verification conducted", { note: seed.site.findings }),
    h(`his-bpq${suffix}-3`, seed.findingsAt, "u-reyes", "Submit findings to the BAC Chair", { code: "submit_findings", from: "in_progress", to: "for_decision" }),
    h(`his-bpq${suffix}-4`, seed.decidedAt, "u-bautista", "Declare passed", { code: "pass", from: "for_decision", to: "passed" }),
  ];

  return {
    id: `bpq-${suffix}-1`,
    status: "passed",
    activityId: project.activityId ?? "",
    activityRef: project.activityRef ?? "",
    projectKey: project.key,
    title: project.title,
    officeId: project.officeId,
    evaluationId: `bev-${suffix}`,
    submissionId: seed.submissionId,
    supplierId: item.supplierId,
    rank: 1,
    calculatedAmount: seed.calculatedAmount,
    noticeSentAt: seed.noticeSentAt,
    documentsDueAt: seed.documentsDueAt,
    twgLeadId: "u-reyes",
    checklist: postQualChecklist(allPassed),
    siteVisit: seed.site,
    decidedAt: seed.decidedAt,
    decidedBy: "Dr. Eduardo Bautista",
    documents: [
      documentRef(`doc-bpq${suffix}-1`, `Post-Qualification Report — ${supplierById(item.supplierId)?.tradeName ?? item.supplierId}.pdf`, "Post-qualification report", seed.findingsAt, "Mark Anthony Reyes", { sizeKb: 540 }),
    ],
    history,
    createdAt: seed.noticeSentAt,
    updatedAt: seed.decidedAt,
  };
}

const LEGAZPI_FAIL_REASON =
  "Post-disqualified: the Mayor's Permit presented (Legazpi City Permit No. 2025-04418) expired on 30 June 2026, and no renewed permit was submitted within the post-qualification period despite the TWG's written request of 27 Aug 2026.";

export const POST_QUALIFICATIONS: PostQualification[] = [
  {
    id: "bpq-2026-008-2",
    status: "in_progress",
    activityId: "act-2026-008",
    activityRef: LINEN.activityRef ?? "",
    projectKey: LINEN.key,
    title: LINEN.title,
    officeId: LINEN.officeId,
    evaluationId: "bev-2026-008",
    submissionId: "bsub-2026-008-01",
    supplierId: "sup-isarog",
    rank: 2,
    calculatedAmount: "1078450.00",
    noticeSentAt: "2026-09-07T09:00:00+08:00",
    documentsDueAt: "2026-09-14T17:00:00+08:00",
    twgLeadId: "u-reyes",
    checklist: postQualChecklist({
      "pq-permit": { result: "pass", note: "Naga City Mayor's Permit No. 2026-11275, valid until 31 Dec 2026." },
      "pq-registration": { result: "pass", note: "DTI business name registration verified online." },
      "pq-taxclearance": { result: "pass" },
      "pq-philgeps": { result: "pass" },
      "pq-ongoing": { result: "pass", note: "Two ongoing contracts confirmed with Naga City General Hospital." },
      "pq-conformity": { result: "pass", note: "Fabric samples already tested during technical evaluation." },
      "pq-authority": { result: "pass", note: "Distributorship certificate from the textile mill presented." },
    }),
    documents: [
      documentRef("doc-bpq008-2-1", "Notice of Post-Qualification — Isarog Biomedical Trading.pdf", "Notice", "2026-09-07T09:00:00+08:00", "Carmela De Guzman", { sizeKb: 88 }),
      documentRef("doc-bpq008-2-2", "Mayor's Permit 2026 — Naga City.pdf", "Mayor's permit", "2026-09-09T10:40:00+08:00", "Maricel Obien (supplier)", { sizeKb: 312, expiresAt: "2026-12-31", status: "approved" }),
      documentRef("doc-bpq008-2-3", "BIR Tax Clearance — Isarog Biomedical Trading.pdf", "Tax clearance", "2026-09-09T10:42:00+08:00", "Maricel Obien (supplier)", { sizeKb: 205, expiresAt: "2027-03-18", status: "approved" }),
      documentRef("doc-bpq008-2-4", "Audited Financial Statements 2025.pdf", "Financial statements", "2026-09-10T14:15:00+08:00", "Maricel Obien (supplier)", { sizeKb: 1480, status: "pending_review" }),
    ],
    history: [
      h("his-bpq008-2-1", "2026-09-04T16:16:00+08:00", "u-bautista", "Post-qualification opened for the next-ranked bidder (rank 2)", { to: "in_progress", note: "Rank 1 bidder failed post-qualification on 4 Sep 2026." }),
      h("his-bpq008-2-2", "2026-09-07T09:00:00+08:00", "u-deguzman", "Notice of post-qualification sent to the bidder", { note: "Tracked by staff — not transmitted by the system. Documents due 14 Sep 2026." }),
      h("his-bpq008-2-3", "2026-09-10T16:30:00+08:00", "u-reyes", "Updated post-qualification findings (7 of 12 items assessed)"),
    ],
    createdAt: "2026-09-04T16:16:00+08:00",
    updatedAt: "2026-09-10T16:30:00+08:00",
  },
  {
    id: "bpq-2026-008-1",
    status: "failed",
    activityId: "act-2026-008",
    activityRef: LINEN.activityRef ?? "",
    projectKey: LINEN.key,
    title: LINEN.title,
    officeId: LINEN.officeId,
    evaluationId: "bev-2026-008",
    submissionId: "bsub-2026-008-02",
    supplierId: "sup-legazpilinen",
    rank: 1,
    calculatedAmount: "1036800.00",
    noticeSentAt: "2026-08-21T15:00:00+08:00",
    documentsDueAt: "2026-08-26T17:00:00+08:00",
    twgLeadId: "u-reyes",
    checklist: postQualChecklist({
      "pq-permit": { result: "fail", note: "Legazpi City Mayor's Permit No. 2025-04418 expired 30 Jun 2026. Renewal not presented despite the written request of 27 Aug 2026." },
      "pq-registration": { result: "pass" },
      "pq-taxclearance": { result: "pass" },
      "pq-philgeps": { result: "pass" },
      "pq-ongoing": { result: "pass" },
      "pq-slcc": { result: "pass" },
      "pq-conformity": { result: "pass" },
      "pq-authority": { result: "pass", note: "Manufacturer — own sewing plant in Barangay Bitano." },
      "pq-afs": { result: "pass" },
      "pq-nfcc": { result: "pass" },
      "pq-site": { result: "pass", note: "Plant visited 27 Aug 2026; stock of cotton fabric sufficient for the order." },
      "pq-references": { result: "pass" },
    }),
    siteVisit: { date: "2026-08-27T09:30:00+08:00", location: "Purok 3, Barangay Bitano, Legazpi City", findings: "Sewing plant operational with 18 machines; fabric stock sufficient. The Mayor's Permit displayed at the premises was the 2025 permit." },
    decidedAt: "2026-09-04T16:10:00+08:00",
    decidedBy: "Dr. Eduardo Bautista",
    decisionReason: LEGAZPI_FAIL_REASON,
    documents: [
      documentRef("doc-bpq008-1-1", "Mayor's Permit 2025 — Legazpi City.pdf", "Mayor's permit", "2026-08-25T13:20:00+08:00", "Luzviminda Ranola (supplier)", { sizeKb: 298, expiresAt: "2026-06-30", status: "rejected" }),
      documentRef("doc-bpq008-1-2", "TWG Request for Renewed Permit — 27 Aug 2026.pdf", "Clarification request", "2026-08-27T15:00:00+08:00", "Mark Anthony Reyes", { sizeKb: 74 }),
      documentRef("doc-bpq008-1-3", "Post-Qualification Report — LHL Garments.pdf", "Post-qualification report", "2026-09-01T15:00:00+08:00", "Mark Anthony Reyes", { sizeKb: 566 }),
      documentRef("doc-bpq008-1-4", "Notice of Post-Disqualification — LHL Garments.pdf", "Notice", "2026-09-07T09:00:00+08:00", "Carmela De Guzman", { sizeKb: 91 }),
    ],
    history: [
      h("his-bpq008-1-1", "2026-08-21T15:00:00+08:00", "u-deguzman", "Notice of post-qualification sent to the bidder", { to: "in_progress", note: "Tracked by staff — not transmitted by the system." }),
      h("his-bpq008-1-2", "2026-08-27T09:30:00+08:00", "u-reyes", "Site and stock verification conducted", { note: "Permit on display was the 2025 permit; written request for the renewed permit issued." }),
      h("his-bpq008-1-3", "2026-09-01T15:00:00+08:00", "u-reyes", "Submit findings to the BAC Chair", { code: "submit_findings", from: "in_progress", to: "for_decision" }),
      h("his-bpq008-1-4", "2026-09-04T16:10:00+08:00", "u-bautista", "Declare failed", { code: "fail", from: "for_decision", to: "failed", reason: LEGAZPI_FAIL_REASON }),
      h("his-bpq008-1-5", "2026-09-07T09:00:00+08:00", "u-deguzman", "Notice of post-disqualification issued to the bidder", { note: "Tracked by staff — not transmitted by the system." }),
    ],
    createdAt: "2026-08-21T15:00:00+08:00",
    updatedAt: "2026-09-07T09:00:00+08:00",
  },
  passedPostQual({
    project: SURGICAL,
    submissionId: "bsub-2026-009-01",
    calculatedAmount: "2087400.00",
    noticeSentAt: "2026-07-30T15:00:00+08:00",
    documentsDueAt: "2026-08-04T17:00:00+08:00",
    findingsAt: "2026-08-10T16:00:00+08:00",
    decidedAt: "2026-08-12T11:00:00+08:00",
    site: { date: "2026-08-06T10:00:00+08:00", location: "88 Shaw Boulevard, Pasig City (virtual walk-through and warehouse inventory)", findings: "Instrument sets in stock; mill certificates matched the offered lots." },
  }),
  passedPostQual({
    project: PPE,
    submissionId: "bsub-2026-031-01",
    calculatedAmount: "912500.00",
    noticeSentAt: "2026-08-31T13:00:00+08:00",
    documentsDueAt: "2026-09-02T17:00:00+08:00",
    findingsAt: "2026-09-02T10:00:00+08:00",
    decidedAt: "2026-09-02T15:00:00+08:00",
    site: { date: "2026-09-01T14:00:00+08:00", location: "44 Magsaysay Avenue, Naga City", findings: "N95 and gown stocks verified against the quotation quantities." },
  }),
  passedPostQual({
    project: CTMAINT,
    submissionId: "bsub-2026-007-01",
    calculatedAmount: "1398000.00",
    noticeSentAt: "2026-07-08T15:00:00+08:00",
    documentsDueAt: "2026-07-13T17:00:00+08:00",
    findingsAt: "2026-07-22T16:00:00+08:00",
    decidedAt: "2026-07-24T10:00:00+08:00",
    site: { date: "2026-07-16T09:00:00+08:00", location: "Ziga Avenue, Tabaco City", findings: "Service workshop and two OEM-trained engineers verified; spare-parts stock sighted." },
  }),
  passedPostQual({
    project: OXYGEN,
    submissionId: "bsub-2026-001-01",
    calculatedAmount: "5988000.00",
    noticeSentAt: "2026-01-05T11:00:00+08:00",
    documentsDueAt: "2026-01-08T17:00:00+08:00",
    findingsAt: "2026-01-08T15:00:00+08:00",
    decidedAt: "2026-01-09T10:00:00+08:00",
    site: { date: "2026-01-07T09:00:00+08:00", location: "Km 7 National Highway, Barangay Bañag, Daraga", findings: "Air separation plant and cylinder filling station operational; FDA licence displayed." },
  }),
  passedPostQual({
    project: REAGENTS,
    submissionId: "bsub-2026-002-01",
    calculatedAmount: "3118750.00",
    noticeSentAt: "2025-12-22T11:00:00+08:00",
    documentsDueAt: "2025-12-29T17:00:00+08:00",
    findingsAt: "2026-01-02T15:00:00+08:00",
    decidedAt: "2026-01-05T10:00:00+08:00",
    site: { date: "2025-12-29T10:00:00+08:00", location: "2F Centro Business Park, Panganiban Drive, Naga City", findings: "Cold-chain storage (2–8 °C) with temperature logging verified." },
  }),
];

/* ------------------------------------------------------------------------ */
/* Protests and motions for reconsideration                                  */
/* ------------------------------------------------------------------------ */

const SURGICAL_DENIAL =
  "The TWG verified that the bid did not include the mill certificate required under Section VII, item 1 of the Bidding Documents, which Bid Bulletin No. 1 also clarified. The requirement applied equally to all bidders; the finding of non-responsiveness is upheld and the protest is denied.";

export const BID_PROTESTS: BidProtest[] = [
  {
    id: "bpr-2026-004",
    status: "under_review",
    referenceNo: "MR-2026-004",
    kind: "motion_for_reconsideration",
    activityId: "act-2026-008",
    activityRef: LINEN.activityRef ?? "",
    title: LINEN.title,
    officeId: LINEN.officeId,
    supplierId: "sup-legazpilinen",
    contestedDecision: "Post-disqualification of the rank 1 bidder (notice dated 7 Sep 2026)",
    grounds:
      "The bidder states that it applied to renew its 2026 Mayor's Permit on 25 June 2026 and that release was delayed by the City's system migration. It attaches the official receipt of payment and asks the BAC to accept the receipt as proof of a pending renewal and to reinstate it as the Lowest Calculated Bidder.",
    filedAt: "2026-09-09T15:20:00+08:00",
    receivedBy: "Carmela De Guzman",
    documents: [
      documentRef("doc-bpr004-1", "Motion for Reconsideration — LHL Garments.pdf", "Motion for reconsideration", "2026-09-09T15:20:00+08:00", "Carmela De Guzman", { sizeKb: 402 }),
      documentRef("doc-bpr004-2", "Official Receipt — Permit Renewal Application.pdf", "Supporting evidence", "2026-09-09T15:22:00+08:00", "Carmela De Guzman", { sizeKb: 118 }),
    ],
    history: [
      h("his-bpr004-1", "2026-09-09T15:20:00+08:00", "u-deguzman", "Motion for reconsideration recorded", { to: "filed", note: "Filed within three calendar days of the notice (period pending BRHMC confirmation). Award recommendation for BRHMC-CB-2026-008 blocked." }),
      h("his-bpr004-2", "2026-09-10T09:10:00+08:00", "u-bautista", "Take up for review", { code: "take_up", from: "filed", to: "under_review", note: "Legal Unit asked for an opinion on the evidentiary value of the official receipt." }),
    ],
    createdAt: "2026-09-09T15:20:00+08:00",
    updatedAt: "2026-09-10T09:10:00+08:00",
  },
  {
    id: "bpr-2026-005",
    status: "filed",
    referenceNo: "MR-2026-005",
    kind: "motion_for_reconsideration",
    activityId: "act-2026-012",
    activityRef: HEMA.activityRef ?? "",
    title: HEMA.title,
    officeId: HEMA.officeId,
    supplierId: "sup-tabaco",
    contestedDecision: "Finding of technical non-responsiveness on throughput (notice dated 9 Sep 2026)",
    grounds:
      "The bidder states that its analyzer processes 80 samples per hour in CBC-only mode and asks the BAC to accept the CBC-only rating as compliant with the throughput specification.",
    filedAt: "2026-09-10T16:45:00+08:00",
    receivedBy: "Carmela De Guzman",
    documents: [documentRef("doc-bpr005-1", "Motion for Reconsideration — TMEC.pdf", "Motion for reconsideration", "2026-09-10T16:45:00+08:00", "Carmela De Guzman", { sizeKb: 356 })],
    history: [
      h("his-bpr005-1", "2026-09-10T16:45:00+08:00", "u-deguzman", "Motion for reconsideration recorded", { to: "filed", note: "Award recommendation for BRHMC-CB-2026-012 will be blocked until this is resolved." }),
    ],
    createdAt: "2026-09-10T16:45:00+08:00",
    updatedAt: "2026-09-10T16:45:00+08:00",
  },
  {
    id: "bpr-2026-001",
    status: "resolved",
    referenceNo: "PRT-2026-001",
    kind: "protest",
    activityId: "act-2026-009",
    activityRef: SURGICAL.activityRef ?? "",
    title: SURGICAL.title,
    officeId: SURGICAL.officeId,
    supplierId: "sup-mayon",
    contestedDecision: "Declaration of technical non-responsiveness (material certificate), after denial of the bidder's motion for reconsideration",
    grounds:
      "The bidder argues that its instrument sets are manufactured from surgical-grade stainless steel equivalent to AISI 420 and that the absence of a mill certificate is a formal defect that may be cured after opening.",
    filedAt: "2026-07-20T10:05:00+08:00",
    receivedBy: "Carmela De Guzman",
    decision: "denied",
    decisionReason: SURGICAL_DENIAL,
    resolvedAt: "2026-07-29T16:00:00+08:00",
    resolvedBy: "Dr. Eduardo Bautista",
    documents: [
      documentRef("doc-bpr001-1", "Protest — Mayon Medical Supplies.pdf", "Protest", "2026-07-20T10:05:00+08:00", "Carmela De Guzman", { sizeKb: 488 }),
      documentRef("doc-bpr001-2", "Legal Opinion on Protest PRT-2026-001.pdf", "Legal opinion", "2026-07-27T14:00:00+08:00", "Atty. Benjamin Cruz", { sizeKb: 233 }),
      documentRef("doc-bpr001-3", "Resolution on Protest PRT-2026-001.pdf", "Resolution", "2026-07-29T16:00:00+08:00", "Carmela De Guzman", { sizeKb: 190 }),
    ],
    history: [
      h("his-bpr001-1", "2026-07-20T10:05:00+08:00", "u-deguzman", "Protest recorded", { to: "filed" }),
      h("his-bpr001-2", "2026-07-21T09:00:00+08:00", "u-bautista", "Take up for review", { code: "take_up", from: "filed", to: "under_review" }),
      h("his-bpr001-3", "2026-07-27T14:00:00+08:00", "u-cruz", "Legal opinion submitted", { note: "Mill certificate is a substantive requirement of the technical specifications, not a formal defect." }),
      h("his-bpr001-4", "2026-07-29T16:00:00+08:00", "u-bautista", "Deny", { code: "deny", from: "under_review", to: "resolved", reason: SURGICAL_DENIAL }),
    ],
    createdAt: "2026-07-20T10:05:00+08:00",
    updatedAt: "2026-07-29T16:00:00+08:00",
  },
];

/* ------------------------------------------------------------------------ */
/* Notifications and audit                                                   */
/* ------------------------------------------------------------------------ */

export const BIDDING_NOTIFICATIONS: NotificationItem[] = [
  {
    id: "ntf-bid-001",
    at: "2026-09-10T16:50:00+08:00",
    title: "Motion for reconsideration filed — BRHMC-CB-2026-012",
    body: "Tabaco Medical Equipment Center filed MR-2026-005 against the technical finding on throughput. It must be resolved before any award recommendation.",
    href: `${routes.protests}?id=bpr-2026-005`,
    tone: "warning",
    module: "bidding",
    recipientRoleCodes: ["bac_chair", "bac_secretariat", "legal_officer"],
    readBy: [],
  },
  {
    id: "ntf-bid-002",
    at: "2026-09-10T11:40:00+08:00",
    title: "Sealed bid received — BRHMC-CB-2026-015",
    body: "A sealed bid was received for the Digital Radiography System Upgrade (4 active submissions). Contents stay sealed until the authorised opening on 22 Sep 2026.",
    href: routes.bidOpening("act-2026-015"),
    tone: "info",
    module: "bidding",
    recipientRoleCodes: ["bac_secretariat"],
    readBy: [],
  },
  {
    id: "ntf-bid-003",
    at: "2026-09-10T15:10:00+08:00",
    title: "Technical evaluation pending — Hematology analyzer",
    body: "Technical results for 1 bidder are still pending on BRHMC-CB-2026-012. The TWG report is due on 17 Sep 2026.",
    href: `${routes.evaluation("act-2026-012")}?tab=technical`,
    tone: "warning",
    module: "bidding",
    recipientRoleCodes: ["twg_evaluator"],
    readBy: [],
  },
  {
    id: "ntf-bid-004",
    at: "2026-09-09T15:30:00+08:00",
    title: "Motion for reconsideration filed — Hospital Linen",
    body: "Legazpi Hospital Linens and Garments Co. filed MR-2026-004 against its post-disqualification. The award recommendation for BRHMC-CB-2026-008 is blocked until it is resolved.",
    href: `${routes.protests}?id=bpr-2026-004`,
    tone: "warning",
    module: "bidding",
    recipientRoleCodes: ["bac_chair", "bac_member", "bac_secretariat"],
    readBy: [],
  },
  {
    id: "ntf-bid-005",
    at: "2026-09-07T09:05:00+08:00",
    title: "Post-qualification started — Isarog Biomedical Trading",
    body: "The rank 2 bidder on BRHMC-CB-2026-008 is now being post-qualified after rank 1 failed. Documents are due on 14 Sep 2026.",
    href: `${routes.evaluation("act-2026-008")}?tab=postqual`,
    tone: "info",
    module: "bidding",
    recipientRoleCodes: ["twg_evaluator", "bac_chair"],
    readBy: [],
  },
  {
    id: "ntf-bid-006",
    at: "2026-09-09T10:15:00+08:00",
    title: "Bid opening scheduled — 22 Sep 2026, 10:30 AM",
    body: "Digital Radiography System Upgrade (BRHMC-CB-2026-015). A quorum of the BAC is required for the authorised opening.",
    href: routes.bidOpening("act-2026-015"),
    tone: "brand",
    module: "bidding",
    recipientRoleCodes: ["bac_chair", "bac_member", "observer"],
    readBy: [],
  },
  {
    id: "ntf-bid-007",
    at: "2026-09-10T09:20:00+08:00",
    title: "Legal opinion requested — MR-2026-004",
    body: "The BAC Chairperson took up the motion for reconsideration on Hospital Linen and requested a legal opinion on the proof of permit renewal.",
    href: `${routes.protests}?id=bpr-2026-004`,
    tone: "info",
    module: "bidding",
    recipientRoleCodes: ["legal_officer"],
    readBy: [],
  },
];

export const BIDDING_AUDIT: AuditEvent[] = [
  { id: "aud-bid-001", at: "2026-09-03T10:00:00+08:00", actorId: "u-deguzman", actorName: "Carmela De Guzman", action: "bidding.opening.close_intake", entityType: "bidOpenings", entityId: "bop-2026-012", entityLabel: HEMA.title, officeId: HEMA.officeId, summary: "Close bid intake: BRHMC-CB-2026-012 (3 sealed submissions)", ipAddress: "10.20.4.21" },
  { id: "aud-bid-002", at: "2026-09-03T10:34:00+08:00", actorId: "u-bautista", actorName: "Dr. Eduardo Bautista", action: "bidding.opening.open_bids", entityType: "bidOpenings", entityId: "bop-2026-012", entityLabel: HEMA.title, officeId: HEMA.officeId, summary: "Open bids: BRHMC-CB-2026-012 — quorum 4 of 5, 2 observers, identity re-confirmed", ipAddress: "10.20.4.30" },
  { id: "aud-bid-003", at: "2026-09-08T11:20:00+08:00", actorId: "u-reyes", actorName: "Mark Anthony Reyes", action: "bidEvaluations.updated", entityType: "bidEvaluations", entityId: "bev-2026-012", entityLabel: HEMA.title, officeId: HEMA.officeId, summary: "Recorded technical results — Tabaco Medical Equipment Center: non-responsive", ipAddress: "10.20.6.44" },
  { id: "aud-bid-004", at: "2026-09-04T16:10:00+08:00", actorId: "u-bautista", actorName: "Dr. Eduardo Bautista", action: "bidding.postqual.fail", entityType: "postQualifications", entityId: "bpq-2026-008-1", entityLabel: LINEN.title, officeId: LINEN.officeId, summary: "Declare failed: Legazpi Hospital Linens and Garments Co. (rank 1)", reason: LEGAZPI_FAIL_REASON, ipAddress: "10.20.4.30" },
  { id: "aud-bid-005", at: "2026-09-09T15:20:00+08:00", actorId: "u-deguzman", actorName: "Carmela De Guzman", action: "bidProtests.created", entityType: "bidProtests", entityId: "bpr-2026-004", entityLabel: "MR-2026-004", officeId: LINEN.officeId, summary: "Recorded motion for reconsideration MR-2026-004 (Legazpi Hospital Linens and Garments Co.)", ipAddress: "10.20.4.21" },
  { id: "aud-bid-006", at: "2026-08-18T10:45:00+08:00", actorId: "u-bautista", actorName: "Dr. Eduardo Bautista", action: "bidding.opening.declare_failed", entityType: "bidOpenings", entityId: "bop-2026-010", entityLabel: ICUBEDS.title, officeId: ICUBEDS.officeId, summary: "Declare failed (no bids): BRHMC-CB-2026-010", reason: "No bids were received by the deadline.", ipAddress: "10.20.4.30" },
  { id: "aud-bid-007", at: "2026-08-21T14:00:00+08:00", actorId: "u-bautista", actorName: "Dr. Eduardo Bautista", action: "bidding.evaluation.record_ranking", entityType: "bidEvaluations", entityId: "bev-2026-008", entityLabel: LINEN.title, officeId: LINEN.officeId, summary: "Record ranking: BRHMC-CB-2026-008 (3 responsive bids)", ipAddress: "10.20.4.30" },
  { id: "aud-bid-008", at: "2026-09-10T16:45:00+08:00", actorId: "u-deguzman", actorName: "Carmela De Guzman", action: "bidProtests.created", entityType: "bidProtests", entityId: "bpr-2026-005", entityLabel: "MR-2026-005", officeId: HEMA.officeId, summary: "Recorded motion for reconsideration MR-2026-005 (Tabaco Medical Equipment Center)", ipAddress: "10.20.4.21" },
  { id: "aud-bid-009", at: "2026-07-29T16:00:00+08:00", actorId: "u-bautista", actorName: "Dr. Eduardo Bautista", action: "bidding.protest.deny", entityType: "bidProtests", entityId: "bpr-2026-001", entityLabel: "PRT-2026-001", officeId: SURGICAL.officeId, summary: "Deny: PRT-2026-001 (Mayon Medical Supplies Corporation)", reason: SURGICAL_DENIAL, ipAddress: "10.20.4.30" },
];
