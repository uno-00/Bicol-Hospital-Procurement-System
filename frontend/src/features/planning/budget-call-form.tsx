"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { isRichTextEmpty, linesToRichText, RichTextEditor, richTextToLines } from "@/components/ui/rich-text";
import { useToast } from "@/components/ui/toast";
import { PLANNING_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { createBudgetCall, updateBudgetCall } from "@/lib/api/planning-commands";
import { formatDate } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { DEMO_TODAY } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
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

/** Only one Budget Call accepts proposals at a time; a new one waits until the open call is closed. */
export function openBudgetCall(calls: BudgetCall[], exceptId?: string): BudgetCall | undefined {
  return calls.find((item) => item.status === "open" && item.id !== exceptId);
}

function Body({ onClose, call, defaultFiscalYear }: BudgetCallFormProps) {
  const { user } = useSession();
  const router = useRouter();
  const toast = useToast();
  const calls = useCollection<BudgetCall>("budgetCalls");
  // A new call takes one of the offered years, so the value sent is always the one the list shows.
  const startYear = call ? call.fiscalYear : YEAR_OPTIONS.some((option) => option.value === String(defaultFiscalYear)) ? defaultFiscalYear : Number(YEAR_OPTIONS[0].value);
  const [fiscalYear, setFiscalYear] = useState(String(startYear));
  const [title, setTitle] = useState(call?.title ?? `Budget Call for FY ${startYear}`);
  const [opensOn, setOpensOn] = useState(call?.opensOn ?? "");
  const [closesOn, setClosesOn] = useState(call?.closesOn ?? "");
  const [instructions, setInstructions] = useState(call?.instructionsHtml ?? linesToRichText(call?.instructions ?? []));
  const [errors, setErrors] = useState<Record<string, string>>({});

  const stillOpen = call ? undefined : openBudgetCall(calls);

  function changeYear(value: string) {
    setFiscalYear(value);

    if (/^Budget Call for FY \d{4}$/.test(title)) {
      setTitle(`Budget Call for FY ${value}`);
    }
  }

  async function save() {
    if (!user) {
      return;
    }

    const next: Record<string, string> = {};

    // Checked again at save time, in case the call was opened in another tab.
    const blocking = call ? undefined : openBudgetCall(readCollection<BudgetCall>("budgetCalls"));

    if (blocking) next.active = `${blocking.title} (${blocking.number}) is still open — it closes on ${formatDate(blocking.closesOn)}. Close it before creating another Budget Call.`;
    if (title.trim().length < 10) next.title = "Enter a title of at least 10 characters.";
    if (!opensOn) next.opensOn = "Enter the date submissions open.";
    if (!closesOn) next.closesOn = "Enter the closing date.";
    else if (opensOn && closesOn <= opensOn) next.closesOn = "The closing date must be after the opening date.";
    if (isRichTextEmpty(instructions)) next.instructions = "Add the instructions for proponents.";

    setErrors(next);

    if (Object.keys(next).length > 0) {
      return;
    }

    const actor = actorOf(user);
    const content = {
      instructions: richTextToLines(instructions),
      instructionsHtml: instructions,
    };

    if (PLANNING_FROM_API) {
      const outcome = call
        ? await updateBudgetCall(call, { title: title.trim(), opensOn, closesOn, ...content })
        : await createBudgetCall({ fiscalYear: Number(fiscalYear), title: title.trim(), opensOn, closesOn, ...content });

      if (!outcome.ok) {
        setErrors({ active: outcome.error });
        return;
      }

      toast.success(call ? "Budget Call updated" : "Budget Call created", call ? undefined : "Saved as a draft. Attach the memorandum or policy under Documents, then open it when the submission window starts.");
      onClose();

      if (!call && typeof outcome.value === "string") {
        router.push(routes.budgetCall(outcome.value));
      }

      return;
    }

    if (call) {
      patchPlanningRecord<BudgetCall>("budgetCalls", call.id, { title: title.trim(), opensOn, closesOn, ...content }, actor, `Edited ${call.number}`, { historyAction: "Edited Budget Call details" });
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
      ...content,
      eligibility: [],
      createdByName: user.name,
      documents: [],
      officeId: null,
      history: [historyItem(actor, at, "Created Budget Call", { toStatus: "draft" })],
      createdAt: at,
      updatedAt: at,
    };

    addPlanningRecord("budgetCalls", record, actor, `Created Budget Call ${number}`);
    toast.success("Budget Call created", `${number} is saved as a draft. Attach the memorandum or policy under Documents, then open it when the submission window starts.`);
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
          <Button icon={Save} onClick={() => void save()} disabled={Boolean(stillOpen)} title={stillOpen ? "Close the open Budget Call first" : undefined}>
            {call ? "Save changes" : "Create draft"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {stillOpen ? (
          <Alert tone="warning" icon={Lock} title="Another Budget Call is still open">
            Only one Budget Call can be active at a time. {stillOpen.title} ({stillOpen.number}) accepts proposals until {formatDate(stillOpen.closesOn)} — close it before creating a new one.
          </Alert>
        ) : errors.active ? (
          <Alert tone="danger" icon={Lock} title="Cannot create this Budget Call">
            {errors.active}
          </Alert>
        ) : null}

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
          <Field label="Instructions for proponents" htmlFor="bc-instructions" required error={errors.instructions} hint="Use a numbered or bulleted list for step-by-step instructions." className="sm:col-span-2">
            <RichTextEditor id="bc-instructions" rows={6} value={instructions} invalid={Boolean(errors.instructions)} placeholder="e.g. Submit one proposal per project, with the HGDG checklist and market scoping attached…" onChange={setInstructions} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}

/** Create a Budget Call (draft) or edit a draft's details. */
export function BudgetCallFormModal(props: BudgetCallFormProps) {
  return props.open ? <Body {...props} /> : null;
}
