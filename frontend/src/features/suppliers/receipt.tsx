"use client";

import { Lock, Printer } from "lucide-react";
import { BrandMark } from "@/components/shell/brand";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { Tone } from "@/mock/types";

export interface ReceiptView {
  receiptNo: string;
  receiptHash?: string;
  submittedAt: string;
  activityRef: string;
  activityTitle: string;
  supplierName: string;
  supplierTin?: string;
  submittedBy?: string;
  documentsCount?: number;
  bidSecurity?: { form: string; amount: string } | null;
  openingAt?: string;
  statusLabel?: string;
  statusTone?: Tone;
}

/** Printing shows only the receipt, not the portal around it. */
function PrintStyles() {
  return (
    <style>{`@media print {
  body * { visibility: hidden !important; }
  .bpms-print-area, .bpms-print-area * { visibility: visible !important; }
  .bpms-print-area { position: fixed; inset: 0; margin: 0; padding: 32px; background: #fff; border: 0 !important; box-shadow: none !important; }
  .bpms-print-area .no-print { display: none !important; }
}`}</style>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 text-sm text-slate-900">{children}</dd>
    </div>
  );
}

/** Submission receipt: timestamp, reference and SHA-256 hash (docs/06 SUP-08). */
export function SubmissionReceipt({ receipt, printable = true }: { receipt: ReceiptView; printable?: boolean }) {
  return (
    <div className="bpms-print-area rounded-2xl border border-slate-200 bg-white shadow-card">
      {printable ? <PrintStyles /> : null}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 px-6 py-5">
        <div>
          <BrandMark subtitle="Supplier Portal" />
          <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">Bid submission receipt</p>
          <p className="mt-0.5 text-xl font-semibold tabular-nums tracking-tight text-slate-900">{receipt.receiptNo}</p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <StatusBadge label={receipt.statusLabel ?? "Sealed"} tone={receipt.statusTone ?? "brand"} size="md" />
          {printable ? (
            <Button className="no-print" variant="secondary" size="sm" icon={Printer} onClick={() => window.print()}>
              Print receipt
            </Button>
          ) : null}
        </div>
      </div>

      <dl className="grid gap-5 px-6 py-5 sm:grid-cols-2">
        <Fact label="Procurement">
          <span className="font-medium">{receipt.activityRef}</span>
          <span className="mt-0.5 block text-slate-600">{receipt.activityTitle}</span>
        </Fact>
        <Fact label="Bidder">
          <span className="font-medium">{receipt.supplierName}</span>
          {receipt.supplierTin ? <span className="mt-0.5 block text-slate-600">TIN {receipt.supplierTin}</span> : null}
        </Fact>
        <Fact label="Received">{formatDateTime(receipt.submittedAt)} (Philippine Standard Time)</Fact>
        {receipt.submittedBy ? <Fact label="Submitted by">{receipt.submittedBy}</Fact> : null}
        {receipt.documentsCount !== undefined ? <Fact label="Files in the sealed package">{receipt.documentsCount}</Fact> : null}
        {receipt.bidSecurity !== undefined ? (
          <Fact label="Bid security">
            {receipt.bidSecurity ? (
              <>
                {receipt.bidSecurity.form}
                {Number(receipt.bidSecurity.amount) > 0 ? <span className="block text-slate-600">{formatMoney(receipt.bidSecurity.amount)}</span> : null}
              </>
            ) : (
              "None recorded"
            )}
          </Fact>
        ) : null}
        {receipt.openingAt ? <Fact label="Scheduled opening">{formatDateTime(receipt.openingAt)}</Fact> : null}
      </dl>

      <div className="px-6 pb-5">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Receipt hash (SHA-256)</p>
        <p className="mt-1 break-all rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs leading-relaxed text-slate-800">{receipt.receiptHash ?? "—"}</p>
      </div>

      <div className="flex items-start gap-2.5 rounded-b-2xl border-t border-slate-100 bg-slate-50/70 px-6 py-4 text-xs text-slate-600">
        <Lock className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden />
        <p>
          The bid was sealed on submission. Its contents, including the bid amount, cannot be read by anyone — BRHMC staff and administrators included — until the authorised bid opening. After the
          deadline the submission cannot be replaced or changed. Keep this receipt: the hash lets you verify that the package opened is the one you submitted.
        </p>
      </div>
    </div>
  );
}
