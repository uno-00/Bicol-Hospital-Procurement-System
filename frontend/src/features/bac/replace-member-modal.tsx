"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { addNotification, newId, nowIso } from "@/mock/actions";
import { updateRecord } from "@/mock/modules/bac/mutations";
import { DEMO_TODAY } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import { assignmentHref } from "@/mock/modules/bac/links";
import { versionOn } from "@/mock/modules/bac/selectors";
import type { BacCommittee, TwgAssignment, TwgAssignmentMember } from "@/mock/modules/bac/types";
import { actorOf, useSession } from "@/mock/session";

const OTHER = "__other__";

function Body({ assignment, member, onClose }: { assignment: TwgAssignment; member: TwgAssignmentMember; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const committees = useCollection<BacCommittee>("bacCommittees");
  const committee = committees.find((candidate) => candidate.id === assignment.committeeId);
  const pool = committee ? versionOn(committee, DEMO_TODAY).members.filter((candidate) => !assignment.members.some((item) => item.key === candidate.key)) : [];
  const [choice, setChoice] = useState(pool[0]?.key ?? OTHER);
  const [name, setName] = useState("");
  const [position, setPosition] = useState("");
  const [reason, setReason] = useState(member.declaration.status === "conflict" ? "Member inhibited after declaring a conflict of interest." : "");
  const [error, setError] = useState<string | null>(null);

  function submit() {
    if (!user) {
      return;
    }

    const fromPool = pool.find((candidate) => candidate.key === choice);

    if (!fromPool && (name.trim().length < 3 || position.trim().length < 3)) return setError("Enter the replacement's full name and position.");
    if (reason.trim().length < 5) return setError("Give the reason for the replacement (at least 5 characters).");

    const at = nowIso();
    const replacement: TwgAssignmentMember = {
      key: fromPool?.key ?? newId("twg"),
      userId: fromPool?.userId,
      name: fromPool?.name ?? name.trim(),
      position: fromPool?.position ?? position.trim(),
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
        tone: "brand",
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
          <Button onClick={submit}>Replace member</Button>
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
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" htmlFor="rep-name" required>
              <Input id="rep-name" value={name} placeholder="e.g. Engr. Noel Barcena" onChange={(event) => setName(event.target.value)} />
            </Field>
            <Field label="Position" htmlFor="rep-position" required>
              <Input id="rep-position" value={position} placeholder="e.g. Engineer II, EFMS" onChange={(event) => setPosition(event.target.value)} />
            </Field>
          </div>
        ) : null}
        <Field label="Reason" htmlFor="rep-reason" required>
          <Textarea id="rep-reason" rows={2} value={reason} onChange={(event) => setReason(event.target.value)} />
        </Field>
        {error ? (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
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
