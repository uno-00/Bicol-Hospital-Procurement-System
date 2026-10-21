"use client";

import { useState } from "react";
import { Calculator, PencilLine, Plus, Trash2 } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Button, IconButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { KeyFigure, Money } from "@/components/ui/data-display";
import { THEAD_CLASS, TH_CLASS } from "@/components/ui/data-table";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Field, Input, MoneyInput, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { recordEvaluation } from "@/lib/api/procurement-commands";
import { cn } from "@/lib/cn";
import { compareAmounts, isValidAmount, percentOf, subtractAmounts, sumAmounts } from "@/lib/decimal";
import { formatDateTime, formatMoney } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { supplierName } from "@/mock/directory";
import { bidderStanding, correctionTotal } from "@/mock/modules/bidding/rules";
import type { BidEvaluation, BidSubmission, EvaluationBidder, FinancialCorrection } from "@/mock/modules/bidding/types";
import { actorOf, useSession } from "@/mock/session";
import { StandingBadge } from "../ui";
import { syncSubmission, updateBidder } from "./effects";

interface DraftCorrection {
  id: string;
  description: string;
  direction: "deduct" | "add";
  amount: string;
}

function toDraft(correction: FinancialCorrection): DraftCorrection {
  const negative = correction.amount.trim().startsWith("-");

  return { id: correction.id, description: correction.description, direction: negative ? "deduct" : "add", amount: negative ? correction.amount.trim().slice(1) : correction.amount };
}

function signed(draft: DraftCorrection): string {
  const normalised = sumAmounts([draft.amount.replaceAll(",", "")]);

  return draft.direction === "deduct" ? subtractAmounts("0", normalised) : normalised;
}

