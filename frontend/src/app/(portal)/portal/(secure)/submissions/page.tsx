"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useRef, useState } from "react";
import { Eye, Gavel, Lock, Receipt, Search } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { RefCode } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { shortHash } from "@/features/suppliers/labels";
import { useOpportunities } from "@/features/suppliers/opportunities";
import { RequirePortalPermission, usePortal } from "@/features/suppliers/portal";
import { SubmissionReceipt } from "@/features/suppliers/receipt";
import { receiptsForSupplier, type ReceiptRow } from "@/features/suppliers/receipts";
import { cn } from "@/lib/cn";
import { formatDateTime, formatMoney } from "@/lib/format";
import { useCollection } from "@/mock/hooks";
import type { BidSubmissionRecord, SupplierParticipation, SupplierProfile } from "@/mock/modules/suppliers/types";

function submittedByOf(row: ReceiptRow): string | undefined {
  const entry = row.submission?.history[0] ?? row.participation?.history.find((candidate) => candidate.action.startsWith("Sealed bid submitted"));

  return entry ? `${entry.actorName}${entry.actorRole ? `, ${entry.actorRole}` : ""}` : undefined;
}

function ReceiptViewer({ row, profile, published }: { row: ReceiptRow; profile: SupplierProfile; published: boolean }) {
  return (
    <div className="space-y-4">
      <SubmissionReceipt
        receipt={{
          receiptNo: row.receiptNo,
          receiptHash: row.receiptHash,
          submittedAt: row.submittedAt,
          activityRef: row.activityRef,
          activityTitle: row.title,
          supplierName: profile.name,
          supplierTin: profile.tin,
          submittedBy: submittedByOf(row),
          documentsCount: row.documentsCount,
          bidSecurity: row.bidSecurity,
          openingAt: row.openingAt,
          statusLabel: row.statusLabel,
          statusTone: row.statusTone,
        }}
      />
      {row.bidAmount ? (
        <Alert tone="info" icon={Gavel} title="Your bid as read at the opening">
          <span className="font-semibold tabular-nums">{formatMoney(row.bidAmount)}</span>
        </Alert>
      ) : null}
      {row.outcome ? (
        <Card title="Outcome">
          <p className="text-sm text-slate-700">{row.outcome}</p>
        </Card>
      ) : null}
      {published ? (
        <LinkButton href={routes.portalOpportunity(row.activityId)} variant="secondary" icon={Search}>
          Open the opportunity
        </LinkButton>
      ) : null}
    </div>
  );
}

