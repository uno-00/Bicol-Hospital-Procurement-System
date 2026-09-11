import { formatMoney } from "@/lib/format";
import { officeName } from "@/mock/people";
import { documentRef, historyEntry as h } from "@/mock/seed-helpers";
import { SPINE, type SpineProject } from "@/mock/spine";
import type { HistoryEntry } from "@/mock/types";
import { BUDGET_STAFF, FUND_IDS, divisionOf } from "./constants";
import { PROJECT_FUND } from "./data-funds";
import { APP_ITEM_IDS } from "./data-plans";
import type { Caf, LedgerEntry, LedgerEntryType } from "./types";

/**
 * Reservation ledger and CAFs for every FY 2026 Purchase Request that reached
 * the funding stage: the SPINE projects plus the Procurement module's other
 * approved PRs (janitorial services, wristband printers, ER monitors, ECG
 * machines). Division balances: allocated − committed − reserved = available.
 */

export const ANNUAL_ALLOCATION_BY_DIVISION: Record<string, string> = {
  "off-medsvc": "alloc-2026-ms",
  "off-nursing": "alloc-2026-ns",
  "off-hopss": "alloc-2026-hopss",
  "off-finance": "alloc-2026-fs",
  "off-omcc": "alloc-2026-omcc",
};

/** What a CAF certifies: one approved Purchase Request and the plan lines it comes from. */
type FundingSource = {
  key: string;
  title: string;
  officeId: string;
  prId: string;
  prNo: string;
  ppmpItemId: string;
  appItemId: string;
  fundId: string;
  amount: string;
  requestedByName: string;
  projectKey?: string;
  cafId?: string;
  cafNo?: string;
  cafIssuedOn?: string;
};

function spineSource(project: SpineProject): FundingSource {
  return {
    key: project.key,
    title: project.title,
    officeId: project.officeId,
    prId: project.prId,
    prNo: project.prNo,
    ppmpItemId: project.ppmpItemId,
    appItemId: project.appItemId,
    fundId: PROJECT_FUND[project.key] ?? FUND_IDS.mooe,
    amount: project.abc,
    requestedByName: project.requestedByName,
    projectKey: project.key,
    cafId: project.cafId,
    cafNo: project.cafNo,
    cafIssuedOn: project.keyDates.cafIssued,
  };
}

/** Approved Purchase Requests outside the SPINE storyline that the Procurement module shows with a CAF. */
const OTHER_SOURCES: FundingSource[] = [
  {
    key: "janitorial",
    title: "Janitorial and Housekeeping Services (12 Months)",
    officeId: "off-hopss",
    prId: "pr-2026-0042",
    prNo: "PR-2026-0042",
    ppmpItemId: "fppmp-2026-hopss-03",
    appItemId: APP_ITEM_IDS["fppmp-2026-hopss-03"],
    fundId: FUND_IDS.mooe,
    amount: "3480000.00",
    requestedByName: "Arnel Pascual",
    cafId: "caf-2026-0034",
    cafNo: "CAF-2026-0034",
    cafIssuedOn: "2026-07-30",
  },
  {
    key: "wristbands",
    title: "Barcode Patient Wristband Printers and Wristbands",
    officeId: "off-nursing",
    prId: "pr-2026-0040",
    prNo: "PR-2026-0040",
    ppmpItemId: "fppmp-2026-nur-06",
    appItemId: APP_ITEM_IDS["fppmp-2026-nur-06"],
    fundId: FUND_IDS.rhi,
    amount: "860000.00",
    requestedByName: "Grace Umali, RN",
    cafId: "caf-2026-0037",
    cafNo: "CAF-2026-0037",
    cafIssuedOn: "2026-08-20",
  },
  {
    key: "monitors",
    title: "Multi-Parameter Patient Monitors (6 Units) for the Emergency Room",
    officeId: "off-nursing",
    prId: "pr-2026-0045",
    prNo: "PR-2026-0045",
    ppmpItemId: "fppmp-2026-nur-05",
    appItemId: APP_ITEM_IDS["fppmp-2026-nur-05"],
    fundId: FUND_IDS.co,
    amount: "1980000.00",
    requestedByName: "Grace Umali, RN",
    cafId: "caf-2026-0040",
    cafNo: "CAF-2026-0040",
    cafIssuedOn: "2026-08-28",
  },
  {
    key: "ecg",
    title: "12-Lead ECG Machines (3 Units)",
    officeId: "off-im",
    prId: "pr-2026-0048",
    prNo: "PR-2026-0048",
    ppmpItemId: "fppmp-2026-im-02",
    appItemId: APP_ITEM_IDS["fppmp-2026-im-02"],
    fundId: FUND_IDS.co,
    amount: "690000.00",
    requestedByName: "Dr. Felicidad Arce",
    cafId: "caf-2026-0042",
    cafNo: "CAF-2026-0042",
    cafIssuedOn: "2026-09-10",
  },
];

