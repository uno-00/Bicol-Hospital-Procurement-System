"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field, FileChip, FileDrop, Input, Textarea, type PickedFile } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { backendRole } from "@/lib/api/bac-sync";
import { emailOf } from "@/lib/api/planning-sync";
import { addCommitteeMember, endCommitteeMember } from "@/lib/api/procurement-commands";
import { formatDate } from "@/lib/format";
import { addNotification, newId, nowIso } from "@/mock/actions";
import { updateRecord } from "@/mock/modules/bac/mutations";
import { DEMO_TODAY } from "@/mock/clock";
import { isVotingRole } from "@/mock/modules/bac/labels";
import { committeeTabHref } from "@/mock/modules/bac/links";
import { addDays, diffMembers, versionOn } from "@/mock/modules/bac/selectors";
import type { BacCommittee, CommitteeMember, CompositionVersion } from "@/mock/modules/bac/types";
import { actorOf, useSession } from "@/mock/session";
import type { DocumentRef } from "@/mock/types";
import { CompositionChangeList } from "./composition-history";
import { hasCompositionErrors, MemberEditor, validateComposition, type CompositionErrors } from "./member-editor";

const ORDER_PATTERN = /^\d{4}-\d{3}$/;

interface FormErrors {
  officeOrderNo?: string;
  effectiveFrom?: string;
  reason?: string;
  composition?: CompositionErrors;
  noChange?: string;
}

