"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckCircle2, PenLine } from "lucide-react";
import { MockBadge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DescriptionList, KeyFigure } from "@/components/ui/data-display";
import { Alert } from "@/components/ui/feedback";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { routes } from "@/config/routes";
import { cn } from "@/lib/cn";
import { formatDate, formatDateTime, formatMoney, formatPercent } from "@/lib/format";
import { addNotification, nowIso, updateRecord } from "@/mock/actions";
import { supplierById, supplierName } from "@/mock/directory";
import { SIGNATORY_LABEL, SIGNATURE_HONESTY, SIGNING_ORDER, TRACKED_ONLY } from "@/mock/modules/contracts/config";
import { milestoneProgress, nextSignatureStep, paymentTotals, savingsOf } from "@/mock/modules/contracts/logic";
import type { Contract, SignatureStep } from "@/mock/modules/contracts/types";
import { officeName } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import { AWARD_PERMISSIONS } from "../award/award-sections";
import { HonestyNote, PendingValue, notFuture } from "../shared";

export function ContractOverview({ contract, awardNumber }: { contract: Contract; awardNumber?: string }) {
  const { can, canAny } = useSession();
  const savings = savingsOf(contract.abc, contract.amount);
  const progress = milestoneProgress(contract);
  const totals = paymentTotals(contract);
  const current = contract.versions.find((version) => version.current);
  const supplier = supplierById(contract.supplierId);

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KeyFigure label="Contract amount" value={formatMoney(contract.amount)} />
        <KeyFigure label="Savings vs ABC" value={`${formatPercent(savings.percent)}`} tone="success" />
        <KeyFigure label="Milestones accepted" value={`${progress.accepted} of ${progress.total}`} tone={progress.total > 0 && progress.accepted === progress.total ? "success" : "neutral"} />
        <KeyFigure label="Recorded as paid" value={formatMoney(totals.paid)} />
      </div>

      <DescriptionList
        columns={2}
        items={[
          {
            label: "Supplier",
            value: can("supplier.record.view") ? (
              <Link href={routes.supplier(contract.supplierId)} className="font-medium text-brand-700 hover:underline">
                {supplierName(contract.supplierId)}
              </Link>
            ) : (
              supplierName(contract.supplierId)
            ),
            hint: supplier ? `${supplier.contactName}, ${supplier.contactPosition} · ${supplier.phone}` : undefined,
          },
          {
            label: "Award / Notice of Award",
            value: canAny(AWARD_PERMISSIONS) ? (
              <Link href={routes.award(contract.awardId)} className="font-medium text-brand-700 hover:underline">
                {contract.noaNo}
              </Link>
            ) : (
              contract.noaNo
            ),
            hint: awardNumber,
          },
          { label: "Procurement activity", value: contract.projectKey ? <Link href={routes.activity(contract.activityId)} className="font-medium text-brand-700 hover:underline">{contract.activityRef}</Link> : contract.activityRef },
          { label: "End-user office", value: officeName(contract.officeId), hint: `${contract.endUserHead.name}, ${contract.endUserHead.title}` },
          { label: "Approved Budget for the Contract", value: formatMoney(contract.abc) },
          { label: "Fund source", value: contract.fundSource },
          { label: "Original contract amount", value: formatMoney(contract.originalAmount) },
          { label: "Current contract amount", value: <span className="font-semibold">{formatMoney(contract.amount)}</span>, hint: current ? `Version ${current.version} — ${current.basis}` : "No signed version yet" },
          { label: "Contract time", value: `${contract.contractDays} calendar days`, hint: "Counted from the supplier's receipt of the NTP" },
          {
            label: contract.ntp?.receivedAt ? "Contract period" : "Estimated completion",
            value: contract.ntp?.receivedAt ? `${formatDate(contract.startDate ?? contract.ntp.receivedAt)} – ${formatDate(contract.completionDate)}` : formatDate(contract.completionDate),
            hint: contract.ntp?.receivedAt ? undefined : "Fixed when the supplier's receipt of the NTP is recorded",
          },
          { label: "Delivery and service terms", value: contract.deliveryTerms, span: 2 },
          { label: "Warranty", value: contract.warranty, span: 2 },
        ]}
      />

      {contract.legalReview ? (
        <Alert tone="success" title={`Legal review cleared ${formatDate(contract.legalReview.clearedAt)} by ${contract.legalReview.clearedByName}`}>
          {contract.legalReview.notes}
        </Alert>
      ) : null}

      {contract.philgepsNotice ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-4 py-3 text-sm">
          <span className="text-slate-700">
            PhilGEPS contract and NTP posting: <span className="font-medium text-slate-900">{contract.philgepsNotice.reference}</span>, {formatDate(contract.philgepsNotice.recordedAt)} ({contract.philgepsNotice.recordedByName})
          </span>
          <HonestyNote badge="Tracked">{TRACKED_ONLY}</HonestyNote>
        </div>
      ) : null}
    </div>
  );
}

