"use client";

import { BadgeCheck, UserPlus, X } from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { newId } from "@/mock/actions";
import { ROLES_BY_CODE } from "@/mock/access/roles";
import { BAC_MAX_VOTING_MEMBERS, BAC_MIN_VOTING_MEMBERS, TWG_MIN_MEMBERS } from "@/mock/modules/bac/rules";
import { isVotingRole, MEMBER_ROLE_META, ROLE_OPTIONS } from "@/mock/modules/bac/labels";
import type { CommitteeKind, CommitteeMember, MemberRole } from "@/mock/modules/bac/types";
import { USERS } from "@/mock/people";

export interface CompositionErrors {
  rows: Record<string, string>;
  general: string[];
}

/** Checks a proposed composition. Numbers are sample values pending BRHMC confirmation. */
export function validateComposition(kind: CommitteeKind, members: CommitteeMember[]): CompositionErrors {
  const rows: Record<string, string> = {};
  const general: string[] = [];
  const seen = new Set<string>();

  for (const member of members) {
    const name = member.name.trim().toLowerCase();

    if (member.name.trim().length < 3) {
      rows[member.key] = "Enter the member's full name.";
    } else if (member.position.trim().length < 3) {
      rows[member.key] = "Enter the member's position.";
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
    if (voting < BAC_MIN_VOTING_MEMBERS || voting > BAC_MAX_VOTING_MEMBERS) {
      general.push(`The BAC needs ${BAC_MIN_VOTING_MEMBERS} to ${BAC_MAX_VOTING_MEMBERS} voting members (currently ${voting}).`);
    }
  } else {
    if (count("twg_head") !== 1) general.push("Designate exactly one TWG Head.");
    if (members.length < TWG_MIN_MEMBERS) general.push(`A TWG needs at least ${TWG_MIN_MEMBERS} members.`);
  }

  return { rows, general };
}

export function hasCompositionErrors(errors: CompositionErrors): boolean {
  return errors.general.length > 0 || Object.keys(errors.rows).length > 0;
}

const STAFF = USERS.filter((user) => user.status === "active" && !user.roleCodes.some((code) => ROLES_BY_CODE.get(code)?.isPlatformAdmin));

/**
 * Editable member list for a new composition. A System Administrator account
 * can never be added — it holds no procurement authority.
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
  const available = STAFF.filter((user) => !members.some((member) => member.userId === user.id));

  function update(key: string, patch: Partial<CommitteeMember>) {
    onChange(members.map((member) => (member.key === key ? { ...member, ...patch } : member)));
  }

  function addBlank() {
    onChange([...members, { key: newId("mem"), name: "", position: "", role: defaultRole, voting: isVotingRole(defaultRole, kind), since }]);
  }

  function addStaff(userId: string) {
    const user = STAFF.find((candidate) => candidate.id === userId);

    if (user) {
      onChange([...members, { key: newId("mem"), userId: user.id, name: user.name, position: user.title, role: defaultRole, voting: isVotingRole(defaultRole, kind), since }]);
    }
  }

  return (
    <div className="space-y-3">
      <div className="hidden grid-cols-12 gap-3 px-1 text-xs font-semibold uppercase tracking-wide text-slate-500 sm:grid">
        <span className="col-span-4">Name</span>
        <span className="col-span-4">Position</span>
        <span className="col-span-3">Role</span>
      </div>
      <ul className="space-y-2">
        {members.map((member) => (
          <li key={member.key} className="rounded-lg border border-slate-200 p-2.5 sm:border-0 sm:p-0">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-center sm:gap-3">
              <div className="sm:col-span-4">
                {member.userId ? (
                  <p className="flex items-center gap-1.5 py-2 text-sm font-medium text-slate-900">
                    {member.name}
                    <BadgeCheck className="size-4 text-brand-600" aria-label="Has a BPMS account" />
                  </p>
                ) : (
                  <Input aria-label="Member name" placeholder="Full name" value={member.name} invalid={Boolean(errors?.rows[member.key]) && member.name.trim().length < 3} onChange={(event) => update(member.key, { name: event.target.value })} />
                )}
              </div>
              <div className="sm:col-span-4">
                <Input aria-label="Position" placeholder="Position and office" value={member.position} onChange={(event) => update(member.key, { position: event.target.value })} />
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
            {errors?.rows[member.key] ? <p className="mt-1 text-xs font-medium text-rose-600">{errors.rows[member.key]}</p> : null}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" icon={UserPlus} onClick={addBlank}>
          Add member
        </Button>
        {available.length > 0 ? (
          <Select
            aria-label="Add staff with a BPMS account"
            className="w-auto min-w-56 py-1.5"
            value=""
            placeholder="Add staff with a BPMS account…"
            options={available.map((user) => ({ value: user.id, label: `${user.name} — ${user.title}` }))}
            onChange={(event) => addStaff(event.target.value)}
          />
        ) : null}
      </div>
      {errors && errors.general.length > 0 ? (
        <ul className="space-y-1 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700" role="alert">
          {errors.general.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
