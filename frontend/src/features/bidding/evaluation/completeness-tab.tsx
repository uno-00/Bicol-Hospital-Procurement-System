"use client";

import { useState } from "react";
import { PencilLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { THEAD_CLASS, TH_CLASS } from "@/components/ui/data-table";
import { Alert } from "@/components/ui/feedback";
import { Checkbox, Field, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { recordEvaluation } from "@/lib/api/procurement-commands";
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
  // Connected mode with no configured checklist (FR-BID-005): the evaluator records the result and the findings.
  const checklist = evaluation.completenessItems.length > 0;
  const [manual, setManual] = useState<"complete" | "incomplete">(bidder.completeness.result === "incomplete" ? "incomplete" : "complete");
  const incomplete = checklist ? missing.length > 0 : manual === "incomplete";
  const [saving, setSaving] = useState(false);

  async function save() {
    const nextErrors: typeof errors = {};

    if (incomplete && notes.trim().length < 10) nextErrors.notes = "Describe what is missing or defective (at least 10 characters).";
    if (recorded && reason.trim().length < 10) nextErrors.reason = "A change to recorded findings needs a reason (at least 10 characters).";

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    if (!user) {
      return;
    }

    const actor = actorOf(user);
    const complete = !incomplete;
    const supplier = supplierName(bidder.supplierId);

    if (PROCUREMENT_FROM_API) {
      setSaving(true);
      const outcome = await recordEvaluation(evaluation.activityId, bidder.submissionId, "completeness", complete ? "complete" : "incomplete", { missing, notes: notes.trim() || undefined }, recorded ? reason.trim() : undefined);
      setSaving(false);

      if (!outcome.ok) {
        toast.error("Findings not recorded", outcome.error);
        return;
      }

      toast.success("Completeness findings recorded", complete ? `${supplier}: complete.` : `${supplier}: incomplete — the bid is not evaluated further.`);
      onClose();
      return;
    }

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
          <Button onClick={() => void save()} loading={saving}>
            Save findings
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {checklist ? (
          <>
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
          </>
        ) : (
          <Field label="Result" htmlFor="completeness-result" hint="No bid-document checklist is configured yet (FR-BID-005); record the result and the findings.">
            <Select
              id="completeness-result"
              value={manual}
              onChange={(event) => setManual(event.target.value as "complete" | "incomplete")}
              options={[
                { value: "complete", label: "Complete — every required document is in the bid" },
                { value: "incomplete", label: "Incomplete — a required document is missing or defective" },
              ]}
            />
          </Field>
        )}
        {incomplete ? (
          <Alert tone="warning" title={checklist ? `${missing.length} document${missing.length === 1 ? "" : "s"} not ticked` : "Marked incomplete"}>
            An incomplete bid fails at this stage and is not evaluated further.
          </Alert>
        ) : null}
        <Field label="Findings / notes" htmlFor="completeness-notes" error={errors.notes} required={incomplete}>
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

/** Connected mode: the BAC confirms each bidder's eligibility, a finding separate from completeness. */
function EligibilityForm({ evaluation, bidder, onClose }: { evaluation: BidEvaluation; bidder: EvaluationBidder; onClose: () => void }) {
  const toast = useToast();
  const recorded = bidder.eligibility !== undefined && bidder.eligibility.result !== "pending";
  const [result, setResult] = useState<"eligible" | "ineligible">(bidder.eligibility?.result === "ineligible" ? "ineligible" : "eligible");
  const [notes, setNotes] = useState(bidder.eligibility?.notes ?? "");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<{ notes?: string; reason?: string }>({});
  const [saving, setSaving] = useState(false);
  const supplier = supplierName(bidder.supplierId);

  async function save() {
    const nextErrors: typeof errors = {};

    if (result === "ineligible" && notes.trim().length < 10) nextErrors.notes = "State the grounds for ineligibility (at least 10 characters).";
    if (recorded && reason.trim().length < 10) nextErrors.reason = "A change to a recorded finding needs a reason (at least 10 characters).";

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSaving(true);
    const outcome = await recordEvaluation(evaluation.activityId, bidder.submissionId, "eligibility", result, { notes: notes.trim() || undefined }, recorded ? reason.trim() : undefined);
    setSaving(false);

    if (!outcome.ok) {
      toast.error("Eligibility not recorded", outcome.error);
      return;
    }

    toast.success("Eligibility recorded", `${supplier}: ${result}.`);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Eligibility — ${supplier}`}
      description="Confirmed by the BAC on the bidder's eligibility documents. The system never decides eligibility on its own."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()} loading={saving}>
            Record eligibility
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Finding" htmlFor="eligibility-result">
          <Select
            id="eligibility-result"
            value={result}
            onChange={(event) => setResult(event.target.value as "eligible" | "ineligible")}
            options={[
              { value: "eligible", label: "Eligible" },
              { value: "ineligible", label: "Ineligible" },
            ]}
          />
        </Field>
        <Field label="Grounds / notes" htmlFor="eligibility-notes" required={result === "ineligible"} error={errors.notes}>
          <Textarea id="eligibility-notes" rows={3} value={notes} invalid={Boolean(errors.notes)} onChange={(event) => setNotes(event.target.value)} />
        </Field>
        {recorded ? (
          <Field label="Reason for changing the recorded finding" htmlFor="eligibility-reason" required error={errors.reason}>
            <Textarea id="eligibility-reason" rows={2} value={reason} invalid={Boolean(errors.reason)} onChange={(event) => setReason(event.target.value)} />
          </Field>
        ) : null}
      </div>
    </Modal>
  );
}

/** Completeness matrix: required documents × bidders (FR-BID-005). */
export function CompletenessTab({ evaluation, submissions, editable }: { evaluation: BidEvaluation; submissions: BidSubmission[]; editable: boolean }) {
  const { can } = useSession();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [eligibilityId, setEligibilityId] = useState<string | null>(null);
  const editing = evaluation.bidders.find((bidder) => bidder.submissionId === editingId);
  const confirming = evaluation.bidders.find((bidder) => bidder.submissionId === eligibilityId);
  const canConfirm = PROCUREMENT_FROM_API && evaluation.activityState === "evaluating" && evaluation.status !== "ranked" && can("bidding.eligibility.confirm");

  return (
    <Card title="Completeness matrix" description="An incomplete bid fails at this stage and is not evaluated further." padded={false}>
      <div className="overflow-x-auto scroll-thin">
        <table className="min-w-full divide-y divide-slate-100 text-sm">
          <thead className={THEAD_CLASS}>
            <tr>
              <th scope="col" className={TH_CLASS}>
                Requirement
              </th>
              {evaluation.bidders.map((bidder) => (
                <th key={bidder.submissionId} scope="col" className="min-w-36 px-3 py-2.5 text-center align-top font-medium">
                  <span className="block text-slate-800">{supplierById(bidder.supplierId)?.tradeName ?? supplierName(bidder.supplierId)}</span>
                  <span className="mt-1 inline-flex items-center gap-1 text-slate-500">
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
            {PROCUREMENT_FROM_API ? (
              <tr>
                <td className="px-4 py-2.5 text-slate-700">Eligibility (confirmed by the BAC)</td>
                {evaluation.bidders.map((bidder) => {
                  const result = bidder.eligibility?.result ?? "pending";

                  return (
                    <td key={bidder.submissionId} className="px-3 py-2.5 text-center">
                      <span className="inline-flex items-center justify-center gap-1 text-xs text-slate-600">
                        <ResultIcon result={result === "pending" ? "pending" : result === "eligible" ? "pass" : "fail"} />
                        {result === "pending" ? "Pending" : result === "eligible" ? "Eligible" : "Ineligible"}
                      </span>
                      {canConfirm && bidder.completeness.result === "complete" ? (
                        <span className="mt-1.5 block">
                          <Button size="xs" variant="outline" onClick={() => setEligibilityId(bidder.submissionId)}>
                            {result === "pending" ? "Confirm" : "Correct"}
                          </Button>
                        </span>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            ) : null}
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
      {confirming ? <EligibilityForm evaluation={evaluation} bidder={confirming} onClose={() => setEligibilityId(null)} /> : null}
    </Card>
  );
}
