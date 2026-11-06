"use client";

import { useState } from "react";
import { Banknote, ReceiptText } from "lucide-react";
import { MockBadge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { KeyFigure } from "@/components/ui/data-display";
import { EmptyState, ProgressBar } from "@/components/ui/feedback";
import { Checkbox, Field, Input, MoneyInput, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { routes } from "@/config/routes";
import { compareAmounts, fromCentavos, isValidAmount, percentOf, toCentavos } from "@/lib/decimal";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { addNotification, newId, nowIso } from "@/mock/actions";
import { DEMO_TODAY } from "@/mock/clock";
import { PAYMENT_HONESTY, PAYMENT_ORDER, PAYMENT_STATUS } from "@/mock/modules/contracts/config";
import { acceptedDeliveriesWithoutPayment, paymentTotals } from "@/mock/modules/contracts/logic";
import type { Contract, Delivery, PaymentEntry, PaymentStatus } from "@/mock/modules/contracts/types";
import { useSession } from "@/mock/session";
import { HonestyNote, Subheading, notFuture } from "../shared";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { recordPayment, updatePaymentStatus } from "@/lib/api/procurement-commands";
import { changeContract } from "./contract-ops";

function nextStatus(status: PaymentStatus): PaymentStatus | undefined {
  return PAYMENT_ORDER[PAYMENT_ORDER.indexOf(status) + 1];
}

function deliverableOf(contract: Contract, deliveryId: string) {
  const delivery = contract.deliveries.find((item) => item.id === deliveryId);
  const milestone = delivery ? contract.milestones.find((item) => item.id === delivery.milestoneId) : undefined;

  return { delivery, milestone };
}

function PaymentItem({ contract, payment, canUpdate, onUpdate }: { contract: Contract; payment: PaymentEntry; canUpdate: boolean; onUpdate: () => void }) {
  const { delivery, milestone } = deliverableOf(contract, payment.deliveryId);
  const meta = PAYMENT_STATUS[payment.status];
  const next = nextStatus(payment.status);
  const references = [`Billing ${payment.billingRef}`, delivery ? `DR ${delivery.drNo}` : null, delivery?.inspection?.iarNo ?? null, payment.dvNo ?? null, payment.paidRef ?? null].filter(Boolean).join(" · ");

  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-slate-900">{milestone?.title ?? "Deliverable"}</p>
          <p className="text-xs tabular-nums text-slate-500">{references}</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="font-semibold tabular-nums text-slate-900">{formatMoney(payment.amount)}</span>
          <StatusBadge label={meta.label} tone={meta.tone} />
        </div>
      </div>
      <ol className="mt-3 space-y-1.5 border-l-2 border-slate-100 pl-3 text-xs text-slate-600">
        {payment.updates.map((update) => (
          <li key={`${update.status}-${update.at}`}>
            <span className="font-medium text-slate-800">{PAYMENT_STATUS[update.status].label}</span> · <span className="tabular-nums">{formatDateTime(update.at)}</span> · {update.byName}
            {update.note ? <span className="block text-slate-500">{update.note}</span> : null}
          </li>
        ))}
      </ol>
      {canUpdate && next ? (
        <Button className="mt-3" size="sm" variant="secondary" onClick={onUpdate}>
          Update to “{PAYMENT_STATUS[next].label}”
        </Button>
      ) : null}
    </li>
  );
}

export function PaymentsPanel({ contract }: { contract: Contract }) {
  const { can } = useSession();
  const [billing, setBilling] = useState<Delivery | null>(null);
  const [updating, setUpdating] = useState<PaymentEntry | null>(null);

  const totals = paymentTotals(contract);
  const awaiting = acceptedDeliveriesWithoutPayment(contract);
  const canTrack = can("contract.payment.track") && contract.status !== "closed";
  const payments = [...contract.payments].sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  const paidPercent = percentOf(totals.paid, contract.amount);

  return (
    <Card title="Payment status">
      <div className="space-y-6">
        <HonestyNote badge="Recorded by Accounting">
          The system does not disburse or confirm bank payment. Entries mirror the Accounting Section&apos;s records of billing, disbursement vouchers and payment.
        </HonestyNote>

        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <KeyFigure label="Paid per Accounting records" value={formatMoney(totals.paid)} />
            <KeyFigure label="In process" value={formatMoney(totals.inProcess)} />
            <KeyFigure label="Not yet billed" value={formatMoney(totals.balance)} />
          </div>
          <ProgressBar value={paidPercent} tone={paidPercent >= 100 ? "success" : "brand"} label={`Share of the contract amount (${formatMoney(contract.amount)}) recorded as paid`} showValue />
        </div>

        <section className="space-y-2">
          <Subheading>Accepted deliverables awaiting billing</Subheading>
          {awaiting.length === 0 ? (
            <p className="text-sm text-slate-500">No accepted deliverable is waiting for its billing to be recorded.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {awaiting.map((delivery) => {
                const milestone = contract.milestones.find((item) => item.id === delivery.milestoneId);

                return (
                  <li key={delivery.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-0">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900">{milestone?.title ?? delivery.description}</p>
                      <p className="text-xs text-slate-500">
                        DR <span className="tabular-nums">{delivery.drNo}</span>{delivery.inspection?.iarNo ? ` · ${delivery.inspection.iarNo}` : ""} · accepted {formatDate(delivery.acceptance?.decidedAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      {Number(milestone?.amount) > 0 ? <span className="text-sm font-medium tabular-nums text-slate-900">{formatMoney(milestone?.amount)}</span> : null}
                      {canTrack ? (
                        <Button size="sm" icon={ReceiptText} onClick={() => setBilling(delivery)}>
                          Record billing
                        </Button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="space-y-3 border-t border-slate-100 pt-5">
          <Subheading>By billing</Subheading>
          {payments.length === 0 ? (
            <EmptyState icon={Banknote} title="No billing recorded yet" description="Accounting records the billing once a deliverable is accepted, then updates its status." compact />
          ) : (
            <ul className="divide-y divide-slate-100">
              {payments.map((payment) => (
                <PaymentItem key={payment.id} contract={contract} payment={payment} canUpdate={canTrack} onUpdate={() => setUpdating(payment)} />
              ))}
            </ul>
          )}
        </section>
      </div>

      {billing ? <RecordBillingModal contract={contract} delivery={billing} balance={totals.balance} onClose={() => setBilling(null)} /> : null}
      {updating ? <UpdatePaymentModal contract={contract} payment={updating} onClose={() => setUpdating(null)} /> : null}
    </Card>
  );
}

function RecordBillingModal({ contract, delivery, balance, onClose }: { contract: Contract; delivery: Delivery; balance: string; onClose: () => void }) {
  const toast = useToast();
  const { user } = useSession();
  const milestone = contract.milestones.find((item) => item.id === delivery.milestoneId);
  const [billingRef, setBillingRef] = useState("");
  const [amount, setAmount] = useState(milestone?.amount ?? "");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<{ ref?: string; amount?: string }>({});

  async function submit() {
    if (!user) return;

    const clean = amount.replaceAll(",", "").trim();
    const next: typeof errors = {};

    if (billingRef.trim().length < 4) next.ref = "Enter the supplier's billing or sales invoice number.";
    if (!isValidAmount(clean) || toCentavos(clean) <= BigInt(0)) next.amount = "Enter the billed amount, e.g. 499000.00.";
    else if (compareAmounts(clean, balance) > 0) next.amount = `The amount exceeds the unbilled balance of ${formatMoney(balance)}.`;

    setErrors(next);

    if (Object.keys(next).length > 0) return;

    if (PROCUREMENT_FROM_API) {
      // The backend checks the amount against the current contract terms; BPMS never disburses.
      const outcome = await recordPayment(contract.id, {
        deliveryId: delivery.id,
        reference: billingRef.trim(),
        amount: fromCentavos(toCentavos(clean)),
        evidence: note.trim() || "Billing received with the accepted inspection; supporting documents under review.",
      });

      if (!outcome.ok) {
        setErrors({ amount: outcome.error });
        return;
      }

      toast.success("Billing recorded", `${PAYMENT_HONESTY}.`);
      onClose();
      return;
    }

    const at = nowIso();
    const normalised = fromCentavos(toCentavos(clean));
    const entry: PaymentEntry = {
      id: newId("pay"),
      deliveryId: delivery.id,
      billingRef: billingRef.trim(),
      amount: normalised,
      status: "processing",
      recordedAt: at,
      recordedByName: user.name,
      updates: [{ status: "processing", at, byName: user.name, note: note.trim() || "Billing received with the accepted IAR; obligation and supporting documents under review." }],
    };

    changeContract(contract, user, (record) => ({ payments: [...record.payments, entry] }), `Recorded billing ${entry.billingRef} on ${contract.number}`, {
      action: `Recorded billing ${entry.billingRef} — processing`,
      note: `${formatMoney(normalised)} for ${milestone?.title ?? "the accepted deliverable"}. Recorded by Accounting; not a disbursement.`,
      auditAction: "contracts.payment.recorded",
    });
    toast.success("Billing recorded", `${PAYMENT_HONESTY}.`);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Record billing"
      description={`${milestone?.title ?? "Deliverable"} · DR ${delivery.drNo} · ${delivery.inspection?.iarNo ?? ""}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={ReceiptText} onClick={() => void submit()}>
            Record billing
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
          <MockBadge>Recorded by Accounting</MockBadge> The system does not disburse or confirm bank payment.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Billing / invoice no." htmlFor="pay-ref" required error={errors.ref}>
            <Input id="pay-ref" value={billingRef} invalid={Boolean(errors.ref)} placeholder="e.g. AOX-SI-26-1069" onChange={(event) => setBillingRef(event.target.value)} />
          </Field>
          <Field label="Amount billed" htmlFor="pay-amount" required error={errors.amount} hint={`Unbilled balance ${formatMoney(balance)}`}>
            <MoneyInput id="pay-amount" value={amount} invalid={Boolean(errors.amount)} onChange={setAmount} />
          </Field>
        </div>
        <Field label="Note" htmlFor="pay-note" hint="Optional, e.g. supporting documents received.">
          <Textarea id="pay-note" rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function UpdatePaymentModal({ contract, payment, onClose }: { contract: Contract; payment: PaymentEntry; onClose: () => void }) {
  const toast = useToast();
  const { user } = useSession();
  const next = nextStatus(payment.status);
  const [dvNo, setDvNo] = useState(payment.dvNo ?? "");
  const [paidRef, setPaidRef] = useState("");
  const [paidOn, setPaidOn] = useState(DEMO_TODAY);
  const [note, setNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [errors, setErrors] = useState<{ dv?: string; ref?: string; date?: string; confirmed?: string }>({});

  async function submit() {
    if (!user || !next) return;

    const nextErrors: typeof errors = {};

    if (next === "voucher_prepared" && dvNo.trim().length < 6) nextErrors.dv = "Enter the disbursement voucher number, e.g. DV-2026-09-1750.";
    if (next === "paid_recorded") {
      if (paidRef.trim().length < 6) nextErrors.ref = "Enter the payment reference from Accounting's records, e.g. LDDAP-ADA 2026-09-0131.";
      if (!notFuture(paidOn)) nextErrors.date = "Enter the date in Accounting's records (not in the future).";
      if (!confirmed) nextErrors.confirmed = "Confirm that Accounting's records show this payment.";
    }

    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) return;

    if (PROCUREMENT_FROM_API) {
      // Forward only, each step with Accounting's evidence reference.
      const evidence = next === "voucher_prepared" ? dvNo.trim() : `${paidRef.trim()} (${paidOn})`;
      const outcome = await updatePaymentStatus(payment.id, { status: next, evidence, note: note.trim() || undefined });

      if (!outcome.ok) {
        setErrors({ confirmed: outcome.error });
        return;
      }

      toast.success("Payment status updated", `${PAYMENT_HONESTY}.`);
      onClose();
      return;
    }

    const at = nowIso();
    const summary = next === "voucher_prepared" ? `Disbursement voucher ${dvNo.trim()} prepared for approval.` : `Paid per Accounting records on ${formatDate(paidOn)} (${paidRef.trim()}).`;
    const text = note.trim() ? `${summary} ${note.trim()}` : summary;

    changeContract(
      contract,
      user,
      (record) => ({
        payments: record.payments.map((item) =>
          item.id === payment.id
            ? {
                ...item,
                status: next,
                dvNo: next === "voucher_prepared" ? dvNo.trim() : item.dvNo,
                paidRef: next === "paid_recorded" ? paidRef.trim() : item.paidRef,
                updates: [...item.updates, { status: next, at, byName: user.name, note: text }],
              }
            : item,
        ),
      }),
      `Updated payment status of ${payment.billingRef} on ${contract.number} to ${PAYMENT_STATUS[next].label}`,
      { action: `Updated payment status: ${PAYMENT_STATUS[next].label} (${payment.billingRef})`, note: summary, auditAction: "contracts.payment.updated" },
    );

    const allPaid =
      next === "paid_recorded" &&
      contract.payments.every((item) => item.id === payment.id || item.status === "paid_recorded") &&
      acceptedDeliveriesWithoutPayment(contract).length === 0;

    if (allPaid && contract.status === "completed") {
      addNotification({
        title: "Every payment recorded as paid",
        body: `${contract.number} — Accounting recorded every billing as paid. The close-out can proceed once the rating and checklist are complete.`,
        href: `${routes.contract(contract.id)}?tab=closeout`,
        module: "contracts",
        recipientRoleCodes: ["procurement_officer"],
        tone: "success",
      });
    }

    toast.success("Payment status updated", `${PAYMENT_HONESTY}.`);
    onClose();
  }

  if (!next) {
    return null;
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Update to “${PAYMENT_STATUS[next].label}”`}
      description={`Billing ${payment.billingRef} · ${formatMoney(payment.amount)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()}>Update status</Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
          <MockBadge>Recorded by Accounting</MockBadge> The system does not disburse or confirm bank payment.
        </p>
        {next === "voucher_prepared" ? (
          <Field label="Disbursement voucher no." htmlFor="pay-dv" required error={errors.dv}>
            <Input id="pay-dv" value={dvNo} invalid={Boolean(errors.dv)} placeholder="e.g. DV-2026-09-1750" onChange={(event) => setDvNo(event.target.value)} />
          </Field>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Payment reference" htmlFor="pay-paid-ref" required error={errors.ref}>
                <Input id="pay-paid-ref" value={paidRef} invalid={Boolean(errors.ref)} placeholder="e.g. LDDAP-ADA 2026-09-0131" onChange={(event) => setPaidRef(event.target.value)} />
              </Field>
              <Field label="Date in Accounting's records" htmlFor="pay-paid-on" required error={errors.date}>
                <Input id="pay-paid-on" type="date" value={paidOn} invalid={Boolean(errors.date)} onChange={(event) => setPaidOn(event.target.value)} />
              </Field>
            </div>
            <div>
              <Checkbox
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
                label="Accounting's records show this payment"
                description="You record a status from Accounting's records; the system does not disburse or confirm the bank transaction."
              />
              {errors.confirmed ? <p className="mt-1 text-xs font-medium text-red-600">{errors.confirmed}</p> : null}
            </div>
          </>
        )}
        <Field label="Note" htmlFor="pay-update-note" hint="Optional.">
          <Textarea id="pay-update-note" rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
