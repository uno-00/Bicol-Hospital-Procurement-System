import { sumAmounts } from "@/lib/decimal";
import { toDate } from "@/mock/clock";
import { quorumRequired } from "./rules";
import type { BacCommittee, BacMeeting, CommitteeMember, CompositionVersion, TwgAssignment, TwgAssignmentMember, YearAmount } from "./types";

/** Pure helpers shared by the BAC & MYCA workflows, seed data and screens. */

const DAY_MS = 86_400_000;

/** ISO date (YYYY-MM-DD) shifted by whole days, in Manila time. */
export function addDays(date: string, days: number): string {
  const target = new Date(toDate(date.slice(0, 10)).getTime() + days * DAY_MS);

  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(target);
}

export function currentVersion(committee: BacCommittee): CompositionVersion {
  return committee.versions.find((version) => version.effectiveTo === null) ?? committee.versions[committee.versions.length - 1];
}

/** The composition in force on a given date (effective-dated). */
export function versionOn(committee: BacCommittee, date: string): CompositionVersion {
  const day = date.slice(0, 10);

  return (
    committee.versions.find((version) => version.effectiveFrom <= day && (version.effectiveTo === null || version.effectiveTo >= day)) ??
    currentVersion(committee)
  );
}

export function votingMembers(version: CompositionVersion): CommitteeMember[] {
  return version.members.filter((member) => member.voting);
}

export interface CompositionChange {
  kind: "added" | "removed" | "role_changed" | "position_changed";
  member: CommitteeMember;
  previous?: CommitteeMember;
}

/** What changed between two compositions, matched by each person's stable key. */
export function diffMembers(previous: CommitteeMember[] | undefined, next: CommitteeMember[]): CompositionChange[] {
  if (!previous) {
    return next.map((member) => ({ kind: "added", member }));
  }

  const before = new Map(previous.map((member) => [member.key, member]));
  const after = new Map(next.map((member) => [member.key, member]));
  const changes: CompositionChange[] = [];

  for (const member of next) {
    const old = before.get(member.key);

    if (!old) {
      changes.push({ kind: "added", member });
    } else if (old.role !== member.role) {
      changes.push({ kind: "role_changed", member, previous: old });
    } else if (old.position !== member.position) {
      changes.push({ kind: "position_changed", member, previous: old });
    }
  }

  for (const member of previous) {
    if (!after.has(member.key)) {
      changes.push({ kind: "removed", member });
    }
  }

  return changes;
}

export function previousVersion(committee: BacCommittee, version: CompositionVersion): CompositionVersion | undefined {
  return committee.versions.find((candidate) => candidate.version === version.version - 1);
}

export interface QuorumState {
  voting: number;
  present: number;
  required: number;
  recorded: boolean;
  met: boolean;
}

export function quorumOf(meeting: Pick<BacMeeting, "attendance">): QuorumState {
  const voting = meeting.attendance.filter((entry) => entry.voting);
  const present = voting.filter((entry) => entry.present === true).length;
  const required = quorumRequired(voting.length);
  const recorded = voting.length > 0 && voting.every((entry) => entry.present !== null);

  return { voting: voting.length, present, required, recorded, met: recorded && present >= required };
}

export function activeAssignmentMembers(assignment: Pick<TwgAssignment, "members">): TwgAssignmentMember[] {
  return assignment.members.filter((member) => !member.replaced);
}

export interface DeclarationSummary {
  total: number;
  signed: number;
  pending: TwgAssignmentMember[];
  conflicts: TwgAssignmentMember[];
}

export function declarationSummary(assignment: Pick<TwgAssignment, "members">): DeclarationSummary {
  const members = activeAssignmentMembers(assignment);

  return {
    total: members.length,
    signed: members.filter((member) => member.declaration.status !== "pending").length,
    pending: members.filter((member) => member.declaration.status === "pending"),
    conflicts: members.filter((member) => member.declaration.status === "conflict"),
  };
}

export function sumYearAmounts(amounts: YearAmount[]): string {
  return sumAmounts(amounts.map((entry) => entry.amount));
}

export function fiscalYearsBetween(start: number, end: number): number[] {
  const years: number[] = [];

  for (let year = start; year <= end; year += 1) {
    years.push(year);
  }

  return years;
}

export function coverageLabel(start: number, end: number): string {
  return start === end ? `FY ${start}` : `FY ${start}–${end}`;
}

/** Next number in a series such as BAC-MTG-2026-043, from existing references. */
export function nextSequence(existing: string[], prefix: string, width = 3): string {
  const numbers = existing
    .filter((value) => value.startsWith(prefix))
    .map((value) => Number.parseInt(value.slice(prefix.length), 10))
    .filter((value) => Number.isFinite(value));
  const next = (numbers.length > 0 ? Math.max(...numbers) : 0) + 1;

  return `${prefix}${String(next).padStart(width, "0")}`;
}
