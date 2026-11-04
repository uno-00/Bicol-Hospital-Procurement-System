"use client";

import { useState } from "react";
import { CheckCircle2, ShieldCheck, ShieldPlus, ShieldX, Undo2 } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DescriptionList } from "@/components/ui/data-display";
import { THEAD_CLASS, TH_CLASS } from "@/components/ui/data-table";
import { Alert, EmptyState, HelpDisclosure } from "@/components/ui/feedback";
import { Checkbox, Field, Input, MoneyInput, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { ExpiryBadge } from "@/components/workflow/documents";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { recordPerformanceSecurity, validatePerformanceSecurity } from "@/lib/api/procurement-commands";
import { cn } from "@/lib/cn";
import { compareAmounts, fromCentavos, isValidAmount, toCentavos } from "@/lib/decimal";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { addNotification, newId, nowIso } from "@/mock/actions";
import { DEMO_TODAY } from "@/mock/clock";
import { NOA_TERMS, SECURITY_FORMS, SECURITY_STATUS, securityForm } from "@/mock/modules/contracts/config";
import { currentSecurity, requiredSecurity } from "@/mock/modules/contracts/logic";
import type { Contract, PerformanceSecurity } from "@/mock/modules/contracts/types";
import { useSession } from "@/mock/session";
import { PendingValue, notFuture } from "../shared";
import { changeContract, newDocument, withDocument } from "./contract-ops";

const FORM_SHORT: Record<string, string> = {
  cash: "cash or manager's check",
  bank_guarantee: "bank guarantee or letter of credit",
  surety_bond: "surety bond",
};

function coversContract(contract: Contract, security: PerformanceSecurity): boolean {
  return security.validUntil >= contract.completionDate.slice(0, 10);
}

function SecurityDetails({ contract, security }: { contract: Contract; security: PerformanceSecurity }) {
  const meta = SECURITY_STATUS[security.status];
  const enough = compareAmounts(security.amount, security.requiredAmount) >= 0;
  const covers = coversContract(contract, security);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-slate-900">{security.issuer}</p>
          <p className="text-xs text-slate-500">
            {securityForm(security.form)?.label ?? security.form} · Reference <span className="tabular-nums">{security.referenceNo}</span>
          </p>
        </div>
        <StatusBadge label={meta.label} tone={meta.tone} />
      </div>
      <DescriptionList
        columns={3}
        items={[
          {
            label: "Amount",
            value: <span className="font-semibold tabular-nums">{formatMoney(security.amount)}</span>,
            hint: enough ? `Meets the required ${formatMoney(security.requiredAmount)}` : <span className="text-red-700">Below the required {formatMoney(security.requiredAmount)}</span>,
          },
          { label: "Received", value: formatDate(security.receivedAt), hint: `Recorded by ${security.recordedByName}` },
          {
            label: "Valid until",
            value: <ExpiryBadge expiresAt={security.validUntil} />,
            hint: covers ? "Covers the contract period" : <span className="text-amber-700">Ends before the completion date ({formatDate(contract.completionDate)})</span>,
          },
        ]}
      />
      {security.validatedAt ? (
        <p className="flex items-start gap-1.5 text-xs text-slate-600">
          <CheckCircle2 className="mt-px size-3.5 shrink-0 text-slate-400" aria-hidden />
          <span>
            Validated {formatDateTime(security.validatedAt)} by {security.validatedByName}. {security.validationNote}
          </span>
        </p>
      ) : null}
      {security.status === "rejected" ? (
        <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-800">
          Rejected {formatDateTime(security.rejectedAt)}: {security.rejectedReason}
        </p>
      ) : null}
      {security.releasedAt ? (
        <p className="text-xs text-slate-600">
          Released to the supplier {formatDateTime(security.releasedAt)} by {security.releasedByName}.
        </p>
      ) : null}
    </div>
  );
}

