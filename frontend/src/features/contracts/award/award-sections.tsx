"use client";

import { useState } from "react";
import { FileSignature, Globe, MailCheck } from "lucide-react";
import { Can } from "@/components/access/guards";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DescriptionList, Money, type DescriptionItem } from "@/components/ui/data-display";
import { THEAD_CLASS, TH_CLASS } from "@/components/ui/data-table";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { TextLink } from "@/components/ui/text-link";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { recordAwardPosting, recordNoaReceipt } from "@/lib/api/procurement-commands";
import { routes } from "@/config/routes";
import { cn } from "@/lib/cn";
import { compareAmounts, percentOf, subtractAmounts } from "@/lib/decimal";
import { formatDate, formatDateTime, formatMoney, formatPercent } from "@/lib/format";
import { nowIso, updateRecord } from "@/mock/actions";
import { supplierName } from "@/mock/directory";
import { BID_OUTCOME, TRACKED_ONLY } from "@/mock/modules/contracts/config";
import { savingsOf } from "@/mock/modules/contracts/logic";
import type { Award } from "@/mock/modules/contracts/types";
import { actorOf, useSession } from "@/mock/session";
import { NoaLetter } from "../letters";
import { PrintableSheet, PrintButton } from "../print";
import { notFuture } from "../shared";
import { manilaDate } from "@/mock/clock";

/** Anyone who takes part in the award step may open the award pages. */
export const AWARD_PERMISSIONS = ["award.decision.view", "award.recommendation.prepare", "award.conflict_check.record", "award.noa.issue"];

export function resolutionSeq(resolutionNo: string): string | undefined {
  return resolutionNo.match(/(\d{4}-\d{3})/)?.[1];
}

export function RecommendationPanel({ award }: { award: Award }) {
  const { can } = useSession();
  const savings = savingsOf(award.abc, award.amount);
  const supplier = supplierName(award.supplierId);

  const items: DescriptionItem[] = [
    { label: "Recommended bidder", value: can("supplier.record.view") ? <TextLink href={routes.supplier(award.supplierId)}>{supplier}</TextLink> : supplier },
    { label: "Calculated bid", value: <Money value={award.amount} className="font-semibold" /> },
    { label: "Approved Budget for the Contract", value: <Money value={award.abc} /> },
    {
      label: "Savings vs ABC",
      value: (
        <span className="tabular-nums">
          {formatMoney(savings.amount)} ({formatPercent(savings.percent)})
        </span>
      ),
    },
    { label: "Mode of procurement", value: award.modeLabel },
    { label: "Fund source", value: award.fundSource },
    { label: "BAC resolution", value: `${award.bacResolutionNo}, ${formatDate(award.bacResolutionDate)}` },
    { label: "Recommendation recorded", value: `${award.recommendedByName}, ${formatDateTime(award.recommendedAt)}` },
    { label: "Bid opening", value: award.openingDate ? formatDateTime(award.openingDate) : "—" },
    { label: "Post-qualification", value: `Completed ${formatDate(award.postQualification.completedAt)} · ${award.postQualification.leadName}` },
  ];

  if (award.approvedAt) {
    items.push({
      label: "HoPE decision",
      value: `Approved by ${award.approvedByName}, ${formatDateTime(award.approvedAt)}`,
      hint: award.decisionNote ?? "Approved as recommended by the BAC.",
    });
  }

  if (award.protest.status !== "pending") {
    items.push({
      label: "Protest or motion for reconsideration",
      value: award.protest.status === "resolved" ? `Resolved ${formatDate(award.protest.resolvedAt)}` : "None recorded",
      hint: award.protest.status === "resolved" ? award.protest.summary : undefined,
    });
  }

  items.push(
    { label: "Recommendation", value: <span className="leading-relaxed">{award.recommendation}</span>, span: 2 },
    { label: "Post-qualification result", value: <span className="leading-relaxed">{award.postQualification.summary}</span>, span: 2 },
  );

  return (
    <Card>
      <div className="space-y-5">
        {award.status === "declined" ? (
          <Alert tone="danger" title={`Not approved by ${award.declinedByName ?? "the HoPE"} on ${formatDate(award.declinedAt)}`}>
            {award.declineReason}
          </Alert>
        ) : null}
        {award.protest.status === "pending" ? (
          <Alert tone="warning" title="Protest pending">
            {award.protest.summary ?? "An unresolved protest suspends the award decision."}
          </Alert>
        ) : null}
        <DescriptionList columns={2} items={items} />
      </div>
    </Card>
  );
}

