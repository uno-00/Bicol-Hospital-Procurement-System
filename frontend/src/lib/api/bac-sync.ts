import { MEMBER_ROLE_META } from "@/mock/modules/bac/labels";
import { USERS } from "@/mock/people";

/**
 * Backend BAC and MYCA records → the screens' records (connected mode):
 * committees with their composition history, TWG teams per procurement,
 * meetings, resolutions and MYCA requests. The backend sends people by email
 * and offices by code; both are mapped to the screens' directory.
 */

type Row = Record<string, unknown>;

const list = (value: unknown): Row[] => (Array.isArray(value) ? (value as Row[]) : []);
const userIdOf = (email: unknown) => (typeof email === "string" ? (USERS.find((user) => user.email === email)?.id ?? email) : undefined);
const nameOf = (email: unknown) => (typeof email === "string" ? (USERS.find((user) => user.email === email)?.name ?? email) : undefined);
const titleOf = (email: unknown) => (typeof email === "string" ? (USERS.find((user) => user.email === email)?.title ?? "") : "");
const VOTING = new Set(["chairperson", "vice_chairperson", "member", "provisional_member"]);
const historyEntry = (history: Row[], ...codes: string[]) => [...history].reverse().find((entry) => codes.includes(String(entry.actionCode)));

/** The calendar date in Manila of a backend timestamp (the backend sends UTC). */
function manilaDate(value: unknown): string {
  return typeof value === "string" && value !== "" ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date(value)) : "";
}

/** A screen committee role → the backend's (it has one secretariat role). */
export function backendRole(role: string): string {
  return role === "secretariat_head" || role === "secretariat_member" ? "secretariat" : role;
}

function member(row: Row): Row {
  const role = String(row.role);

  return {
    key: String(row.id),
    userId: userIdOf(row.userId),
    name: row.name ?? nameOf(row.userId) ?? "",
    position: titleOf(row.userId),
    // The backend has one secretariat role; the screens' "secretariat member" is the closest.
    role: role === "secretariat" ? "secretariat_member" : role,
    voting: VOTING.has(role),
    since: row.effectiveFrom,
  };
}

/**
 * Committees: the backend keeps effective-dated memberships, so each date on
 * which the membership changed is shown as one composition version.
 */
function dayBefore(date: string): string {
  const day = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 1);

  return day.toISOString().slice(0, 10);
}

export function mapCommittees(rows: unknown, today: string): Row[] {
  return list(rows).map((row) => {
    const members = list(row.members);
    const dates = Array.from(new Set(members.map((item) => String(item.effectiveFrom)).concat(members.filter((item) => item.effectiveTo).map((item) => String(item.effectiveTo))))).sort();
    const versions = (dates.length > 0 ? dates : [String(row.effectiveFrom)]).map((date, index, all) => {
      const next = all[index + 1];
      const current = members.filter((item) => String(item.effectiveFrom) <= date && (!item.effectiveTo || String(item.effectiveTo) > date));
      const ended = members.filter((item) => item.effectiveTo && String(item.effectiveTo) === date);
      // The Office Order of this change: from a membership that starts on this date, else from an ending one ("… (Office Order No. X)").
      const joinedBasis = members.find((item) => String(item.effectiveFrom) === date && item.basis)?.basis as string | undefined;
      const endedOrder = ended.map((item) => String(item.endReason ?? "").match(/(Office Order No. ([^)]+))s*$/)?.[1]).find(Boolean);
      const changeOrder = joinedBasis ? joinedBasis.split(" — ")[0] : endedOrder;

      return {
        version: index + 1,
        officeOrderNo: (index > 0 && changeOrder) || String(row.basis ?? "").split(" — ")[0],
        effectiveFrom: date,
        // A version is in force up to the day before the next one starts (the end date is inclusive, as on the composition screens).
        effectiveTo: next ? dayBefore(next) : (row.effectiveTo ?? null),
        members: current.map(member),
        reason: (index > 0 && joinedBasis ? joinedBasis.split(" — ").slice(1).join(" — ") : "") || ended.map((item) => item.endReason).filter(Boolean).join("; ") || (index === 0 ? "Constituted" : "Membership changed"),
        recordedById: "",
        recordedByName: "",
        recordedAt: date,
      };
    });

    return {
      id: row.id,
      status: row.effectiveTo && String(row.effectiveTo) < today ? "dissolved" : "active",
      code: String(row.kind).toUpperCase(),
      name: row.name,
      shortName: row.name,
      kind: row.kind,
      // The basis is stored as "<office order> — <mandate>".
      mandate: String(row.basis ?? "").split(" — ").slice(1).join(" — ") || String(row.basis ?? ""),
      versions,
      documents: [],
      history: [],
      officeId: null,
      createdAt: row.effectiveFrom,
      updatedAt: row.effectiveFrom,
    };
  });
}

