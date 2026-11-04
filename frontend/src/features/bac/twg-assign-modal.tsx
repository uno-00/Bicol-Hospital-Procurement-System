"use client";

import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Checkbox, Field, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { emailOf } from "@/lib/api/planning-sync";
import { assignToActivity } from "@/lib/api/procurement-commands";
import { addNotification, newId, nowIso } from "@/mock/actions";
import { addRecord } from "@/mock/modules/bac/mutations";
import { BASE_ROLES_BY_CODE } from "@/mock/access/roles";
import { DEMO_TODAY } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import { MEMBER_ROLE_META } from "@/mock/modules/bac/labels";
import { assignmentHref } from "@/mock/modules/bac/links";
import { COI_DECLARATION_TEXT, TWG_SCOPES } from "@/mock/modules/bac/rules";
import { nextSequence, versionOn } from "@/mock/modules/bac/selectors";
import type { BacCommittee, TwgAssignment, TwgAssignmentMember } from "@/mock/modules/bac/types";
import { USERS } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import { SampleNote } from "./sample-note";
import { useActivityDirectory } from "./use-activity-directory";

const CLOSED_STAGES = new Set(["closed", "cancelled", "failed"]);
/** Read on each use: the directory grows when the server's staff list arrives. */
const staff = () => USERS.filter((user) => user.status === "active" && !user.roleCodes.some((code) => BASE_ROLES_BY_CODE.get(code)?.isPlatformAdmin));

interface FormErrors {
  activityId?: string;
  committeeId?: string;
  members?: string;
  scope?: string;
}

