"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { backendRole } from "@/lib/api/bac-sync";
import { emailOf } from "@/lib/api/planning-sync";
import { addCommitteeMember, createCommittee } from "@/lib/api/procurement-commands";
import { formatDate } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { addRecord } from "@/mock/modules/bac/mutations";
import { DEMO_TODAY } from "@/mock/clock";
import { BAC_COMMITTEE_ID, isVotingRole } from "@/mock/modules/bac/labels";
import type { BacCommittee, CommitteeMember } from "@/mock/modules/bac/types";
import { actorOf, useSession } from "@/mock/session";
import { hasCompositionErrors, MemberEditor, validateComposition, type CompositionErrors } from "./member-editor";

interface FormErrors {
  name?: string;
  code?: string;
  mandate?: string;
  officeOrderNo?: string;
  effectiveFrom?: string;
  composition?: CompositionErrors;
}

function Body({ committees, onClose }: { committees: BacCommittee[]; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const [name, setName] = useState("Technical Working Group — ");
  const [code, setCode] = useState("TWG-");
  const [mandate, setMandate] = useState("");
  const [officeOrderNo, setOfficeOrderNo] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState(DEMO_TODAY);
  const [members, setMembers] = useState<CommitteeMember[]>([]);
  const [errors, setErrors] = useState<FormErrors>({});

  async function submit() {
    if (!user) {
      return;
    }

    const next: FormErrors = {};
    const composition = validateComposition("twg", members);
    const trimmedCode = code.trim().toUpperCase();

    if (name.trim().length < 30) next.name = "Enter the full name, e.g. Technical Working Group — IT Equipment.";
    if (!PROCUREMENT_FROM_API && !/^TWG-[A-Z]{2,4}$/.test(trimmedCode)) next.code = "Use TWG- followed by 2 to 4 letters, e.g. TWG-IT.";
    else if (committees.some((committee) => committee.code === trimmedCode)) next.code = "Another committee already uses this code.";
    if (mandate.trim().length < 20) next.mandate = "Describe what the TWG supports (at least 20 characters).";
    if (PROCUREMENT_FROM_API ? officeOrderNo.trim().length < 3 : !/^\d{4}-\d{3}$/.test(officeOrderNo.trim())) next.officeOrderNo = "Use the format YYYY-NNN, for example 2026-035.";
    if (!effectiveFrom) next.effectiveFrom = "Enter the effective date.";
    if (hasCompositionErrors(composition)) next.composition = composition;

    setErrors(next);

    if (Object.keys(next).length > 0) {
      return;
    }

    if (PROCUREMENT_FROM_API) {
      if (members.some((member) => !member.userId)) {
        setErrors({ name: "Every member needs a BPMS account." });
        return;
      }

      const created = await createCommittee({ kind: "twg", name: name.trim(), basis: `${officeOrderNo.trim()} — ${mandate.trim()}`, effectiveFrom });

      if (!created.ok) {
        setErrors({ name: created.error });
        return;
      }

      for (const member of members) {
        const added = await addCommitteeMember(created.value, { email: emailOf(member.userId ?? ""), role: backendRole(member.role), effectiveFrom });

        if (!added.ok) {
          toast.error(`${member.name} was not added`, added.error);
          return;
        }
      }

      toast.success("Technical Working Group constituted");
      onClose();
      return;
    }

    const at = nowIso();
    const id = newId("twg");
    const shortName = name.trim().replace(/^Technical Working Group\s*—\s*/i, "TWG ");
    const record: BacCommittee = {
      id,
      status: "active",
      code: trimmedCode,
      name: name.trim(),
      shortName,
      kind: "twg",
      mandate: mandate.trim(),
      parentCommitteeId: BAC_COMMITTEE_ID,
      officeId: "off-bac",
      versions: [
        {
          version: 1,
          officeOrderNo: officeOrderNo.trim(),
          effectiveFrom,
          effectiveTo: null,
          members: members.map((member) => ({ ...member, name: member.name.trim(), position: member.position.trim(), voting: isVotingRole(member.role, "twg"), since: effectiveFrom })),
          reason: "Creation of the Technical Working Group upon recommendation of the BAC.",
          recordedById: user.id,
          recordedByName: user.name,
          recordedAt: at,
        },
      ],
      documents: [],
      history: [
        { id: newId("his"), at, actorId: user.id, actorName: user.name, actorRole: user.primaryRole.name, action: `Committee constituted — Office Order No. ${officeOrderNo.trim()}`, actionCode: "constitute" },
      ],
      createdAt: at,
      updatedAt: at,
    };

    addRecord("bacCommittees", record, actorOf(user), `Constituted ${record.name} (Office Order No. ${officeOrderNo.trim()})`);
    toast.success("Technical Working Group constituted", `${shortName} is effective ${formatDate(effectiveFrom)}.`);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title="Constitute a Technical Working Group"
      description="Records the Office Order creating the TWG and its first composition. Later changes are added as new versions."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()}>Constitute TWG</Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Name" htmlFor="twg-name" required error={errors.name} className="sm:col-span-2">
            <Input id="twg-name" value={name} invalid={Boolean(errors.name)} onChange={(event) => setName(event.target.value)} />
          </Field>
          <Field label="Code" htmlFor="twg-code" required error={errors.code}>
            <Input id="twg-code" value={code} invalid={Boolean(errors.code)} onChange={(event) => setCode(event.target.value)} />
          </Field>
        </div>
        <Field label="Mandate" htmlFor="twg-mandate" required error={errors.mandate}>
          <Textarea id="twg-mandate" rows={2} value={mandate} invalid={Boolean(errors.mandate)} placeholder="The procurements this TWG supports and its tasks." onChange={(event) => setMandate(event.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Office Order No." htmlFor="twg-oo" required error={errors.officeOrderNo}>
            <Input id="twg-oo" value={officeOrderNo} placeholder="2026-035" invalid={Boolean(errors.officeOrderNo)} onChange={(event) => setOfficeOrderNo(event.target.value)} />
          </Field>
          <Field label="Effective date" htmlFor="twg-effective" required error={errors.effectiveFrom}>
            <Input id="twg-effective" type="date" value={effectiveFrom} invalid={Boolean(errors.effectiveFrom)} onChange={(event) => setEffectiveFrom(event.target.value)} />
          </Field>
        </div>
        <div>
          <p className="mb-2 text-sm font-medium text-slate-700">Members</p>
          {members.length === 0 ? <p className="mb-2 text-sm text-slate-500">Add the TWG Head and at least two members.</p> : null}
          <MemberEditor kind="twg" members={members} onChange={setMembers} since={effectiveFrom} errors={errors.composition} />
        </div>
      </div>
    </Modal>
  );
}

/** Creates a new TWG committee (bac.committee.manage). */
export function NewTwgModal({ committees, open, onClose }: { committees: BacCommittee[]; open: boolean; onClose: () => void }) {
  return open ? <Body committees={committees} onClose={onClose} /> : null;
}