export function SignaturesPanel({ contract }: { contract: Contract }) {
  const { canAny } = useSession();
  const [recording, setRecording] = useState<SignatureStep | null>(null);
  const next = nextSignatureStep(contract);
  const steps = [...contract.signatures].sort((a, b) => a.order - b.order);
  const canRecord = canAny(["contract.version.manage", "contract.sign"]);
  const open = contract.status === "for_signature";

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <PendingValue>Signing order “{SIGNING_ORDER.map((step) => step.label).join(" → ")}” — pending BRHMC validation (D2)</PendingValue>
        <HonestyNote badge="Not a digital signature">
          {SIGNATURE_HONESTY}. Each rung records who approved and when; the printed contract carries the wet signatures. Electronic signatures are pending BRHMC confirmation (D1).
        </HonestyNote>
      </div>

      {contract.status === "draft" || contract.status === "legal_review" ? (
        <Alert tone="info" title="Signatures open after legal review">
          The Legal Unit clears the contract first; signatures are then recorded in the order below.
        </Alert>
      ) : null}

      <ol className="space-y-3">
        {steps.map((step) => {
          const signed = Boolean(step.signedAt);
          const isNext = open && next?.order === step.order;
          const guide = SIGNING_ORDER.find((item) => item.role === step.role);

          return (
            <li key={step.order} className={cn("flex gap-4 rounded-lg border p-4", signed ? "border-emerald-200 bg-emerald-50/40" : isNext ? "border-brand-300 bg-brand-50/40" : "border-slate-200")}>
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
                  signed ? "bg-emerald-600 text-white" : isNext ? "bg-white text-brand-700 ring-2 ring-brand-600" : "bg-white text-slate-400 ring-1 ring-slate-300",
                )}
              >
                {signed ? <CheckCircle2 className="size-4" aria-hidden /> : step.order}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{SIGNATORY_LABEL[step.role]}</p>
                    <p className="font-medium text-slate-900">{step.signatoryName}</p>
                    <p className="text-xs text-slate-500">{step.signatoryTitle}</p>
                    <div className="mt-1.5">
                      <MockBadge>{SIGNATURE_HONESTY}</MockBadge>
                    </div>
                  </div>
                  {signed ? (
                    <StatusBadge label={`Signed ${formatDate(step.signedAt)}`} tone="success" />
                  ) : isNext ? (
                    <StatusBadge label="Next to sign" tone="brand" />
                  ) : (
                    <StatusBadge label={open ? "Waiting for the previous signature" : "Not yet open"} tone="neutral" />
                  )}
                </div>
                {signed ? (
                  <p className="mt-2 text-xs text-slate-600">
                    {step.capture === "in_system" ? `Recorded in the system by ${step.recordedByName}` : `Signed on the printed contract; recorded by ${step.recordedByName}`}
                    {step.recordedAt ? ` on ${formatDateTime(step.recordedAt)}` : ""}.
                  </p>
                ) : guide ? (
                  <p className="mt-2 text-xs text-slate-500">{guide.hint}</p>
                ) : null}
                {signed && step.note ? <p className="mt-1 text-xs text-slate-500">{step.note}</p> : null}
                {isNext && step.role !== "hope" && canRecord ? (
                  <Button className="mt-3" size="sm" icon={PenLine} onClick={() => setRecording(step)}>
                    Record signature
                  </Button>
                ) : null}
                {isNext && step.role === "hope" ? <p className="mt-2 text-xs font-medium text-brand-800">The HoPE signs from the Status &amp; actions panel, which completes the ladder.</p> : null}
              </div>
            </li>
          );
        })}
      </ol>

      {recording ? <RecordSignatureModal contract={contract} step={recording} onClose={() => setRecording(null)} /> : null}
    </div>
  );
}

