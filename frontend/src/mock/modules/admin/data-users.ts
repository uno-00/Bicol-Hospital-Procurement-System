import { roleName, BASE_ROLES_BY_CODE } from "@/mock/access/roles";
import { daysFromToday, timestampFromToday } from "@/mock/clock";
import { USERS, USERS_BY_ID } from "@/mock/people";
import { historyEntry } from "@/mock/seed-helpers";
import type { DemoUser, HistoryEntry, ScopeType } from "@/mock/types";
import { formatDate } from "@/lib/format";
import { SYSTEM_ACTOR } from "./constants";
import type { AccountStatus, RoleAssignment, SignInEvent, SignInOutcome, UserAccount } from "./types";

/**
 * Staff accounts. The 19 fixed demo sign-in accounts (src/mock/people.ts) are
 * mirrored here, plus fictional colleagues without demo sign-in so every
 * account status can be shown. Every name and number is invented.
 */

const PILOT_START = "2026-06-01";
const PROVISIONED_AT = "2026-06-01T08:10:00+08:00";
const BACKUP_ADMIN = { id: "u-gonzaga", name: "Ma. Teresa Gonzaga" };

function actorNameOf(id: string): string {
  if (id === SYSTEM_ACTOR.id) return "BPMS installation";
  if (id === BACKUP_ADMIN.id) return BACKUP_ADMIN.name;

  return USERS_BY_ID.get(id)?.name ?? id;
}

function actorRoleOf(id: string): string | undefined {
  if (id === SYSTEM_ACTOR.id) return undefined;
  if (id === BACKUP_ADMIN.id) return "System Administrator";

  const code = USERS_BY_ID.get(id)?.roleCodes[0];

  return code ? BASE_ROLES_BY_CODE.get(code)?.name : undefined;
}

interface AssignmentSeed {
  roleCode: string;
  from: string;
  to?: string | null;
  basis: string;
  assignedBy?: string;
  assignedAt?: string;
  ended?: { at: string; by: string; reason: string };
}

function buildAssignments(accountId: string, seeds: AssignmentSeed[]): RoleAssignment[] {
  const short = accountId.replace(/^u-/, "");

  return seeds.map((seed, index) => {
    const assignedById = seed.assignedBy ?? "u-dizon";
    const base: RoleAssignment = {
      id: `ras-${short}-${index + 1}`,
      roleCode: seed.roleCode,
      effectiveFrom: seed.from,
      effectiveTo: seed.to ?? null,
      basis: seed.basis,
      assignedById,
      assignedByName: actorNameOf(assignedById),
      assignedAt: seed.assignedAt ?? "2026-06-01T08:12:00+08:00",
    };

    return seed.ended
      ? { ...base, endedById: seed.ended.by, endedByName: actorNameOf(seed.ended.by), endedAt: seed.ended.at, endReason: seed.ended.reason }
      : base;
  });
}

function effectiveText(assignment: RoleAssignment): string {
  const range = assignment.effectiveTo ? `${formatDate(assignment.effectiveFrom)} to ${formatDate(assignment.effectiveTo)}` : `from ${formatDate(assignment.effectiveFrom)}`;

  return `Effective ${range} — ${assignment.basis}`;
}

function assignmentHistory(short: string, assignments: RoleAssignment[]): HistoryEntry[] {
  return assignments.flatMap((assignment, index) => {
    const entries: HistoryEntry[] = [
      historyEntry(`his-${short}-r${index + 1}`, assignment.assignedAt, assignment.assignedById, `Role assigned: ${roleName(assignment.roleCode)}`, {
        actorName: assignment.assignedByName,
        actorRole: actorRoleOf(assignment.assignedById),
        note: effectiveText(assignment),
      }),
    ];

    if (assignment.endedAt && assignment.endedById) {
      entries.push(
        historyEntry(`his-${short}-e${index + 1}`, assignment.endedAt, assignment.endedById, `Role assignment ended: ${roleName(assignment.roleCode)}`, {
          actorName: assignment.endedByName,
          actorRole: actorRoleOf(assignment.endedById),
          reason: assignment.endReason,
        }),
      );
    }

    return entries;
  });
}