/**
 * Inspectors and observers assigned to a procurement. They are not TWG, so
 * they are kept as one row per person, released ones included.
 */
export function mapActivityAssignments(rows: unknown): Row[] {
  return list(rows)
    .filter((row) => row.role === "inspector" || row.role === "observer")
    .map((row) => ({
      id: String(row.id),
      status: row.releasedAt ? "released" : "active",
      activityId: String(row.activityId),
      role: row.role,
      userId: userIdOf(row.userId),
      email: row.userId,
      name: row.name ?? nameOf(row.userId) ?? "",
      assignedAt: row.assignedAt ?? "",
      assignedByName: nameOf(row.assignedBy) ?? "",
      releasedAt: row.releasedAt ?? undefined,
      releaseReason: row.releaseReason ?? undefined,
      officeId: null,
      history: [],
      documents: [],
      createdAt: row.assignedAt ?? "",
      updatedAt: row.releasedAt ?? row.assignedAt ?? "",
    }));
}

/**
 * TWG teams: the backend assigns one person at a time; the screens show the
 * team assigned to each procurement. Observers and inspectors are not TWG.
 */
export function mapTwgAssignments(rows: unknown, activities: Row[]): Row[] {
  const twg = list(rows).filter((row) => row.role === "twg_lead" || row.role === "twg_member");
  const byActivity = new Map<string, Row[]>();

  for (const row of twg) {
    byActivity.set(String(row.activityId), [...(byActivity.get(String(row.activityId)) ?? []), row]);
  }

  return Array.from(byActivity.entries()).map(([activityId, people]) => {
    const activity = activities.find((item) => item.id === activityId);
    const active = people.filter((person) => !person.releasedAt);
    const required = people.some((person) => person.declarationRequired);
    const undeclared = active.some((person) => !(person.declaration as Row | null));
    const first = [...people].sort((a, b) => String(a.assignedAt).localeCompare(String(b.assignedAt)))[0];

    return {
      id: `twg-${activityId}`,
      status: active.length === 0 ? "released" : required && undeclared ? "pending_coi" : "active",
      number: `TWG-${activity?.referenceNo ?? activityId}`,
      activityId,
      activityRef: activity?.referenceNo ?? "",
      activityTitle: activity?.title ?? "",
      committeeId: "",
      scope: [],
      members: people.map((person) => {
        const declaration = person.declaration as Row | null;

        return {
          key: String(person.id),
          userId: userIdOf(person.userId),
          name: person.name ?? nameOf(person.userId) ?? "",
          position: titleOf(person.userId),
          role: person.role === "twg_lead" ? "twg_head" : "twg_member",
          declaration: declaration ? { status: declaration.declaration, at: declaration.at, recordedByName: person.name, selfDeclared: true, note: declaration.statement } : { status: "pending" },
          replaced: person.releasedAt ? { at: person.releasedAt, byName: "", reason: person.releaseReason ?? "", replacementKey: "" } : undefined,
        };
      }),
      assignedById: userIdOf(first?.assignedBy) ?? "",
      assignedByName: nameOf(first?.assignedBy) ?? "",
      assignedAt: first?.assignedAt ?? "",
      releasedAt: active.length === 0 ? people.map((person) => String(person.releasedAt)).sort().at(-1) : undefined,
      officeId: null,
      history: [],
      createdAt: first?.assignedAt ?? "",
      updatedAt: first?.assignedAt ?? "",
    };
  });
}

