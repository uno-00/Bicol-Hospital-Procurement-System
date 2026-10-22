"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { Segmented } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { declareConflict } from "@/lib/api/procurement-commands";
import { addNotification, nowIso } from "@/mock/actions";
import { updateRecord } from "@/mock/modules/bac/mutations";
import { DEMO_TODAY, daysFromToday } from "@/mock/clock";
import { assignmentHref } from "@/mock/modules/bac/links";
import { COI_DECLARATION_TEXT } from "@/mock/modules/bac/rules";
import type { CoiDeclaration, TwgAssignment, TwgAssignmentMember } from "@/mock/modules/bac/types";
import { actorOf, useSession } from "@/mock/session";
import { SampleNote } from "./sample-note";

export type DeclarationMode = "self" | "record";

function Body({ assignment, member, mode, onClose }: { assignment: TwgAssignment; member: TwgAssignmentMember; mode: DeclarationMode; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const [outcome, setOutcome] = useState<"no_conflict" | "conflict">("no_conflict");
  const [note, setNote] = useState("");
  const [agree, setAgree] = useState(false);
  const [signedOn, setSignedOn] = useState(DEMO_TODAY);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!user) {
      return;
    }

    if (mode === "self" && !agree) return setError("Confirm that the declaration is true and correct.");
    if (outcome === "conflict" && note.trim().length < 10) return setError("Describe the relationship or interest (at least 10 characters).");
    if (mode === "record" && (!signedOn || daysFromToday(signedOn) > 0)) return setError("Enter the date on the signed form (today or earlier).");

    if (PROCUREMENT_FROM_API) {
      // The backend accepts the declaration only from the assigned person, in their own name.
      if (mode !== "self") return setError("Each assigned person declares in their own name in BPMS; a signed form is kept as a document.");

      const saved = await declareConflict(member.key, outcome, note.trim() || COI_DECLARATION_TEXT);

      if (!saved.ok) return setError(saved.error);

      if (outcome === "conflict") toast.warning("Conflict recorded", "The BAC Secretariat designates a replacement.");
      else toast.success("Declaration signed", "No conflict of interest.");
      onClose();
      return;
    }

    const declaration: CoiDeclaration = {
      status: outcome,
      at: mode === "self" ? nowIso() : `${signedOn}T12:00:00+08:00`,
      recordedByName: user.name,
      selfDeclared: mode === "self",
      note: note.trim() || undefined,
    };
    const action =
      outcome === "conflict" ? `Conflict of interest declared — ${member.name}` : mode === "self" ? `Declaration signed — ${member.name}` : `Signed declaration recorded — ${member.name}`;

    updateRecord<TwgAssignment>(
      "twgAssignments",
      assignment.id,
      (current) => ({ members: current.members.map((item) => (item.key === member.key ? { ...item, declaration } : item)) }),
      actorOf(user),
      `${action} (${assignment.number})`,
      { historyAction: action, auditAction: "bac.twg.declaration" },
    );

    if (outcome === "conflict") {
      addNotification({
        title: `Conflict of interest declared — ${assignment.number}`,
        body: `${member.name} declared a conflict for ${assignment.activityRef}. Designate a replacement before confirming the TWG.`,
        href: assignmentHref(assignment.id),
        module: "bac",
        tone: "danger",
        recipientRoleCodes: ["bac_secretariat"],
      });
      toast.warning("Conflict recorded", "The BAC Secretariat was notified to designate a replacement.");
    } else {
      toast.success(mode === "self" ? "Declaration signed" : "Declaration recorded", `${member.name}: no conflict of interest.`);
    }

    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={mode === "self" ? "Sign your conflict-of-interest declaration" : `Record signed declaration — ${member.name}`}
      description={`${assignment.number} · ${assignment.activityRef} — ${assignment.activityTitle}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={outcome === "conflict" ? "danger" : "primary"} onClick={() => void submit()}>
            {mode === "self" ? "Sign declaration" : "Record declaration"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <blockquote className="rounded-lg border-l-2 border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-700">{COI_DECLARATION_TEXT}</blockquote>
        <SampleNote note="Declaration wording awaiting BRHMC confirmation" />
        <Segmented
          value={outcome}
          onChange={(value) => {
            setOutcome(value as "no_conflict" | "conflict");
            setError(null);
          }}
          options={[
            { id: "no_conflict", label: "No conflict of interest" },
            { id: "conflict", label: "I have a conflict to disclose" },
          ]}
        />
        {outcome === "conflict" ? (
          <Field label="Nature of the conflict" htmlFor="coi-note" required hint="The member inhibits from this procurement and is replaced.">
            <Textarea id="coi-note" rows={3} value={note} onChange={(event) => setNote(event.target.value)} />
          </Field>
        ) : (
          <Field label="Remarks" htmlFor="coi-note">
            <Textarea id="coi-note" rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
          </Field>
        )}
        {mode === "record" ? (
          <Field label="Date on the signed form" htmlFor="coi-date" required hint="Keep the signed paper form with the procurement documents.">
            <Input id="coi-date" type="date" value={signedOn} onChange={(event) => setSignedOn(event.target.value)} />
          </Field>
        ) : (
          <Checkbox checked={agree} onChange={(event) => setAgree(event.target.checked)} label="I confirm this declaration is true and correct." description="Recorded under your account with the date and time. This is not a digital signature." />
        )}
        {error ? (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

/** A member signs, or the Secretariat records a signed paper declaration. */
export function CoiDeclarationModal({ assignment, member, mode, onClose }: { assignment: TwgAssignment; member: TwgAssignmentMember | null; mode: DeclarationMode; onClose: () => void }) {
  return member ? <Body assignment={assignment} member={member} mode={mode} onClose={onClose} /> : null;
}
