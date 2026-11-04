"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { emailOf } from "@/lib/api/planning-sync";
import { assignToActivity, releaseAssignment } from "@/lib/api/procurement-commands";
import { addNotification, newId, nowIso } from "@/mock/actions";
import { updateRecord } from "@/mock/modules/bac/mutations";
import { DEMO_TODAY } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import { assignmentHref } from "@/mock/modules/bac/links";
import { versionOn } from "@/mock/modules/bac/selectors";
import type { BacCommittee, TwgAssignment, TwgAssignmentMember } from "@/mock/modules/bac/types";
import { BASE_ROLES_BY_CODE } from "@/mock/access/roles";
import { USERS } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import { positionOf } from "./member-editor";

const OTHER = "__other__";

/** Read on each use: the directory grows when the server's staff list arrives. */
const staff = () => USERS.filter((user) => user.status === "active" && !user.roleCodes.some((code) => BASE_ROLES_BY_CODE.get(code)?.isPlatformAdmin));

function Body({ assignment, member, onClose }: { assignment: TwgAssignment; member: TwgAssignmentMember; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const committees = useCollection<BacCommittee>("bacCommittees");
  const committee = committees.find((candidate) => candidate.id === assignment.committeeId);
  const pool = committee ? versionOn(committee, DEMO_TODAY).members.filter((candidate) => !assignment.members.some((item) => item.key === candidate.key)) : [];
  const [choice, setChoice] = useState(pool[0]?.key ?? OTHER);
  const [replacementUserId, setReplacementUserId] = useState("");
  const [reason, setReason] = useState(member.declaration.status === "conflict" ? "Member inhibited after declaring a conflict of interest." : "");
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!user) {
      return;
    }

    const fromPool = pool.find((candidate) => candidate.key === choice);
    const fromDirectory = fromPool ? undefined : staff().find((candidate) => candidate.id === replacementUserId);

    if (!fromPool && !fromDirectory) return setError("Choose the replacement from the list of BPMS users.");
    if (reason.trim().length < 5) return setError("Give the reason for the replacement (at least 5 characters).");

    if (PROCUREMENT_FROM_API) {
      const userId = fromPool?.userId ?? fromDirectory?.id;

      if (!userId) return setError("The replacement needs a BPMS account.");

      const released = await releaseAssignment(member.key, reason.trim());

      if (!released.ok) return setError(released.error);

      const assigned = await assignToActivity(assignment.activityId, { email: emailOf(userId), role: member.role === "twg_head" ? "twg_lead" : "twg_member" });

      if (!assigned.ok) return setError(assigned.error);

      toast.success("Member replaced");
      onClose();
      return;
    }

    const at = nowIso();
    const replacement: TwgAssignmentMember = {
      key: fromPool?.key ?? newId("twg"),
      userId: fromPool?.userId ?? fromDirectory?.id,
      name: fromPool?.name ?? fromDirectory!.name,
      position: fromPool?.position ?? positionOf(fromDirectory!),
      role: member.role,
      declaration: { status: "pending" },
    };
    const action = `Member replaced — ${member.name} by ${replacement.name}`;

    updateRecord<TwgAssignment>(
      "twgAssignments",
      assignment.id,
      (current) => ({
        members: [
          ...current.members.map((item) => (item.key === member.key ? { ...item, replaced: { at, byName: user.name, reason: reason.trim(), replacementKey: replacement.key } } : item)),
          replacement,
        ],
      }),
      actorOf(user),
      `${action} (${assignment.number})`,
      { historyAction: action, reason: reason.trim(), auditAction: "bac.twg.replace_member" },
    );

    if (replacement.userId) {
      addNotification({
        title: "Your conflict-of-interest declaration is needed",
        body: `You were designated to the TWG for ${assignment.activityTitle} (${assignment.activityRef}).`,
        href: assignmentHref(assignment.id),
        module: "bac",
        tone: "info",
        recipientUserIds: [replacement.userId],
      });
    }

    toast.success("Member replaced", `${replacement.name} was added. Their declaration is now pending.`);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Replace ${member.name}`}
      description="The replaced member stays on the record with the reason. The replacement must sign a declaration."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()}>Replace member</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Replacement" htmlFor="rep-choice" required>
          <Select
            id="rep-choice"
            value={choice}
            onChange={(event) => {
              setChoice(event.target.value);
              setError(null);
            }}
            options={[...pool.map((candidate) => ({ value: candidate.key, label: `${candidate.name} — ${candidate.position}` })), { value: OTHER, label: "Another person (designated by the BAC)" }]}
          />
        </Field>
        {choice === OTHER ? (
          <Field label="BPMS user" htmlFor="rep-user" required hint="The position is taken from the person’s BPMS profile.">
            <Select
              id="rep-user"
              value={replacementUserId}
              placeholder="Choose a BPMS user…"
              options={staff().filter((candidate) => !assignment.members.some((item) => item.userId === candidate.id)).map((candidate) => ({ value: candidate.id, label: `${candidate.name} — ${positionOf(candidate)}` }))}
              onChange={(event) => {
                setReplacementUserId(event.target.value);
                setError(null);
              }}
            />
          </Field>
        ) : null}
        <Field label="Reason" htmlFor="rep-reason" required>
          <Textarea id="rep-reason" rows={2} value={reason} onChange={(event) => setReason(event.target.value)} />
        </Field>
        {error ? (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

/** Replaces a TWG member on one assignment (bac.twg.assign). */
export function ReplaceMemberModal({ assignment, member, onClose }: { assignment: TwgAssignment; member: TwgAssignmentMember | null; onClose: () => void }) {
  return member ? <Body assignment={assignment} member={member} onClose={onClose} /> : null;
}
