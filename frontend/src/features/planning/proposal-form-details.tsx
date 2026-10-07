"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { Field, Input, Select, Textarea, type SelectOption } from "@/components/ui/form";
import { newId } from "@/mock/actions";
import { FUND_SOURCES } from "@/mock/modules/planning/logic";
import type { Proposal, ProposalFormDetails, ProposalProgramRow, ProposalWorkPlanRow } from "@/mock/modules/planning/types";
import { FUND_MANAGEMENT_LABELS, PROPOSAL_PURPOSE_LABELS, VENUE_MODE_LABELS } from "./official-forms";

/**
 * Editor for the fields of the official Project Proposal form that the record
 * does not otherwise hold. Title, rationale, objectives and the budgetary
 * requirements come from the project details and the items and amounts.
 */

const PURPOSE_OPTIONS: SelectOption[] = Object.entries(PROPOSAL_PURPOSE_LABELS).map(([value, label]) => ({ value, label }));
const FUND_MANAGEMENT_OPTIONS: SelectOption[] = Object.entries(FUND_MANAGEMENT_LABELS).map(([value, label]) => ({ value, label }));
const VENUE_MODE_OPTIONS: SelectOption[] = Object.entries(VENUE_MODE_LABELS).map(([value, label]) => ({ value, label }));
const FUND_SOURCE_OPTIONS: SelectOption[] = FUND_SOURCES.map((value) => ({ value, label: value }));

const VENUE_HINTS: Record<ProposalFormDetails["venueMode"], string> = {
  online: "Specify the online platforms to be used.",
  onsite: "Ensure the availability of the proposed venue.",
  hybrid: "Specify the details.",
  "": "Where the project takes place.",
};

export function formDetailsOf(proposal: Proposal): ProposalFormDetails {
  return (
    proposal.formDetails ?? {
      purpose: "",
      fundManagement: "",
      projectType: proposal.category,
      schedule: "",
      venueMode: "",
      venue: "",
      participantsInternal: "",
      participantsExternal: "",
      gadResultStatement: "",
      workPlan: [],
      program: [],
      fundSource: proposal.sections.wfp.fundSource,
    }
  );
}

/** Trims text and drops rows left entirely blank. */
export function cleanFormDetails(draft: ProposalFormDetails): ProposalFormDetails {
  return {
    ...draft,
    fundManagement: draft.purpose === "budget_proposal" ? draft.fundManagement : "",
    projectType: draft.projectType.trim(),
    schedule: draft.schedule.trim(),
    venue: draft.venue.trim(),
    participantsInternal: draft.participantsInternal.trim(),
    participantsExternal: draft.participantsExternal.trim(),
    gadResultStatement: draft.gadResultStatement.trim(),
    workPlan: draft.workPlan.filter((row) => [row.activity, row.targetOutput, row.responsible, row.date].some((value) => value.trim() !== "")),
    program: draft.program.filter((row) => [row.time, row.topic, row.responsible].some((value) => value.trim() !== "")),
  };
}

function RowsTable<Row extends { id: string }>({
  caption,
  columns,
  rows,
  onChange,
  blank,
  addLabel,
}: {
  caption: string;
  columns: Array<{ key: Exclude<keyof Row, "id">; label: string; placeholder?: string }>;
  rows: Row[];
  onChange: (next: Row[]) => void;
  blank: () => Row;
  addLabel: string;
}) {
  return (
    <div className="space-y-2">
      {rows.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-sm">
            <caption className="sr-only">{caption}</caption>
            <thead>
              <tr>
                {columns.map((column) => (
                  <th key={String(column.key)} scope="col" className="px-1 pb-1.5 text-left text-xs font-medium text-slate-600">
                    {column.label}
                  </th>
                ))}
                <th scope="col" className="w-10">
                  <span className="sr-only">Remove</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row.id}>
                  {columns.map((column) => (
                    <td key={String(column.key)} className="px-1 pb-2 align-top">
                      <Input
                        aria-label={`${column.label}, row ${index + 1}`}
                        value={String(row[column.key] ?? "")}
                        placeholder={column.placeholder}
                        onChange={(event) => onChange(rows.map((item) => (item.id === row.id ? { ...item, [column.key]: event.target.value } : item)))}
                      />
                    </td>
                  ))}
                  <td className="pb-2 align-top">
                    <IconButton icon={Trash2} label={`Remove row ${index + 1}`} onClick={() => onChange(rows.filter((item) => item.id !== row.id))} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <Button size="sm" variant="secondary" icon={Plus} onClick={() => onChange([...rows, blank()])}>
        {addLabel}
      </Button>
    </div>
  );
}

