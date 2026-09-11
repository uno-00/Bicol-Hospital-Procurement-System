"use client";

import { useState } from "react";
import { Check, ListChecks, Pencil, Plus, Trash2 } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { KeyFigure } from "@/components/ui/data-display";
import { Alert, EmptyState, ProgressBar } from "@/components/ui/feedback";
import { Field, Input, MoneyInput, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { compareAmounts, fromCentavos, isValidAmount, sumAmounts, toCentavos } from "@/lib/decimal";
import { formatDate, formatMoney } from "@/lib/format";
import { newId } from "@/mock/actions";
import { DEMO_TODAY } from "@/mock/clock";
import { deliveryState, milestoneProgress, milestoneState, milestoneTotal, nextMilestone, type MilestoneState } from "@/mock/modules/contracts/logic";
import type { Contract, Milestone } from "@/mock/modules/contracts/types";
import { useSession } from "@/mock/session";
import { DELIVERY_STATE, MILESTONE_STATE } from "../shared";
import { changeContract } from "./contract-ops";

const MARKER: Record<MilestoneState, string> = {
  accepted: "bg-emerald-600 text-white",
  for_inspection: "bg-amber-500 text-white",
  awaiting_decision: "bg-sky-600 text-white",
  replacement_due: "bg-rose-600 text-white",
  overdue: "bg-rose-600 text-white",
  due_soon: "bg-amber-100 text-amber-800",
  upcoming: "border border-slate-300 bg-white text-slate-500",
};

function MilestoneItem({
  contract,
  milestone,
  last,
  editable,
  removable,
  onEdit,
  onRemove,
}: {
  contract: Contract;
  milestone: Milestone;
  last: boolean;
  editable: boolean;
  removable: boolean;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const state = milestoneState(contract, milestone);
  const meta = MILESTONE_STATE[state];
  const deliveries = contract.deliveries.filter((delivery) => delivery.milestoneId === milestone.id).sort((a, b) => a.deliveredAt.localeCompare(b.deliveredAt));
  const variation = contract.variations.find((item) => item.milestoneIds.includes(milestone.id) && item.timeImpactDays > 0);

  return (
    <li className="relative flex gap-4">
      {!last ? <span className="absolute left-4 top-9 h-[calc(100%-1.25rem)] w-px -translate-x-1/2 bg-slate-200" aria-hidden /> : null}
      <span className={cn("relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold", MARKER[state])}>
        {state === "accepted" ? <Check className="size-4" aria-hidden /> : milestone.sequence}
      </span>
      <div className="min-w-0 flex-1 rounded-lg border border-slate-200 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-medium text-slate-900">{milestone.title}</p>
            <p className="mt-0.5 text-xs text-slate-500">{milestone.deliverable}</p>
          </div>
          <StatusBadge label={meta.label} tone={meta.tone} />
        </div>
        <dl className="mt-3 grid gap-x-4 gap-y-2 text-xs sm:grid-cols-3">
          <div>
            <dt className="text-slate-500">Due</dt>
            <dd className="font-medium text-slate-800">
              {formatDate(milestone.dueDate)}
              {milestone.originalDueDate ? <span className="ml-1.5 font-normal text-slate-400 line-through">{formatDate(milestone.originalDueDate)}</span> : null}
            </dd>
            {milestone.dueBasis ? <dd className="text-slate-500">{milestone.dueBasis}</dd> : null}
          </div>
          <div>
            <dt className="text-slate-500">Amount</dt>
            <dd className="font-medium tabular-nums text-slate-800">{formatMoney(milestone.amount)}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Responsible</dt>
            <dd className="text-slate-800">{milestone.responsible}</dd>
          </div>
        </dl>
        {variation && milestone.originalDueDate ? (
          <p className="mt-2 text-xs text-violet-700">
            Due date moved by {variation.number} ({variation.timeImpactDays} calendar days).
          </p>
        ) : null}
        {deliveries.length > 0 ? (
          <ul className="mt-3 space-y-1.5 border-t border-slate-100 pt-3">
            {deliveries.map((delivery) => {
              const deliveryMeta = DELIVERY_STATE[deliveryState(delivery)];

              return (
                <li key={delivery.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-600">
                    DR {delivery.drNo} · delivered {formatDate(delivery.deliveredAt)}
                    {delivery.inspection ? ` · ${delivery.inspection.iarNo}` : ""}
                  </span>
                  <StatusBadge label={deliveryMeta.label} tone={deliveryMeta.tone} />
                </li>
              );
            })}
          </ul>
        ) : null}
        {editable ? (
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="xs" variant="secondary" icon={Pencil} onClick={onEdit}>
              Edit
            </Button>
            {removable ? (
              <Button size="xs" variant="ghost" icon={Trash2} onClick={onRemove}>
                Remove
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}

export function ImplementationPanel({ contract }: { contract: Contract }) {
  const toast = useToast();
  const { user, can } = useSession();
  const [editing, setEditing] = useState<Milestone | "new" | null>(null);
  const [removing, setRemoving] = useState<Milestone | null>(null);

  const progress = milestoneProgress(contract);
  const total = milestoneTotal(contract);
  const balanced = compareAmounts(total, contract.amount) === 0;
  const editable = contract.status === "draft" && can("contract.milestone.manage");
  const milestones = [...contract.milestones].sort((a, b) => a.sequence - b.sequence);
  const next = nextMilestone(contract);
  const nextOverdue = next ? milestoneState(contract, next) === "overdue" : false;

  function remove(milestone: Milestone) {
    if (!user) return;

    changeContract(
      contract,
      user,
      (record) => ({
        milestones: record.milestones
          .filter((item) => item.id !== milestone.id)
          .sort((a, b) => a.sequence - b.sequence)
          .map((item, index) => ({ ...item, sequence: index + 1 })),
      }),
      `Removed milestone "${milestone.title}" from ${contract.number}`,
      { action: `Removed milestone: ${milestone.title}` },
    );
    toast.success("Milestone removed", "The remaining milestones were renumbered.");
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <KeyFigure label="Milestones accepted" value={`${progress.accepted} of ${progress.total}`} tone={progress.total > 0 && progress.accepted === progress.total ? "success" : "neutral"} />
        <KeyFigure label="Next milestone due" value={next ? formatDate(next.dueDate) : "—"} tone={nextOverdue ? "danger" : "neutral"} />
        <KeyFigure label="Scheduled value" value={formatMoney(total)} tone={balanced ? "neutral" : "warning"} />
      </div>
      <ProgressBar value={progress.percent} tone={progress.percent === 100 ? "success" : "brand"} label="Deliverables accepted" showValue />

      {!contract.ntp?.receivedAt ? (
        <Alert tone="info" title="Due dates are estimates">
          They are fixed when the supplier&apos;s receipt of the Notice to Proceed is recorded; the contract time counts from that date.
        </Alert>
      ) : null}
      {!balanced ? (
        <Alert tone="warning" title="The schedule does not add up to the contract amount">
          The milestones total {formatMoney(total)}; the contract amount is {formatMoney(contract.amount)}.{editable ? " Adjust the milestone amounts before submitting for legal review." : ""}
        </Alert>
      ) : null}

      {editable ? (
        <div className="flex justify-end">
          <Button size="sm" icon={Plus} onClick={() => setEditing("new")}>
            Add milestone
          </Button>
        </div>
      ) : null}

      {milestones.length === 0 ? (
        <EmptyState icon={ListChecks} title="No milestones yet" description="Add the delivery or service schedule before the contract goes to legal review." compact />
      ) : (
        <ol className="space-y-4">
          {milestones.map((milestone, index) => (
            <MilestoneItem
              key={milestone.id}
              contract={contract}
              milestone={milestone}
              last={index === milestones.length - 1}
              editable={editable}
              removable={milestones.length > 1}
              onEdit={() => setEditing(milestone)}
              onRemove={() => setRemoving(milestone)}
            />
          ))}
        </ol>
      )}

      {editing ? <MilestoneModal contract={contract} milestone={editing === "new" ? null : editing} onClose={() => setEditing(null)} /> : null}
      <ConfirmDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title="Remove this milestone?"
        message={removing ? `“${removing.title}” is removed from the draft schedule. The change is recorded in the contract history.` : undefined}
        confirmLabel="Remove milestone"
        onConfirm={() => {
          if (removing) remove(removing);
        }}
      />
    </div>
  );
}

type MilestoneErrors = Partial<Record<"title" | "deliverable" | "dueDate" | "amount" | "responsible", string>>;

function MilestoneModal({ contract, milestone, onClose }: { contract: Contract; milestone: Milestone | null; onClose: () => void }) {
  const toast = useToast();
  const { user } = useSession();
  const [title, setTitle] = useState(milestone?.title ?? "");
  const [deliverable, setDeliverable] = useState(milestone?.deliverable ?? "");
  const [dueDate, setDueDate] = useState(milestone?.dueDate.slice(0, 10) ?? "");
  const [dueBasis, setDueBasis] = useState(milestone?.dueBasis ?? "");
  const [amount, setAmount] = useState(milestone?.amount ?? "");
  const [responsible, setResponsible] = useState(milestone?.responsible ?? "");
  const [errors, setErrors] = useState<MilestoneErrors>({});

  const clean = amount.replaceAll(",", "").trim();
  const others = contract.milestones.filter((item) => item.id !== milestone?.id).map((item) => item.amount);
  const projected = isValidAmount(clean) ? sumAmounts([...others, clean]) : null;

  function submit() {
    if (!user) return;

    const next: MilestoneErrors = {};

    if (title.trim().length < 5) next.title = "Name the milestone (at least 5 characters).";
    if (deliverable.trim().length < 10) next.deliverable = "Describe what is delivered or performed (at least 10 characters).";
    if (!dueDate) next.dueDate = "Enter the due date.";
    else if (dueDate < DEMO_TODAY) next.dueDate = "The due date cannot be in the past.";
    if (!isValidAmount(clean) || toCentavos(clean) <= BigInt(0)) next.amount = "Enter the milestone amount, e.g. 250000.00.";
    else if (projected && compareAmounts(projected, contract.amount) > 0) next.amount = `The schedule would exceed the contract amount of ${formatMoney(contract.amount)}.`;
    if (responsible.trim().length < 5) next.responsible = "State who delivers and who accepts.";

    setErrors(next);

    if (Object.keys(next).length > 0) return;

    const values = {
      title: title.trim(),
      deliverable: deliverable.trim(),
      dueDate,
      dueBasis: dueBasis.trim() || undefined,
      amount: fromCentavos(toCentavos(clean)),
      responsible: responsible.trim(),
    };

    if (milestone) {
      changeContract(
        contract,
        user,
        (record) => ({ milestones: record.milestones.map((item) => (item.id === milestone.id ? { ...item, ...values } : item)) }),
        `Edited milestone "${values.title}" on ${contract.number}`,
        { action: `Edited milestone: ${values.title}` },
      );
    } else {
      const sequence = contract.milestones.reduce((max, item) => Math.max(max, item.sequence), 0) + 1;
      const item: Milestone = { id: newId("ms"), sequence, ...values };

      changeContract(contract, user, (record) => ({ milestones: [...record.milestones, item] }), `Added milestone "${values.title}" to ${contract.number}`, {
        action: `Added milestone ${sequence}: ${values.title}`,
      });
    }

    const balanced = projected !== null && compareAmounts(projected, contract.amount) === 0;

    toast.success(milestone ? "Milestone updated" : "Milestone added", balanced ? "The schedule now equals the contract amount." : `The schedule totals ${formatMoney(projected)} of ${formatMoney(contract.amount)}.`);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={milestone ? `Edit milestone ${milestone.sequence}` : "Add milestone"}
      description={`${contract.number} · contract amount ${formatMoney(contract.amount)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit}>{milestone ? "Save milestone" : "Add milestone"}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Milestone" htmlFor="ms-title" required error={errors.title}>
          <Input id="ms-title" value={title} invalid={Boolean(errors.title)} placeholder="e.g. Delivery of 450 uniform sets" onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <Field label="Deliverable" htmlFor="ms-deliverable" required error={errors.deliverable}>
          <Textarea id="ms-deliverable" rows={2} value={deliverable} invalid={Boolean(errors.deliverable)} onChange={(event) => setDeliverable(event.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Due date" htmlFor="ms-due" required error={errors.dueDate}>
            <Input id="ms-due" type="date" value={dueDate} invalid={Boolean(errors.dueDate)} onChange={(event) => setDueDate(event.target.value)} />
          </Field>
          <Field label="Due basis" htmlFor="ms-basis" hint="Optional until the NTP fixes the date, e.g. “Within 60 calendar days of NTP receipt”.">
            <Input id="ms-basis" value={dueBasis} onChange={(event) => setDueBasis(event.target.value)} />
          </Field>
          <Field label="Amount" htmlFor="ms-amount" required error={errors.amount} hint={projected ? `Schedule total after this change: ${formatMoney(projected)} of ${formatMoney(contract.amount)}` : undefined}>
            <MoneyInput id="ms-amount" value={amount} invalid={Boolean(errors.amount)} onChange={setAmount} />
          </Field>
          <Field label="Responsible" htmlFor="ms-responsible" required error={errors.responsible}>
            <Input id="ms-responsible" value={responsible} invalid={Boolean(errors.responsible)} placeholder="Supplier (delivery) · end-user office (acceptance)" onChange={(event) => setResponsible(event.target.value)} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}