function byTime(a: { at: string }, b: { at: string }): number {
  return a.at.localeCompare(b.at);
}

/* ------------------------------------------------------------------ */
/* Demo sign-in accounts                                               */
/* ------------------------------------------------------------------ */

const DEMO_ASSIGNMENTS: Record<string, AssignmentSeed[]> = {
  "u-lim": [{ roleCode: "hope", from: PILOT_START, basis: "Designation as Head of the Procuring Entity — Hospital Order No. 2026-001" }],
  "u-villanueva": [{ roleCode: "end_user", from: PILOT_START, basis: "Proponent nomination — Department of Pathology and Laboratory Medicine" }],
  "u-morales": [{ roleCode: "end_user", from: PILOT_START, basis: "Proponent nomination — Department of Radiology" }],
  "u-umali": [{ roleCode: "end_user", from: PILOT_START, basis: "Proponent nomination — Nursing Service" }],
  "u-castillo": [{ roleCode: "division_head", from: PILOT_START, basis: "Hospital Order No. 2026-014 — division heads" }],
  "u-banez": [{ roleCode: "division_head", from: PILOT_START, basis: "Hospital Order No. 2026-014 — division heads" }],
  "u-mercado": [{ roleCode: "planning_officer", from: PILOT_START, basis: "Plantilla position — Planning Officer III" }],
  "u-ramos": [{ roleCode: "budget_officer", from: PILOT_START, basis: "Plantilla position — Budget Officer IV" }],
  "u-deguzman": [{ roleCode: "bac_secretariat", from: PILOT_START, basis: "BAC Office Order No. 2026-003 — Secretariat composition" }],
  "u-bautista": [{ roleCode: "bac_chair", from: PILOT_START, basis: "Hospital Order No. 2026-021 — BAC reconstitution" }],
  "u-navarro": [
    {
      roleCode: "twg_evaluator",
      from: PILOT_START,
      to: "2026-06-30",
      basis: "BAC Office Order No. 2026-009 — TWG designation",
      ended: { at: "2026-06-30T16:20:00+08:00", by: "u-dizon", reason: "Designated BAC Vice-Chairperson (Hospital Order No. 2026-058)." },
    },
    { roleCode: "bac_member", from: "2026-07-01", basis: "Hospital Order No. 2026-058 — BAC Vice-Chairperson", assignedAt: "2026-07-01T08:15:00+08:00" },
  ],
  "u-reyes": [{ roleCode: "twg_evaluator", from: PILOT_START, to: "2026-12-31", basis: "BAC Office Order No. 2026-009 — TWG designation for FY 2026" }],
  "u-salvador": [{ roleCode: "procurement_officer", from: PILOT_START, basis: "Plantilla position — Procurement Officer" }],
  "u-cruz": [{ roleCode: "legal_officer", from: PILOT_START, basis: "Plantilla position — Attorney III" }],
  "u-aquino": [{ roleCode: "accountant", from: PILOT_START, basis: "Plantilla position — Accountant III" }],
  "u-mendoza": [{ roleCode: "inspection_officer", from: PILOT_START, basis: "Hospital Order No. 2026-017 — Inspection Committee" }],
  "u-tan": [{ roleCode: "auditor", from: PILOT_START, basis: "COA Regional Office V assignment letter — resident audit team" }],
  "u-villareal": [
    {
      roleCode: "observer",
      from: "2026-08-01",
      to: "2026-12-31",
      basis: "BAC invitation to observe FY 2026 biddings (civil society organisation)",
      assignedAt: "2026-07-30T10:05:00+08:00",
    },
  ],
  "u-dizon": [
    {
      roleCode: "system_admin",
      from: PILOT_START,
      basis: "IT Section designation — platform administrator (initial account created at installation)",
      assignedBy: SYSTEM_ACTOR.id,
      assignedAt: "2026-06-01T07:55:00+08:00",
    },
  ],
  "u-solano": [
    {
      roleCode: "super_admin",
      from: PILOT_START,
      basis: "Hospital Order No. 2026-002 — system-wide access for the BPMS rollout",
      assignedBy: SYSTEM_ACTOR.id,
      assignedAt: "2026-06-01T07:58:00+08:00",
    },
  ],
};

