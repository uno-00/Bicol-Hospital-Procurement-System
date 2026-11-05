"use client";

import { useState } from "react";
import { Check, Lock, Scale, ShieldCheck } from "lucide-react";
import { Can } from "@/components/access/guards";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { recordConflictCheck } from "@/lib/api/procurement-commands";
import { formatDateTime } from "@/lib/format";
import { addNotification, newId, nowIso, updateRecord } from "@/mock/actions";
import { supplierName } from "@/mock/directory";
import { CHECK_ANSWER, CONFLICT_CHECKLIST } from "@/mock/modules/contracts/config";
import { latestConflictCheck } from "@/mock/modules/contracts/logic";
import type { Award, CheckAnswer, ConflictCheck } from "@/mock/modules/contracts/types";
import { actorOf, useSession } from "@/mock/session";
import { PendingValue } from "../shared";

const RESTRICTED = new Set(["bo_declared", "bo_match"]);

/** A clear answer recedes (slate check); a flagged one is the only red; "not applicable" is plain text. */
function AnswerMark({ answer }: { answer?: CheckAnswer }) {
  if (!answer) {
    return <Badge>Not answered</Badge>;
  }

  if (answer === "clear") {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-slate-600">
        <Check className="size-3.5 text-slate-400" aria-hidden />
        {CHECK_ANSWER.clear.label}
      </span>
    );
  }

  if (answer === "flagged") {
    return <StatusBadge label={CHECK_ANSWER.flagged.label} tone={CHECK_ANSWER.flagged.tone} />;
  }

  return <Badge>{CHECK_ANSWER[answer].label}</Badge>;
}