const SOURCES = new Map<string, FundingSource>([...SPINE.map(spineSource), ...OTHER_SOURCES].map((source) => [source.key, source]));

function source(key: string): FundingSource {
  const found = SOURCES.get(key);

  if (!found) {
    throw new Error(`Unknown funding source ${key}`);
  }

  return found;
}

/* ------------------------------------------------------------------ Ledger */

type LedgerSpec = { at: string; type: LedgerEntryType; key: string; cafId?: string; cafNo?: string; description?: string };

const SPECS: LedgerSpec[] = [
  { at: "2026-01-05T17:05:00+08:00", type: "reservation", key: "reagents" },
  { at: "2026-01-05T17:06:00+08:00", type: "reservation", key: "oxygen" },
  { at: "2026-01-06T10:20:00+08:00", type: "commitment", key: "reagents" },
  { at: "2026-01-08T09:45:00+08:00", type: "commitment", key: "oxygen" },
  { at: "2026-04-27T15:10:00+08:00", type: "reservation", key: "icubeds" },
  { at: "2026-05-04T10:05:00+08:00", type: "commitment", key: "icubeds" },
  { at: "2026-05-05T14:30:00+08:00", type: "reservation", key: "ctmaint" },
  { at: "2026-05-12T11:00:00+08:00", type: "commitment", key: "ctmaint" },
  { at: "2026-05-13T16:00:00+08:00", type: "reservation", key: "linen" },
  { at: "2026-05-20T10:30:00+08:00", type: "commitment", key: "linen" },
  { at: "2026-05-26T13:15:00+08:00", type: "reservation", key: "surgical" },
  { at: "2026-05-27T10:40:00+08:00", type: "commitment", key: "surgical", cafId: "caf-2026-0028", cafNo: "CAF-2026-0028" },
  { at: "2026-05-29T15:20:00+08:00", type: "reversal", key: "surgical", cafId: "caf-2026-0028", cafNo: "CAF-2026-0028" },
  { at: "2026-06-01T09:50:00+08:00", type: "commitment", key: "surgical" },
  { at: "2026-06-30T15:40:00+08:00", type: "reservation", key: "hema" },
  { at: "2026-07-06T10:10:00+08:00", type: "commitment", key: "hema" },
  { at: "2026-07-21T14:05:00+08:00", type: "reservation", key: "dr" },
  { at: "2026-07-27T11:30:00+08:00", type: "reservation", key: "ambulance" },
  { at: "2026-07-27T14:05:00+08:00", type: "reservation", key: "janitorial" },
  { at: "2026-07-30T10:30:00+08:00", type: "commitment", key: "janitorial" },
  { at: "2026-08-03T09:35:00+08:00", type: "commitment", key: "dr" },
  { at: "2026-08-07T16:20:00+08:00", type: "reservation", key: "ppe" },
  { at: "2026-08-10T10:00:00+08:00", type: "reservation", key: "aircon" },
  { at: "2026-08-10T14:45:00+08:00", type: "commitment", key: "ambulance" },
  { at: "2026-08-12T10:25:00+08:00", type: "commitment", key: "ppe" },
  { at: "2026-08-14T11:05:00+08:00", type: "reservation", key: "wristbands" },
  { at: "2026-08-20T11:10:00+08:00", type: "release", key: "icubeds", description: "Commitment released — no bids received; procurement declared failed (re-bid being prepared)" },
  { at: "2026-08-20T14:20:00+08:00", type: "commitment", key: "wristbands" },
  { at: "2026-08-21T11:05:00+08:00", type: "reservation", key: "monitors" },
  { at: "2026-08-24T15:00:00+08:00", type: "commitment", key: "aircon" },
  { at: "2026-08-26T13:40:00+08:00", type: "reservation", key: "dialysis" },
  { at: "2026-08-27T11:35:00+08:00", type: "reservation", key: "ecg" },
  { at: "2026-08-28T10:45:00+08:00", type: "commitment", key: "monitors" },
  { at: "2026-09-07T09:55:00+08:00", type: "commitment", key: "dialysis" },
  { at: "2026-09-08T15:25:00+08:00", type: "reservation", key: "hisserver" },
  { at: "2026-09-10T14:50:00+08:00", type: "commitment", key: "ecg" },
];

