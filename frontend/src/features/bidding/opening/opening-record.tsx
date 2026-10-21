"use client";

import { useState } from "react";
import { FileClock, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DescriptionList, Money } from "@/components/ui/data-display";
import { THEAD_CLASS, TH_CLASS } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { supersedeOpeningRecord } from "@/lib/api/procurement-commands";
import { cn } from "@/lib/cn";
import { percentOf } from "@/lib/decimal";
import { formatDateTime, formatMoney } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { supplierName } from "@/mock/directory";
import { openingRoster, presentCount } from "@/mock/modules/bidding/rules";
import type { BidOpening } from "@/mock/modules/bidding/types";
import { actorOf, useSession } from "@/mock/session";
import { patchBiddingRecord } from "../store-ops";

function SupersedeForm({ opening, onClose }: { opening: BidOpening; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const readings = opening.readings ?? [];
  const [submissionId, setSubmissionId] = useState(readings[0]?.submissionId ?? "");
  const [remark, setRemark] = useState(readings[0]?.remarks ?? "");
  // Connected mode: the backend corrects a misread amount, never a remark.
  const [amount, setAmount] = useState(readings[0]?.amountAsRead ?? "");
  const connected = PROCUREMENT_FROM_API;
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<{ remark?: string; reason?: string }>({});

  async function save() {
    const nextErrors: typeof errors = {};

    if (connected) {
      if (!/^d+(.d{1,2})?$/.test(amount.trim())) nextErrors.remark = "Enter the amount as it should have been read, for example 4650000.00.";
    } else if (remark.trim().length < 5) nextErrors.remark = "Describe the corrected entry (at least 5 characters).";
    if (reason.trim().length < 10) nextErrors.reason = "Explain why the record must be corrected (at least 10 characters).";

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    if (!user) {
      return;
    }

    const version = (opening.recordVersion ?? 1) + 1;

    if (connected) {
      const outcome = await supersedeOpeningRecord(opening.activityId, { [submissionId]: amount.trim() }, reason.trim());

      if (!outcome.ok) {
        setErrors({ reason: outcome.error });
        return;
      }

      toast.success(`Opening record version ${version} issued`, "The earlier version is preserved in the supersession history.");
      onClose();
      return;
    }

    patchBiddingRecord<BidOpening>(
      "bidOpenings",
      opening.id,
      {
        readings: readings.map((reading) => (reading.submissionId === submissionId ? { ...reading, remarks: remark.trim() } : reading)),
        recordVersion: version,
        supersessions: [...(opening.supersessions ?? []), { id: newId("sup"), version, at: nowIso(), by: user.name, reason: reason.trim() }],
      },
      actorOf(user),
      `Opening record superseded (version ${version}): ${opening.activityRef}`,
      { historyAction: `Opening record superseded — version ${version} replaces version ${version - 1}`, reason: reason.trim(), auditAction: "bidding.opening.supersede_record" },
    );
    toast.success(`Opening record version ${version} issued`, "The earlier version is preserved in the supersession history.");
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Correct the opening record"
      description={
        connected
          ? "A correction never overwrites the original: it issues a new version of the record with the corrected amount as read and the reason, and keeps the earlier version."
          : "A correction never overwrites the original: it issues a new version of the record with the reason, and keeps the earlier version in the history. Amounts as read cannot be changed here."
      }
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()}>Issue corrected version</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Entry to correct" htmlFor="supersede-entry">
          <Select
            id="supersede-entry"
            value={submissionId}
            onChange={(event) => {
              setSubmissionId(event.target.value);
              setRemark(readings.find((reading) => reading.submissionId === event.target.value)?.remarks ?? "");
              setAmount(readings.find((reading) => reading.submissionId === event.target.value)?.amountAsRead ?? "");
            }}
            options={readings.map((reading) => ({ value: reading.submissionId, label: `${supplierName(reading.supplierId)} — ${reading.receiptNo}` }))}
          />
        </Field>
        {connected ? (
          <Field label="Corrected amount as read" htmlFor="supersede-amount" required error={errors.remark}>
            <Input
              id="supersede-amount"
              inputMode="decimal"
              value={amount}
              invalid={Boolean(errors.remark)}
              onChange={(event) => {
                setAmount(event.target.value);
                setErrors((current) => ({ ...current, remark: undefined }));
              }}
            />
          </Field>
        ) : (
          <Field label="Corrected remark" htmlFor="supersede-remark" required error={errors.remark}>
            <Textarea
              id="supersede-remark"
              rows={2}
              value={remark}
              invalid={Boolean(errors.remark)}
              onChange={(event) => {
                setRemark(event.target.value);
                setErrors((current) => ({ ...current, remark: undefined }));
              }}
            />
          </Field>
        )}
        <Field label="Reason for the correction" htmlFor="supersede-reason" required error={errors.reason}>
          <Textarea
            id="supersede-reason"
            rows={3}
            value={reason}
            invalid={Boolean(errors.reason)}
            placeholder="Recorded in the audit trail."
            onChange={(event) => {
              setReason(event.target.value);
              setErrors((current) => ({ ...current, reason: undefined }));
            }}
          />
        </Field>
      </div>
    </Modal>
  );
}

