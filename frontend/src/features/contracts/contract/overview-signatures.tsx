"use client";

import { useState } from "react";
import { Check, PenLine } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DescriptionList, KeyFigure, Money, type DescriptionItem } from "@/components/ui/data-display";
import { Alert, HelpDisclosure } from "@/components/ui/feedback";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { TextLink } from "@/components/ui/text-link";
import { useToast } from "@/components/ui/toast";
import { routes } from "@/config/routes";
import { cn } from "@/lib/cn";
import { compareAmounts } from "@/lib/decimal";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { recordSignature } from "@/lib/api/procurement-commands";
import { formatDate, formatDateTime, formatMoney, formatPercent } from "@/lib/format";
import { addNotification, nowIso, updateRecord } from "@/mock/actions";
import { supplierById, supplierName } from "@/mock/directory";
import { SECURITY_STATUS, SIGNATORY_LABEL, SIGNATURE_HONESTY, SIGNING_ORDER } from "@/mock/modules/contracts/config";
import { currentSecurity, milestoneProgress, nextSignatureStep, paymentTotals, savingsOf } from "@/mock/modules/contracts/logic";
import type { Award, Contract, SignatureStep } from "@/mock/modules/contracts/types";
import { officeName } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import { AWARD_PERMISSIONS } from "../award/award-sections";
import { ContractDocument } from "../contract-document";
import { PrintableSheet, PrintButton } from "../print";
import { HonestyNote, PendingValue, notFuture } from "../shared";

export function ContractOverview({ contract, award }: { contract: Contract; award?: Award }) {
  const { can, canAny } = useSession();
  const savings = savingsOf(contract.abc, contract.amount);
  const progress = milestoneProgress(contract);
  const totals = paymentTotals(contract);
  const version = contract.versions.find((item) => item.current);
  const security = currentSecurity(contract);
  const supplier = supplierById(contract.supplierId);
  const name = supplierName(contract.supplierId);
  const changed = compareAmounts(contract.amount, contract.originalAmount) !== 0;

  const details: DescriptionItem[] = [
    {
      label: "Supplier",
      value: can("supplier.record.view") ? <TextLink href={routes.supplier(contract.supplierId)}>{name}</TextLink> : name,
      hint: supplier ? [[supplier.contactName, supplier.contactPosition].filter(Boolean).join(", "), supplier.phone].filter(Boolean).join(" · ") || undefined : undefined,
    },
    {
      label: "Award / Notice of Award",
      value: canAny(AWARD_PERMISSIONS) ? (
        <TextLink href={routes.award(contract.awardId)}>
          <span className="tabular-nums">{contract.noaNo}</span>
        </TextLink>
      ) : (
        <span className="tabular-nums">{contract.noaNo}</span>
      ),
      hint: award?.number,
    },
    {
      label: "Procurement activity",
      value: contract.projectKey ? (
        <TextLink href={routes.activity(contract.activityId)}>
          <span className="tabular-nums">{contract.activityRef}</span>
        </TextLink>
      ) : (
        <span className="tabular-nums">{contract.activityRef}</span>
      ),
    },
    { label: "End-user office", value: officeName(contract.officeId), hint: `${contract.endUserHead.name}, ${contract.endUserHead.title}` },
    { label: "Approved Budget for the Contract", value: <Money value={contract.abc} /> },
    { label: "Fund source", value: contract.fundSource },
    ...(changed ? [{ label: "Original contract amount", value: <Money value={contract.originalAmount} /> }] : []),
    {
      label: "Contract version",
      value: version ? `Version ${version.version}` : "Not yet signed",
      hint: version ? version.basis : "Version 1 is created when the HoPE's signature completes the ladder",
    },
    { label: "Contract time", value: `${contract.contractDays} calendar days`, hint: "Counted from the supplier's receipt of the NTP" },
    {
      label: "Performance security",
      value: security ? SECURITY_STATUS[security.status].label : "Not yet posted",
      hint: security ? `${security.referenceNo} · ${formatMoney(security.amount)}` : undefined,
    },
    { label: "Legal review", value: contract.legalReview ? `Cleared by ${contract.legalReview.clearedByName}` : "Not yet cleared", hint: contract.legalReview?.notes },
    { label: "Supplier rating", value: contract.rating ? `${contract.rating.overall} / 5` : "Not yet rated" },
    { label: "Delivery and service terms", value: contract.deliveryTerms, span: 2 },
    { label: "Warranty", value: contract.warranty, span: 2 },
  ];

  return (
    <div className="space-y-6">
      <Card>
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <KeyFigure label="Contract amount" value={formatMoney(contract.amount)} />
            <KeyFigure label="Savings vs ABC" value={formatPercent(savings.percent)} />
            <KeyFigure label="Milestones accepted" value={`${progress.accepted} of ${progress.total}`} tone={progress.total > 0 && progress.accepted === progress.total ? "success" : "neutral"} />
            <KeyFigure label="Recorded as paid" value={formatMoney(totals.paid)} />
          </div>
          <DescriptionList columns={2} items={details} />
        </div>
      </Card>
    </div>
  );
}

