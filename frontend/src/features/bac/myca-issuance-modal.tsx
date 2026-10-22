"use client";

import { useState } from "react";
import { Save } from "lucide-react";
import { MockBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field, FileChip, FileDrop, Input, MoneyInput, Select, Textarea, type PickedFile } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { stageMycaIssuance } from "@/lib/api/procurement-commands";
import { compareAmounts, isValidAmount, sumAmounts } from "@/lib/decimal";
import { formatMoney } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { daysFromToday } from "@/mock/clock";
import { MYCA_ISSUERS } from "@/mock/modules/bac/labels";
import { updateRecord } from "@/mock/modules/bac/mutations";
import type { MycaIssuance, MycaRequest } from "@/mock/modules/bac/types";
import { MYCA_EVIDENCE_KIND } from "@/mock/modules/bac/workflows";
import { actorOf, useSession } from "@/mock/session";
import type { DocumentRef } from "@/mock/types";

interface FormErrors {
  reference?: string;
  issuedOn?: string;
  validity?: string;
  amounts?: string;
  coveredProjects?: string;
  evidence?: string;
}

function normalise(value: string): string {
  const clean = value.replaceAll(",", "").trim();

  return clean.includes(".") ? clean : `${clean}.00`;
}

function Body({ request, onClose }: { request: MycaRequest; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const existing = request.issuance;
  const [reference, setReference] = useState(existing?.reference ?? "");
  const [issuedBy, setIssuedBy] = useState(existing?.issuedBy ?? MYCA_ISSUERS[0]);
  const [issuedOn, setIssuedOn] = useState(existing?.issuedOn ?? "");
  const [validFrom, setValidFrom] = useState(existing?.validFrom ?? "");
  const [validTo, setValidTo] = useState(existing?.validTo ?? `${request.endFiscalYear}-12-31`);
  const [amounts, setAmounts] = useState<Record<number, string>>(() =>
    Object.fromEntries((existing?.yearlyAmounts ?? request.yearlyAmounts).map((row) => [row.fiscalYear, row.amount])),
  );
  const [coveredProjects, setCoveredProjects] = useState(existing?.coveredProjects ?? `${request.title}${request.proposalRef ? ` — ${request.proposalRef}` : ""}`);
  const [remarks, setRemarks] = useState(existing?.remarks ?? "");
  const [file, setFile] = useState<PickedFile | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const hasEvidence = request.documents.some((document) => document.kind === MYCA_EVIDENCE_KIND);
  const years = request.yearlyAmounts.map((row) => row.fiscalYear);
  const total = sumAmounts(years.map((year) => (isValidAmount(amounts[year] ?? "") ? normalise(amounts[year]) : "0")));

  async function save() {
    if (!user) {
      return;
    }

    const next: FormErrors = {};

    if (reference.trim().length < 6) next.reference = "Enter the MYCA reference number exactly as printed.";
    if (!issuedOn) next.issuedOn = "Enter the date of issue.";
    else if (daysFromToday(issuedOn) > 0) next.issuedOn = "The date of issue cannot be in the future.";
    if (!validFrom || !validTo) next.validity = "Enter the validity window.";
    else if (validTo <= validFrom) next.validity = "The end of validity must be after its start.";
    if (years.some((year) => !isValidAmount(amounts[year] ?? "") || compareAmounts(normalise(amounts[year]), "0") <= 0)) next.amounts = "Enter the authorised amount for every fiscal year.";
    else if (compareAmounts(total, request.totalCost) > 0) next.amounts = `The authorised total (${formatMoney(total)}) exceeds the amount requested (${formatMoney(request.totalCost)}). Check the certified copy.`;
    if (coveredProjects.trim().length < 10) next.coveredProjects = "State the projects the authority covers.";
    if (!hasEvidence && !file) next.evidence = "Attach the certified true copy of the DBM-issued MYCA.";

    setErrors(next);

    if (Object.keys(next).length > 0) {
      return;
    }

    if (PROCUREMENT_FROM_API) {
      // Recorded from the DBM-issued document, which is uploaded with it; BPMS never issues a MYCA.
      if (!file?.file) {
        setErrors({ evidence: "Attach the certified true copy of the DBM-issued MYCA." });
        return;
      }

      const staged = await stageMycaIssuance(request.id, { reference: reference.trim(), authority: issuedBy, issuedOn, validFrom, validTo, evidence: file.file });

      if (!staged.ok) {
        setErrors({ reference: staged.error });
        return;
      }

      toast.success("Issuance details saved", "Check them against the certified copy, then use “Record MYCA issuance” to complete the record.");
      onClose();
      return;
    }

    const at = nowIso();
    const issuance: MycaIssuance = {
      reference: reference.trim(),
      issuedBy,
      issuedOn,
      validFrom,
      validTo,
      yearlyAmounts: years.map((year) => ({ fiscalYear: year, amount: normalise(amounts[year]) })),
      coveredProjects: coveredProjects.trim(),
      remarks: remarks.trim() || undefined,
      enteredById: user.id,
      enteredByName: user.name,
      enteredAt: at,
    };
    const evidence: DocumentRef[] = file
      ? [{ id: newId("doc"), name: file.name, kind: MYCA_EVIDENCE_KIND, fileType: file.fileType, sizeKb: file.sizeKb, version: 1, status: "pending_review", uploadedAt: at, uploadedBy: user.name }]
      : [];

    updateRecord<MycaRequest>("mycaRequests", request.id, (current) => ({ issuance, documents: [...evidence, ...current.documents] }), actorOf(user), `Issuance details entered — ${request.number}`, {
      historyAction: existing ? "Issuance details corrected before recording" : "Issuance details entered from the DBM-issued MYCA",
      auditAction: "myca.record.enter_issuance",
    });
    toast.success("Issuance details saved", "Check them against the certified copy, then use “Record MYCA issuance” to complete the record.");
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`MYCA issuance details — ${request.number}`}
      description={request.title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={Save} onClick={() => void save()}>
            Save details
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Alert tone="info" title="Issued outside BPMS">
          <p>BPMS does not issue or transmit a MYCA. Copy the details from the certified true copy of the authority issued by DBM.</p>
          <p className="mt-2">
            <MockBadge>Recorded by staff — issued outside the system</MockBadge>
          </p>
        </Alert>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="MYCA reference" htmlFor="iss-ref" required error={errors.reference}>
            <Input id="iss-ref" value={reference} placeholder="e.g. MYCA-CO-2026-0152" invalid={Boolean(errors.reference)} onChange={(event) => setReference(event.target.value)} />
          </Field>
          <Field label="Issued by" htmlFor="iss-by" required>
            <Select id="iss-by" value={issuedBy} options={MYCA_ISSUERS.map((value) => ({ value, label: value }))} onChange={(event) => setIssuedBy(event.target.value)} />
          </Field>
          <Field label="Date of issue" htmlFor="iss-on" required error={errors.issuedOn}>
            <Input id="iss-on" type="date" value={issuedOn} invalid={Boolean(errors.issuedOn)} onChange={(event) => setIssuedOn(event.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Valid from" htmlFor="iss-from" required error={errors.validity}>
              <Input id="iss-from" type="date" value={validFrom} invalid={Boolean(errors.validity)} onChange={(event) => setValidFrom(event.target.value)} />
            </Field>
            <Field label="Valid until" htmlFor="iss-to" required>
              <Input id="iss-to" type="date" value={validTo} invalid={Boolean(errors.validity)} onChange={(event) => setValidTo(event.target.value)} />
            </Field>
          </div>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-slate-700">
            Amount authorised per fiscal year<span className="ml-0.5 text-red-600">*</span>
          </legend>
          <div className="grid gap-3 sm:grid-cols-3">
            {years.map((year) => (
              <Field key={year} label={`FY ${year}`} htmlFor={`iss-fy-${year}`}>
                <MoneyInput id={`iss-fy-${year}`} value={amounts[year] ?? ""} onChange={(value) => setAmounts((current) => ({ ...current, [year]: value }))} />
              </Field>
            ))}
          </div>
          <p className="text-xs text-slate-500">
            Authorised total <span className="font-semibold tabular-nums text-slate-800">{formatMoney(total)}</span> · requested {formatMoney(request.totalCost)}
          </p>
          {errors.amounts ? <p className="text-xs font-medium text-red-600">{errors.amounts}</p> : null}
        </fieldset>
        <Field label="Projects covered" htmlFor="iss-covered" required error={errors.coveredProjects}>
          <Textarea id="iss-covered" rows={2} value={coveredProjects} invalid={Boolean(errors.coveredProjects)} onChange={(event) => setCoveredProjects(event.target.value)} />
        </Field>
        <Field label="Remarks" htmlFor="iss-remarks">
          <Input id="iss-remarks" value={remarks} placeholder="e.g. Certified copy received through the Budget Section on …" onChange={(event) => setRemarks(event.target.value)} />
        </Field>
        <Field label="Evidence — certified copy of the MYCA" required={!hasEvidence} error={errors.evidence} hint={hasEvidence ? "A certified copy is already attached. Add another only if it replaces it." : undefined}>
          {file ? <FileChip file={file} onRemove={() => setFile(null)} /> : <FileDrop onPick={setFile} hint="PDF scan of the certified true copy" />}
        </Field>
      </div>
    </Modal>
  );
}

/** Staff enter the DBM-issued MYCA details and evidence (myca.record.manage). */
export function MycaIssuanceModal({ request, open, onClose }: { request: MycaRequest; open: boolean; onClose: () => void }) {
  return open ? <Body request={request} onClose={onClose} /> : null;
}
