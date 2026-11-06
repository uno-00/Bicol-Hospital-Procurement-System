"use client";

import { Inbox, LockKeyhole } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Money } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { formatDateTime, formatMoney } from "@/lib/format";
import { supplierName } from "@/mock/directory";
import type { BidSubmission } from "@/mock/modules/bidding/types";
import { submissionWorkflow } from "@/mock/modules/bidding/workflows";
import { stateMeta } from "@/mock/workflow";
import { ReceiptHash, SealedAmount, SEALED_TOOLTIP, SupplierLabel } from "../ui";

function securityLabel(security: BidSubmission["bidSecurity"]): string {
  if (!security) {
    return "None stated";
  }

  return security.form.toLowerCase().includes("declaration") ? security.form : `${security.form} · ${formatMoney(security.amount)}`;
}

/**
 * Submission monitor (BID-02): metadata only. Amounts appear only after the
 * authorised opening, and only to holders of bid-access permission.
 */
export function SubmissionsTable({ submissions, canSeeMetadata, canSeeContents }: { submissions: BidSubmission[]; canSeeMetadata: boolean; canSeeContents: boolean }) {
  if (!canSeeMetadata) {
    const active = submissions.filter((item) => item.status !== "withdrawn");

    return (
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <EmptyState
          icon={LockKeyhole}
          title={`${active.length} submission${active.length === 1 ? "" : "s"} received`}
          description="Submission details (supplier, time, receipt and bid security) are visible to the BAC Secretariat, the BAC and the TWG. Bid amounts stay sealed for everyone until the authorised opening."
          compact
        />
      </div>
    );
  }

  const statuses = Array.from(new Set(submissions.map((item) => item.status)));

  const columns: Column<BidSubmission>[] = [
    {
      key: "supplier",
      header: "Supplier",
      sortValue: (item) => supplierName(item.supplierId),
      cell: (item) => (
        <div className="min-w-44">
          <SupplierLabel supplierId={item.supplierId} />
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      sortValue: (item) => item.status,
      cell: (item) => {
        const meta = stateMeta(submissionWorkflow, item.status);

        return <StatusBadge label={meta.label} tone={meta.tone} />;
      },
    },
    {
      key: "submitted",
      header: "Submitted",
      sortValue: (item) => item.submittedAt,
      cell: (item) => (
        <div className="whitespace-nowrap text-xs">
          <p className="text-slate-600">{formatDateTime(item.submittedAt)}</p>
          <p className="text-slate-500">
            {item.documentsCount} {item.documentsCount === 1 ? "file" : "files"}
          </p>
        </div>
      ),
    },
    {
      key: "receipt",
      header: "Receipt",
      sortValue: (item) => item.receiptNo,
      cell: (item) => (
        <div className="space-y-1">
          <p className="whitespace-nowrap text-xs tabular-nums text-slate-800">{item.receiptNo}</p>
          <ReceiptHash hash={item.receiptHash} />
        </div>
      ),
    },
    { key: "security", header: "Bid security", cell: (item) => <span className="text-xs text-slate-600">{item.sealed ? "Sealed" : securityLabel(item.bidSecurity)}</span>, hideBelow: "xl" },
    {
      key: "amount",
      header: (
        <span className="inline-flex items-center gap-1" title={SEALED_TOOLTIP}>
          Bid amount
        </span>
      ),
      align: "right",
      cell: (item) => {
        if (item.status === "withdrawn") {
          return <span className="text-xs text-slate-500">Returned unopened</span>;
        }

        if (item.sealed || item.bidAmount === undefined) {
          return <SealedAmount compact />;
        }

        return canSeeContents ? <Money value={item.bidAmount} className="font-medium text-slate-900" /> : <span className="text-xs text-slate-500">See opening record</span>;
      },
    },
  ];

  const filters: TableFilter<BidSubmission>[] = [
    { key: "status", label: "Status", options: statuses.map((value) => ({ value, label: stateMeta(submissionWorkflow, value).label })), predicate: (item, value) => item.status === value },
  ];

  if (submissions.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white">
        <EmptyState icon={Inbox} title="No submissions yet" description="Sealed bids submitted through the Supplier Portal appear here with their receipt number and hash. Amounts are never shown before the authorised opening." />
      </div>
    );
  }

  return (
    <DataTable
      rows={submissions}
      columns={columns}
      rowKey={(item) => item.id}
      searchText={(item) => `${supplierName(item.supplierId)} ${item.receiptNo} ${item.receiptHash}`}
      searchPlaceholder="Search supplier, receipt or hash…"
      filters={filters}
      initialSort={{ key: "submitted", direction: "asc" }}
      caption="Sealed bid submissions"
      emptyTitle="No submissions"
    />
  );
}
