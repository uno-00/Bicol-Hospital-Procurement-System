"use client";

import { useState } from "react";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { formatDate } from "@/lib/format";
import { DEMO_TODAY } from "@/mock/clock";
import { MOCK_LEGAL_SOURCE } from "@/mock/modules/admin/constants";
import type { PolicyDraft, PolicyRule, PolicyValidation } from "@/mock/modules/admin/types";
import { actorOf, useSession } from "@/mock/session";
import { formatRuleValue, ruleValueError } from "../lib";
import { updateAdminRecord } from "../store";
import { SampleValueMark } from "../ui";
import { draftDetailErrors, VALIDATION_OPTIONS, type DraftForm } from "./new-draft-modal";

const UNIT_HINT: Partial<Record<PolicyRule["unit"], string>> = {
  peso: "Amount in pesos",
  percent: "Percent",
  count: "Number",
  calendar_days: "Calendar days",
  working_days: "Working days",
  months: "Months",
  minutes: "Minutes",
  hours: "Hours",
  boolean: "Yes or No",
};

/** Editable rule values of a draft. Remount (key) after saving to pick up the stored values. */
export function DraftRulesEditor({ draft }: { draft: PolicyDraft }) {
  const toast = useToast();
  const { user } = useSession();
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(draft.rules.map((rule) => [rule.parameter, rule.value])));
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (!user) {
    return null;
  }

  const actor = actorOf(user);
  const changed = draft.rules.filter((rule) => (values[rule.parameter] ?? "") !== rule.value);

  function save() {
    const found: Record<string, string> = {};

    for (const rule of draft.rules) {
      const error = ruleValueError(rule, values[rule.parameter] ?? "");

      if (error) {
        found[rule.parameter] = error;
      }
    }

    setErrors(found);

    if (Object.keys(found).length > 0) {
      toast.error("Some values need attention", "Fix the highlighted rules before saving.");
      return;
    }

    const summary = changed.map((rule) => `${rule.label}: ${formatRuleValue(rule)} → ${formatRuleValue({ unit: rule.unit, value: values[rule.parameter].trim() })}`);

    updateAdminRecord<PolicyDraft>(
      "policyDrafts",
      draft.id,
      (current) => ({ rules: current.rules.map((rule) => ({ ...rule, value: (values[rule.parameter] ?? rule.value).trim() })) }),
      actor,
      `Edited the rules of draft ${draft.number}: ${summary.join("; ")}`,
      { historyAction: `Draft rules edited (${changed.length})`, auditAction: "policy.rule.updated" },
    );
    toast.success("Draft rules saved", `${changed.length} rule${changed.length === 1 ? "" : "s"} changed. The version in force is unaffected.`);
  }

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
        {draft.rules.map((rule) => {
          const id = `rule-${draft.id}-${rule.parameter}`;

          return (
            <li key={rule.parameter} className="grid gap-2 px-3 py-3 sm:grid-cols-5 sm:items-start">
              <label htmlFor={id} className="sm:col-span-3">
                <span className="block text-sm text-slate-800">{rule.label}</span>
                <code className="text-[11px] text-slate-500">{rule.parameter}</code>
                {rule.applicability ? <span className="block text-xs text-slate-500">Applies to: {rule.applicability}</span> : null}
              </label>
              <div className="sm:col-span-2">
                <Input
                  id={id}
                  value={values[rule.parameter] ?? ""}
                  invalid={Boolean(errors[rule.parameter])}
                  onChange={(event) => {
                    const next = event.target.value;

                    setValues((current) => ({ ...current, [rule.parameter]: next }));
                    setErrors((current) => ({ ...current, [rule.parameter]: "" }));
                  }}
                  placeholder={rule.value === "" ? "Not defined yet" : undefined}
                />
                <p className={errors[rule.parameter] ? "mt-1 text-xs font-medium text-rose-600" : "mt-1 text-xs text-slate-500"}>{errors[rule.parameter] || UNIT_HINT[rule.unit] || "Text"}</p>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
          {draft.validation === "mock" ? <SampleValueMark /> : null}
          {changed.length > 0 ? `${changed.length} unsaved change${changed.length === 1 ? "" : "s"}` : "No unsaved changes"}
        </span>
        <Button size="sm" icon={Save} disabled={changed.length === 0} onClick={save}>
          Save rule values
        </Button>
      </div>
    </div>
  );
}

/** Legal source, validation, effective date and change note of a draft. */
export function DraftDetailsEditor({ draft }: { draft: PolicyDraft }) {
  const toast = useToast();
  const { user } = useSession();
  const [form, setForm] = useState<DraftForm>({
    effectiveFrom: draft.effectiveFrom,
    validation: draft.validation,
    legalSource: draft.validation === "mock" ? "" : draft.legalSource,
    sectionReference: draft.sectionReference ?? "",
    validationEvidence: draft.validationEvidence ?? "",
    changeNote: draft.changeNote,
  });
  const [errors, setErrors] = useState<Partial<Record<keyof DraftForm, string>>>({});

  if (!user) {
    return null;
  }

  const actor = actorOf(user);

  function set<K extends keyof DraftForm>(key: K, value: DraftForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  function save() {
    const found = draftDetailErrors(form);

    setErrors(found);

    if (Object.keys(found).length > 0) {
      return;
    }

    const legalSource = form.validation === "mock" ? MOCK_LEGAL_SOURCE : form.legalSource.trim();

    updateAdminRecord<PolicyDraft>(
      "policyDrafts",
      draft.id,
      {
        effectiveFrom: form.effectiveFrom,
        validation: form.validation,
        legalSource,
        sectionReference: form.sectionReference.trim() || null,
        validationEvidence: form.validation === "validated" ? form.validationEvidence.trim() : undefined,
        changeNote: form.changeNote.trim(),
      },
      actor,
      `Edited the details of draft ${draft.number}: effective ${formatDate(form.effectiveFrom)}, legal source “${legalSource}”`,
      { historyAction: "Draft details edited", auditAction: "policy.draft.updated" },
    );
    toast.success("Draft details saved");
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Effective from" htmlFor={`d-from-${draft.id}`} required error={errors.effectiveFrom}>
        <Input id={`d-from-${draft.id}`} type="date" min={DEMO_TODAY} value={form.effectiveFrom} invalid={Boolean(errors.effectiveFrom)} onChange={(event) => set("effectiveFrom", event.target.value)} />
      </Field>
      <Field label="Validation status" htmlFor={`d-val-${draft.id}`} required>
        <Select id={`d-val-${draft.id}`} value={form.validation} onChange={(event) => set("validation", event.target.value as PolicyValidation)} options={VALIDATION_OPTIONS} />
      </Field>
      <Field label="Legal source" htmlFor={`d-src-${draft.id}`} required={form.validation !== "mock"} error={errors.legalSource} className="sm:col-span-2">
        <Input
          id={`d-src-${draft.id}`}
          value={form.validation === "mock" ? MOCK_LEGAL_SOURCE : form.legalSource}
          disabled={form.validation === "mock"}
          invalid={Boolean(errors.legalSource)}
          onChange={(event) => set("legalSource", event.target.value)}
        />
      </Field>
      <Field label="Section reference" htmlFor={`d-sec-${draft.id}`}>
        <Input id={`d-sec-${draft.id}`} value={form.sectionReference} onChange={(event) => set("sectionReference", event.target.value)} />
      </Field>
      {form.validation === "validated" ? (
        <Field label="Validation evidence" htmlFor={`d-ev-${draft.id}`} required error={errors.validationEvidence}>
          <Input id={`d-ev-${draft.id}`} value={form.validationEvidence} invalid={Boolean(errors.validationEvidence)} onChange={(event) => set("validationEvidence", event.target.value)} />
        </Field>
      ) : null}
      <Field label="What changes and why" htmlFor={`d-note-${draft.id}`} required error={errors.changeNote} className="sm:col-span-2">
        <Textarea id={`d-note-${draft.id}`} rows={2} value={form.changeNote} invalid={Boolean(errors.changeNote)} onChange={(event) => set("changeNote", event.target.value)} />
      </Field>
      <div className="flex justify-end sm:col-span-2">
        <Button size="sm" variant="secondary" icon={Save} onClick={save}>
          Save draft details
        </Button>
      </div>
    </div>
  );
}