export function FormDetailsEditor({ value, onChange }: { value: ProposalFormDetails; onChange: (next: ProposalFormDetails) => void }) {
  function set<K extends keyof ProposalFormDetails>(key: K, next: ProposalFormDetails[K]) {
    onChange({ ...value, [key]: next });
  }

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field label="Purpose" htmlFor="pf-purpose">
        <Select id="pf-purpose" value={value.purpose} options={PURPOSE_OPTIONS} placeholder="Choose a purpose" onChange={(event) => set("purpose", event.target.value as ProposalFormDetails["purpose"])} />
      </Field>
      {value.purpose === "budget_proposal" ? (
        <Field label="Fund" htmlFor="pf-fund-management" hint="A centrally managed fund adds a “Noted by” signatory to the form.">
          <Select id="pf-fund-management" value={value.fundManagement} options={FUND_MANAGEMENT_OPTIONS} placeholder="Choose a fund" onChange={(event) => set("fundManagement", event.target.value as ProposalFormDetails["fundManagement"])} />
        </Field>
      ) : (
        <div className="hidden sm:block" aria-hidden />
      )}
      <Field label="Type of project" htmlFor="pf-type">
        <Input id="pf-type" value={value.projectType} onChange={(event) => set("projectType", event.target.value)} />
      </Field>
      <Field label="Schedule" htmlFor="pf-schedule" hint="Dates or period of the project.">
        <Input id="pf-schedule" value={value.schedule} placeholder="e.g. March to June 2027" onChange={(event) => set("schedule", event.target.value)} />
      </Field>
      <Field label="Venue / area" htmlFor="pf-venue-mode">
        <Select id="pf-venue-mode" value={value.venueMode} options={VENUE_MODE_OPTIONS} placeholder="Choose a setup" onChange={(event) => set("venueMode", event.target.value as ProposalFormDetails["venueMode"])} />
      </Field>
      <Field label="Venue details" htmlFor="pf-venue" hint={VENUE_HINTS[value.venueMode]}>
        <Input id="pf-venue" value={value.venue} onChange={(event) => set("venue", event.target.value)} />
      </Field>
      <Field label="Target participants — internal" htmlFor="pf-internal">
        <Input id="pf-internal" value={value.participantsInternal} onChange={(event) => set("participantsInternal", event.target.value)} />
      </Field>
      <Field label="Target participants — external" htmlFor="pf-external">
        <Input id="pf-external" value={value.participantsExternal} onChange={(event) => set("participantsExternal", event.target.value)} />
      </Field>
      <Field label="Fund source" htmlFor="pf-fund-source" hint="Shown in sections 1, 7 and 8 of the form." className="sm:col-span-2">
        <Select id="pf-fund-source" value={value.fundSource} options={FUND_SOURCE_OPTIONS} placeholder="Choose a fund source" onChange={(event) => set("fundSource", event.target.value)} />
      </Field>
      <Field label="GAD result statement" htmlFor="pf-gad" hint="If the project is gender-responsive, also accomplish the HGDG checklist." className="sm:col-span-2">
        <Textarea id="pf-gad" rows={3} value={value.gadResultStatement} onChange={(event) => set("gadResultStatement", event.target.value)} />
      </Field>
      <Field label="Work plan and timetable" className="sm:col-span-2">
        <RowsTable<ProposalWorkPlanRow>
          caption="Work plan and timetable"
          columns={[
            { key: "activity", label: "Activity" },
            { key: "targetOutput", label: "Target output" },
            { key: "responsible", label: "Division / person" },
            { key: "date", label: "Date", placeholder: "e.g. Apr 2027" },
          ]}
          rows={value.workPlan}
          onChange={(next) => set("workPlan", next)}
          blank={() => ({ id: newId("wp"), activity: "", targetOutput: "", responsible: "", date: "" })}
          addLabel="Add activity"
        />
      </Field>
      <Field label="Program of activities" hint="Only if applicable." className="sm:col-span-2">
        <RowsTable<ProposalProgramRow>
          caption="Program of activities"
          columns={[
            { key: "time", label: "Time", placeholder: "e.g. 9:00 AM" },
            { key: "topic", label: "Topic" },
            { key: "responsible", label: "Responsible person" },
          ]}
          rows={value.program}
          onChange={(next) => set("program", next)}
          blank={() => ({ id: newId("pg"), time: "", topic: "", responsible: "" })}
          addLabel="Add program item"
        />
      </Field>
    </div>
  );
}