function Body({ committee, onClose }: { committee: BacCommittee; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const base = versionOn(committee, DEMO_TODAY);
  const latest = committee.versions[committee.versions.length - 1];
  const [step, setStep] = useState<"edit" | "review">("edit");
  const [members, setMembers] = useState<CommitteeMember[]>(latest.members);
  const [officeOrderNo, setOfficeOrderNo] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState(DEMO_TODAY);
  const [reason, setReason] = useState("");
  const [file, setFile] = useState<PickedFile | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});

  const changes = diffMembers(latest.members, members);

  function review() {
    const next: FormErrors = {};
    const composition = validateComposition(committee.kind, members);

    if (PROCUREMENT_FROM_API ? officeOrderNo.trim().length < 3 : !ORDER_PATTERN.test(officeOrderNo.trim())) next.officeOrderNo = "Use the format YYYY-NNN, for example 2026-034.";
    else if (committee.versions.some((version) => version.officeOrderNo === officeOrderNo.trim())) next.officeOrderNo = "This Office Order is already recorded for the committee.";
    if (!effectiveFrom) next.effectiveFrom = "Enter the date the Office Order takes effect.";
    else if (effectiveFrom <= latest.effectiveFrom) next.effectiveFrom = `Must be after ${formatDate(latest.effectiveFrom)}, when the latest composition took effect.`;
    if (reason.trim().length < 10) next.reason = "Summarise the reason for the change (at least 10 characters).";
    if (hasCompositionErrors(composition)) next.composition = composition;
    if (changes.length === 0) next.noChange = "No change to record — the members are the same as in the latest Office Order.";

    setErrors(next);

    if (Object.keys(next).length === 0) {
      setStep("review");
    }
  }

  async function record() {
    if (!user) {
      return;
    }

    if (PROCUREMENT_FROM_API) {
      const kept = (member: { key: string; role: string }) => latest.members.some((old) => old.key === member.key && old.role === member.role);
      const reasonText = `${reason.trim()} (Office Order No. ${officeOrderNo.trim()})`;

      for (const old of latest.members.filter((member) => !members.some((item) => item.key === member.key && item.role === member.role))) {
        const ended = await endCommitteeMember(old.key, { effectiveTo: effectiveFrom, reason: reasonText });

        if (!ended.ok) {
          toast.error(`${old.name}'s membership was not ended`, ended.error);
          return;
        }
      }

      for (const member of members.filter((item) => !kept(item))) {
        if (!member.userId) {
          toast.error(`${member.name} has no BPMS account`, "Every member needs a BPMS account.");
          return;
        }

        const added = await addCommitteeMember(committee.id, { email: emailOf(member.userId), role: backendRole(member.role), effectiveFrom, basis: `${officeOrderNo.trim()} — ${reason.trim()}` });

        if (!added.ok) {
          toast.error(`${member.name} was not added`, added.error);
          return;
        }
      }

      toast.success("Composition change recorded", `Effective ${formatDate(effectiveFrom)}.`);
      onClose();
      return;
    }

    const at = nowIso();
    const number = officeOrderNo.trim();
    const finalMembers = members.map((member) => {
      const old = latest.members.find((candidate) => candidate.key === member.key);
      const changed = !old || old.role !== member.role;

      return { ...member, name: member.name.trim(), position: member.position.trim(), voting: isVotingRole(member.role, committee.kind), since: changed ? effectiveFrom : old.since };
    });
    const version: CompositionVersion = {
      version: latest.version + 1,
      officeOrderNo: number,
      effectiveFrom,
      effectiveTo: null,
      members: finalMembers,
      reason: reason.trim(),
      recordedById: user.id,
      recordedByName: user.name,
      recordedAt: at,
    };
    const upload: DocumentRef[] = file
      ? [{ id: newId("doc"), name: file.name, kind: "Office Order", fileType: file.fileType, sizeKb: file.sizeKb, version: 1, status: "pending_review", uploadedAt: at, uploadedBy: user.name }]
      : [];

    updateRecord<BacCommittee>(
      "bacCommittees",
      committee.id,
      (current) => ({
        versions: [...current.versions.map((item) => (item.effectiveTo === null ? { ...item, effectiveTo: addDays(effectiveFrom, -1) } : item)), version],
        documents: [...upload, ...current.documents],
      }),
      actorOf(user),
      `Composition changed — Office Order No. ${number}`,
      { historyAction: `Composition changed — Office Order No. ${number}`, reason: reason.trim(), auditAction: "bac.committee.change_composition" },
    );
    addNotification({
      title: `${committee.shortName} composition changed`,
      body: `Office Order No. ${number} takes effect on ${formatDate(effectiveFrom)}.`,
      href: committeeTabHref(committee.kind === "bac" ? "bac" : "twg"),
      module: "bac",
      tone: "info",
      recipientRoleCodes: ["bac_chair", "bac_member", "bac_secretariat", "twg_evaluator"],
    });
    toast.success("Composition recorded", `Office Order No. ${number} takes effect on ${formatDate(effectiveFrom)}. The earlier version is kept in the history.`);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={`Record composition change — ${committee.shortName}`}
      description="Each Office Order creates a new effective-dated version. Earlier compositions are kept, never overwritten."
      footer={
        step === "edit" ? (
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button iconRight={ArrowRight} onClick={review}>
              Review changes
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" icon={ArrowLeft} onClick={() => setStep("edit")}>
              Back to edit
            </Button>
            <Button icon={ShieldCheck} onClick={() => void record()}>
              Record composition change
            </Button>
          </>
        )
      }
    >
      {step === "edit" ? (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Office Order No." htmlFor="oo-number" required error={errors.officeOrderNo} hint="As printed on the signed Office Order, e.g. 2026-034.">
              <Input id="oo-number" value={officeOrderNo} placeholder="2026-034" invalid={Boolean(errors.officeOrderNo)} onChange={(event) => setOfficeOrderNo(event.target.value)} />
            </Field>
            <Field label="Effective date" htmlFor="oo-effective" required error={errors.effectiveFrom}>
              <Input id="oo-effective" type="date" value={effectiveFrom} invalid={Boolean(errors.effectiveFrom)} onChange={(event) => setEffectiveFrom(event.target.value)} />
            </Field>
          </div>
          <Field label="Reason for the change" htmlFor="oo-reason" required error={errors.reason}>
            <Textarea id="oo-reason" rows={2} value={reason} invalid={Boolean(errors.reason)} placeholder="e.g. Retirement of a member; designation of a replacement." onChange={(event) => setReason(event.target.value)} />
          </Field>
          <div>
            <p className="mb-2 text-sm font-medium text-slate-700">Members under the new Office Order</p>
            <MemberEditor kind={committee.kind} members={members} onChange={setMembers} since={effectiveFrom} errors={errors.composition} />
            {errors.noChange ? <p className="mt-2 text-xs font-medium text-red-600">{errors.noChange}</p> : null}
          </div>
          <Field label="Signed Office Order (optional)">{file ? <FileChip file={file} onRemove={() => setFile(null)} /> : <FileDrop onPick={setFile} hint="PDF scan of the signed Office Order" />}</Field>
        </div>
      ) : (
        <div className="space-y-4">
          <Alert tone="info" title={`Office Order No. ${officeOrderNo.trim()} — effective ${formatDate(effectiveFrom)}`}>
            The version in force (Office Order No. {latest.officeOrderNo}) ends on {formatDate(addDays(effectiveFrom, -1))}. Meetings and resolutions dated before then keep using it.
            {effectiveFrom > DEMO_TODAY ? ` Until ${formatDate(effectiveFrom)}, Office Order No. ${base.officeOrderNo} stays in force.` : ""}
          </Alert>
          <div className="rounded-lg border border-slate-200 p-4">
            <p className="mb-2 text-[13px] font-medium text-slate-500">Changes</p>
            <CompositionChangeList changes={changes} />
          </div>
          <div className="rounded-lg border border-slate-200 p-4 text-sm text-slate-600">
            <p className="mb-1 text-[13px] font-medium text-slate-500">Reason</p>
            {reason.trim()}
          </div>
          {file ? <FileChip file={file} /> : null}
        </div>
      )}
    </Modal>
  );
}

/** Records a new effective-dated composition for a committee (bac.committee.manage / bac.member.manage). */
export function CompositionChangeModal({ committee, open, onClose }: { committee: BacCommittee; open: boolean; onClose: () => void }) {
  return open ? <Body committee={committee} onClose={onClose} /> : null;
}