const CREATED_AT: Record<string, string> = {
  "u-dizon": "2026-06-01T07:55:00+08:00",
  "u-solano": "2026-06-01T07:58:00+08:00",
  "u-villareal": "2026-07-30T10:00:00+08:00",
};

const DEVICES = ["Chrome 128 · Windows 11", "Edge 128 · Windows 10", "Chrome 128 · Windows 10", "Firefox 130 · Windows 11", "Safari · iPadOS 17"];

const SPECIAL_ACCESS: Record<string, { ip: string; device: string }> = {
  "u-tan": { ip: "10.20.9.31", device: "Chrome 128 · Windows 11 (COA-issued laptop)" },
  "u-villareal": { ip: "10.20.12.5", device: "Chrome on Android 14 (guest network)" },
  "u-dizon": { ip: "10.20.8.11", device: "Firefox 130 · Ubuntu 24.04" },
};

const EXTRA_SIGN_INS: Record<string, Array<{ at: string; outcome: SignInOutcome; detail: string }>> = {
  "u-morales": [{ at: "2026-09-10T16:38:00+08:00", outcome: "failed", detail: "Incorrect password (1 of 5 allowed attempts)." }],
  "u-ramos": [{ at: "2026-09-07T15:12:00+08:00", outcome: "step_up", detail: "Identity re-confirmed to issue CAF-2026-0041." }],
  "u-lim": [{ at: "2026-08-28T10:40:00+08:00", outcome: "step_up", detail: "Identity re-confirmed to approve an award (BRHMC-CB-2026-009)." }],
  "u-bautista": [{ at: "2026-09-03T10:31:00+08:00", outcome: "step_up", detail: "Identity re-confirmed for the bid opening of BRHMC-CB-2026-012." }],
  "u-navarro": [{ at: "2026-09-03T10:32:00+08:00", outcome: "step_up", detail: "Identity re-confirmed for the bid opening of BRHMC-CB-2026-012." }],
  "u-dizon": [{ at: "2026-09-08T14:04:00+08:00", outcome: "step_up", detail: "Identity re-confirmed to activate procurement.timelines version 3." }],
  "u-tan": [{ at: "2026-08-03T09:10:00+08:00", outcome: "step_up", detail: "Identity re-confirmed to export the audit trail." }],
};

const GAPS = [0, 1, 3, 4, 7];
const SHIFTS = [0, -14, 21, -32, 9];