function ledgerEntry(spec: LedgerSpec, index: number): LedgerEntry {
  const origin = source(spec.key);
  const cafId = spec.cafId ?? origin.cafId;
  const cafNo = spec.cafNo ?? origin.cafNo;
  const automatic = spec.type === "reservation";
  const defaults: Record<LedgerEntryType, string> = {
    reservation: `Reserved on approval of ${origin.prNo}`,
    commitment: `Committed on issue of ${cafNo}`,
    reversal: `Commitment reversed — ${cafNo} superseded; amount held again as a reservation`,
    release: `Commitment released on ${cafNo}`,
  };
  const serial = String(index + 1).padStart(4, "0");

  return {
    id: `led-2026-${serial}`,
    entryNo: `LED-2026-${serial}`,
    fiscalYear: 2026,
    postedAt: spec.at,
    type: spec.type,
    divisionId: divisionOf(origin.officeId),
    officeId: origin.officeId,
    fundId: origin.fundId,
    amount: origin.amount,
    prId: origin.prId,
    prNo: origin.prNo,
    cafId: automatic ? undefined : cafId,
    cafNo: automatic ? undefined : cafNo,
    projectKey: origin.projectKey,
    description: spec.description ?? defaults[spec.type],
    postedById: automatic ? "system" : "u-ramos",
    postedByName: automatic ? "System — on PR approval" : "Joselito Ramos",
  };
}

export const LEDGER_ENTRIES: LedgerEntry[] = [...SPECS].sort((a, b) => a.at.localeCompare(b.at)).map(ledgerEntry);

/** The ledger entry that released the ICU beds commitment after the failed bidding. */
export const ICU_RELEASE_ENTRY = LEDGER_ENTRIES.find((entry) => entry.projectKey === "icubeds" && entry.type === "release") ?? LEDGER_ENTRIES[0];

/* -------------------------------------------------------------------- CAFs */

/** Time of day each CAF was issued (matches the commitment posted to the ledger). */
const ISSUE_TIME: Record<string, string> = {
  reagents: "10:20",
  oxygen: "09:45",
  icubeds: "10:05",
  ctmaint: "11:00",
  linen: "10:30",
  surgical: "09:50",
  hema: "10:10",
  dr: "09:35",
  ambulance: "14:45",
  ppe: "10:25",
  aircon: "15:00",
  dialysis: "09:55",
  janitorial: "10:30",
  wristbands: "14:20",
  monitors: "10:45",
  ecg: "14:50",
};

