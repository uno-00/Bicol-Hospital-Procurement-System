"use client";

import { useState, type ReactNode } from "react";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { PLANNING_FROM_API } from "@/config/env";
import { updateProposal } from "@/lib/api/planning-commands";
import { reportPlanningError } from "@/lib/api/planning-sync";
import { nowIso } from "@/mock/actions";
import {
  draftFromItems,
  fyAmount,
  itemsFromDraft,
  quotationReferenceDate,
  validateDetails,
  validateItems,
  withSectionFlags,
  type DetailsDraft,
  type FieldErrors,
  type ItemsDraft,
} from "@/mock/modules/planning/logic";
import type { Proposal } from "@/mock/modules/planning/types";
import { officeName } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import {
  DetailsEditor,
  firstErrorOf,
  hgdgDraftOf,
  hgdgErrorsOf,
  hgdgFromDraft,
  HgdgEditor,
  ItemsEditor,
  marketDraftOf,
  marketErrorsOf,
  marketFromDraft,
  MarketEditor,
  torDraftOf,
  torErrorsOf,
  torFromDraft,
  TorEditor,
  wfpDraftOf,
  wfpErrorsOf,
  wfpFromDraft,
  WfpEditor,
} from "./proposal-editors";
import { cleanFormDetails, FormDetailsEditor, formDetailsOf } from "./proposal-form-details";
import { patchPlanningRecord, readCollection } from "./store-ops";

/**
 * Inline edit forms for a draft or returned proposal. Details and amounts
 * must be valid to save; the four planning sections save as they are and
 * show what is still needed, so a proponent can work on them over time.
 */

type ActorLike = ReturnType<typeof actorOf>;

function saveProposal(proposal: Proposal, actor: ActorLike, historyAction: string, change: (current: Proposal) => Partial<Proposal>) {
  if (PLANNING_FROM_API) {
    // The whole proposal is saved to the backend; a refusal is shown above the page.
    const current = readCollection<Proposal>("proposals").find((item) => item.id === proposal.id) ?? proposal;
    const partial = change(current);
    const next = { ...current, ...partial };

    void updateProposal({ ...next, sections: withSectionFlags(next) }).then((outcome) => reportPlanningError(outcome.ok ? null : outcome.error));

    return;
  }

  patchPlanningRecord<Proposal>(
    "proposals",
    proposal.id,
    (current) => {
      const partial = change(current);

      return { ...partial, sections: withSectionFlags({ ...current, ...partial }) };
    },
    actor,
    `${historyAction} — ${proposal.number}`,
    { historyAction },
  );
}

function FormCard({ title, description, onCancel, onSave, saveLabel = "Save", children }: { title: string; description?: string; onCancel: () => void; onSave: () => void; saveLabel?: string; children: ReactNode }) {
  return (
    <Card
      title={title}
      description={description}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onCancel}>
            Close
          </Button>
          <Button icon={Save} onClick={onSave}>
            {saveLabel}
          </Button>
        </div>
      }
    >
      {children}
    </Card>
  );
}

interface FormProps {
  proposal: Proposal;
  onClose: () => void;
}

/** Report a section save: complete sections close the form, incomplete ones stay open with the gaps shown. */
function useSectionSaver(label: string, onClose: () => void) {
  const toast = useToast();
  const [errors, setErrors] = useState<FieldErrors>({});

  function report(next: FieldErrors) {
    setErrors(next);

    if (Object.keys(next).length === 0) {
      toast.success(`${label} complete`, "The section meets the submission requirements.");
      onClose();
    } else {
      toast.warning(`${label} saved — not complete yet`, firstErrorOf(next));
    }
  }

  return { errors, report };
}

export function DetailsForm({ proposal, onClose }: FormProps) {
  const { user } = useSession();
  const toast = useToast();
  const [draft, setDraft] = useState<DetailsDraft>(() => ({
    budgetCallId: proposal.budgetCallId,
    title: proposal.title,
    objective: proposal.objective,
    justification: proposal.justification,
    beneficiaries: proposal.beneficiaries ?? "",
    officeId: proposal.officeId,
    category: proposal.category,
    expenseClasses: proposal.expenseClasses ?? [proposal.expenseClass],
    targetQuarter: proposal.targetQuarter,
    priority: proposal.priority,
  }));
  const [errors, setErrors] = useState<FieldErrors>({});

  function save() {
    if (!user) {
      return;
    }

    const next = validateDetails(draft);

    setErrors(next);

    if (Object.keys(next).length > 0 || draft.expenseClasses.length === 0 || !draft.targetQuarter || !draft.priority) {
      return;
    }

    const { expenseClasses, targetQuarter, priority } = draft;

    // Lines of a class that was removed keep their class: the items form flags them until they are removed or the class is chosen again.
    saveProposal(proposal, actorOf(user), "Updated project details", (current) => ({
      title: draft.title.trim(),
      objective: draft.objective.trim(),
      justification: draft.justification.trim(),
      beneficiaries: draft.beneficiaries.trim(),
      category: draft.category,
      expenseClasses,
      expenseClass: expenseClasses.includes(current.expenseClass) ? current.expenseClass : expenseClasses[0],
      targetQuarter,
      priority,
    }));
    toast.success("Details saved");
    onClose();
  }

  return (
    <FormCard title="Edit project details" onCancel={onClose} onSave={save}>
      <DetailsEditor value={draft} onChange={setDraft} errors={errors} officeOptions={[{ value: proposal.officeId, label: officeName(proposal.officeId) }]} officeLocked />
    </FormCard>
  );
}