function shiftTime(time: string, minutes: number): string {
  const [hours, mins] = time.split(":").map(Number);
  const total = Math.min(17 * 60 + 50, Math.max(6 * 60 + 30, hours * 60 + mins + minutes));

  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function demoSignIns(user: DemoUser, index: number): SignInEvent[] {
  const short = user.id.replace(/^u-/, "");
  const base = daysFromToday(user.lastSignInAt);
  const time = user.lastSignInAt.slice(11, 16);
  const access = SPECIAL_ACCESS[user.id] ?? { ip: `10.20.${4 + (index % 4)}.${21 + index * 4}`, device: DEVICES[index % DEVICES.length] };

  const routine: SignInEvent[] = GAPS.map((gap, position) => ({
    id: `sgn-${short}-${position + 1}`,
    at: position === 0 ? user.lastSignInAt : timestampFromToday(base - gap, shiftTime(time, SHIFTS[position])),
    outcome: "success",
    ipAddress: access.ip,
    device: access.device,
  }));

  const extra: SignInEvent[] = (EXTRA_SIGN_INS[user.id] ?? []).map((event, position) => ({
    id: `sgn-${short}-x${position + 1}`,
    at: event.at,
    outcome: event.outcome,
    ipAddress: access.ip,
    device: access.device,
    detail: event.detail,
  }));

  return [...routine, ...extra].sort((a, b) => b.at.localeCompare(a.at));
}

function demoAccount(user: DemoUser, index: number): UserAccount {
  const short = user.id.replace(/^u-/, "");
  const createdAt = CREATED_AT[user.id] ?? PROVISIONED_AT;
  const createdBy = user.id === "u-dizon" ? SYSTEM_ACTOR.id : "u-dizon";
  const roleAssignments = buildAssignments(user.id, DEMO_ASSIGNMENTS[user.id] ?? []);
  const firstSignIn = `${createdAt.slice(0, 10)}T13:15:00+08:00`;

  const history = [
    historyEntry(`his-${short}-1`, createdAt, createdBy, "Account created", {
      actorName: actorNameOf(createdBy),
      actorRole: actorRoleOf(createdBy),
      note: `Invitation sent to ${user.email}.`,
    }),
    ...assignmentHistory(short, roleAssignments),
    historyEntry(`his-${short}-a`, firstSignIn, user.id, "First sign-in completed", { from: "invited", to: "active", actorName: user.name }),
  ].sort(byTime);

  return {
    id: user.id,
    status: user.status,
    officeId: user.officeId,
    number: user.employeeNo,
    name: user.name,
    position: user.title,
    email: user.email,
    phone: user.phone,
    scope: user.scope,
    roleAssignments,
    signIns: demoSignIns(user, index),
    lastSignInAt: user.lastSignInAt,
    invitedAt: createdAt,
    isDemoAccount: true,
    history,
    createdAt,
    updatedAt: history[history.length - 1].at,
  };
}

/* ------------------------------------------------------------------ */
/* Colleagues without demo sign-in                                     */
/* ------------------------------------------------------------------ */

interface ExtraSeed {
  id: string;
  name: string;
  position: string;
  officeId: string;
  email: string;
  phone: string;
  number: string;
  scope: ScopeType;
  status: AccountStatus;
  createdAt: string;
  createdBy: string;
  assignments: AssignmentSeed[];
  firstSignInAt?: string;
  /** When the invitation was re-sent after the first email failed. */
  invitationResentAt?: string;
  signIns: Array<{ at: string; outcome: SignInOutcome; detail?: string }>;
  ip: string;
  device: string;
  lockedAt?: string;
  lockReason?: string;
  disabledAt?: string;
  disabledBy?: string;
  disabledReason?: string;
}

function extraAccount(seed: ExtraSeed): UserAccount {
  const short = seed.id.replace(/^u-/, "");
  const roleAssignments = buildAssignments(seed.id, seed.assignments);
  const history: HistoryEntry[] = [
    historyEntry(`his-${short}-1`, seed.createdAt, seed.createdBy, "Account created", {
      actorName: actorNameOf(seed.createdBy),
      actorRole: actorRoleOf(seed.createdBy),
      note: `Invitation sent to ${seed.email}.`,
    }),
    ...assignmentHistory(short, roleAssignments),
  ];

  if (seed.firstSignInAt) {
    history.push(historyEntry(`his-${short}-a`, seed.firstSignInAt, seed.id, "First sign-in completed", { from: "invited", to: "active", actorName: seed.name }));
  }

  if (seed.invitationResentAt) {
    history.push(
      historyEntry(`his-${short}-i`, seed.invitationResentAt, seed.createdBy, "Invitation re-sent", {
        actorName: actorNameOf(seed.createdBy),
        actorRole: actorRoleOf(seed.createdBy),
        note: `The first invitation email to ${seed.email} could not be delivered by the mail relay.`,
      }),
    );
  }

  if (seed.lockedAt) {
    history.push(
      historyEntry(`his-${short}-l`, seed.lockedAt, SYSTEM_ACTOR.id, "Account locked automatically", {
        from: "active",
        to: "locked",
        actorName: SYSTEM_ACTOR.name,
        reason: seed.lockReason,
      }),
    );
  }

  if (seed.disabledAt && seed.disabledBy) {
    history.push(
      historyEntry(`his-${short}-d`, seed.disabledAt, seed.disabledBy, "Disable account", {
        code: "disable",
        from: "active",
        to: "disabled",
        actorName: actorNameOf(seed.disabledBy),
        actorRole: actorRoleOf(seed.disabledBy),
        reason: seed.disabledReason,
      }),
    );
  }

  history.sort(byTime);

  const signIns: SignInEvent[] = seed.signIns
    .map((event, position) => ({ id: `sgn-${short}-${position + 1}`, at: event.at, outcome: event.outcome, ipAddress: seed.ip, device: seed.device, detail: event.detail }))
    .sort((a, b) => b.at.localeCompare(a.at));

  const lastSuccess = signIns.find((event) => event.outcome === "success");

  return {
    id: seed.id,
    status: seed.status,
    officeId: seed.officeId,
    number: seed.number,
    name: seed.name,
    position: seed.position,
    email: seed.email,
    phone: seed.phone,
    scope: seed.scope,
    roleAssignments,
    signIns,
    lastSignInAt: lastSuccess?.at ?? null,
    invitedAt: seed.invitationResentAt ?? seed.createdAt,
    lockedAt: seed.lockedAt,
    lockReason: seed.lockReason,
    disabledAt: seed.disabledAt,
    disabledReason: seed.disabledReason,
    isDemoAccount: false,
    history,
    createdAt: seed.createdAt,
    updatedAt: history[history.length - 1].at,
  };
}

const EXTRA_SEEDS: ExtraSeed[] = [
  {
    id: "u-gonzaga",
    name: "Ma. Teresa Gonzaga",
    position: "Computer Programmer III (Backup System Administrator)",
    officeId: "off-it",
    email: "t.gonzaga@bpms.local",
    phone: "+63 917 555 0203",
    number: "BRHMC-2019-0602",
    scope: "agency_wide",
    status: "active",
    createdAt: "2026-08-14T09:00:00+08:00",
    createdBy: "u-dizon",
    assignments: [{ roleCode: "system_admin", from: "2026-08-17", basis: "IT Section Memorandum No. 2026-031 — backup platform administrator", assignedAt: "2026-08-14T09:05:00+08:00" }],
    firstSignInAt: "2026-08-17T08:02:00+08:00",
    signIns: [
      { at: "2026-09-10T07:58:00+08:00", outcome: "success" },
      { at: "2026-09-09T08:11:00+08:00", outcome: "success" },
      { at: "2026-09-08T07:49:00+08:00", outcome: "success" },
      { at: "2026-08-21T16:35:00+08:00", outcome: "success" },
    ],
    ip: "10.20.8.14",
    device: "Chrome 128 · Ubuntu 24.04",
  },
  {
    id: "u-pascual",
    name: "Arnel Pascual",
    position: "Chief Administrative Officer (HOPSS)",
    officeId: "off-hopss",
    email: "a.pascual@bpms.local",
    phone: "+63 917 555 0205",
    number: "BRHMC-2004-0022",
    scope: "own_and_descendants",
    status: "active",
    createdAt: PROVISIONED_AT,
    createdBy: "u-dizon",
    assignments: [{ roleCode: "division_head", from: PILOT_START, basis: "Hospital Order No. 2026-014 — division heads" }],
    firstSignInAt: "2026-06-01T14:05:00+08:00",
    signIns: [
      { at: "2026-09-10T15:22:00+08:00", outcome: "success" },
      { at: "2026-09-09T08:40:00+08:00", outcome: "success" },
      { at: "2026-09-07T09:03:00+08:00", outcome: "success" },
    ],
    ip: "10.20.6.40",
    device: "Edge 128 · Windows 11",
  },
  {
    id: "u-fajardo",
    name: "Marites Fajardo, CPA",
    position: "Chief, Finance Service",
    officeId: "off-finance",
    email: "m.fajardo@bpms.local",
    phone: "+63 917 555 0207",
    number: "BRHMC-2007-0088",
    scope: "own_and_descendants",
    status: "active",
    createdAt: PROVISIONED_AT,
    createdBy: "u-dizon",
    assignments: [{ roleCode: "division_head", from: PILOT_START, basis: "Hospital Order No. 2026-014 — division heads" }],
    firstSignInAt: "2026-06-02T08:30:00+08:00",
    signIns: [
      { at: "2026-09-11T08:20:00+08:00", outcome: "success" },
      { at: "2026-09-10T08:05:00+08:00", outcome: "success" },
      { at: "2026-09-08T13:47:00+08:00", outcome: "success" },
    ],
    ip: "10.20.7.18",
    device: "Chrome 128 · Windows 11",
  },
  {
    id: "u-ong",
    name: "Dr. Samuel Ong",
    position: "Chair, Department of Surgery",
    officeId: "off-surg",
    email: "s.ong@bpms.local",
    phone: "+63 917 555 0209",
    number: "BRHMC-2009-0140",
    scope: "own_office",
    status: "active",
    createdAt: PROVISIONED_AT,
    createdBy: "u-dizon",
    assignments: [{ roleCode: "end_user", from: PILOT_START, basis: "Proponent nomination — Department of Surgery" }],
    firstSignInAt: "2026-06-03T10:10:00+08:00",
    signIns: [
      { at: "2026-09-09T13:10:00+08:00", outcome: "success" },
      { at: "2026-09-02T10:44:00+08:00", outcome: "success" },
    ],
    ip: "10.20.5.61",
    device: "Safari · iPadOS 17",
  },
  {
    id: "u-arce",
    name: "Dr. Felicidad Arce",
    position: "Chair, Department of Internal Medicine",
    officeId: "off-im",
    email: "f.arce@bpms.local",
    phone: "+63 917 555 0211",
    number: "BRHMC-2008-0131",
    scope: "own_office",
    status: "active",
    createdAt: PROVISIONED_AT,
    createdBy: "u-dizon",
    assignments: [{ roleCode: "end_user", from: PILOT_START, basis: "Proponent nomination — Department of Internal Medicine" }],
    firstSignInAt: "2026-06-01T15:40:00+08:00",
    signIns: [
      { at: "2026-09-10T11:02:00+08:00", outcome: "success" },
      { at: "2026-09-07T14:26:00+08:00", outcome: "success" },
    ],
    ip: "10.20.5.72",
    device: "Chrome 128 · Windows 10",
  },
  {
    id: "u-robles",
    name: "Engr. Dante Robles",
    position: "Engineer IV (Head, Engineering and Facilities Management)",
    officeId: "off-engg",
    email: "d.robles@bpms.local",
    phone: "+63 917 555 0213",
    number: "BRHMC-2011-0233",
    scope: "own_office",
    status: "active",
    createdAt: PROVISIONED_AT,
    createdBy: "u-dizon",
    assignments: [{ roleCode: "end_user", from: PILOT_START, basis: "Proponent nomination — Engineering and Facilities Management Section" }],
    firstSignInAt: "2026-06-02T07:50:00+08:00",
    signIns: [
      { at: "2026-09-11T07:15:00+08:00", outcome: "success" },
      { at: "2026-09-09T07:22:00+08:00", outcome: "success" },
    ],
    ip: "10.20.6.55",
    device: "Edge 128 · Windows 10",
  },
  {
    id: "u-lagman",
    name: "Paolo Lagman",
    position: "Information Technology Officer II (Head, IT Section)",
    officeId: "off-it",
    email: "p.lagman@bpms.local",
    phone: "+63 917 555 0215",
    number: "BRHMC-2013-0310",
    scope: "own_office",
    status: "active",
    createdAt: PROVISIONED_AT,
    createdBy: "u-dizon",
    assignments: [{ roleCode: "end_user", from: PILOT_START, basis: "Proponent nomination — Information Technology Section" }],
    firstSignInAt: "2026-06-01T09:20:00+08:00",
    signIns: [
      { at: "2026-09-10T09:48:00+08:00", outcome: "success" },
      { at: "2026-08-25T08:15:00+08:00", outcome: "success" },
    ],
    ip: "10.20.8.20",
    device: "Chrome 128 · Windows 11",
  },
  {
    id: "u-tolentino",
    name: "Rowena Tolentino, RPh",
    position: "Pharmacist IV (Chief Pharmacist)",
    officeId: "off-pharm",
    email: "r.tolentino@bpms.local",
    phone: "+63 917 555 0217",
    number: "BRHMC-2010-0177",
    scope: "own_office",
    status: "active",
    createdAt: PROVISIONED_AT,
    createdBy: "u-dizon",
    assignments: [{ roleCode: "end_user", from: PILOT_START, basis: "Proponent nomination — Pharmacy Section" }],
    firstSignInAt: "2026-06-02T13:05:00+08:00",
    signIns: [
      { at: "2026-09-10T10:12:00+08:00", outcome: "success" },
      { at: "2026-09-04T09:37:00+08:00", outcome: "success" },
    ],
    ip: "10.20.5.84",
    device: "Chrome 128 · Windows 10",
  },
  {
    id: "u-dimaano",
    name: "Liezl Dimaano",
    position: "Administrative Officer II (BAC Secretariat)",
    officeId: "off-bacsec",
    email: "l.dimaano@bpms.local",
    phone: "+63 917 555 0219",
    number: "BRHMC-2020-0655",
    scope: "agency_wide",
    status: "active",
    createdAt: PROVISIONED_AT,
    createdBy: "u-dizon",
    assignments: [{ roleCode: "bac_secretariat", from: PILOT_START, basis: "BAC Office Order No. 2026-003 — Secretariat composition" }],
    firstSignInAt: "2026-06-01T10:05:00+08:00",
    signIns: [
      { at: "2026-09-11T07:34:00+08:00", outcome: "success" },
      { at: "2026-09-10T07:41:00+08:00", outcome: "success" },
      { at: "2026-09-09T07:36:00+08:00", outcome: "success" },
    ],
    ip: "10.20.4.52",
    device: "Chrome 128 · Windows 11",
  },
  {
    id: "u-sarmiento",
    name: "Jonathan Sarmiento",
    position: "Administrative Aide VI (Procurement Unit)",
    officeId: "off-procurement",
    email: "j.sarmiento@bpms.local",
    phone: "+63 917 555 0221",
    number: "BRHMC-2022-0712",
    scope: "agency_wide",
    status: "locked",
    createdAt: PROVISIONED_AT,
    createdBy: "u-dizon",
    assignments: [{ roleCode: "procurement_officer", from: PILOT_START, basis: "Procurement Unit staffing memo No. 2026-006" }],
    firstSignInAt: "2026-06-01T11:30:00+08:00",
    signIns: [
      { at: "2026-09-09T07:58:00+08:00", outcome: "success" },
      { at: "2026-09-10T17:40:00+08:00", outcome: "failed", detail: "Incorrect password (1 of 5 allowed attempts)." },
      { at: "2026-09-10T17:43:00+08:00", outcome: "failed", detail: "Incorrect password (2 of 5 allowed attempts)." },
      { at: "2026-09-10T17:46:00+08:00", outcome: "failed", detail: "Incorrect password (3 of 5 allowed attempts)." },
      { at: "2026-09-10T17:49:00+08:00", outcome: "failed", detail: "Incorrect password (4 of 5 allowed attempts)." },
      { at: "2026-09-10T17:52:00+08:00", outcome: "locked_out", detail: "Fifth failed attempt — account locked automatically." },
    ],
    ip: "10.20.4.66",
    device: "Chrome 128 · Windows 10",
    lockedAt: "2026-09-10T17:52:00+08:00",
    lockReason: "Locked automatically after 5 failed sign-in attempts.",
  },
  {
    id: "u-oliva",
    name: "Ma. Cristina Oliva, RN",
    position: "Nurse III",
    officeId: "off-nursing",
    email: "c.oliva@bpms.local",
    phone: "+63 917 555 0223",
    number: "BRHMC-2026-0918",
    scope: "own_office",
    status: "invited",
    createdAt: "2026-09-09T10:15:00+08:00",
    createdBy: "u-dizon",
    assignments: [
      { roleCode: "end_user", from: "2026-09-14", basis: "Proponent nomination — Nursing Service (ward supply planning)", assignedAt: "2026-09-09T10:16:00+08:00" },
    ],
    signIns: [],
    ip: "—",
    device: "—",
  },
  {
    id: "u-ramirez",
    name: "Dr. Kristine Ramirez",
    position: "Medical Officer III",
    officeId: "off-im",
    email: "k.ramirez@bpms.local",
    phone: "+63 917 555 0225",
    number: "BRHMC-2026-0931",
    scope: "own_office",
    status: "invited",
    createdAt: "2026-09-10T08:50:00+08:00",
    createdBy: "u-dizon",
    assignments: [
      { roleCode: "end_user", from: "2026-09-14", basis: "Proponent nomination — Department of Internal Medicine (dialysis unit)", assignedAt: "2026-09-10T08:51:00+08:00" },
    ],
    invitationResentAt: "2026-09-11T08:50:00+08:00",
    signIns: [],
    ip: "—",
    device: "—",
  },
  {
    id: "u-buenaflor",
    name: "Ernesto Buenaflor",
    position: "Supply Officer II (Inspection)",
    officeId: "off-supply",
    email: "e.buenaflor@bpms.local",
    phone: "+63 917 555 0227",
    number: "BRHMC-1994-0008",
    scope: "assigned",
    status: "disabled",
    createdAt: PROVISIONED_AT,
    createdBy: "u-dizon",
    assignments: [
      {
        roleCode: "inspection_officer",
        from: PILOT_START,
        basis: "Hospital Order No. 2026-017 — Inspection Committee",
        ended: { at: "2026-07-31T17:05:00+08:00", by: "u-dizon", reason: "Ended when the account was disabled — compulsory retirement." },
      },
    ],
    firstSignInAt: "2026-06-01T14:30:00+08:00",
    signIns: [
      { at: "2026-07-31T08:15:00+08:00", outcome: "success" },
      { at: "2026-07-30T07:52:00+08:00", outcome: "success" },
    ],
    ip: "10.20.7.44",
    device: "Edge 128 · Windows 10",
    disabledAt: "2026-07-31T17:05:00+08:00",
    disabledBy: "u-dizon",
    disabledReason: "Compulsory retirement effective 31 July 2026 (HR clearance No. 2026-112).",
  },
  {
    id: "u-rosales",
    name: "Cynthia Rosales",
    position: "Accountant II",
    officeId: "off-accounting",
    email: "c.rosales@bpms.local",
    phone: "+63 917 555 0229",
    number: "BRHMC-2017-0521",
    scope: "agency_wide",
    status: "disabled",
    createdAt: PROVISIONED_AT,
    createdBy: "u-dizon",
    assignments: [
      {
        roleCode: "accountant",
        from: PILOT_START,
        basis: "Plantilla position — Accountant II",
        ended: { at: "2026-08-21T16:40:00+08:00", by: BACKUP_ADMIN.id, reason: "Ended when the account was disabled — transfer to another agency." },
      },
    ],
    firstSignInAt: "2026-06-01T10:45:00+08:00",
    signIns: [
      { at: "2026-08-21T08:05:00+08:00", outcome: "success" },
      { at: "2026-08-20T07:59:00+08:00", outcome: "success" },
    ],
    ip: "10.20.7.23",
    device: "Chrome 128 · Windows 10",
    disabledAt: "2026-08-21T16:40:00+08:00",
    disabledBy: BACKUP_ADMIN.id,
    disabledReason: "Transferred to the DOH Center for Health Development — Bicol (HR memo No. 2026-087).",
  },
];

export const USER_ACCOUNTS: UserAccount[] = [...USERS.map(demoAccount), ...EXTRA_SEEDS.map(extraAccount)];