/** Objects of expenditure are labels pending the BRHMC chart of accounts (question B3). */
const OBJECT = {
  supplies: "Medical, Dental and Laboratory Supplies Expenses",
  equipment: "Medical Equipment",
  semiMedical: "Semi-Expendable Medical Equipment",
  semiIct: "Semi-Expendable ICT Equipment",
  repairs: "Repairs and Maintenance — Medical Equipment",
  other: "Other Supplies and Materials Expenses",
  janitorial: "Janitorial Services",
  vehicles: "Motor Vehicles",
  machinery: "Other Machinery and Equipment",
  ict: "ICT Equipment",
};

export const SUPERSEDE_REASON_0028 =
  "Object of expenditure was recorded as Medical Equipment, a Capital Outlay account, although the surgical instrument sets are charged to Maintenance and Other Operating Expenses under the Final APP. Superseded so the certificate matches the APP charging; the replacement was prepared with the correct object of expenditure.";

type Person = { id: string; name: string; role: string };

const PERENA: Person = { id: BUDGET_STAFF.perena.id, name: BUDGET_STAFF.perena.name, role: BUDGET_STAFF.perena.role };
const RAMOS: Person = { id: "u-ramos", name: "Joselito Ramos", role: "Budget Officer" };

type CafArgs = {
  key: string;
  object: string;
  id?: string;
  number?: string | null;
  status?: Caf["status"];
  preparedAt?: string;
  preparedBy?: Person;
  preparedAction?: string;
  /** null = not yet issued. */
  issuedAt?: string | null;
  after?: HistoryEntry[];
  extra?: Partial<Caf>;
};

function buildCaf(args: CafArgs): Caf {
  const origin = source(args.key);
  const id = args.id ?? origin.cafId ?? `caf-${origin.prId}`;
  const number = args.number === undefined ? (origin.cafNo ?? null) : args.number;
  const issuedAt =
    args.issuedAt === undefined ? (origin.cafIssuedOn ? `${origin.cafIssuedOn}T${ISSUE_TIME[args.key] ?? "10:00"}:00+08:00` : null) : args.issuedAt;
  const preparedAt = args.preparedAt ?? `${(issuedAt ?? "2026-01-01").slice(0, 10)}T08:30:00+08:00`;
  const preparer = args.preparedBy ?? PERENA;
  const divisionId = divisionOf(origin.officeId);
  const status = args.status ?? (issuedAt ? "issued" : "prepared");

  const history: HistoryEntry[] = [
    h(`his-${id}-1`, preparedAt, preparer.id, args.preparedAction ?? `Prepared CAF from ${origin.prNo}`, { code: "prepare", to: "prepared", actorName: preparer.name, actorRole: preparer.role }),
    ...(issuedAt
      ? [h(`his-${id}-2`, issuedAt, "u-ramos", "Issue CAF", { code: "issue", from: "prepared", to: "issued", note: `Numbered ${number ?? "—"}; certified amount locked at ${formatMoney(origin.amount)}.` })]
      : []),
    ...(args.after ?? []),
  ];

  const documents = [
    documentRef(`doc-${id}-validation`, `Funding validation — ${origin.prNo}.pdf`, "Funding validation evidence", preparedAt, preparer.name, { sizeKb: 94 }),
    ...(issuedAt
      ? [documentRef(`doc-${id}-signed`, `${number ?? id} — signed certificate.pdf`, "Signed CAF (scanned)", issuedAt, "Joselito Ramos", { sizeKb: 186, status: status === "superseded" ? "superseded" : "approved" })]
      : []),
  ];

  return {
    id,
    number,
    title: origin.title,
    fiscalYear: 2026,
    officeId: origin.officeId,
    divisionId,
    prId: origin.prId,
    prNo: origin.prNo,
    ppmpItemId: origin.ppmpItemId,
    appItemId: origin.appItemId,
    projectKey: origin.projectKey,
    allocationId: ANNUAL_ALLOCATION_BY_DIVISION[divisionId],
    fundId: origin.fundId,
    objectOfExpenditure: args.object,
    amount: origin.amount,
    amountLocked: Boolean(issuedAt),
    purpose: `${origin.title} for the ${officeName(origin.officeId)}`,
    requestedByName: origin.requestedByName,
    preparedById: preparer.id,
    preparedByName: preparer.name,
    preparedAt,
    issuedById: issuedAt ? "u-ramos" : undefined,
    issuedAt: issuedAt ?? undefined,
    status,
    documents,
    history,
    createdAt: preparedAt,
    updatedAt: history[history.length - 1].at,
    ...args.extra,
  };
}