export function FormDetailsForm({ proposal, onClose }: FormProps) {
  const { user } = useSession();
  const toast = useToast();
  const [draft, setDraft] = useState(() => formDetailsOf(proposal));

  function save() {
    if (!user) {
      return;
    }

    saveProposal(proposal, actorOf(user), "Updated Project Proposal form", () => ({ formDetails: cleanFormDetails(draft) }));
    toast.success("Project Proposal form saved");
    onClose();
  }

  return (
    <FormCard title="Edit Project Proposal form" description="Title, rationale, objectives and budgetary requirements come from the project details and the items and amounts." onCancel={onClose} onSave={save}>
      <FormDetailsEditor value={draft} onChange={setDraft} />
    </FormCard>
  );
}

export function ItemsForm({ proposal, onClose }: FormProps) {
  const { user } = useSession();
  const toast = useToast();
  const [draft, setDraft] = useState<ItemsDraft>(() => draftFromItems(proposal));
  const [errors, setErrors] = useState<FieldErrors>({});

  function save() {
    if (!user) {
      return;
    }

    const next = validateItems(draft, proposal.expenseClasses ?? [proposal.expenseClass]);

    setErrors(next);

    if (Object.keys(next).length > 0) {
      return;
    }

    const items = itemsFromDraft(draft, proposal.fiscalYear);

    saveProposal(proposal, actorOf(user), "Updated items and amounts", () => items);
    toast.success("Items and amounts saved", "If the FY amount changed, update the quarterly plan in the Work and Financial Plan.");
    onClose();
  }

  return (
    <FormCard title="Edit items and amounts" description={`Amounts are for the FY ${proposal.fiscalYear} Budget Call.`} onCancel={onClose} onSave={save}>
      <ItemsEditor value={draft} onChange={setDraft} errors={errors} fiscalYear={proposal.fiscalYear} expenseClasses={proposal.expenseClasses ?? [proposal.expenseClass]} />
    </FormCard>
  );
}

export function HgdgForm({ proposal, onClose }: FormProps) {
  const { user } = useSession();
  const [draft, setDraft] = useState(() => hgdgDraftOf(proposal.sections.hgdg));
  const { errors, report } = useSectionSaver("HGDG checklist", onClose);

  function save() {
    if (!user) {
      return;
    }

    const section = hgdgFromDraft(draft, { at: nowIso(), by: user.name });

    saveProposal(proposal, actorOf(user), "Updated HGDG checklist", (current) => ({ sections: { ...current.sections, hgdg: section } }));
    report(hgdgErrorsOf(draft));
  }

  return (
    <FormCard title="Edit HGDG checklist" description="Harmonized Gender and Development Guidelines — Box 5 (project identification) and Box 6 (project design)." onCancel={onClose} onSave={save}>
      <HgdgEditor value={draft} onChange={setDraft} errors={errors} />
    </FormCard>
  );
}

export function MarketForm({ proposal, onClose }: FormProps) {
  const { user } = useSession();
  const [draft, setDraft] = useState(() => marketDraftOf(proposal.sections.marketScoping));
  const { errors, report } = useSectionSaver("Market scoping", onClose);

  function save() {
    if (!user) {
      return;
    }

    const section = marketFromDraft(draft, { at: nowIso(), by: user.name });

    saveProposal(proposal, actorOf(user), "Updated market scoping", (current) => ({ sections: { ...current.sections, marketScoping: section } }));
    report(marketErrorsOf(draft, quotationReferenceDate(proposal)));
  }

  return (
    <FormCard title="Edit market scoping" description="Indicative quotations used to set the estimate." onCancel={onClose} onSave={save}>
      <MarketEditor value={draft} onChange={setDraft} errors={errors} estimate={proposal.estimatedAmount} projectTitle={proposal.title} officeName={officeName(proposal.officeId)} representative={proposal.proponentName} />
    </FormCard>
  );
}

export function TorForm({ proposal, onClose }: FormProps) {
  const { user } = useSession();
  const [draft, setDraft] = useState(() => torDraftOf(proposal.sections.tor, proposal.title));
  const { errors, report } = useSectionSaver("Terms of Reference", onClose);

  function save() {
    if (!user) {
      return;
    }

    const section = torFromDraft(draft, { at: nowIso(), by: user.name }, proposal.title);

    saveProposal(proposal, actorOf(user), "Updated Terms of Reference", (current) => ({ sections: { ...current.sections, tor: section } }));
    report(torErrorsOf(draft, proposal.title));
  }

  return (
    <FormCard title="Edit Terms of Reference" onCancel={onClose} onSave={save}>
      <TorEditor value={draft} onChange={setDraft} errors={errors} />
    </FormCard>
  );
}

export function WfpForm({ proposal, onClose }: FormProps) {
  const { user } = useSession();
  const [draft, setDraft] = useState(() => wfpDraftOf(proposal.sections.wfp));
  const { errors, report } = useSectionSaver("Work and Financial Plan", onClose);
  const amount = fyAmount(proposal);

  function save() {
    if (!user) {
      return;
    }

    const section = wfpFromDraft(draft, { at: nowIso(), by: user.name });

    saveProposal(proposal, actorOf(user), "Updated Work and Financial Plan", (current) => ({ sections: { ...current.sections, wfp: section } }));
    report(wfpErrorsOf(draft, amount));
  }

  return (
    <FormCard title="Edit Work and Financial Plan" description={`Quarterly obligations for FY ${proposal.fiscalYear}.`} onCancel={onClose} onSave={save}>
      <WfpEditor value={draft} onChange={setDraft} errors={errors} fiscalYear={proposal.fiscalYear} fiscalYearAmount={amount} targetQuarter={proposal.targetQuarter} proponent={officeName(proposal.officeId)} projectTitle={proposal.title} objective={proposal.objective} expenseClasses={proposal.expenseClasses ?? [proposal.expenseClass]} />
    </FormCard>
  );
}