export function ConflictChecksPanel({ award }: { award: Award }) {
  const { can } = useSession();
  const [open, setOpen] = useState(false);
  const latest = latestConflictCheck(award);
  const earlier = award.conflictChecks.slice(0, -1).reverse();
  const canSeeOwnership = can("supplier.beneficial_ownership.view");
  const editable = award.status === "recommended";

  return (
    <Card
      title="Conflict-of-interest and beneficial-ownership check"
      description="Recorded by the Legal Unit before the award is decided (FR-BID-011). A new check never overwrites an earlier one."
      actions={
        editable ? (
          <Can anyOf={["award.conflict_check.record"]}>
            <Button icon={Scale} size="sm" variant={latest ? "secondary" : "primary"} onClick={() => setOpen(true)}>
              {latest ? "Record a new check" : "Record check"}
            </Button>
          </Can>
        ) : undefined
      }
    >
      <div className="space-y-5">
        {checkItemsOf(award).some((item) => item.code === "general_review") ? <PendingValue>Checklist items pending BRHMC validation (D4)</PendingValue> : null}

        {!latest ? (
          <EmptyState icon={Scale} title="No conflict-of-interest check recorded yet" description="The HoPE cannot decide the award until the Legal Unit records this check." compact />
        ) : (
          <>
            <Alert
              tone={latest.conclusion === "no_conflict" ? "success" : "danger"}
              icon={latest.conclusion === "no_conflict" ? ShieldCheck : undefined}
              title={latest.conclusion === "no_conflict" ? "No conflict or ownership issue found" : "Issue found — the award must not proceed until it is resolved"}
            >
              {PROCUREMENT_FROM_API ? latest.items.find((entry) => entry.code === BASIS_ITEM)?.note : latest.remarks}
              <span className="mt-1 block text-xs text-slate-500">
                Version {latest.version} · recorded by {latest.recordedByName} on {formatDateTime(latest.recordedAt)}
              </span>
            </Alert>
            <ul className="divide-y divide-slate-100">
              {(PROCUREMENT_FROM_API ? latest.items.filter((entry) => entry.code !== BASIS_ITEM).map((entry) => ({ code: entry.code, label: entry.code })) : CONFLICT_CHECKLIST).map((item) => {
                const answer = latest.items.find((entry) => entry.code === item.code);
                const hidden = RESTRICTED.has(item.code) && !canSeeOwnership;

                return (
                  <li key={item.code} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                    <div className="min-w-0">
                      <p className="text-sm text-slate-800">{item.label}</p>
                      {answer?.note ? (
                        hidden ? (
                          <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-500">
                            <Lock className="size-3" aria-hidden /> Details restricted to holders of beneficial-ownership access.
                          </p>
                        ) : (
                          <p className="mt-1 text-xs text-slate-500">{answer.note}</p>
                        )
                      ) : null}
                    </div>
                    <div className="shrink-0">
                      <AnswerMark answer={answer?.answer} />
                    </div>
                  </li>
                );
              })}
            </ul>
            {earlier.length > 0 ? (
              <div className="border-t border-slate-100 pt-4">
                <p className="text-xs font-medium text-slate-500">Earlier versions (preserved)</p>
                <ul className="mt-2 space-y-1.5 text-sm text-slate-600">
                  {earlier.map((check) => (
                    <li key={check.id}>
                      Version {check.version} — {check.conclusion === "no_conflict" ? "no issue found" : "issue found"} · {check.recordedByName}, {formatDateTime(check.recordedAt)}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </>
        )}
      </div>

      {open ? <RecordCheckModal award={award} onClose={() => setOpen(false)} /> : null}
    </Card>
  );
}

const BASIS_ITEM = "Basis of the conclusion";

/**
 * The items checked: the list BRHMC configures in connected mode (FR-BID-011), with
 * one general review item until it is loaded; the sample checklist otherwise.
 */
function checkItemsOf(award: Award): Array<{ code: string; label: string }> {
  if (!PROCUREMENT_FROM_API) {
    return CONFLICT_CHECKLIST;
  }

  return award.conflictItems && award.conflictItems.length > 0
    ? award.conflictItems
    : [{ code: "general_review", label: "Conflict-of-interest and beneficial-ownership review (check content pending BRHMC, FR-BID-011)" }];
}

function RecordCheckModal({ award, onClose }: { award: Award; onClose: () => void }) {
  const items = checkItemsOf(award);
  const toast = useToast();
  const { user } = useSession();
  const [answers, setAnswers] = useState<Record<string, CheckAnswer>>(() => Object.fromEntries(items.map((item) => [item.code, "clear" as CheckAnswer])));
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [remarks, setRemarks] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const flagged = Object.values(answers).includes("flagged");

  async function submit() {
    if (!user) return;

    const next: Record<string, string> = {};

    for (const item of items) {
      if (answers[item.code] === "flagged" && (notes[item.code] ?? "").trim().length < 5) {
        next[item.code] = "Explain what was flagged.";
      }
    }

    if (remarks.trim().length < 10) next.remarks = "Summarise the basis of your conclusion (at least 10 characters).";
    if (!reviewed) next.reviewed = "Confirm that you reviewed the declared beneficial ownership information.";

    setErrors(next);

    if (Object.keys(next).length > 0) return;

    if (PROCUREMENT_FROM_API) {
      // Recorded on the backend, which blocks the award while any item is flagged.
      const outcome = await recordConflictCheck(award.id, [
        ...items.map((item) => ({ item: item.label, answer: answers[item.code], note: notes[item.code]?.trim() || undefined })),
        { item: BASIS_ITEM, answer: "not_applicable", note: remarks.trim() },
      ]);

      if (!outcome.ok) {
        toast.error("Check not recorded", outcome.error);
        return;
      }

      toast.success("Check recorded", flagged ? "The award is blocked until the issue is resolved." : "The HoPE can now decide the award.");
      onClose();
      return;
    }

    const version = award.conflictChecks.length + 1;
    const check: ConflictCheck = {
      id: newId("coi"),
      version,
      recordedAt: nowIso(),
      recordedById: user.id,
      recordedByName: user.name,
      items: CONFLICT_CHECKLIST.map((item) => ({ code: item.code, answer: answers[item.code], note: notes[item.code]?.trim() || undefined })),
      conclusion: flagged ? "conflict_found" : "no_conflict",
      remarks: remarks.trim(),
    };

    updateRecord<Award>("awards", award.id, (record) => ({ conflictChecks: [...record.conflictChecks, check] }), actorOf(user), `Recorded conflict-of-interest check v${version} for ${award.number}`, {
      historyAction: `Recorded conflict-of-interest and beneficial-ownership check (version ${version})`,
      auditAction: "awards.conflict_check.recorded",
    });

    addNotification({
      title: flagged ? "Conflict-of-interest check found an issue" : "Conflict-of-interest check recorded — award ready for decision",
      body: `${award.number} — ${supplierName(award.supplierId)}. ${flagged ? "The award cannot be approved until the issue is resolved." : "No conflict or ownership issue found."}`,
      href: routes.award(award.id),
      module: "contracts",
      recipientRoleCodes: ["hope", "bac_secretariat"],
      tone: flagged ? "danger" : "success",
    });

    toast.success(`Check version ${version} recorded`, flagged ? "The award is blocked until the issue is resolved." : "The HoPE can now decide the award.");
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Record conflict-of-interest and beneficial-ownership check"
      description={`${award.number} · ${supplierName(award.supplierId)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()}>Record check</Button>
        </>
      }
    >
      <div className="space-y-4">
        {checkItemsOf(award).some((item) => item.code === "general_review") ? <PendingValue>Checklist items pending BRHMC validation (D4)</PendingValue> : null}
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {items.map((item) => (
            <li key={item.code} className="p-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <p className="text-sm text-slate-800">{item.label}</p>
                <Select
                  aria-label={`Answer for: ${item.label}`}
                  className="sm:w-44"
                  value={answers[item.code]}
                  onChange={(event) => setAnswers((current) => ({ ...current, [item.code]: event.target.value as CheckAnswer }))}
                  options={(Object.keys(CHECK_ANSWER) as CheckAnswer[]).map((value) => ({ value, label: CHECK_ANSWER[value].label }))}
                />
              </div>
              <Field label="Note" className="mt-2" error={errors[item.code]}>
                <Input
                  value={notes[item.code] ?? ""}
                  invalid={Boolean(errors[item.code])}
                  placeholder={answers[item.code] === "flagged" ? "What was found?" : "Optional"}
                  onChange={(event) => setNotes((current) => ({ ...current, [item.code]: event.target.value }))}
                />
              </Field>
            </li>
          ))}
        </ul>
        {flagged ? (
          <Alert tone="danger" title="Conclusion: issue found">
            At least one item is flagged. The award will stay blocked until a new check records no issue.
          </Alert>
        ) : (
          <Alert tone="success" title="Conclusion: no conflict or ownership issue found" />
        )}
        <Field label="Remarks" required error={errors.remarks}>
          <Textarea rows={3} value={remarks} invalid={Boolean(errors.remarks)} placeholder="Sources checked and basis of the conclusion." onChange={(event) => setRemarks(event.target.value)} />
        </Field>
        <div>
          <Checkbox checked={reviewed} onChange={(event) => setReviewed(event.target.checked)} label="I reviewed the bidder's declared beneficial ownership information" description="Recorded with your name and the time in the award history." />
          {errors.reviewed ? <p className="mt-1 text-xs font-medium text-red-600">{errors.reviewed}</p> : null}
        </div>
      </div>
    </Modal>
  );
}
