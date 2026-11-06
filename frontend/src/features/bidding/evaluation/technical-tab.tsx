"use client";

import { useState } from "react";
import { FlaskConical, PencilLine } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { THEAD_CLASS, TH_CLASS } from "@/components/ui/data-table";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { recordEvaluation } from "@/lib/api/procurement-commands";
import { nowIso } from "@/mock/actions";
import { supplierName } from "@/mock/directory";
import type { BidEvaluation, BidSubmission, EvaluationBidder, ItemResult } from "@/mock/modules/bidding/types";
import { actorOf, useSession } from "@/mock/session";
import { ResultBadge } from "../ui";
import { syncSubmission, updateBidder } from "./effects";
import { ResultPicker } from "./result-picker";

type Line = { specId: string; result: ItemResult; note: string };

function overall(lines: Line[]): ItemResult {
  if (lines.some((line) => line.result === "fail")) return "fail";
  if (lines.length > 0 && lines.every((line) => line.result === "pass")) return "pass";

  return "pending";
}

function TechnicalForm({ evaluation, bidder, submissions, onClose }: { evaluation: BidEvaluation; bidder: EvaluationBidder; submissions: BidSubmission[]; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const finalised = bidder.technical.result !== "pending";
  const [lines, setLines] = useState<Line[]>(() =>
    evaluation.specifications.map((spec) => {
      const existing = bidder.technical.items.find((item) => item.specId === spec.id);

      return { specId: spec.id, result: existing?.result ?? "pending", note: existing?.note ?? "" };
    }),
  );
  const [reason, setReason] = useState("");
  const [noteErrors, setNoteErrors] = useState<Record<string, string>>({});
  const [reasonError, setReasonError] = useState<string | null>(null);
  const result = overall(lines);
  const changed = lines.some((line) => {
    const existing = bidder.technical.items.find((item) => item.specId === line.specId);

    return (existing?.result ?? "pending") !== line.result || (existing?.note ?? "") !== line.note.trim();
  });

  function update(specId: string, change: Partial<Line>) {
    setLines((current) => current.map((line) => (line.specId === specId ? { ...line, ...change } : line)));
    setNoteErrors((current) => ({ ...current, [specId]: "" }));
  }

  async function save() {
    const missingNotes = Object.fromEntries(lines.filter((line) => line.result === "fail" && line.note.trim().length < 10).map((line) => [line.specId, "State the finding that makes this specification fail."]));

    if (Object.keys(missingNotes).length > 0) {
      setNoteErrors(missingNotes);
      return;
    }

    if (finalised && changed && reason.trim().length < 10) {
      setReasonError("Correcting a recorded result needs a reason (at least 10 characters).");
      return;
    }

    if (!user) {
      return;
    }

    if (!changed) {
      onClose();
      return;
    }

    const actor = actorOf(user);
    const supplier = supplierName(bidder.supplierId);
    const version = finalised ? bidder.technical.version + 1 : Math.max(1, bidder.technical.version);

    if (PROCUREMENT_FROM_API) {
      // The backend records a final pass or fail; a partly recorded worksheet is not a finding yet.
      if (result === "pending") {
        toast.error("Not recorded", "Record pass or fail for every specification first.");
        return;
      }

      const failed = lines.filter((line) => line.result === "fail").map((line) => `${evaluation.specifications.find((spec) => spec.id === line.specId)?.label ?? line.specId}: ${line.note.trim()}`);
      const outcome = await recordEvaluation(
        evaluation.activityId,
        bidder.submissionId,
        "technical",
        result,
        { items: lines.map((line) => ({ specId: line.specId, result: line.result, note: line.note.trim() || undefined })), notes: failed.length > 0 ? failed.join("; ") : undefined },
        finalised ? reason.trim() : undefined,
      );

      if (!outcome.ok) {
        toast.error("Technical results not recorded", outcome.error);
        return;
      }

      toast.success("Technical results saved", `${supplier}: ${result === "pass" ? "passed every specification" : "non-responsive"}.`);
      onClose();
      return;
    }
    const passed = lines.filter((line) => line.result === "pass").length;
    const summary = result === "pass" ? "passed every specification" : result === "fail" ? "non-responsive" : `${passed} of ${lines.length} specifications recorded`;

    updateBidder(
      evaluation,
      {
        ...bidder,
        technical: {
          result,
          items: lines.map((line) => ({ specId: line.specId, result: line.result, note: line.note.trim() || undefined })),
          recordedBy: user.name,
          recordedAt: nowIso(),
          version,
        },
      },
      actor,
      `Technical results for ${supplier}: ${evaluation.activityRef}`,
      `${finalised ? `Corrected technical results (version ${version})` : "Recorded technical results"} — ${supplier}: ${summary}`,
      finalised ? reason.trim() : undefined,
    );

    if (result === "fail") {
      const failedSpecs = lines.filter((line) => line.result === "fail").map((line) => evaluation.specifications.find((spec) => spec.id === line.specId)?.label ?? line.specId);

      syncSubmission(submissions, bidder.submissionId, "non_responsive", actor, "Technical evaluation: non-responsive", `Non-responsive: ${failedSpecs.join(", ")}.`);
    } else if (result === "pass") {
      syncSubmission(submissions, bidder.submissionId, "responsive", actor, "Technical evaluation: passed every specification");
    } else {
      syncSubmission(submissions, bidder.submissionId, "opened", actor, "Technical evaluation reopened");
    }

    toast.success("Technical results saved", `${supplier}: ${summary}.`);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Technical evaluation — ${supplierName(bidder.supplierId)}`}
      description="Record pass or fail against each specification in the Bidding Documents. A fail on any specification makes the bid non-responsive."
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()}>Save results</Button>
        </>
      }
    >
      <div className="space-y-4">
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {evaluation.specifications.map((spec) => {
            const line = lines.find((item) => item.specId === spec.id);

            if (!line) {
              return null;
            }

            return (
              <li key={spec.id} className="space-y-2 px-4 py-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900">{spec.label}</p>
                    <p className="text-xs text-slate-500">{spec.requirement}</p>
                  </div>
                  <ResultPicker label={`Result for ${spec.label}`} value={line.result} onChange={(value) => update(spec.id, { result: value })} />
                </div>
                <Field label="Note" htmlFor={`note-${spec.id}`} error={noteErrors[spec.id] || null} className="[&>label]:sr-only">
                  <Input
                    id={`note-${spec.id}`}
                    placeholder={line.result === "fail" ? "Finding (required for a fail)" : "Evidence or remark (optional)"}
                    value={line.note}
                    invalid={Boolean(noteErrors[spec.id])}
                    onChange={(event) => update(spec.id, { note: event.target.value })}
                  />
                </Field>
              </li>
            );
          })}
        </ul>
        <Alert tone={result === "fail" ? "danger" : result === "pass" ? "success" : "info"} title={result === "fail" ? "Result: non-responsive" : result === "pass" ? "Result: passed every specification" : "Result: pending"}>
          {result === "pending" ? "You can save partial results and complete the remaining specifications later." : "The overall result follows from the specification results — it cannot be set separately."}
        </Alert>
        {finalised && changed ? (
          <Field label="Reason for the correction" htmlFor="technical-reason" required error={reasonError} hint="A new version is recorded; the old and new values stay in the history.">
            <Textarea
              id="technical-reason"
              rows={2}
              value={reason}
              invalid={reasonError !== null}
              onChange={(event) => {
                setReason(event.target.value);
                setReasonError(null);
              }}
            />
          </Field>
        ) : null}
      </div>
    </Modal>
  );
}

/** Technical checklist per bidder (EVAL-02). */
export function TechnicalTab({ evaluation, submissions, editable }: { evaluation: BidEvaluation; submissions: BidSubmission[]; editable: boolean }) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = evaluation.bidders.find((bidder) => bidder.submissionId === editingId);

  if (evaluation.status === "completeness") {
    return <EmptyState icon={FlaskConical} title="Technical evaluation has not started" description="It starts once the completeness check is closed." />;
  }

  return (
    <div className="space-y-6">
      {evaluation.bidders.map((bidder) => {
        const supplier = supplierName(bidder.supplierId);

        if (bidder.completeness.result === "incomplete") {
          return (
            <Card key={bidder.submissionId} title={supplier} description="Not evaluated — the bid failed the completeness check.">
              <p className="text-sm text-slate-500">{bidder.completeness.notes ?? "Required documents were missing."}</p>
            </Card>
          );
        }

        const passed = bidder.technical.items.filter((item) => item.result === "pass").length;

        return (
          <Card
            key={bidder.submissionId}
            title={supplier}
            padded={false}
            footer={
              <p className="text-xs text-slate-500">
                {bidder.technical.recordedAt
                  ? `Recorded by ${bidder.technical.recordedBy ?? "—"}, ${formatDateTime(bidder.technical.recordedAt)}${bidder.technical.version > 1 ? ` · version ${bidder.technical.version}` : ""}`
                  : "No results recorded yet."}
              </p>
            }
            actions={
              <>
                {bidder.technical.result === "pending" ? (
                  <Badge tone="neutral">{`${passed} of ${evaluation.specifications.length} passed`}</Badge>
                ) : (
                  <StatusBadge label={bidder.technical.result === "pass" ? "Passed" : "Non-responsive"} tone={bidder.technical.result === "pass" ? "success" : "danger"} />
                )}
                {editable ? (
                  <Button size="sm" variant="outline" icon={PencilLine} onClick={() => setEditingId(bidder.submissionId)}>
                    {bidder.technical.result === "pending" ? "Record results" : "Correct results"}
                  </Button>
                ) : null}
              </>
            }
          >
            <div className="overflow-x-auto scroll-thin">
              <table className="min-w-full divide-y divide-slate-100 text-sm">
                <thead className={THEAD_CLASS}>
                  <tr>
                    <th scope="col" className={TH_CLASS}>
                      Specification
                    </th>
                    <th scope="col" className={cn(TH_CLASS, "hidden md:table-cell")}>
                      Requirement
                    </th>
                    <th scope="col" className={TH_CLASS}>
                      Result
                    </th>
                    <th scope="col" className={TH_CLASS}>
                      Note
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {evaluation.specifications.map((spec) => {
                    const item = bidder.technical.items.find((candidate) => candidate.specId === spec.id);

                    return (
                      <tr key={spec.id} className={item?.result === "fail" ? "bg-red-50/40" : undefined}>
                        <td className="px-4 py-2.5 font-medium text-slate-800">{spec.label}</td>
                        <td className="hidden px-4 py-2.5 text-xs text-slate-500 md:table-cell">{spec.requirement}</td>
                        <td className="px-4 py-2.5">
                          <ResultBadge result={item?.result ?? "pending"} />
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-600">{item?.note ?? "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        );
      })}
      {editing ? <TechnicalForm evaluation={evaluation} bidder={editing} submissions={submissions} onClose={() => setEditingId(null)} /> : null}
    </div>
  );
}
