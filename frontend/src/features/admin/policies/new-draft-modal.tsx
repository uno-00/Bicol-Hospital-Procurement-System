"use client";

import { useState } from "react";
import { FilePlus2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { formatDate } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { DEMO_TODAY } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import { MOCK_LEGAL_SOURCE } from "@/mock/modules/admin/constants";
import type { Policy, PolicyDraft, PolicyValidation } from "@/mock/modules/admin/types";
import { actorOf, useSession } from "@/mock/session";
import { isIsoDate, VALIDATION_META } from "../lib";
import { addAdminRecord } from "../store";
import { baseVersionFor, firstOfNextMonth, nextVersionNumber } from "./policy-helpers";

interface DraftForm {
  effectiveFrom: string;
  validation: PolicyValidation;
  legalSource: string;
  sectionReference: string;
  validationEvidence: string;
  changeNote: string;
}

type Errors = Partial<Record<keyof DraftForm, string>>;

export const VALIDATION_OPTIONS = (Object.keys(VALIDATION_META) as PolicyValidation[]).map((value) => ({
  value,
  label:
    value === "mock"
      ? "Pending validation — no confirmed legal source yet"
      : value === "pending"
        ? "Under legal review — source cited, awaiting confirmation"
        : "Validated — source confirmed",
}));

/** Shared validation for draft details (new draft and draft editing). */
export function draftDetailErrors(form: DraftForm): Errors {
  const errors: Errors = {};

  if (!isIsoDate(form.effectiveFrom)) {
    errors.effectiveFrom = "Enter a valid date.";
  } else if (form.effectiveFrom < DEMO_TODAY) {
    errors.effectiveFrom = "A version never takes effect retroactively — use today or a later date.";
  }

  if (form.validation !== "mock" && form.legalSource.trim().length < 8) {
    errors.legalSource = "Cite the issuance and section the values come from.";
  }

  if (form.validation === "validated" && form.validationEvidence.trim().length < 8) {
    errors.validationEvidence = "Record who confirmed the source and the reference (e.g. Legal opinion number).";
  }

  if (form.changeNote.trim().length < 10) {
    errors.changeNote = "Describe what changes in this version and why (at least 10 characters).";
  }

  return errors;
}

export type { DraftForm };

export function NewDraftModal({ policy, open, onClose }: { policy: Policy; open: boolean; onClose: () => void }) {
  if (!open) {
    return null;
  }

  return <NewDraftBody policy={policy} onClose={onClose} />;
}

function NewDraftBody({ policy, onClose }: { policy: Policy; onClose: () => void }) {
  const toast = useToast();
  const { user } = useSession();
  const drafts = useCollection<PolicyDraft>("policyDrafts");
  const base = baseVersionFor(policy);
  const [form, setForm] = useState<DraftForm>({
    effectiveFrom: firstOfNextMonth(),
    validation: base?.validation === "validated" ? "validated" : (base?.validation ?? "mock"),
    legalSource: base && base.validation !== "mock" ? base.legalSource : "",
    sectionReference: base?.sectionReference ?? "",
    validationEvidence: base?.validationEvidence ?? "",
    changeNote: "",
  });
  const [errors, setErrors] = useState<Errors>({});

  if (!user) {
    return null;
  }

  const actor = actorOf(user);
  const version = nextVersionNumber(policy, drafts);

  function set<K extends keyof DraftForm>(key: K, value: DraftForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  function create() {
    if (!user) return;

    const found = draftDetailErrors(form);

    setErrors(found);

    if (Object.keys(found).length > 0) {
      return;
    }

    const at = nowIso();
    const draft: PolicyDraft = {
      id: newId("pdr"),
      status: "draft",
      officeId: null,
      policyId: policy.id,
      policyCode: policy.code,
      policyTitle: policy.title,
      number: `${policy.code} v${version}`,
      version,
      basedOnVersion: base?.version ?? null,
      legalSource: form.validation === "mock" ? MOCK_LEGAL_SOURCE : form.legalSource.trim(),
      sectionReference: form.sectionReference.trim() || null,
      validation: form.validation,
      validationEvidence: form.validation === "validated" ? form.validationEvidence.trim() : undefined,
      effectiveFrom: form.effectiveFrom,
      changeNote: form.changeNote.trim(),
      rules: base ? base.rules.map((rule) => ({ ...rule })) : [],
      preparedById: user.id,
      preparedByName: user.name,
      history: [
        {
          id: newId("his"),
          at,
          actorId: user.id,
          actorName: user.name,
          actorRole: user.primaryRole.name,
          action: "Draft prepared",
          actionCode: "prepare",
          toStatus: "draft",
          note: form.changeNote.trim(),
        },
      ],
      createdAt: at,
      updatedAt: at,
    };

    addAdminRecord("policyDrafts", draft, actor, `Prepared draft ${policy.code} v${version} (effective ${formatDate(form.effectiveFrom)})`);
    toast.success(`Draft version ${version} prepared`, "Edit its rules, then activate it when ready. The version in force is unchanged until then.");
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`New draft version — ${policy.title}`}
      description={`Version ${version} starts as a copy of ${base ? `version ${base.version}` : "an empty rule set"}. It has no effect until it is activated, and activation never overwrites an earlier version.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={FilePlus2} onClick={create}>
            Prepare draft
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Effective from" htmlFor="draft-from" required error={errors.effectiveFrom} hint="Records decided before this date keep the rules that applied then.">
          <Input id="draft-from" type="date" min={DEMO_TODAY} value={form.effectiveFrom} invalid={Boolean(errors.effectiveFrom)} onChange={(event) => set("effectiveFrom", event.target.value)} />
        </Field>
        <Field label="Validation status" htmlFor="draft-validation" required>
          <Select id="draft-validation" value={form.validation} onChange={(event) => set("validation", event.target.value as PolicyValidation)} options={VALIDATION_OPTIONS} />
        </Field>
        <Field
          label="Legal source"
          htmlFor="draft-source"
          required={form.validation !== "mock"}
          error={errors.legalSource}
          className="sm:col-span-2"
          hint={form.validation === "mock" ? "A version pending validation always carries this wording, so nobody mistakes its values for legal fact." : undefined}
        >
          <Input
            id="draft-source"
            value={form.validation === "mock" ? MOCK_LEGAL_SOURCE : form.legalSource}
            disabled={form.validation === "mock"}
            invalid={Boolean(errors.legalSource)}
            onChange={(event) => set("legalSource", event.target.value)}
            placeholder="e.g. RA 12009 IRR, Section …"
          />
        </Field>
        <Field label="Section reference / workaround id" htmlFor="draft-section">
          <Input id="draft-section" value={form.sectionReference} onChange={(event) => set("sectionReference", event.target.value)} placeholder="e.g. WA-PRC-01" />
        </Field>
        {form.validation === "validated" ? (
          <Field label="Validation evidence" htmlFor="draft-evidence" required error={errors.validationEvidence}>
            <Input id="draft-evidence" value={form.validationEvidence} invalid={Boolean(errors.validationEvidence)} onChange={(event) => set("validationEvidence", event.target.value)} placeholder="e.g. Legal Opinion No. 2026-014" />
          </Field>
        ) : null}
        <Field label="What changes and why" htmlFor="draft-note" required error={errors.changeNote} className="sm:col-span-2">
          <Textarea id="draft-note" rows={3} value={form.changeNote} invalid={Boolean(errors.changeNote)} onChange={(event) => set("changeNote", event.target.value)} placeholder="e.g. Quorum raised to a majority of members as requested by the BAC Chairperson." />
        </Field>
        {form.validation === "mock" ? (
          <Alert variant="provisional" className="sm:col-span-2">
            Values in this version stay pending BRHMC confirmation. Replacing them later is another new version — never an edit to an active one.
          </Alert>
        ) : null}
      </div>
    </Modal>
  );
}
