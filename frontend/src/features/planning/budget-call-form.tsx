"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { routes } from "@/config/routes";
import { newId, nowIso } from "@/mock/actions";
import { DEMO_TODAY } from "@/mock/clock";
import type { BudgetCall } from "@/mock/modules/planning/types";
import { actorOf, useSession } from "@/mock/session";
import { addPlanningRecord, historyItem, patchPlanningRecord, readCollection } from "./store-ops";

interface BudgetCallFormProps {
  open: boolean;
  onClose: () => void;
  /** Edit this draft call; omit to create a new one. */
  call?: BudgetCall;
  defaultFiscalYear: number;
}

const THIS_YEAR = Number(DEMO_TODAY.slice(0, 4));
const YEAR_OPTIONS = [1, 2, 3].map((offset) => ({ value: String(THIS_YEAR + offset), label: `FY ${THIS_YEAR + offset}` }));

function linesOf(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

function Body({ onClose, call, defaultFiscalYear }: BudgetCallFormProps) {
  const { user } = useSession();
  const router = useRouter();
  const toast = useToast();
  const [fiscalYear, setFiscalYear] = useState(String(call?.fiscalYear ?? defaultFiscalYear));
  const [title, setTitle] = useState(call?.title ?? `Budget Call for FY ${defaultFiscalYear}`);
  const [opensOn, setOpensOn] = useState(call?.opensOn ?? "");
  const [closesOn, setClosesOn] = useState(call?.closesOn ?? "");
  const [instructions, setInstructions] = useState(call?.instructions.join("\n") ?? "");
  const [eligibility, setEligibility] = useState(call?.eligibility.join("\n") ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});

  function changeYear(value: string) {
    setFiscalYear(value);

    if (/^Budget Call for FY \d{4}$/.test(title)) {
      setTitle(`Budget Call for FY ${value}`);
    }
  }

  function save() {
    if (!user) {
      return;
    }

    const next: Record<string, string> = {};

    if (title.trim().length < 10) next.title = "Enter a title of at least 10 characters.";
    if (!opensOn) next.opensOn = "Enter the date submissions open.";
    if (!closesOn) next.closesOn = "Enter the closing date.";
    else if (opensOn && closesOn <= opensOn) next.closesOn = "The closing date must be after the opening date.";
    if (linesOf(instructions).length === 0) next.instructions = "Add at least one instruction for proponents (one per line).";

    setErrors(next);

    if (Object.keys(next).length > 0) {
      return;
    }

    const actor = actorOf(user);

    if (call) {
      patchPlanningRecord<BudgetCall>(
        "budgetCalls",
        call.id,
        { title: title.trim(), opensOn, closesOn, instructions: linesOf(instructions), eligibility: linesOf(eligibility) },
        actor,
        `Edited ${call.number}`,
        { historyAction: "Edited Budget Call details" },
      );
      toast.success("Budget Call updated");
      onClose();

      return;
    }

    const fy = Number(fiscalYear);
    const sameYear = readCollection<BudgetCall>("budgetCalls").filter((item) => item.fiscalYear === fy);
    const number = sameYear.length === 0 ? `BC-${fy}` : `BC-${fy}-S${sameYear.length}`;
    const at = nowIso();
    const id = newId("bc");
    const record: BudgetCall = {
      id,
      status: "draft",
      number,
      title: title.trim(),
      fiscalYear: fy,
      opensOn,
      closesOn,
      instructions: linesOf(instructions),
      eligibility: linesOf(eligibility),
      createdByName: user.name,
      documents: [],
      officeId: null,
      history: [historyItem(actor, at, "Created Budget Call", { toStatus: "draft" })],
      createdAt: at,
      updatedAt: at,
    };

    addPlanningRecord("budgetCalls", record, actor, `Created Budget Call ${number}`);
    toast.success("Budget Call created", `${number} is saved as a draft. Open it when the submission window starts.`);
    onClose();
    router.push(routes.budgetCall(id));
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={call ? `Edit ${call.number}` : "New Budget Call"}
      description="Proponents see these dates and instructions when the call is opened."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={Save} onClick={save}>
            {call ? "Save changes" : "Create draft"}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Fiscal year" htmlFor="bc-fy" required hint={call ? "The fiscal year of an existing call cannot change." : undefined}>
          <Select id="bc-fy" value={fiscalYear} options={call ? [{ value: String(call.fiscalYear), label: `FY ${call.fiscalYear}` }] : YEAR_OPTIONS} disabled={Boolean(call)} onChange={(event) => changeYear(event.target.value)} />
        </Field>
        <Field label="Title" htmlFor="bc-title" required error={errors.title}>
          <Input id="bc-title" value={title} invalid={Boolean(errors.title)} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <Field label="Submissions open" htmlFor="bc-opens" required error={errors.opensOn}>
          <Input id="bc-opens" type="date" value={opensOn} invalid={Boolean(errors.opensOn)} onChange={(event) => setOpensOn(event.target.value)} />
        </Field>
        <Field label="Closing date" htmlFor="bc-closes" required error={errors.closesOn}>
          <Input id="bc-closes" type="date" value={closesOn} invalid={Boolean(errors.closesOn)} onChange={(event) => setClosesOn(event.target.value)} />
        </Field>
        <Field label="Instructions for proponents" htmlFor="bc-instructions" required error={errors.instructions} hint="One instruction per line." className="sm:col-span-2">
          <Textarea id="bc-instructions" rows={5} value={instructions} invalid={Boolean(errors.instructions)} onChange={(event) => setInstructions(event.target.value)} />
        </Field>
        <Field label="Eligibility" htmlFor="bc-eligibility" hint="Optional. One rule per line." className="sm:col-span-2">
          <Textarea id="bc-eligibility" rows={3} value={eligibility} onChange={(event) => setEligibility(event.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

/** Create a Budget Call (draft) or edit a draft's details. */
export function BudgetCallFormModal(props: BudgetCallFormProps) {
  return props.open ? <Body {...props} /> : null;
}