function SubmissionsBody({ profile }: { profile: SupplierProfile }) {
  const params = useSearchParams();
  const submissions = useCollection<BidSubmissionRecord>("bidSubmissions");
  const participations = useCollection<SupplierParticipation>("supplierParticipations");
  const opportunities = useOpportunities();
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const viewerRef = useRef<HTMLDivElement>(null);

  const rows = useMemo(() => receiptsForSupplier(submissions, participations, profile.id), [submissions, participations, profile.id]);
  const published = useMemo(() => new Set(opportunities.map((opportunity) => opportunity.activityId)), [opportunities]);
  const target = selectedKey ?? params.get("receipt");
  const selected = rows.find((row) => row.key === target || row.receiptNo === target) ?? rows[0];

  const sealed = rows.filter((row) => row.sealed).length;
  const opened = rows.filter((row) => !row.sealed && row.submission?.status !== "withdrawn" && !row.participation?.outcome?.startsWith("Awarded")).length;
  const awarded = rows.filter((row) => row.participation?.status === "awarded").length;
  const statuses = Array.from(new Set(rows.map((row) => row.statusLabel))).sort();

  function view(row: ReceiptRow) {
    setSelectedKey(row.key);
    viewerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const columns: Column<ReceiptRow>[] = [
    {
      key: "procurement",
      header: "Procurement",
      sortValue: (row) => row.activityRef,
      cell: (row) => (
        <div className="min-w-60 max-w-md">
          <p className="font-medium text-slate-900">{row.title}</p>
          <p className="text-xs text-slate-500">
            <RefCode>{row.activityRef}</RefCode>
          </p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      sortValue: (row) => row.statusLabel,
      cell: (row) => (
        <span className="inline-flex items-center gap-1.5">
          {row.sealed ? <Lock className="size-3.5 text-slate-400" aria-label="Sealed" /> : null}
          <StatusBadge label={row.statusLabel} tone={row.statusTone} />
        </span>
      ),
    },
    {
      key: "receipt",
      header: "Receipt",
      sortValue: (row) => row.receiptNo,
      cell: (row) => (
        <div className="text-xs">
          <p className="font-medium text-slate-800">
            <RefCode>{row.receiptNo}</RefCode>
          </p>
          <p className="font-mono text-xs text-slate-500">{shortHash(row.receiptHash)}</p>
        </div>
      ),
    },
    { key: "submitted", header: "Submitted", sortValue: (row) => row.submittedAt, cell: (row) => <span className="whitespace-nowrap text-xs text-slate-600">{formatDateTime(row.submittedAt)}</span>, hideBelow: "md" },
    {
      key: "security",
      header: "Bid security",
      cell: (row) =>
        row.bidSecurity ? (
          <div className="text-xs">
            <p className="text-slate-700">{row.bidSecurity.form}</p>
            {Number(row.bidSecurity.amount) > 0 ? <p className="tabular-nums text-slate-500">{formatMoney(row.bidSecurity.amount)}</p> : null}
          </div>
        ) : (
          <span className="text-xs text-slate-500">{PROCUREMENT_FROM_API ? "Sealed with the bid" : row.bidSecurity === null ? "Not required" : "—"}</span>
        ),
      hideBelow: "xl",
    },
    {
      key: "action",
      header: "",
      align: "right",
      cell: (row) => (
        <Button size="xs" variant={selected?.key === row.key ? "primary" : "secondary"} icon={Eye} onClick={() => view(row)}>
          View receipt
        </Button>
      ),
    },
  ];

  const filters: TableFilter<ReceiptRow>[] = [
    { key: "status", label: "Status", options: statuses.map((value) => ({ value, label: value })), predicate: (row, value) => row.statusLabel === value },
    {
      key: "sealed",
      label: "Contents",
      options: [
        { value: "sealed", label: "Sealed — awaiting opening" },
        { value: "opened", label: "Opened or returned" },
      ],
      predicate: (row, value) => (value === "sealed" ? row.sealed : !row.sealed),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="My bids and receipts"
        description="Every sealed bid your company submitted, with its receipt number and SHA-256 hash."
        breadcrumbs={[{ label: "Dashboard", href: routes.portal }, { label: "My bids and receipts" }]}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Bids submitted" value={rows.length} tone="neutral" hint="All time, with receipts" />
        <StatCard label="Sealed — awaiting opening" value={sealed} tone="neutral" hint="Unreadable until the opening" />
        <StatCard label="Opened or evaluated" value={opened} tone="neutral" hint="Opened, evaluated or returned" />
        <StatCard label="Awarded" value={awarded} tone="neutral" hint="Notices of Award received" />
      </div>

      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(row) => row.key}
        searchText={(row) => `${row.activityRef} ${row.title} ${row.receiptNo} ${row.receiptHash ?? ""}`}
        searchPlaceholder="Search procurement, receipt no. or hash…"
        filters={filters}
        initialSort={{ key: "submitted", direction: "desc" }}
        emptyTitle="No bids submitted yet"
        emptyDescription={
          <>
            Receipts appear here after you submit a sealed bid.{" "}
            <Link href={routes.portalOpportunities} className="text-link">
              Browse opportunities
            </Link>
          </>
        }
        caption="Bid receipts"
      />

      <div ref={viewerRef} className={cn("scroll-mt-32 space-y-3", !selected && "hidden")}>
        {selected ? (
          <>
            <h2 className="text-base font-semibold text-slate-900">
              Receipt <RefCode>{selected.receiptNo}</RefCode>
            </h2>
            <ReceiptViewer row={selected} profile={profile} published={published.has(selected.activityId)} />
          </>
        ) : null}
      </div>
    </div>
  );
}

function SubmissionsContent() {
  const portal = usePortal();

  if (!portal.profile) {
    return <EmptyState icon={Receipt} title="Your supplier record could not be found" description="Sign out and sign in again. If the problem continues, contact the BAC Secretariat." />;
  }

  return (
    <Suspense fallback={null}>
      <SubmissionsBody profile={portal.profile} />
    </Suspense>
  );
}

export default function PortalSubmissionsPage() {
  return (
    <RequirePortalPermission anyOf={["portal.bid.view_own_receipt"]}>
      <SubmissionsContent />
    </RequirePortalPermission>
  );
}
