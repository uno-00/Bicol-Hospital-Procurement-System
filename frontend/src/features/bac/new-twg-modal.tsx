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
import type { BacCommittee, CommitteeKind, CommitteeMember } from "@/mock/modules/bac/types";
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

const TEXT = {
  bac: {
    title: "Constitute the Bids and Awards Committee",
    submit: "Constitute BAC",
    done: "Bids and Awards Committee constituted",
    name: "",
    code: "BAC",
    mandate: "The procurement activities this BAC conducts and its responsibilities.",
    members: "Add the Chairperson and the other members.",
  },
  twg: {
    title: "Constitute a Technical Working Group",
    submit: "Constitute TWG",
    done: "Technical Working Group constituted",
    name: "Technical Working Group — ",
    code: "TWG-",
    mandate: "The procurements this TWG supports and its tasks.",
    members: "Add the TWG Head and at least two members.",
  },
} as const;

function Body({ kind, committees, onClose }: { kind: CommitteeKind; committees: BacCommittee[]; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const text = TEXT[kind];
  const [name, setName] = useState<string>(text.name);
  const [code, setCode] = useState<string>(text.code);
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
    const composition = validateComposition(kind, members);
    const trimmedCode = code.trim().toUpperCase();

    if (kind === "bac" && name.trim().length < 10) next.name = "Enter the full name, e.g. BRHMC Bids and Awards Committee.";
    if (kind === "twg" && name.trim().length < 30) next.name = "Enter the full name, e.g. Technical Working Group — IT Equipment.";
    if (!PROCUREMENT_FROM_API && kind === "twg" && !/^TWG-[A-Z]{2,4}$/.test(trimmedCode)) next.code = "Use TWG- followed by 2 to 4 letters, e.g. TWG-IT.";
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

      const created = await createCommittee({ kind, name: name.trim(), basis: `${officeOrderNo.trim()} — ${mandate.trim()}`, effectiveFrom });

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

      toast.success(text.done);
      onClose();
      return;
    }

    const at = nowIso();
    const id = kind === "bac" ? BAC_COMMITTEE_ID : newId("twg");
    const shortName = kind === "bac" ? "BAC" : name.trim().replace(/^Technical Working Group\s*—\s*/i, "TWG ");
    const record: BacCommittee = {
      id,
      status: "active",
      code: trimmedCode,
      name: name.trim(),
      shortName,
      kind,
      mandate: mandate.trim(),
      parentCommitteeId: kind === "bac" ? undefined : BAC_COMMITTEE_ID,
      officeId: "off-bac",
      versions: [
        {
          version: 1,
          officeOrderNo: officeOrderNo.trim(),
          effectiveFrom,
          effectiveTo: null,
          members: members.map((member) => ({ ...member, name: member.name.trim(), position: member.position.trim(), voting: isVotingRole(member.role, kind), since: effectiveFrom })),
          reason: kind === "bac" ? "Constitution of the Bids and Awards Committee." : "Creation of the Technical Working Group upon recommendation of the BAC.",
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
    toast.success(text.done, `${shortName} is effective ${formatDate(effectiveFrom)}.`);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={text.title}
      description={`Records the Office Order creating the ${kind === "bac" ? "BAC" : "TWG"} and its first composition. Later changes are added as new versions.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()}>{text.submit}</Button>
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
          <Textarea id="twg-mandate" rows={2} value={mandate} invalid={Boolean(errors.mandate)} placeholder={text.mandate} onChange={(event) => setMandate(event.target.value)} />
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
          {members.length === 0 ? <p className="mb-2 text-sm text-slate-500">{text.members}</p> : null}
          <MemberEditor kind={kind} members={members} onChange={setMembers} since={effectiveFrom} errors={errors.composition} />
        </div>
      </div>
    </Modal>
  );
}

/** Creates the BAC or a new TWG committee (bac.committee.manage). */
export function NewTwgModal({ kind = "twg", committees, open, onClose }: { kind?: CommitteeKind; committees: BacCommittee[]; open: boolean; onClose: () => void }) {
  return open ? <Body kind={kind} committees={committees} onClose={onClose} /> : null;
}
