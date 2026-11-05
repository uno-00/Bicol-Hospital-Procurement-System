"use client";

import { BadgeCheck, UserPlus, X } from "lucide-react";
import { IconButton } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { newId } from "@/mock/actions";
import { BASE_ROLES_BY_CODE } from "@/mock/access/roles";
import { BAC_MAX_VOTING_MEMBERS, BAC_MIN_VOTING_MEMBERS, TWG_MIN_MEMBERS } from "@/mock/modules/bac/rules";
import { isVotingRole, MEMBER_ROLE_META, ROLE_OPTIONS } from "@/mock/modules/bac/labels";
import type { CommitteeKind, CommitteeMember, MemberRole } from "@/mock/modules/bac/types";
import { officeName, USERS } from "@/mock/people";
import type { DemoUser } from "@/mock/types";

export interface CompositionErrors {
  rows: Record<string, string>;
  general: string[];
}

/** Position as printed on the Office Order, taken from the person's BPMS profile. */
export function positionOf(user: DemoUser): string {
  return [user.title, officeName(user.officeId)].filter(Boolean).join(", ");
}

/** Checks a proposed composition. Numbers are sample values pending BRHMC confirmation. */
export function validateComposition(kind: CommitteeKind, members: CommitteeMember[]): CompositionErrors {
  const rows: Record<string, string> = {};
  const general: string[] = [];
  const seen = new Set<string>();

  for (const member of members) {
    const name = member.name.trim().toLowerCase();

    if (member.name.trim().length < 3) {
      rows[member.key] = "Choose the member from the list of BPMS users.";
    } else if (member.position.trim().length < 3) {
      rows[member.key] = "This person has no position on their BPMS profile — update the profile first.";
    } else if (seen.has(name)) {
      rows[member.key] = "This person is already listed.";
    }

    seen.add(name);
  }

  const count = (role: MemberRole) => members.filter((member) => member.role === role).length;

  if (kind === "bac") {
    const voting = members.filter((member) => isVotingRole(member.role, "bac")).length;

    if (count("chairperson") !== 1) general.push("Designate exactly one Chairperson.");
    if (count("vice_chairperson") > 1) general.push("Designate at most one Vice-Chairperson.");
    if (count("secretariat_head") > 1) general.push("Designate at most one Head of the BAC Secretariat.");
    if (!PROCUREMENT_FROM_API && (voting < BAC_MIN_VOTING_MEMBERS || voting > BAC_MAX_VOTING_MEMBERS)) {
      general.push(`The BAC needs ${BAC_MIN_VOTING_MEMBERS} to ${BAC_MAX_VOTING_MEMBERS} voting members (currently ${voting}).`);
    }
  } else {
    if (count("twg_head") !== 1) general.push("Designate exactly one TWG Head.");
    if (!PROCUREMENT_FROM_API && members.length < TWG_MIN_MEMBERS) general.push(`A TWG needs at least ${TWG_MIN_MEMBERS} members.`);
  }

  return { rows, general };
}

export function hasCompositionErrors(errors: CompositionErrors): boolean {
  return errors.general.length > 0 || Object.keys(errors.rows).length > 0;
}

/** Read on each use: the directory grows when the server's staff list arrives. */
const staff = () => USERS.filter((user) => user.status === "active" && !user.roleCodes.some((code) => BASE_ROLES_BY_CODE.get(code)?.isPlatformAdmin));

/**
 * Editable member list for a new composition. Members are chosen from the BPMS
 * user directory — the position is pulled from the person's profile and is not
 * typed by hand, so an Office Order can never record a position the profile
 * does not hold. A System Administrator account can never be added: it holds no
 * procurement authority.
 */
export function MemberEditor({
  kind,
  members,
  onChange,
  since,
  errors,
}: {
  kind: CommitteeKind;
  members: CommitteeMember[];
  onChange: (members: CommitteeMember[]) => void;
  since: string;
  errors?: CompositionErrors;
}) {
  const roleOptions = ROLE_OPTIONS[kind].map((role) => ({ value: role, label: MEMBER_ROLE_META[role].label }));
  const defaultRole: MemberRole = kind === "bac" ? "member" : "twg_member";
  const available = staff().filter((user) => !members.some((member) => member.userId === user.id));

  function update(key: string, patch: Partial<CommitteeMember>) {
    onChange(members.map((member) => (member.key === key ? { ...member, ...patch } : member)));
  }

  function addStaff(userId: string) {
    const user = staff().find((candidate) => candidate.id === userId);

    if (user) {
      onChange([...members, { key: newId("mem"), userId: user.id, name: user.name, position: positionOf(user), role: defaultRole, voting: isVotingRole(defaultRole, kind), since }]);
    }
  }

  return (
    <div className="space-y-3">
      <div className="hidden grid-cols-12 gap-3 px-1 text-xs font-medium text-slate-500 sm:grid">
        <span className="col-span-4">Name</span>
        <span className="col-span-4">Position (from the BPMS profile)</span>
        <span className="col-span-3">Role</span>
      </div>
      <ul className="space-y-2">
        {members.map((member) => (
          <li key={member.key} className="rounded-lg border border-slate-200 p-2.5 sm:border-0 sm:p-0">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-center sm:gap-3">
              <div className="sm:col-span-4">
                <p className="flex items-center gap-1.5 py-2 text-sm font-medium text-slate-900">
                  {member.name || <span className="font-normal text-slate-400">No member chosen</span>}
                  {member.userId ? <BadgeCheck className="size-4 text-slate-400" aria-label="Has a BPMS account" /> : null}
                </p>
              </div>
              <div className="sm:col-span-4">
                <p
                  className="truncate rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600 ring-1 ring-slate-200 ring-inset"
                  title={member.position}
                  aria-label={`Position of ${member.name}`}
                >
                  {member.position || "—"}
                </p>
              </div>
              <div className="sm:col-span-3">
                <Select
                  aria-label="Committee role"
                  value={member.role}
                  options={roleOptions}
                  onChange={(event) => {
                    const role = event.target.value as MemberRole;
                    update(member.key, { role, voting: isVotingRole(role, kind) });
                  }}
                />
              </div>
              <div className="flex justify-end sm:col-span-1">
                <IconButton icon={X} label={`Remove ${member.name || "member"}`} size="sm" onClick={() => onChange(members.filter((candidate) => candidate.key !== member.key))} />
              </div>
            </div>
            {errors?.rows[member.key] ? <p className="mt-1 text-xs font-medium text-red-600">{errors.rows[member.key]}</p> : null}
          </li>
        ))}
      </ul>
      {available.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700">
            <UserPlus className="size-4 text-slate-400" aria-hidden />
            Add member
          </span>
          <Select
            aria-label="Add a member from the BPMS user directory"
            className="w-auto min-w-72 py-1.5"
            value=""
            placeholder="Choose a BPMS user…"
            options={available.map((user) => ({ value: user.id, label: `${user.name} — ${positionOf(user)}` }))}
            onChange={(event) => addStaff(event.target.value)}
          />
        </div>
      ) : (
        <p className="text-xs text-slate-500">Every eligible BPMS user is already listed.</p>
      )}
      <p className="text-xs text-slate-500">The position is taken from the person’s BPMS profile and cannot be typed here. Correct it on the user’s profile if it is out of date.</p>
      {errors && errors.general.length > 0 ? (
        <ul className="space-y-1 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700" role="alert">
          {errors.general.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
