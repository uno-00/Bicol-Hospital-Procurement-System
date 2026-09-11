"use client";

import { useState } from "react";
import { ClipboardList, PencilLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { Checkbox, Field, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { formatDateTime } from "@/lib/format";
import { nowIso } from "@/mock/actions";
import { supplierById, supplierName } from "@/mock/directory";
import type { BidEvaluation, BidSubmission, EvaluationBidder } from "@/mock/modules/bidding/types";
import { actorOf, useSession } from "@/mock/session";
import { ResultIcon } from "../ui";
import { syncSubmission, updateBidder } from "./effects";

function CompletenessForm({ evaluation, bidder, submissions, onClose }: { evaluation: BidEvaluation; bidder: EvaluationBidder; submissions: BidSubmission[]; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const recorded = bidder.completeness.result !== "pending";
  const [present, setPresent] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(evaluation.completenessItems.map((item) => [item.id, recorded ? !bidder.completeness.missing.includes(item.id) : false])),
  );
  const [notes, setNotes] = useState(bidder.completeness.notes ?? "");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<{ notes?: string; reason?: string }>({});
  const missing = evaluation.completenessItems.filter((item) => !present[item.id]).map((item) => item.id);

  function save() {
    const nextErrors: typeof errors = {};

    if (missing.length > 0 && notes.trim().length < 10) nextErrors.notes = "Describe what is missing or defective (at least 10 characters).";
    if (recorded && reason.trim().length < 10) nextErrors.reason = "A change to recorded findings needs a reason (at least 10 characters).";

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    if (!user) {
      return;
    }

    const actor = actorOf(user);
    const complete = missing.length === 0;
    const supplier = supplierName(bidder.supplierId);

    updateBidder(
      evaluation,
      { ...bidder, completeness: { result: complete ? "complete" : "incomplete", missing, notes: notes.trim() || undefined, recordedBy: user.name, recordedAt: nowIso() } },
      actor,
      `Completeness findings recorded for ${supplier}: ${evaluation.activityRef}`,
      `${recorded ? "Corrected" : "Recorded"} completeness findings — ${supplier}: ${complete ? "complete" : `incomplete (${missing.length} missing)`}`,
      recorded ? reason.trim() : undefined,
    );

    if (complete) {
      syncSubmission(submissions, bidder.submissionId, "opened", actor, "Completeness check passed");
    } else {
      syncSubmission(submissions, bidder.submissionId, "disqualified", actor, "Failed the completeness check", `Incomplete: ${missing.length} required document(s) missing.`);
    }

    toast.success("Completeness findings recorded", complete ? `${supplier}: all required documents present.` : `${supplier}: incomplete — the bid is not evaluated further.`);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Completeness — ${supplierById(bidder.supplierId)?.name ?? bidder.supplierId}`}
      description="Tick each required document found in the opened bid. Original supplier files are never altered; findings are recorded separately."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>Save findings</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex justify-end">
          <Button variant="ghost" size="xs" onClick={() => setPresent(Object.fromEntries(evaluation.completenessItems.map((item) => [item.id, true])))}>
            Mark all present
          </Button>
        </div>
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {evaluation.completenessItems.map((item) => (
            <li key={item.id} className="px-4 py-2.5">
              <Checkbox label={item.label} checked={present[item.id] ?? false} onChange={(event) => setPresent((current) => ({ ...current, [item.id]: event.target.checked }))} />
            </li>
          ))}
        </ul>
        {missing.length > 0 ? (
          <Alert tone="warning" title={`${missing.length} document${missing.length === 1 ? "" : "s"} not ticked`}>
            An incomplete bid fails at this stage and is not evaluated further.
          </Alert>
        ) : null}
        <Field label="Findings / notes" htmlFor="completeness-notes" error={errors.notes} required={missing.length > 0}>
          <Textarea
            id="completeness-notes"
            rows={3}
            value={notes}
            invalid={Boolean(errors.notes)}
            onChange={(event) => {
              setNotes(event.target.value);
              setErrors((current) => ({ ...current, notes: undefined }));
            }}
          />
        </Field>
        {recorded ? (
          <Field label="Reason for changing the recorded findings" htmlFor="completeness-reason" required error={errors.reason} hint="Kept with the old and new values in the history and audit trail.">
            <Textarea
              id="completeness-reason"
              rows={2}
              value={reason}
              invalid={Boolean(errors.reason)}
              onChange={(event) => {
                setReason(event.target.value);
                setErrors((current) => ({ ...current, reason: undefined }));
              }}
            />
          </Field>
        ) : null}
      </div>
    </Modal>
  );
}

/** Completeness matrix: required documents × bidders (FR-BID-005). */
export function CompletenessTab({ evaluation, submissions, editable }: { evaluation: BidEvaluation; submissions: BidSubmission[]; editable: boolean }) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = evaluation.bidders.find((bidder) => bidder.submissionId === editingId);

  return (
    <Card title="Completeness matrix" description="Required documents found in each opened bid." icon={ClipboardList} padded={false}>
      <div className="overflow-x-auto scroll-thin">
        <table className="min-w-full divide-y divide-slate-100 text-sm">
          <thead className="bg-slate-50/80">
            <tr>
              <th scope="col" className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Requirement
              </th>
              {evaluation.bidders.map((bidder) => (
                <th key={bidder.submissionId} scope="col" className="min-w-36 px-3 py-3 text-center align-top">
                  <span className="block text-xs font-semibold text-slate-800">{supplierById(bidder.supplierId)?.tradeName ?? supplierName(bidder.supplierId)}</span>
                  <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                    <ResultIcon result={bidder.completeness.result === "pending" ? "pending" : bidder.completeness.result} className="size-3.5" />
                    {bidder.completeness.result === "pending" ? "Pending" : bidder.completeness.result === "complete" ? "Complete" : "Incomplete"}
                  </span>
                  {editable ? (
                    <span className="mt-1.5 block">
                      <Button size="xs" variant="outline" icon={PencilLine} onClick={() => setEditingId(bidder.submissionId)}>
                        {bidder.completeness.result === "pending" ? "Record" : "Correct"}
                      </Button>
                    </span>
                  ) : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {evaluation.completenessItems.map((item) => (
              <tr key={item.id}>
                <td className="px-4 py-2.5 text-slate-700">{item.label}</td>
                {evaluation.bidders.map((bidder) => (
                  <td key={bidder.submissionId} className="px-3 py-2.5 text-center">
                    <span className="inline-flex justify-center">
                      <ResultIcon result={bidder.completeness.result === "pending" ? "pending" : bidder.completeness.missing.includes(item.id) ? "fail" : "pass"} />
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-y divide-slate-100 border-t border-slate-100 text-xs text-slate-600">
        {evaluation.bidders
          .filter((bidder) => bidder.completeness.result !== "pending")
          .map((bidder) => (
            <li key={bidder.submissionId} className="px-5 py-2.5">
              <span className="font-medium text-slate-800">{supplierName(bidder.supplierId)}</span> — recorded by {bidder.completeness.recordedBy ?? "—"}, {formatDateTime(bidder.completeness.recordedAt)}
              {bidder.completeness.notes ? <span className="block text-slate-500">“{bidder.completeness.notes}”</span> : null}
            </li>
          ))}
      </ul>
      {editing ? <CompletenessForm evaluation={evaluation} bidder={editing} submissions={submissions} onClose={() => setEditingId(null)} /> : null}
    </Card>
  );
}