export function SignaturesPanel({ contract }: { contract: Contract }) {
  const { canAny } = useSession();
  const [recording, setRecording] = useState<SignatureStep | null>(null);
  const next = nextSignatureStep(contract);
  const steps = [...contract.signatures].sort((a, b) => a.order - b.order);
  // Connected mode: the backend records every signature under contract.sign.
  const canRecord = PROCUREMENT_FROM_API ? canAny(["contract.sign"]) : canAny(["contract.version.manage", "contract.sign"]);
  const open = contract.status === "for_signature";

  return (
    <div className="space-y-4">
      <Card title="Signatures" description="Recorded in the configured order; the HoPE's signature completes the ladder." actions={<PrintButton label="Print contract" />}>
        <div className="space-y-5">
          <HonestyNote badge="Not a digital signature">Each rung records who approved and when; the printed contract carries the wet signatures.</HonestyNote>

          {contract.status === "draft" || contract.status === "legal_review" ? (
            <Alert tone="info" title="Signatures open after legal review">
              The Legal Unit clears the contract first; signatures are then recorded in the order below.
            </Alert>
          ) : null}

          <ol className="divide-y divide-slate-100">
            {steps.map((step) => {
              const signed = Boolean(step.signedAt);
              const isNext = open && next?.order === step.order;
              const guide = SIGNING_ORDER.find((item) => item.role === step.role);

              return (
                <li key={step.order} className="flex gap-4 py-4 first:pt-0 last:pb-0">
                  <span
                    className={cn(
                      "flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                      signed ? "bg-slate-100 text-slate-500" : isNext ? "bg-white text-brand-700 ring-2 ring-brand-600" : "bg-white text-slate-500 ring-1 ring-slate-300",
                    )}
                  >
                    {signed ? <Check className="size-4" aria-hidden /> : step.order}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs text-slate-500">{SIGNATORY_LABEL[step.role]}</p>
                        {step.signatoryName ? <p className="font-medium text-slate-900">{step.signatoryName}</p> : null}
                        <p className="text-xs text-slate-500">{step.signatoryTitle}</p>
                      </div>
                      {signed ? (
                        <StatusBadge label={`Signed ${formatDate(step.signedAt)}`} tone="success" />
                      ) : isNext ? (
                        <StatusBadge label="Next to sign" tone="info" />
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
                    {isNext && step.role === "hope" ? <p className="mt-2 text-xs text-slate-600">The HoPE signs from Next step, which completes the ladder.</p> : null}
                  </div>
                </li>
              );
            })}
          </ol>

          <HelpDisclosure title="About the signing order">
            <div className="space-y-2">
              {PROCUREMENT_FROM_API ? (
                <p>The signing order and whether approvals count as electronic signatures are set in Administration → BRHMC settings.</p>
              ) : (
                <>
                  <PendingValue>Signing order “{SIGNING_ORDER.map((step) => step.label).join(" → ")}” — pending BRHMC validation (D2)</PendingValue>
                  <p>{SIGNATURE_HONESTY}. Electronic signatures are pending BRHMC confirmation (D1).</p>
                </>
              )}
            </div>
          </HelpDisclosure>
        </div>

        {recording ? <RecordSignatureModal contract={contract} step={recording} onClose={() => setRecording(null)} /> : null}
      </Card>
      <PrintableSheet watermark={contract.signedAt ? undefined : "Draft"}>
        <ContractDocument contract={contract} />
      </PrintableSheet>
    </div>
  );
}

function RecordSignatureModal({ contract, step, onClose }: { contract: Contract; step: SignatureStep; onClose: () => void }) {
  const toast = useToast();
  const { user } = useSession();
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  // Connected mode: the backend records when the signature is entered and needs the signatory's name.
  const [name, setName] = useState(step.signatoryName);
  const [errors, setErrors] = useState<{ date?: string; confirmed?: string; name?: string }>({});

  const previous = contract.signatures.find((item) => item.order === step.order - 1);
  const earliest = (previous?.signedAt ?? contract.legalReview?.clearedAt ?? "").slice(0, 10);

  async function submit() {
    if (!user) return;

    const next: typeof errors = {};

    if (PROCUREMENT_FROM_API) {
      if (name.trim().length < 3) next.name = "Enter the name of the person who signed.";
    } else if (!notFuture(date) || (earliest && date < earliest)) next.date = earliest ? `Enter a date from ${formatDate(earliest)} up to today.` : "Enter the date signed (not in the future).";
    if (!confirmed) next.confirmed = "Confirm that the signed copy was received.";

    setErrors(next);

    if (Object.keys(next).length > 0) return;

    if (PROCUREMENT_FROM_API) {
      const outcome = await recordSignature(contract.id, { role: step.role, name: name.trim(), evidence: note.trim() || "Signed copy received and recorded by the Procurement Unit." });

      if (!outcome.ok) {
        toast.error("Signature not recorded", outcome.error);
        return;
      }

      toast.success(`${SIGNATORY_LABEL[step.role]} signature recorded`);
      onClose();
      return;
    }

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
        tone: "info",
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
      description={[step.signatoryName, step.signatoryTitle].filter(Boolean).join(", ")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()}>Record signature</Button>
        </>
      }
    >
      <div className="space-y-4">
        <HonestyNote badge="Not a digital signature">{SIGNATURE_HONESTY}. You are recording that the signatory signed the printed contract.</HonestyNote>
        {PROCUREMENT_FROM_API ? (
          <Field label="Signed by" required error={errors.name}>
            <Input value={name} invalid={Boolean(errors.name)} onChange={(event) => setName(event.target.value)} />
          </Field>
        ) : (
          <Field label="Date signed" required error={errors.date}>
            <Input type="date" value={date} invalid={Boolean(errors.date)} onChange={(event) => setDate(event.target.value)} />
          </Field>
        )}
        <Field label="Note" hint="Optional, e.g. how the signed copy was received.">
          <Textarea rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>
        <div>
          <Checkbox checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} label="The signed copy of the contract was received" description="The signature follows the configured order." />
          {errors.confirmed ? <p className="mt-1 text-xs font-medium text-red-600">{errors.confirmed}</p> : null}
        </div>
      </div>
    </Modal>
  );
}