/** BID-05: the controlled Bid Opening record (amounts as read). */
export function OpeningRecord({ opening, canSupersede }: { opening: BidOpening; canSupersede: boolean }) {
  const [correcting, setCorrecting] = useState(false);
  const readings = opening.readings ?? [];
  const present = presentCount(opening);

  if (opening.status !== "opened") {
    return <EmptyState icon={FileClock} title="No opening record yet" description="The Bid Opening record is created by the authorised opening. Until then every amount stays sealed." />;
  }

  return (
    <div id="opening-record" className="space-y-6">
      <Card
        title={`Bid Opening record — version ${opening.recordVersion ?? 1}`}
        description="Amounts as read at the opening, in order of submission."
        padded={false}
        actions={
          <>
            <Button size="sm" variant="ghost" icon={Printer} onClick={() => window.print()} className="no-print">
              Print
            </Button>
            {canSupersede ? (
              <Button size="sm" variant="secondary" onClick={() => setCorrecting(true)} className="no-print">
                Correct by supersession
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
                  #
                </th>
                <th scope="col" className={TH_CLASS}>
                  Bidder
                </th>
                <th scope="col" className={TH_CLASS}>
                  Receipt
                </th>
                <th scope="col" className={cn(TH_CLASS, "hidden md:table-cell")}>
                  Bid security
                </th>
                <th scope="col" className={cn(TH_CLASS, "text-right")}>
                  Amount as read
                </th>
                <th scope="col" className={cn(TH_CLASS, "hidden text-right sm:table-cell")}>
                  % of ABC
                </th>
                <th scope="col" className={cn(TH_CLASS, "hidden lg:table-cell")}>
                  Remarks
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {readings.map((reading, index) => (
                <tr key={reading.submissionId}>
                  <td className="px-4 py-3 text-slate-500 tabular-nums">{index + 1}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{supplierName(reading.supplierId)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-slate-700">{reading.receiptNo}</td>
                  <td className="hidden px-4 py-3 text-xs text-slate-600 md:table-cell">
                    {reading.bidSecurity ? `${reading.bidSecurity.form}${reading.bidSecurity.form.toLowerCase().includes("declaration") ? "" : ` · ${formatMoney(reading.bidSecurity.amount)}`}` : "Not required"}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-slate-900">
                    <Money value={reading.amountAsRead} />
                  </td>
                  <td className="hidden px-4 py-3 text-right text-slate-600 tabular-nums sm:table-cell">{percentOf(reading.amountAsRead, opening.abc).toFixed(2)}%</td>
                  <td className="hidden px-4 py-3 text-xs text-slate-600 lg:table-cell">{reading.remarks ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="border-t border-slate-100 px-5 py-4">
          <DescriptionList
            columns={3}
            items={[
              { label: "Approved budget (ABC)", value: <Money value={opening.abc} /> },
              { label: "Opened", value: formatDateTime(opening.openedAt), hint: `by ${opening.openedBy ?? "—"} (identity re-confirmed)` },
              { label: "Quorum", value: `${present} of ${openingRoster(opening).length} BAC members present` },
              { label: "Observers", value: opening.observers.length > 0 ? opening.observers.map((observer) => observer.name).join(", ") : "None recorded" },
              { label: "Video evidence", value: opening.video.reference ?? "Not recorded" },
              { label: "Intake closed", value: formatDateTime(opening.intakeClosedAt), hint: `${opening.receivedCount ?? readings.length} submission(s) frozen` },
            ]}
          />
        </div>
      </Card>

      {(opening.supersessions ?? []).length > 0 ? (
        <Card title="Supersession history" description="Every correction is a new version with its reason; earlier versions are preserved.">
          <ul className="divide-y divide-slate-100">
            {(opening.supersessions ?? []).map((item) => (
              <li key={item.id} className="py-3 text-sm first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-slate-900">Version {item.version}</span>
                  <span className="text-xs text-slate-500">
                    {formatDateTime(item.at)} · {item.by}
                  </span>
                </div>
                <p className="mt-1 text-slate-700">“{item.reason}”</p>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {correcting ? <SupersedeForm opening={opening} onClose={() => setCorrecting(false)} /> : null}
    </div>
  );
}