function RecordSignatureModal({ contract, step, onClose }: { contract: Contract; step: SignatureStep; onClose: () => void }) {
  const toast = useToast();
  const { user } = useSession();
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [errors, setErrors] = useState<{ date?: string; confirmed?: string }>({});

  const previous = contract.signatures.find((item) => item.order === step.order - 1);
  const earliest = (previous?.signedAt ?? contract.legalReview?.clearedAt ?? "").slice(0, 10);

  function submit() {
    if (!user) return;

    const next: typeof errors = {};

    if (!notFuture(date) || (earliest && date < earliest)) next.date = earliest ? `Enter a date from ${formatDate(earliest)} up to today.` : "Enter the date signed (not in the future).";
    if (!confirmed) next.confirmed = "Confirm that the signed copy was received.";

    setErrors(next);

    if (Object.keys(next).length > 0) return;

    const label = SIGNATORY_LABEL[step.role];
    const at = nowIso();

    updateRecord<Contract>(
      "contracts",
      contract.id,
      (record) => ({
        signatures: record.signatures.map((item) =>
          item.order === step.order ? { ...item, signedAt: date, recordedAt: at, recordedByName: user.name, note: note.trim() || "Signed copy received and recorded by the Procurement Unit." } : item,
        ),
      }),
      actorOf(user),
      `Recorded ${label.toLowerCase()} signature on ${contract.number}`,
      { historyAction: `Recorded signature — ${label}` },
    );

    const counterpartsDone = contract.signatures.filter((item) => item.role !== "hope" && item.order !== step.order).every((item) => Boolean(item.signedAt));

    if (counterpartsDone) {
      addNotification({
        title: "Contract ready for your signature",
        body: `${contract.number} — ${contract.title}. The supplier's and the end-user head's signatures are recorded.`,
        href: routes.contract(contract.id),
        module: "contracts",
        recipientRoleCodes: ["hope"],
        tone: "warning",
      });
    }

    toast.success(`${label} signature recorded`, counterpartsDone ? "The HoPE can now sign the contract." : undefined);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Record signature — ${SIGNATORY_LABEL[step.role]}`}
      description={`${step.signatoryName}, ${step.signatoryTitle}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit}>Record signature</Button>
        </>
      }
    >
      <div className="space-y-4">
        <HonestyNote badge="Not a digital signature">{SIGNATURE_HONESTY}. You are recording that the signatory signed the printed contract.</HonestyNote>
        <Field label="Date signed" required error={errors.date}>
          <Input type="date" value={date} invalid={Boolean(errors.date)} onChange={(event) => setDate(event.target.value)} />
        </Field>
        <Field label="Note" hint="Optional, e.g. how the signed copy was received.">
          <Textarea rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>
        <div>
          <Checkbox checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} label="The signed copy of the contract was received" description="The signature follows the configured order." />
          {errors.confirmed ? <p className="mt-1 text-xs font-medium text-rose-600">{errors.confirmed}</p> : null}
        </div>
      </div>
    </Modal>
  );
}