export function BidComparison({ award }: { award: Award }) {
  const ranked = [...award.bids].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));

  if (ranked.length === 0) {
    return (
      <Card>
        <p className="text-sm text-slate-600">The bid comparison comes from the evaluation record, which your role does not open. The award gates and the BAC resolution are shown under Recommendation.</p>
      </Card>
    );
  }

  return (
    <Card padded={false} className="overflow-hidden">
      <p className="px-4 py-3.5 text-sm text-slate-600">
        Amounts are shown because the bids were opened at the authorised opening on {award.openingDate ? formatDateTime(award.openingDate) : "the scheduled date"}. Calculated amounts include the
        BAC&apos;s arithmetic corrections.
      </p>
      <div className="overflow-x-auto border-t border-slate-100 scroll-thin">
        <table className="min-w-full text-sm">
          <thead className={THEAD_CLASS}>
            <tr>
              <th scope="col" className={TH_CLASS}>
                Rank
              </th>
              <th scope="col" className={TH_CLASS}>
                Bidder
              </th>
              <th scope="col" className={cn(TH_CLASS, "text-right")}>
                As read
              </th>
              <th scope="col" className={cn(TH_CLASS, "text-right")}>
                Calculated
              </th>
              <th scope="col" className={TH_CLASS}>
                Against the ABC
              </th>
              <th scope="col" className={TH_CLASS}>
                Result
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {ranked.map((bid) => {
              const share = percentOf(bid.calculatedAmount, award.abc);
              const corrected = compareAmounts(bid.bidAmount, bid.calculatedAmount) !== 0;

              return (
                <tr key={bid.supplierId}>
                  <td className="px-4 py-3 font-medium tabular-nums text-slate-900">{bid.rank ?? "—"}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{supplierName(bid.supplierId)}</p>
                    {bid.note ? <p className="text-xs text-slate-500">{bid.note}</p> : null}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-700">{formatMoney(bid.bidAmount)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums text-slate-900">
                    {formatMoney(bid.calculatedAmount)}
                    {corrected ? <span className="block text-xs font-normal text-slate-500">Corrected {formatMoney(subtractAmounts(bid.calculatedAmount, bid.bidAmount))}</span> : null}
                  </td>
                  <td className="min-w-44 px-4 py-3">
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                      <div className="h-full animate-grow-x rounded-full bg-slate-400" style={{ width: `${Math.min(100, share)}%` }} />
                    </div>
                    <p className="mt-1 text-xs tabular-nums text-slate-500">{formatPercent(share)} of the ABC</p>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge label={BID_OUTCOME[bid.outcome].label} tone={BID_OUTCOME[bid.outcome].tone} />
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="border-t border-slate-200 bg-slate-50/70">
            <tr>
              <td className="px-4 py-2.5" />
              <td className="px-4 py-2.5 font-medium text-slate-700">Approved Budget for the Contract</td>
              <td className="px-4 py-2.5" />
              <td className="whitespace-nowrap px-4 py-2.5 text-right font-semibold tabular-nums text-slate-900">{formatMoney(award.abc)}</td>
              <td className="px-4 py-2.5 text-xs text-slate-500" colSpan={2}>
                Ceiling — no award above the ABC
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </Card>
  );
}

export function NoaPanel({ award }: { award: Award }) {
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [postingOpen, setPostingOpen] = useState(false);

  if (award.status === "recommended" || award.status === "declined") {
    return (
      <Card>
        <EmptyState
          icon={FileSignature}
          title={award.status === "declined" ? "No Notice of Award" : "Notice of Award not yet available"}
          description={award.status === "declined" ? "The award was not approved, so no Notice of Award is issued." : "The Notice of Award is generated after the HoPE approves the award."}
          compact
        />
      </Card>
    );
  }

  if (award.status === "approved") {
    return (
      <div className="space-y-4">
        <Alert variant="provisional" title="Draft preview">
          The NOA number and date are assigned when the HoPE issues the Notice.
        </Alert>
        <PrintableSheet watermark="Draft">
          <NoaLetter award={award} />
        </PrintableSheet>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="text-sm text-slate-600">
              <p className="font-semibold tabular-nums text-slate-900">{award.noaNo}</p>
              <p>
                Issued {formatDateTime(award.noaIssuedAt)} by {award.noaIssuedByName}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {!award.noaReceivedAt ? (
                <Can anyOf={["award.resolution.record", "award.noa.issue"]}>
                  <Button size="sm" variant="secondary" icon={MailCheck} onClick={() => setReceiptOpen(true)}>
                    Record supplier&apos;s receipt
                  </Button>
                </Can>
              ) : null}
              {!award.philgepsNotice ? (
                <Can anyOf={["award.resolution.record"]}>
                  <Button size="sm" variant="secondary" icon={Globe} onClick={() => setPostingOpen(true)}>
                    Record PhilGEPS posting
                  </Button>
                </Can>
              ) : null}
              <PrintButton label="Print NOA" />
            </div>
          </div>
          <DescriptionList
            columns={2}
            items={[
              {
                label: "Supplier's receipt (conforme)",
                value: award.noaReceivedAt ? `${award.noaReceivedBy}, ${formatDate(award.noaReceivedAt)}` : "Not yet recorded",
                hint: TRACKED_ONLY,
              },
              {
                label: "PhilGEPS award notice",
                value: award.philgepsNotice ? `${award.philgepsNotice.reference}, ${formatDate(award.philgepsNotice.recordedAt)}` : "Not yet recorded",
                hint: TRACKED_ONLY,
              },
            ]}
          />
        </div>
      </Card>
      <PrintableSheet>
        <NoaLetter award={award} />
      </PrintableSheet>
      {receiptOpen ? <ReceiptModal award={award} onClose={() => setReceiptOpen(false)} /> : null}
      {postingOpen ? <PostingModal award={award} onClose={() => setPostingOpen(false)} /> : null}
    </div>
  );
}

function ReceiptModal({ award, onClose }: { award: Award; onClose: () => void }) {
  const toast = useToast();
  const { user } = useSession();
  const [receivedBy, setReceivedBy] = useState("");
  const [date, setDate] = useState("");
  const [errors, setErrors] = useState<{ by?: string; date?: string }>({});

  function submit() {
    if (!user) return;

    const next: typeof errors = {};

    if (receivedBy.trim().length < 5) next.by = "Enter the name and position of the person who signed the conforme.";
    if (!notFuture(date) || (award.noaIssuedAt && date < manilaDate(award.noaIssuedAt))) next.date = "Enter a date on or after the NOA date and not in the future.";

    setErrors(next);

    if (Object.keys(next).length > 0) return;

    if (PROCUREMENT_FROM_API) {
      void recordNoaReceipt(award.id, receivedBy.trim(), date).then((outcome) => {
        if (!outcome.ok) {
          setErrors({ date: outcome.error });
          return;
        }

        toast.success("Receipt recorded", "The supplier's receipt of the Notice of Award is on record.");
        onClose();
      });
      return;
    }

    updateRecord<Award>("awards", award.id, { noaReceivedAt: date, noaReceivedBy: receivedBy.trim() }, actorOf(user), `Recorded receipt of ${award.noaNo}`, {
      historyAction: "Recorded supplier's receipt of the Notice of Award",
    });
    toast.success("Receipt recorded", "The contract signing period runs from this date.");
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Record supplier's receipt of the NOA"
      description="Record the conforme signed by the supplier. The system does not send the Notice; staff do."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit}>Record receipt</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Received by (name and position)" required error={errors.by}>
          <Input value={receivedBy} invalid={Boolean(errors.by)} placeholder="e.g. Maricel Obien, Proprietor" onChange={(event) => setReceivedBy(event.target.value)} />
        </Field>
        <Field label="Date received" required error={errors.date}>
          <Input type="date" value={date} invalid={Boolean(errors.date)} onChange={(event) => setDate(event.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function PostingModal({ award, onClose }: { award: Award; onClose: () => void }) {
  const toast = useToast();
  const { user } = useSession();
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit() {
    if (!user) return;

    if (reference.trim().length < 6) {
      setError("Enter the posting reference shown on PhilGEPS.");
      return;
    }

    if (PROCUREMENT_FROM_API) {
      void recordAwardPosting(award.id, reference.trim()).then((outcome) => {
        if (!outcome.ok) {
          setError(outcome.error);
          return;
        }

        toast.success("Posting reference recorded", "Recorded by staff — the system did not post anything to PhilGEPS.");
        onClose();
      });
      return;
    }

    updateRecord<Award>(
      "awards",
      award.id,
      { philgepsNotice: { reference: reference.trim(), recordedAt: nowIso(), recordedByName: user.name } },
      actorOf(user),
      `Recorded PhilGEPS award notice reference for ${award.noaNo}`,
      { historyAction: "Recorded PhilGEPS award notice reference" },
    );
    toast.success("Posting reference recorded", "Recorded by staff — the system did not post anything to PhilGEPS.");
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Record PhilGEPS award notice"
      description="Staff post the award notice on PhilGEPS. Record the reference here for traceability."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit}>Record reference</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Alert tone="info" title={TRACKED_ONLY}>
          The system does not connect to PhilGEPS. This only records the reference that staff obtained after posting.
        </Alert>
        <Field label="PhilGEPS reference" required error={error}>
          <Input value={reference} invalid={Boolean(error)} placeholder="e.g. PhilGEPS award notice ref. 2026-09-0512" onChange={(event) => setReference(event.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
