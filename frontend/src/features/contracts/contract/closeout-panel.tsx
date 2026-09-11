"use client";

import { useState } from "react";
import { CheckCircle2, CircleDashed, ClipboardCheck, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SectionHeader } from "@/components/ui/card";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Checkbox, Field, Select, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { WorkflowActions } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { cn } from "@/lib/cn";
import { formatDate, formatDateTime } from "@/lib/format";
import { addNotification, nowIso } from "@/mock/actions";
import { supplierName } from "@/mock/directory";
import { CLOSEOUT_MANUAL, RATING_CRITERIA, RATING_SCALE } from "@/mock/modules/contracts/config";
import { closeoutAutoChecks, weightedRating } from "@/mock/modules/contracts/logic";
import type { Contract } from "@/mock/modules/contracts/types";
import { contractWorkflow } from "@/mock/modules/contracts/workflows";
import { canSeeOffice } from "@/mock/people";
import { useSession } from "@/mock/session";
import { PendingValue } from "../shared";
import { changeContract } from "./contract-ops";

function CheckRow({ label, done, hint }: { label: string; done: boolean; hint?: string }) {
  return (
    <li className="flex items-start gap-2 text-sm">
      {done ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden /> : <CircleDashed className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />}
      <span>
        <span className={done ? "text-slate-700" : "font-medium text-slate-900"}>{label}</span>
        {hint ? <span className="block text-xs text-slate-500">{hint}</span> : null}
      </span>
    </li>
  );
}