/** Connected mode: before attendance is recorded, the committee's current members are expected, not yet marked. */
export function expectedAttendance(committee: { versions: Array<{ members: Array<{ key: string; userId?: string; name: string; position: string; role: string; voting: boolean }> }> } | undefined) {
  const current = committee?.versions.at(-1)?.members ?? [];

  return current.map((item) => ({
    key: item.key,
    userId: item.userId,
    name: item.name,
    position: item.position,
    roleLabel: MEMBER_ROLE_META[item.role as keyof typeof MEMBER_ROLE_META]?.label ?? item.role.replaceAll("_", " "),
    kind: (item.role.startsWith("secretariat") ? "secretariat" : item.role.startsWith("twg") ? "twg" : "member") as "member" | "secretariat" | "twg",
    voting: item.voting,
    present: null,
  }));
}

export function mapMeetings(rows: unknown): Row[] {
  return list(rows).map((row) => {
    const minutes = [...list(row.minutes)].sort((a, b) => Number(a.version) - Number(b.version));
    const latest = minutes.at(-1);

    return {
      id: row.id,
      status: row.status,
      number: row.number,
      title: row.title,
      type: row.type,
      committeeId: row.committeeId,
      activityIds: row.activityId ? [row.activityId] : [],
      scheduledAt: row.scheduledAt,
      venue: row.venue ?? "",
      agenda: [],
      attendance: list(row.attendance).map((entry, index) => ({
        key: `att-${index}`,
        userId: userIdOf(entry.userId),
        name: entry.name,
        position: titleOf(entry.userId),
        roleLabel: String(entry.kind),
        kind: entry.kind,
        voting: entry.kind === "member",
        present: entry.present,
      })),
      minutes: latest ? { text: latest.content, preparedById: "", preparedByName: "", preparedAt: latest.at, version: latest.version, reason: latest.reason ?? undefined } : undefined,
      minutesVersions: minutes.length,
      heldAt: row.heldAt ?? undefined,
      cancelReason: row.cancelReason ?? undefined,
      documents: [],
      history: list(row.history).map((entry) => ({ ...entry, actorId: userIdOf(entry.actorId) })),
      officeId: null,
      createdAt: row.scheduledAt,
      updatedAt: row.heldAt ?? row.scheduledAt,
    };
  });
}

/** The resolution body is stored as text: WHEREAS and RESOLVED clauses, one per paragraph. */
export function resolutionBody(whereas: string[], resolved: string[]): string {
  // A clause typed with its own "WHEREAS," or "RESOLVED," is not prefixed twice.
  const bare = (clause: string, prefix: string) => clause.trim().replace(new RegExp(`^${prefix},?\\s*`, "i"), "");

  return [...whereas.map((clause) => `WHEREAS, ${bare(clause, "WHEREAS")}`), ...resolved.map((clause) => `RESOLVED, ${bare(clause, "RESOLVED")}`)].join("\n\n");
}

function clauses(body: string, prefix: string): string[] {
  return body
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.toUpperCase().startsWith(prefix))
    .map((paragraph) => paragraph.replace(new RegExp(`^(${prefix},?\\s*)+`, "i"), ""));
}