export function SecurityPanel({ contract }: { contract: Contract }) {
  const toast = useToast();
  const { user, can } = useSession();
  const [recordOpen, setRecordOpen] = useState(false);
  const [validating, setValidating] = useState<PerformanceSecurity | null>(null);
  const [rejecting, setRejecting] = useState<PerformanceSecurity | null>(null);
  const [releasing, setReleasing] = useState<PerformanceSecurity | null>(null);

  const current = currentSecurity(contract);
  const earlier = contract.performanceSecurity.filter((entry) => entry.id !== current?.id).reverse();
  const canManage = can("contract.performance_security.manage") && contract.status !== "closed";
  const canRecordNew = canManage && !current && contract.status !== "completed";

  function reject(security: PerformanceSecurity, reason: string) {
    if (!user) return;

    const at = nowIso();

    changeContract(
      contract,
      user,
      (record) => ({
        performanceSecurity: record.performanceSecurity.map((entry) => (entry.id === security.id ? { ...entry, status: "rejected" as const, rejectedAt: at, rejectedReason: reason } : entry)),
        documents: record.documents.map((document) => (document.kind === "Performance security" && document.name.includes(security.referenceNo) ? { ...document, status: "rejected" as const } : document)),
      }),
      `Rejected performance security ${security.referenceNo} on ${contract.number}`,
      { action: "Rejected performance security", reason },
    );
    toast.success("Performance security rejected", "Ask the supplier for a compliant security. The rejected entry stays on file.");
  }

  function release(security: PerformanceSecurity) {
    if (!user) return;

    const at = nowIso();

    changeContract(
      contract,
      user,
      (record) => ({
        performanceSecurity: record.performanceSecurity.map((entry) => (entry.id === security.id ? { ...entry, status: "released" as const, releasedAt: at, releasedByName: user.name } : entry)),
      }),
      `Released performance security ${security.referenceNo} on ${contract.number}`,
      { action: `Released performance security ${security.referenceNo}` },
    );
    toast.success("Performance security released", "Record the release decision in the close-out checklist.");
  }

  return (
    <Card
      title="Performance security"
      actions={
        canRecordNew ? (
          <Button size="sm" variant="secondary" icon={ShieldPlus} onClick={() => setRecordOpen(true)}>
            Record performance security
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-5">
        {current ? (
          <div className="space-y-4">
            <SecurityDetails contract={contract} security={current} />
            {canManage && current.status === "received" ? (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" icon={ShieldCheck} onClick={() => setValidating(current)}>
                  Validate with the issuer
                </Button>
                {PROCUREMENT_FROM_API ? null : (
                  <Button size="sm" variant="danger-outline" icon={ShieldX} onClick={() => setRejecting(current)}>
                    Reject
                  </Button>
                )}
              </div>
            ) : null}
            {canManage && !PROCUREMENT_FROM_API && current.status === "validated" && contract.status === "completed" ? (
              <Button size="sm" variant="secondary" icon={Undo2} onClick={() => setReleasing(current)}>
                Release performance security
              </Button>
            ) : null}
          </div>
        ) : (
          <EmptyState
            icon={ShieldPlus}
            title="No performance security on record"
            description={
              earlier.length > 0
                ? "The last security submitted was rejected. Record the replacement when the supplier posts it."
                : "Record the security when the supplier posts it. It must be validated before the Notice to Proceed."
            }
            compact
          />
        )}

        {earlier.length > 0 ? (
          <div className="border-t border-slate-100 pt-4">
            <p className="text-xs font-medium text-slate-500">Earlier submissions (kept on file)</p>
            <div className="mt-3 divide-y divide-slate-100">
              {earlier.map((entry) => (
                <div key={entry.id} className="py-4 first:pt-0 last:pb-0">
                  <SecurityDetails contract={contract} security={entry} />
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {PROCUREMENT_FROM_API ? (
          <PendingValue>The required amount and acceptable forms are not computed: they are legal values still to be confirmed by BRHMC (open item 12)</PendingValue>
        ) : (
        <HelpDisclosure title="Acceptable forms and required amounts">
          <div className="space-y-3">
            <p>
              The supplier posts the performance security within {NOA_TERMS.performanceSecurityDays} calendar days of receiving the Notice of Award. The Procurement Unit records it and confirms
              it with the issuer before the Notice to Proceed can be issued.
            </p>
            <PendingValue>Acceptable forms, rates and the {NOA_TERMS.performanceSecurityDays}-day period are pending BRHMC validation</PendingValue>
            <div className="overflow-x-auto rounded-md border border-slate-200 scroll-thin">
              <table className="min-w-full text-sm">
                <thead className={THEAD_CLASS}>
                  <tr>
                    <th scope="col" className={TH_CLASS}>
                      Acceptable form
                    </th>
                    <th scope="col" className={cn(TH_CLASS, "text-right")}>
                      Rate
                    </th>
                    <th scope="col" className={cn(TH_CLASS, "text-right")}>
                      Required for this contract
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {SECURITY_FORMS.map((form) => (
                    <tr key={form.code}>
                      <td className="px-4 py-2.5 text-slate-800">
                        {form.label}
                        {current?.form === form.code ? <span className="ml-1.5 text-xs text-slate-500">(posted)</span> : null}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">{form.ratePercent}%</td>
                      <td className="px-4 py-2.5 text-right font-medium tabular-nums text-slate-900">{formatMoney(requiredSecurity(form.code, contract.amount))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </HelpDisclosure>
        )}
      </div>

      {recordOpen ? <RecordSecurityModal contract={contract} onClose={() => setRecordOpen(false)} /> : null}
      {validating ? <ValidateSecurityModal contract={contract} security={validating} onClose={() => setValidating(null)} /> : null}

      <ConfirmDialog
        open={rejecting !== null}
        onClose={() => setRejecting(null)}
        title="Reject this performance security?"
        message={rejecting ? `${rejecting.referenceNo} from ${rejecting.issuer} is marked rejected and the supplier must post a compliant security.` : undefined}
        confirmLabel="Reject security"
        tone="danger"
        requireReason
        reasonLabel="Reason for rejection"
        onConfirm={({ reason }) => {
          if (rejecting) reject(rejecting, reason);
        }}
      />
      <ConfirmDialog
        open={releasing !== null}
        onClose={() => setReleasing(null)}
        title="Release the performance security?"
        message="Confirm that the warranty obligations allow the release and that the instrument is being returned to the supplier. The release is recorded with your name and the time."
        confirmLabel="Release security"
        onConfirm={() => {
          if (releasing) release(releasing);
        }}
      />
    </Card>
  );
}

type RecordErrors = Partial<Record<"issuer" | "reference" | "amount" | "received" | "valid", string>>;

function RecordSecurityModal({ contract, onClose }: { contract: Contract; onClose: () => void }) {
  const toast = useToast();
  const { user } = useSession();
  const [form, setForm] = useState(SECURITY_FORMS[1].code);
  const [issuer, setIssuer] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [amount, setAmount] = useState(() => (PROCUREMENT_FROM_API ? (minimumOf(contract, SECURITY_FORMS[1].code)?.required ?? "") : requiredSecurity(SECURITY_FORMS[1].code, contract.amount)));
  const [receivedAt, setReceivedAt] = useState(DEMO_TODAY);
  const [validUntil, setValidUntil] = useState("");
  const [errors, setErrors] = useState<RecordErrors>({});

  // Connected mode: the server's IRR Sec. 68.4 minimum for the form, when the rule is loaded.
  const minimum = PROCUREMENT_FROM_API ? minimumOf(contract, form) : null;
  const required = PROCUREMENT_FROM_API ? (minimum?.required ?? null) : requiredSecurity(form, contract.amount);

  function chooseForm(code: string) {
    setForm(code);
    if (!PROCUREMENT_FROM_API) setAmount(requiredSecurity(code, contract.amount));
    if (PROCUREMENT_FROM_API && minimumOf(contract, code)) setAmount(minimumOf(contract, code)!.required);
    setErrors((current) => ({ ...current, amount: undefined }));
  }

  async function submit() {
    if (!user) return;

    const clean = amount.replaceAll(",", "").trim();
    const next: RecordErrors = {};

    if (!PROCUREMENT_FROM_API && issuer.trim().length < 3) next.issuer = "Enter the issuing bank or surety company.";
    if (referenceNo.trim().length < 4) next.reference = "Enter the instrument or reference number.";
    if (!isValidAmount(clean) || toCentavos(clean) <= BigInt(0)) next.amount = "Enter the amount, e.g. 104370.00.";
    else if (required !== null && compareAmounts(clean, required) < 0) next.amount = `The amount is below the required ${formatMoney(required)} for this form.`;
    if (!PROCUREMENT_FROM_API && !notFuture(receivedAt)) next.received = "Enter the date received (it cannot be in the future).";
    if (PROCUREMENT_FROM_API) {
      // The backend records the form, amount and reference only.
    } else if (!validUntil) next.valid = "Enter the validity date of the instrument.";
    else if (validUntil < contract.completionDate.slice(0, 10)) next.valid = `It must stay valid at least until the completion date (${formatDate(contract.completionDate)}).`;

    setErrors(next);

    if (Object.keys(next).length > 0) return;

    if (PROCUREMENT_FROM_API) {
      const outcome = await recordPerformanceSecurity(contract.id, { form: securityForm(form)?.label ?? form, amount: fromCentavos(toCentavos(clean)), reference: referenceNo.trim() });

      if (!outcome.ok) {
        toast.error("Security not recorded", outcome.error);
        return;
      }

      toast.success("Performance security recorded", "Validate it with the issuer before the Notice to Proceed.");
      onClose();
      return;
    }

    const normalised = fromCentavos(toCentavos(clean));
    const entry: PerformanceSecurity = {
      id: newId("ps"),
      form,
      issuer: issuer.trim(),
      referenceNo: referenceNo.trim(),
      amount: normalised,
      requiredAmount: required ?? "",
      receivedAt,
      validUntil,
      status: "received",
      recordedById: user.id,
      recordedByName: user.name,
    };
    const document = newDocument(`Performance Security — ${entry.referenceNo}.pdf`, "Performance security", user, { expiresAt: validUntil });

    changeContract(
      contract,
      user,
      (record) => ({ performanceSecurity: [...record.performanceSecurity, entry], documents: withDocument(record.documents, document) }),
      `Recorded performance security ${entry.referenceNo} for ${contract.number}`,
      { action: `Recorded performance security (${FORM_SHORT[form] ?? "security"})`, note: `${entry.referenceNo} for ${formatMoney(normalised)}; confirmation with the issuer pending.` },
    );
    toast.success("Performance security recorded", "Validate it with the issuer before the Notice to Proceed.");
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Record performance security"
      description={`${contract.number} · contract amount ${formatMoney(contract.amount)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={ShieldPlus} onClick={() => void submit()}>
            Record security
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Form of security" htmlFor="ps-form" required hint={required === null ? undefined : `Required amount for this form: ${formatMoney(required)}`}>
          <Select id="ps-form" value={form} onChange={(event) => chooseForm(event.target.value)} options={SECURITY_FORMS.map((item) => ({ value: item.code, label: required === null ? item.label : `${item.label} (${item.ratePercent}%)` }))} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Issuer" htmlFor="ps-issuer" required error={errors.issuer} className={PROCUREMENT_FROM_API ? "hidden" : undefined}>
            <Input id="ps-issuer" value={issuer} invalid={Boolean(errors.issuer)} placeholder="e.g. Eastbay Commercial Bank" onChange={(event) => setIssuer(event.target.value)} />
          </Field>
          <Field label="Reference no." htmlFor="ps-ref" required error={errors.reference}>
            <Input id="ps-ref" value={referenceNo} invalid={Boolean(errors.reference)} placeholder="e.g. BG-2026-09-1250" onChange={(event) => setReferenceNo(event.target.value)} />
          </Field>
          <Field label="Amount" htmlFor="ps-amount" required error={errors.amount}>
            <MoneyInput id="ps-amount" value={amount} invalid={Boolean(errors.amount)} onChange={setAmount} />
          </Field>
          <Field label="Date received" htmlFor="ps-received" required error={errors.received} className={PROCUREMENT_FROM_API ? "hidden" : undefined}>
            <Input id="ps-received" type="date" value={receivedAt} invalid={Boolean(errors.received)} onChange={(event) => setReceivedAt(event.target.value)} />
          </Field>
          <Field label="Valid until" htmlFor="ps-valid" required error={errors.valid} hint={`Contract completion: ${formatDate(contract.completionDate)}`} className={PROCUREMENT_FROM_API ? "hidden" : undefined}>
            <Input id="ps-valid" type="date" value={validUntil} invalid={Boolean(errors.valid)} onChange={(event) => setValidUntil(event.target.value)} />
          </Field>
        </div>
        {PROCUREMENT_FROM_API && minimum ? (
          <p className="text-xs text-slate-500">
            Minimum under IRR Sec. 68.4: {minimum.rate}% of the contract price, {formatMoney(minimum.required)}. The amount may be higher, not lower.
          </p>
        ) : (
          <PendingValue>{PROCUREMENT_FROM_API ? "The minimum rates of IRR Sec. 68.4 are not loaded on this server" : "Rates per form are pending BRHMC validation"}</PendingValue>
        )}
      </div>
    </Modal>
  );
}

/** The server's minimum for a form of the screens (cash, bank_guarantee, surety_bond). */
function minimumOf(contract: Contract, formCode: string): { rate: string; required: string } | undefined {
  const key = formCode === "surety_bond" ? "surety" : formCode === "bank_guarantee" ? "bank" : formCode;

  return contract.securityMinimums?.[key];
}

function ValidateSecurityModal({ contract, security, onClose }: { contract: Contract; security: PerformanceSecurity; onClose: () => void }) {
  const toast = useToast();
  const { user } = useSession();
  const [note, setNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [errors, setErrors] = useState<{ note?: string; confirmed?: string }>({});

  // Connected mode stores no required amount or validity date, so the person validating confirms both.
  const enough = PROCUREMENT_FROM_API || compareAmounts(security.amount, security.requiredAmount) >= 0;
  const covers = PROCUREMENT_FROM_API || coversContract(contract, security);
  const blocked = !enough || !covers;

  async function submit() {
    if (!user || blocked) return;

    const next: typeof errors = {};

    if (note.trim().length < 10) next.note = "Record how the security was confirmed, e.g. the issuer's confirmation reference.";
    if (!confirmed) next.confirmed = "Confirm that the issuer verified the instrument.";

    setErrors(next);

    if (Object.keys(next).length > 0) return;

    if (PROCUREMENT_FROM_API) {
      const outcome = await validatePerformanceSecurity(contract.id);

      if (!outcome.ok) {
        toast.error("Security not validated", outcome.error);
        return;
      }

      toast.success("Performance security validated", contract.status === "signed" ? "The HoPE can now issue the Notice to Proceed." : undefined);
      onClose();
      return;
    }

    const at = nowIso();

    changeContract(
      contract,
      user,
      (record) => ({
        performanceSecurity: record.performanceSecurity.map((entry) =>
          entry.id === security.id ? { ...entry, status: "validated" as const, validatedAt: at, validatedByName: user.name, validationNote: note.trim() } : entry,
        ),
        documents: record.documents.map((document) => (document.kind === "Performance security" && document.name.includes(security.referenceNo) ? { ...document, status: "approved" as const } : document)),
      }),
      `Validated performance security ${security.referenceNo} for ${contract.number}`,
      { action: "Validated performance security", note: note.trim() },
    );

    if (contract.status === "signed" || contract.status === "for_signature") {
      addNotification({
        title: "Performance security validated",
        body: `${contract.number} — ${contract.title}. ${contract.status === "signed" ? "The Notice to Proceed can now be issued." : "The Notice to Proceed can be issued once the contract is signed."}`,
        href: `${routes.contract(contract.id)}?tab=ntp`,
        module: "contracts",
        recipientRoleCodes: ["hope"],
        tone: "success",
      });
    }

    toast.success("Performance security validated", contract.status === "signed" ? "The HoPE can now issue the Notice to Proceed." : undefined);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Validate performance security"
      description={`${security.referenceNo} · ${security.issuer} · ${formatMoney(security.amount)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={ShieldCheck} disabled={blocked} onClick={() => void submit()}>
            Validate
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {!enough ? (
          <Alert tone="danger" title="Amount below the requirement">
            The security is {formatMoney(security.amount)} but {formatMoney(security.requiredAmount)} is required. Reject it and ask the supplier for a compliant security.
          </Alert>
        ) : null}
        {!covers ? (
          <Alert tone="danger" title="Validity too short">
            The instrument expires {formatDate(security.validUntil)}, before the contract completion date of {formatDate(contract.completionDate)}.
          </Alert>
        ) : null}
        <Field label="Confirmation details" htmlFor="ps-note" required error={errors.note}>
          <Textarea id="ps-note" rows={3} value={note} invalid={Boolean(errors.note)} placeholder="e.g. Confirmed with the issuing bank's trade services desk (reference TSD-0911-042)." onChange={(event) => setNote(event.target.value)} />
        </Field>
        <div>
          <Checkbox
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
            label="The issuer confirmed the instrument is authentic and callable"
            description="Amount, validity and beneficiary were checked against the Notice of Award."
          />
          {errors.confirmed ? <p className="mt-1 text-xs font-medium text-red-600">{errors.confirmed}</p> : null}
        </div>
      </div>
    </Modal>
  );
}