function Stars({ score }: { score: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${score} of 5`}>
      {[1, 2, 3, 4, 5].map((value) => (
        <Star key={value} className={cn("size-3.5", value <= score ? "fill-amber-400 text-amber-400" : "text-slate-300")} aria-hidden />
      ))}
    </span>
  );
}

function RatingSummary({ contract }: { contract: Contract }) {
  const rating = contract.rating;

  if (!rating) {
    return null;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <div className="rounded-xl bg-brand-50 px-5 py-3 text-center ring-1 ring-inset ring-brand-200">
          <p className="text-3xl font-semibold tabular-nums text-brand-800">{rating.overall}</p>
          <p className="text-xs text-brand-700">weighted score out of 5</p>
        </div>
        <p className="text-sm text-slate-600">
          {supplierName(contract.supplierId)} rated by <span className="font-medium text-slate-900">{rating.ratedByName}</span> on {formatDate(rating.ratedAt)}.
        </p>
      </div>
      <div className="overflow-x-auto rounded-lg border border-slate-200 scroll-thin">
        <table className="min-w-full divide-y divide-slate-100 text-sm">
          <thead className="bg-slate-50/80 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-2.5">Criterion</th>
              <th className="px-4 py-2.5 text-right">Weight</th>
              <th className="px-4 py-2.5">Score</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {RATING_CRITERIA.map((criterion) => {
              const score = rating.scores[criterion.code] ?? 0;

              return (
                <tr key={criterion.code}>
                  <td className="px-4 py-2.5">
                    <p className="font-medium text-slate-900">{criterion.label}</p>
                    <p className="text-xs text-slate-500">{criterion.description}</p>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">{criterion.weight}%</td>
                  <td className="whitespace-nowrap px-4 py-2.5">
                    <span className="mr-2 font-semibold tabular-nums text-slate-900">{score} / 5</span>
                    <Stars score={score} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <blockquote className="rounded-lg border-l-2 border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-700">“{rating.comments}”</blockquote>
    </div>
  );
}

function RatingForm({ contract }: { contract: Contract }) {
  const toast = useToast();
  const { user } = useSession();
  const [scores, setScores] = useState<Record<string, string>>({});
  const [comments, setComments] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const complete = RATING_CRITERIA.every((criterion) => Boolean(scores[criterion.code]));
  const numeric: Record<string, number> = Object.fromEntries(RATING_CRITERIA.map((criterion) => [criterion.code, Number(scores[criterion.code] ?? 0)]));
  const overall = complete ? weightedRating(numeric) : null;

  function submit() {
    if (!user) return;

    const next: Record<string, string> = {};

    for (const criterion of RATING_CRITERIA) {
      if (!scores[criterion.code]) next[criterion.code] = "Choose a score.";
    }

    if (comments.trim().length < 20) next.comments = "Explain the rating (at least 20 characters); it becomes part of the supplier's performance record.";

    setErrors(next);

    if (Object.keys(next).length > 0 || !overall) return;

    const text = comments.trim();

    changeContract(
      contract,
      user,
      () => ({ rating: { scores: numeric, overall, comments: text, ratedAt: nowIso(), ratedById: user.id, ratedByName: user.name } }),
      `Rated ${supplierName(contract.supplierId)} ${overall} / 5 on ${contract.number}`,
      { action: `Recorded supplier performance rating (${overall} / 5)`, note: text, auditAction: "contracts.performance.rated" },
    );
    addNotification({
      title: "Supplier performance rated",
      body: `${contract.number} — ${supplierName(contract.supplierId)} rated ${overall} / 5. The close-out can proceed once the checklist is complete.`,
      href: `${routes.contract(contract.id)}?tab=closeout`,
      module: "contracts",
      recipientRoleCodes: ["procurement_officer"],
      tone: "success",
    });
    toast.success("Rating recorded", `Weighted score ${overall} / 5. The Procurement Unit has been notified.`);
  }

  return (
    <div className="space-y-4 rounded-lg border border-slate-200 p-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {RATING_CRITERIA.map((criterion) => (
          <Field key={criterion.code} label={`${criterion.label} (${criterion.weight}%)`} htmlFor={`rate-${criterion.code}`} required error={errors[criterion.code]} hint={criterion.description}>
            <Select
              id={`rate-${criterion.code}`}
              value={scores[criterion.code] ?? ""}
              placeholder="Choose a score"
              invalid={Boolean(errors[criterion.code])}
              onChange={(event) => setScores((current) => ({ ...current, [criterion.code]: event.target.value }))}
              options={RATING_SCALE.map((option) => ({ value: String(option.value), label: option.label }))}
            />
          </Field>
        ))}
      </div>
      <Field label="Comments" htmlFor="rate-comments" required error={errors.comments}>
        <Textarea
          id="rate-comments"
          rows={3}
          value={comments}
          invalid={Boolean(errors.comments)}
          placeholder="Quality, timeliness, compliance and responsiveness observed during the contract."
          onChange={(event) => setComments(event.target.value)}
        />
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          Weighted score: <span className="font-semibold tabular-nums text-slate-900">{overall ?? "—"}</span> / 5
        </p>
        <Button icon={Star} onClick={submit}>
          Record rating
        </Button>
      </div>
    </div>
  );
}

function CloseoutChecklistForm({ contract }: { contract: Contract }) {
  const toast = useToast();
  const { user } = useSession();
  const [confirmed, setConfirmed] = useState<string[]>(() => contract.closeout?.confirmed ?? []);
  const [remarks, setRemarks] = useState(() => contract.closeout?.remarks ?? "");
  const [error, setError] = useState<string | null>(null);

  function toggle(code: string) {
    setConfirmed((current) => (current.includes(code) ? current.filter((item) => item !== code) : [...current, code]));
  }

  function submit() {
    if (!user) return;

    if (remarks.trim().length < 10) {
      setError("Summarise the close-out (at least 10 characters).");
      return;
    }

    setError(null);

    const items = CLOSEOUT_MANUAL.filter((item) => confirmed.includes(item.code)).map((item) => item.code);
    const allConfirmed = items.length === CLOSEOUT_MANUAL.length;
    const text = remarks.trim();

    changeContract(
      contract,
      user,
      () => ({ closeout: { confirmed: items, remarks: text, preparedAt: nowIso(), preparedByName: user.name } }),
      `${contract.closeout ? "Updated" : "Prepared"} close-out checklist for ${contract.number}`,
      { action: contract.closeout ? "Updated close-out checklist" : "Prepared close-out checklist", note: `${items.length} of ${CLOSEOUT_MANUAL.length} items confirmed.` },
    );
    toast.success("Close-out checklist saved", allConfirmed ? "Record the close-out once every system check is complete." : "Some items are still unconfirmed.");
  }

  return (
    <div className="space-y-4 rounded-lg border border-slate-200 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Confirmed by the Procurement Unit</p>
      <div className="space-y-3">
        {CLOSEOUT_MANUAL.map((item) => (
          <Checkbox key={item.code} checked={confirmed.includes(item.code)} onChange={() => toggle(item.code)} label={item.label} />
        ))}
      </div>
      <Field label="Close-out remarks" htmlFor="closeout-remarks" required error={error}>
        <Textarea
          id="closeout-remarks"
          rows={3}
          value={remarks}
          invalid={Boolean(error)}
          placeholder="Deliveries, warranty undertakings, performance security decision and anything the records custodian should know."
          onChange={(event) => setRemarks(event.target.value)}
        />
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PendingValue>Checklist items pending BRHMC validation</PendingValue>
        <Button variant="secondary" icon={ClipboardCheck} onClick={submit}>
          Save checklist
        </Button>
      </div>
      {contract.closeout ? (
        <p className="text-xs text-slate-500">
          Last saved by {contract.closeout.preparedByName}, {formatDateTime(contract.closeout.preparedAt)}.
        </p>
      ) : null}
    </div>
  );
}

export function CloseoutPanel({ contract, onDone }: { contract: Contract; onDone: (toStatus: string) => void }) {
  const { user, can } = useSession();
  const autoChecks = closeoutAutoChecks(contract);
  const before = contract.status !== "completed" && contract.status !== "closed";
  const canRate = contract.status === "completed" && !contract.rating && can("contract.performance.rate") && user !== null && canSeeOffice(user, contract.officeId);
  const canPrepare = contract.status === "completed" && can("contract.closeout.record");

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <SectionHeader title="Supplier performance rating" description="Rated by the end-user office on each criterion from 1 (poor) to 5 (excellent)." />
        <PendingValue>Rating criteria and weights pending BRHMC validation (FR-CON-009)</PendingValue>
        {contract.rating ? (
          <RatingSummary contract={contract} />
        ) : canRate ? (
          <RatingForm contract={contract} />
        ) : (
          <EmptyState
            icon={Star}
            title="Not yet rated"
            description={
              before
                ? "The end-user office rates the supplier once every deliverable is accepted and completion is recorded."
                : "Waiting for the end-user office to rate the supplier's performance."
            }
            compact
          />
        )}
      </section>

      <section className="space-y-4 border-t border-slate-100 pt-6">
        <SectionHeader title="Close-out" description="Completion evidence checked before the contract becomes read-only." />
        {contract.status === "closed" ? (
          <Alert tone="success" title={`Closed out ${formatDate(contract.closedAt)}`}>
            The contract record is read-only and kept for audit.
          </Alert>
        ) : null}
        {before ? (
          <Alert tone="info" title="Close-out opens after completion">
            Completion is recorded once every milestone has an accepted deliverable; the close-out checklist then opens here.
          </Alert>
        ) : null}
        <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Checked by the system</p>
          <ul className="mt-2 space-y-1.5">
            {autoChecks.map((check) => (
              <CheckRow key={check.code} label={check.label} done={check.done} />
            ))}
          </ul>
        </div>
        {canPrepare ? (
          <CloseoutChecklistForm key={contract.closeout?.preparedAt ?? "new"} contract={contract} />
        ) : (
          <div className="rounded-lg border border-slate-200 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Confirmed by the Procurement Unit</p>
            <ul className="mt-2 space-y-1.5">
              {CLOSEOUT_MANUAL.map((item) => (
                <CheckRow key={item.code} label={item.label} done={Boolean(contract.closeout?.confirmed.includes(item.code))} />
              ))}
            </ul>
            {contract.closeout ? (
              <p className="mt-3 text-sm text-slate-700">
                {contract.closeout.remarks}
                <span className="mt-1 block text-xs text-slate-500">
                  Prepared by {contract.closeout.preparedByName}, {formatDateTime(contract.closeout.preparedAt)}
                </span>
              </p>
            ) : (
              <p className="mt-3 text-xs text-slate-500">Not yet prepared.</p>
            )}
          </div>
        )}
        {contract.status === "completed" ? (
          <div className="rounded-lg border border-brand-200 bg-brand-50/40 p-4">
            <p className="text-sm font-semibold text-slate-900">Record close-out</p>
            <p className="mt-1 text-xs text-slate-600">Closing makes the contract read-only. Every check above must be complete.</p>
            <div className="mt-3">
              <WorkflowActions workflow={contractWorkflow} record={contract} onDone={onDone} />
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