export function mapResolutions(rows: unknown): Row[] {
  return list(rows).map((row) => {
    const history = list(row.history);
    const body = String(row.body ?? "");
    const drafted = history[0];
    const submitted = historyEntry(history, "submit");
    const approved = historyEntry(history, "approve");
    const whereas = clauses(body, "WHEREAS");
    const resolved = clauses(body, "RESOLVED");

    return {
      id: row.id,
      status: row.status,
      number: row.number,
      seq: row.number,
      title: row.title,
      type: row.type,
      activityId: row.activityId ?? undefined,
      meetingId: row.meetingId ?? undefined,
      whereas,
      // A body written without the clause prefixes is kept as one resolution clause.
      resolved: whereas.length === 0 && resolved.length === 0 && body ? [body] : resolved,
      resolvedOn: manilaDate(row.approvedAt ?? drafted?.at),
      draftedById: userIdOf(drafted?.actorId) ?? "",
      draftedByName: drafted?.actorName ?? "",
      draftedAt: drafted?.at ?? "",
      submittedAt: submitted?.at ?? undefined,
      approvedAt: row.approvedAt ?? undefined,
      approvedById: userIdOf(approved?.actorId),
      approvedByName: approved?.actorName ?? undefined,
      contentHash: row.contentHash ?? undefined,
      workflowRecordVersion: row.workflowRecordVersion,
      recordVersion: row.recordVersion,
      documents: [],
      history: history.map((entry) => ({ ...entry, actorId: userIdOf(entry.actorId) })),
      officeId: null,
      createdAt: drafted?.at ?? "",
      updatedAt: row.approvedAt ?? drafted?.at ?? "",
    };
  });
}

export function mapMyca(rows: unknown, officeIdOf: (code: unknown) => string | null): Row[] {
  return list(rows).map((row) => {
    const history = list(row.history);
    const years = list(row.yearAmounts).sort((a, b) => Number(a.fiscalYear) - Number(b.fiscalYear));
    const issuance = (row.issuance ?? null) as Row | null;
    const requested = history[0];

    return {
      id: row.id,
      status: row.status,
      number: row.number,
      title: row.title,
      officeId: officeIdOf(row.officeId),
      category: "",
      requestedById: userIdOf(requested?.actorId),
      requestedByName: requested?.actorName ?? "",
      proposalId: row.proposalId ?? undefined,
      fundSource: "",
      startFiscalYear: Number(years[0]?.fiscalYear ?? 0),
      endFiscalYear: Number(years.at(-1)?.fiscalYear ?? 0),
      totalCost: row.totalAmount,
      yearlyAmounts: years.map((year) => ({ fiscalYear: Number(year.fiscalYear), amount: String(year.amount) })),
      justification: row.justification ?? "",
      // The applicability rules are unresolved (questions G4); the backend records none.
      applicability: { spansFiscalYears: years.length > 1, chargedToMultipleYears: years.length > 1, recurringAnnualService: false },
      submittedAt: historyEntry(history, "submit")?.at ?? undefined,
      endorsedAt: historyEntry(history, "endorse")?.at ?? undefined,
      endorsedByName: historyEntry(history, "endorse")?.actorName ?? undefined,
      issuance:
        issuance && issuance.reference
          ? {
              reference: issuance.reference,
              issuedBy: issuance.authority ?? "",
              issuedOn: issuance.issuedOn ?? "",
              validFrom: issuance.validFrom ?? "",
              validTo: issuance.validTo ?? "",
              yearlyAmounts: years.map((year) => ({ fiscalYear: Number(year.fiscalYear), amount: String(year.amount) })),
              coveredProjects: row.title,
              enteredById: userIdOf(issuance.recordedBy) ?? "",
              enteredByName: nameOf(issuance.recordedBy) ?? "",
              enteredAt: issuance.recordedAt ?? "",
            }
          : undefined,
      workflowRecordVersion: row.workflowRecordVersion,
      documents: list(row.documents),
      history: history.map((entry) => ({ ...entry, actorId: userIdOf(entry.actorId) })),
      createdAt: requested?.at ?? "",
      updatedAt: history.at(-1)?.at ?? "",
    };
  });
}