function Body({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const { user } = useSession();
  const toast = useToast();
  const committees = useCollection<BacCommittee>("bacCommittees");
  const assignments = useCollection<TwgAssignment>("twgAssignments");
  const { list } = useActivityDirectory();
  const [activityId, setActivityId] = useState("");
  const [committeeId, setCommitteeId] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [provisionalId, setProvisionalId] = useState("");
  const [scope, setScope] = useState<string[]>(["Technical specifications review", "Technical evaluation", "Post-qualification"]);
  const [remarks, setRemarks] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});

  const twgs = committees.filter((committee) => committee.kind === "twg" && committee.status === "active");
  const busy = new Set(assignments.filter((assignment) => assignment.status !== "released").map((assignment) => assignment.activityId));
  const eligible = list.filter((activity) => !busy.has(activity.id) && !CLOSED_STAGES.has(activity.stage));
  const committee = twgs.find((candidate) => candidate.id === committeeId);
  const roster = committee ? versionOn(committee, DEMO_TODAY).members : [];

  function chooseCommittee(id: string) {
    setCommitteeId(id);
    const chosen = twgs.find((candidate) => candidate.id === id);
    setSelected(chosen ? versionOn(chosen, DEMO_TODAY).members.map((member) => member.key) : []);
  }

  function toggle<T>(list: T[], value: T): T[] {
    return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
  }

  async function submit() {
    if (!user) {
      return;
    }

    const next: FormErrors = {};
    const activity = eligible.find((candidate) => candidate.id === activityId);
    const chosen = roster.filter((member) => selected.includes(member.key));

    if (!activity) next.activityId = "Choose the procurement activity.";
    if (!committee) next.committeeId = "Choose the Technical Working Group.";
    else if (!chosen.some((member) => member.role === "twg_head")) next.members = "Include the TWG Head.";
    else if (!PROCUREMENT_FROM_API && chosen.length < 2) next.members = "Assign at least two TWG members.";
    if (!PROCUREMENT_FROM_API && scope.length === 0) next.scope = "Choose at least one task for the TWG.";

    setErrors(next);

    if (!activity || !committee || Object.keys(next).length > 0) {
      return;
    }

    if (PROCUREMENT_FROM_API) {
      // One backend assignment per person; the lead is the TWG Head.
      const provisional = staff().find((candidate) => candidate.id === provisionalId);
      const people = [...chosen.map((member) => ({ userId: member.userId, name: member.name, role: member.role === "twg_head" ? "twg_lead" : "twg_member" })), ...(provisional ? [{ userId: provisional.id, name: provisional.name, role: "twg_member" }] : [])];

      for (const person of people) {
        if (!person.userId) {
          toast.error(`${person.name} has no BPMS account`, "Only people with BPMS accounts can be assigned.");
          return;
        }

        const outcome = await assignToActivity(activity.id, { email: emailOf(person.userId), role: person.role });

        if (!outcome.ok) {
          toast.error(`${person.name} was not assigned`, outcome.error);
          return;
        }
      }

      toast.success("TWG assigned", "Each member's conflict-of-interest declaration is recorded in their own name.");
      onClose();
      return;
    }

    const at = nowIso();
    const id = newId("twa");
    const tail = activity.ref.match(/(\d{4}-\d{3})$/)?.[1];
    const number = tail ? `TWG-${tail}` : nextSequence(assignments.map((item) => item.number), "TWG-2026-");
    const provisional = staff().find((candidate) => candidate.id === provisionalId);
    const members: TwgAssignmentMember[] = [
      ...chosen.map((member) => ({
        key: member.key,
        userId: member.userId,
        name: member.name,
        position: member.position,
        role: member.role === "twg_head" ? ("twg_head" as const) : ("twg_member" as const),
        declaration: { status: "pending" as const },
      })),
      ...(provisional
        ? [{ key: `prov-${provisional.id}`, userId: provisional.id, name: provisional.name, position: `${provisional.title} (end-user representative)`, role: "provisional_member" as const, declaration: { status: "pending" as const } }]
        : []),
    ];
    const record: TwgAssignment = {
      id,
      number,
      status: "pending_coi",
      activityId: activity.id,
      activityRef: activity.ref,
      activityTitle: activity.title,
      committeeId: committee.id,
      scope,
      members,
      assignedById: user.id,
      assignedByName: user.name,
      assignedAt: at,
      remarks: remarks.trim() || undefined,
      officeId: "off-bac",
      history: [{ id: newId("his"), at, actorId: user.id, actorName: user.name, actorRole: user.primaryRole.name, action: "TWG assigned to the activity", actionCode: "assign", toStatus: "pending_coi" }],
      createdAt: at,
      updatedAt: at,
    };

    addRecord("twgAssignments", record, actorOf(user), `Assigned ${committee.shortName} to ${activity.ref}`);

    const recipients = members.map((member) => member.userId).filter((value): value is string => Boolean(value));

    if (recipients.length > 0) {
      addNotification({
        title: "Your conflict-of-interest declaration is needed",
        body: `You were assigned to the TWG for ${activity.title} (${activity.ref}).`,
        href: assignmentHref(id),
        module: "bac",
        tone: "info",
        recipientUserIds: recipients,
      });
    }

    toast.success("TWG assigned", `${number}: declarations are now pending from ${members.length} members.`);
    onCreated(id);
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Assign a TWG to a procurement activity"
      description="Members must each declare any conflict of interest before the assignment becomes active."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={ShieldCheck} onClick={() => void submit()}>
            Assign TWG
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <Field label="Procurement activity" htmlFor="twa-activity" required error={errors.activityId} hint={eligible.length === 0 ? "Every open activity already has a TWG." : "Activities that already have an active TWG are not listed."}>
          <Select id="twa-activity" value={activityId} placeholder="Choose an activity…" invalid={Boolean(errors.activityId)} options={eligible.map((activity) => ({ value: activity.id, label: `${activity.ref} — ${activity.title}` }))} onChange={(event) => setActivityId(event.target.value)} />
        </Field>
        <Field label="Technical Working Group" htmlFor="twa-committee" required error={errors.committeeId}>
          <Select id="twa-committee" value={committeeId} placeholder="Choose a TWG…" invalid={Boolean(errors.committeeId)} options={twgs.map((item) => ({ value: item.id, label: item.name }))} onChange={(event) => chooseCommittee(event.target.value)} />
        </Field>
        {committee ? (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-slate-700">Members assigned</legend>
            {roster.map((member) => (
              <Checkbox key={member.key} checked={selected.includes(member.key)} onChange={() => setSelected((current) => toggle(current, member.key))} label={`${member.name} — ${MEMBER_ROLE_META[member.role].label}`} description={member.position} />
            ))}
            {errors.members ? <p className="text-xs font-medium text-red-600">{errors.members}</p> : null}
          </fieldset>
        ) : null}
        <Field label="End-user representative (provisional member)" htmlFor="twa-provisional" hint="Optional. A technical person from the requesting office.">
          <Select id="twa-provisional" value={provisionalId} placeholder="None" options={staff().map((person) => ({ value: person.id, label: `${person.name} — ${person.title}` }))} onChange={(event) => setProvisionalId(event.target.value)} />
        </Field>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-slate-700">
            Scope of work<span className="ml-0.5 text-red-600">*</span>
          </legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {TWG_SCOPES.map((item) => (
              <Checkbox key={item} checked={scope.includes(item)} onChange={() => setScope((current) => toggle(current, item))} label={item} />
            ))}
          </div>
          {errors.scope ? <p className="text-xs font-medium text-red-600">{errors.scope}</p> : null}
        </fieldset>
        <Field label="Remarks" htmlFor="twa-remarks">
          <Textarea id="twa-remarks" rows={2} value={remarks} onChange={(event) => setRemarks(event.target.value)} />
        </Field>
        <Alert tone="neutral" title="Conflict-of-interest declaration">
          <p>{COI_DECLARATION_TEXT}</p>
          <SampleNote className="mt-2" note="Declaration wording awaiting BRHMC confirmation" />
        </Alert>
      </div>
    </Modal>
  );
}

/** Assigns a TWG to a procurement activity (bac.twg.assign). */
export function TwgAssignModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  return open ? <Body onClose={onClose} onCreated={onCreated} /> : null;
}