export const CAFS: Caf[] = [
  buildCaf({ key: "reagents", object: OBJECT.supplies }),
  buildCaf({ key: "oxygen", object: OBJECT.supplies }),
  buildCaf({
    key: "icubeds",
    object: OBJECT.equipment,
    after: [
      h("his-caf-2026-0022-3", ICU_RELEASE_ENTRY.postedAt, "u-ramos", "Released commitment", {
        note: `No bids were received at the 18 Aug 2026 deadline and the procurement was declared failed. ₱5,400,000.00 returned to the Nursing Service Capital Outlay balance (${ICU_RELEASE_ENTRY.entryNo}). The re-bid needs a fresh funding check.`,
      }),
    ],
    extra: { commitmentReleasedAt: ICU_RELEASE_ENTRY.postedAt },
  }),
  buildCaf({ key: "ctmaint", object: OBJECT.repairs }),
  buildCaf({ key: "linen", object: OBJECT.other }),
  buildCaf({
    key: "surgical",
    id: "caf-2026-0028",
    number: "CAF-2026-0028",
    status: "superseded",
    object: OBJECT.equipment,
    preparedAt: "2026-05-27T08:30:00+08:00",
    issuedAt: "2026-05-27T10:40:00+08:00",
    after: [h("his-caf-2026-0028-3", "2026-05-29T15:20:00+08:00", "u-ramos", "Supersede CAF", { code: "supersede", from: "issued", to: "superseded", reason: SUPERSEDE_REASON_0028 })],
    extra: { supersededById: "caf-2026-0029", supersessionReason: SUPERSEDE_REASON_0028 },
  }),
  buildCaf({
    key: "surgical",
    object: OBJECT.semiMedical,
    preparedAt: "2026-05-29T15:21:00+08:00",
    preparedBy: RAMOS,
    preparedAction: "Prepared as replacement for CAF-2026-0028",
    extra: { supersedesId: "caf-2026-0028" },
  }),
  buildCaf({ key: "hema", object: OBJECT.equipment }),
  buildCaf({ key: "janitorial", object: OBJECT.janitorial, preparedAt: "2026-07-29T15:40:00+08:00" }),
  buildCaf({ key: "dr", object: OBJECT.equipment }),
  buildCaf({ key: "ambulance", object: OBJECT.vehicles }),
  buildCaf({ key: "ppe", object: OBJECT.supplies }),
  buildCaf({ key: "wristbands", object: OBJECT.semiIct, preparedAt: "2026-08-19T10:15:00+08:00" }),
  buildCaf({ key: "aircon", object: OBJECT.machinery }),
  buildCaf({ key: "monitors", object: OBJECT.equipment, preparedAt: "2026-08-27T14:30:00+08:00" }),
  buildCaf({ key: "dialysis", object: OBJECT.equipment, preparedAt: "2026-09-03T14:00:00+08:00" }),
  buildCaf({ key: "hisserver", id: "caf-2026-p0050", number: null, object: OBJECT.ict, preparedAt: "2026-09-09T15:20:00+08:00", issuedAt: null }),
  buildCaf({ key: "ecg", object: OBJECT.equipment, preparedAt: "2026-09-09T16:10:00+08:00" }),
];