function FinancialForm({ evaluation, bidder, submissions, onClose }: { evaluation: BidEvaluation; bidder: EvaluationBidder; submissions: BidSubmission[]; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const recorded = bidder.financial.calculatedAmount !== undefined;
  const [drafts, setDrafts] = useState<DraftCorrection[]>(() => bidder.financial.corrections.map(toDraft));
  const [notes, setNotes] = useState(bidder.financial.notes ?? "");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const validDrafts = drafts.filter((draft) => isValidAmount(draft.amount) && compareAmounts(draft.amount.replaceAll(",", ""), "0") > 0);
  const calculated = sumAmounts([bidder.amountAsRead, ...validDrafts.map(signed)]);
  const exceeds = compareAmounts(calculated, evaluation.abc) > 0;

  function updateDraft(id: string, change: Partial<DraftCorrection>) {
    setDrafts((current) => current.map((draft) => (draft.id === id ? { ...draft, ...change } : draft)));
    setErrors((current) => ({ ...current, [`${id}-description`]: "", [`${id}-amount`]: "" }));
  }

  async function save() {
    const nextErrors: Record<string, string> = {};

    for (const draft of drafts) {
      if (draft.description.trim().length < 10) nextErrors[`${draft.id}-description`] = "Describe the arithmetic correction (item, computation).";
      if (!isValidAmount(draft.amount) || compareAmounts(draft.amount.replaceAll(",", ""), "0") <= 0) nextErrors[`${draft.id}-amount`] = "Enter an amount greater than zero.";
    }

    if (recorded && reason.trim().length < 10) nextErrors.reason = "Correcting a recorded calculation needs a reason (at least 10 characters).";

    if (Object.values(nextErrors).some(Boolean)) {
      setErrors(nextErrors);
      return;
    }

    if (!user) {
      return;
    }

    const actor = actorOf(user);
    const supplier = supplierName(bidder.supplierId);
    const corrections = drafts.map((draft) => ({ id: draft.id, description: draft.description.trim(), amount: signed(draft) }));

    if (PROCUREMENT_FROM_API) {
      const grounds = exceeds ? `Calculated bid ${formatMoney(calculated)} exceeds the ABC of ${formatMoney(evaluation.abc)}.` : undefined;
      const outcome = await recordEvaluation(
        evaluation.activityId,
        bidder.submissionId,
        "financial",
        exceeds ? "fail" : "pass",
        { calculated_amount: calculated, corrections, notes: [notes.trim(), grounds].filter(Boolean).join(" ") || undefined },
        recorded ? reason.trim() : undefined,
      );

      if (!outcome.ok) {
        toast.error("Financial evaluation not recorded", outcome.error);
        return;
      }

      toast.success("Financial evaluation saved", `${supplier}: calculated bid ${formatMoney(calculated)}${exceeds ? " — exceeds the ABC" : ""}.`);
      onClose();
      return;
    }

    updateBidder(
      evaluation,
      {
        ...bidder,
        financial: {
          calculatedAmount: calculated,
          corrections: drafts.map((draft) => ({ id: draft.id, description: draft.description.trim(), amount: signed(draft) })),
          notes: notes.trim() || undefined,
          recordedBy: user.name,
          recordedAt: nowIso(),
        },
      },
      actor,
      `Financial evaluation for ${supplier}: ${evaluation.activityRef}`,
      `${recorded ? "Corrected" : "Recorded"} financial evaluation — ${supplier}: calculated bid ${formatMoney(calculated)}`,
      recorded ? reason.trim() : undefined,
    );

    if (exceeds) {
      syncSubmission(submissions, bidder.submissionId, "disqualified", actor, "Calculated bid exceeds the ABC", `Disqualified: calculated bid ${formatMoney(calculated)} exceeds the ABC of ${formatMoney(evaluation.abc)}.`);
    } else {
      syncSubmission(submissions, bidder.submissionId, "responsive", actor, "Financial evaluation: within the ABC");
    }

    toast.success("Financial evaluation saved", `${supplier}: calculated bid ${formatMoney(calculated)}${exceeds ? " — exceeds the ABC" : ""}.`);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Financial evaluation — ${supplierName(bidder.supplierId)}`}
      description="Apply arithmetic corrections under the discrepancy rules in the Bidding Documents (e.g. unit price prevails over the total). The amount as read is never edited."
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()}>Save calculation</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <KeyFigure label="Amount as read" value={formatMoney(bidder.amountAsRead)} />
          <KeyFigure label="Corrections" value={formatMoney(sumAmounts(validDrafts.map(signed)))} />
          <KeyFigure
            label="Calculated bid price"
            tone={exceeds ? "danger" : "neutral"}
            value={
              <>
                {formatMoney(calculated)}
                <span className="block text-xs font-normal text-slate-500">{percentOf(calculated, evaluation.abc).toFixed(2)}% of the ABC</span>
              </>
            }
          />
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-700">Arithmetic corrections</p>
            <Button
              size="xs"
              variant="outline"
              icon={Plus}
              onClick={() => setDrafts((current) => [...current, { id: newId("cor"), description: "", direction: "deduct", amount: "" }])}
            >
              Add correction
            </Button>
          </div>
          {drafts.length === 0 ? <p className="rounded-lg border border-dashed border-slate-300 px-4 py-3 text-sm text-slate-500">No corrections — the calculated bid equals the amount as read.</p> : null}
          {drafts.map((draft) => (
            <div key={draft.id} className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-12 sm:items-start">
              <Field label="Description" htmlFor={`${draft.id}-description`} error={errors[`${draft.id}-description`] || null} className="sm:col-span-6">
                <Input
                  id={`${draft.id}-description`}
                  value={draft.description}
                  invalid={Boolean(errors[`${draft.id}-description`])}
                  placeholder="e.g. Item 4: ₱1,250.00 × 20 = ₱25,000.00; schedule showed ₱27,500.00"
                  onChange={(event) => updateDraft(draft.id, { description: event.target.value })}
                />
              </Field>
              <Field label="Effect" htmlFor={`${draft.id}-direction`} className="sm:col-span-2">
                <Select
                  id={`${draft.id}-direction`}
                  value={draft.direction}
                  onChange={(event) => updateDraft(draft.id, { direction: event.target.value as DraftCorrection["direction"] })}
                  options={[
                    { value: "deduct", label: "Deduct" },
                    { value: "add", label: "Add" },
                  ]}
                />
              </Field>
              <Field label="Amount" htmlFor={`${draft.id}-amount`} error={errors[`${draft.id}-amount`] || null} className="sm:col-span-3">
                <MoneyInput id={`${draft.id}-amount`} value={draft.amount} invalid={Boolean(errors[`${draft.id}-amount`])} onChange={(value) => updateDraft(draft.id, { amount: value })} />
              </Field>
              <div className="flex sm:col-span-1 sm:justify-end sm:pt-7">
                <IconButton icon={Trash2} label="Remove correction" size="sm" onClick={() => setDrafts((current) => current.filter((item) => item.id !== draft.id))} />
              </div>
            </div>
          ))}
        </div>

        {exceeds ? (
          <Alert tone="danger" title="The calculated bid exceeds the ABC">
            Saving records the bid as disqualified. It will not be ranked.
          </Alert>
        ) : null}

        <Field label="Notes" htmlFor="financial-notes">
          <Textarea id="financial-notes" rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} />
        </Field>
        {recorded ? (
          <Field label="Reason for the correction" htmlFor="financial-reason" required error={errors.reason || null}>
            <Textarea
              id="financial-reason"
              rows={2}
              value={reason}
              invalid={Boolean(errors.reason)}
              onChange={(event) => {
                setReason(event.target.value);
                setErrors((current) => ({ ...current, reason: "" }));
              }}
            />
          </Field>
        ) : null}
      </div>
    </Modal>
  );
}

/** Financial evaluation table with arithmetic corrections (EVAL-03). */
export function FinancialTab({ evaluation, submissions, editable }: { evaluation: BidEvaluation; submissions: BidSubmission[]; editable: boolean }) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = evaluation.bidders.find((bidder) => bidder.submissionId === editingId);

  if (evaluation.status === "completeness" || evaluation.status === "technical") {
    return <EmptyState icon={Calculator} title="Financial evaluation has not started" description="It starts once the technical results are submitted. Only technically responsive bids are calculated." />;
  }

  return (
    <Card title="Financial evaluation" description="Calculated bid price = amount as read + arithmetic corrections. Bids above the ABC are disqualified." padded={false}>
      <div className="overflow-x-auto scroll-thin">
        <table className="min-w-full divide-y divide-slate-100 text-sm">
          <thead className={THEAD_CLASS}>
            <tr>
              <th scope="col" className={TH_CLASS}>
                Bidder
              </th>
              <th scope="col" className={cn(TH_CLASS, "text-right")}>
                As read
              </th>
              <th scope="col" className={cn(TH_CLASS, "hidden text-right md:table-cell")}>
                Corrections
              </th>
              <th scope="col" className={cn(TH_CLASS, "text-right")}>
                Calculated
              </th>
              <th scope="col" className={cn(TH_CLASS, "hidden text-right sm:table-cell")}>
                % of ABC
              </th>
              <th scope="col" className={TH_CLASS}>
                Standing
              </th>
              {editable ? <th scope="col" className={TH_CLASS} aria-label="Actions" /> : null}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {evaluation.bidders.map((bidder) => {
              const eligible = bidder.completeness.result === "complete" && bidder.technical.result === "pass";
              const calculated = bidder.financial.calculatedAmount;

              return (
                <tr key={bidder.submissionId} className={eligible ? undefined : "bg-slate-50/60 text-slate-500"}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{supplierName(bidder.supplierId)}</p>
                    {bidder.financial.recordedAt ? (
                      <p className="text-xs text-slate-500">
                        {bidder.financial.recordedBy}, {formatDateTime(bidder.financial.recordedAt)}
                      </p>
                    ) : null}
                    {bidder.financial.corrections.map((correction) => (
                      <p key={correction.id} className="mt-1 text-xs text-slate-500">
                        {compareAmounts(correction.amount, "0") < 0 ? "−" : "+"} {formatMoney(correction.amount.replace("-", ""))}: {correction.description}
                      </p>
                    ))}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Money value={bidder.amountAsRead} />
                  </td>
                  <td className="hidden px-4 py-3 text-right md:table-cell">{bidder.financial.corrections.length > 0 ? <Money value={correctionTotal(bidder)} /> : "—"}</td>
                  <td className="px-4 py-3 text-right font-semibold text-slate-900">{calculated ? <Money value={calculated} /> : eligible ? <StatusBadge label="Pending" tone="neutral" /> : "—"}</td>
                  <td className="hidden px-4 py-3 text-right tabular-nums sm:table-cell">{calculated ? `${percentOf(calculated, evaluation.abc).toFixed(2)}%` : "—"}</td>
                  <td className="px-4 py-3">
                    <StandingBadge standing={bidderStanding(bidder, evaluation.abc)} />
                  </td>
                  {editable ? (
                    <td className="px-4 py-3 text-right">
                      {eligible ? (
                        <Button size="xs" variant="outline" icon={PencilLine} onClick={() => setEditingId(bidder.submissionId)}>
                          {calculated ? "Correct" : "Record"}
                        </Button>
                      ) : null}
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
          <tfoot className="bg-slate-50/80 text-xs text-slate-600">
            <tr>
              <td className="px-4 py-2.5 font-medium" colSpan={editable ? 7 : 6}>
                Approved budget for the contract (ABC): <span className="font-semibold text-slate-900">{formatMoney(evaluation.abc)}</span>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      {editing ? <FinancialForm evaluation={evaluation} bidder={editing} submissions={submissions} onClose={() => setEditingId(null)} /> : null}
    </Card>
  );
}
