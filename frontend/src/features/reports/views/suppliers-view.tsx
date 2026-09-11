"use client";

import { useState } from "react";
import { BadgeCheck, CalendarClock, FileWarning, Users } from "lucide-react";
import { BarChartBasic, DonutChart } from "@/components/charts/charts";
import { MockBadge, StatusBadge } from "@/components/ui/badge";
import type { Column, TableFilter } from "@/components/ui/data-table";
import { Alert } from "@/components/ui/feedback";
import { StatCard } from "@/components/ui/stat-card";
import { Tabs } from "@/components/ui/tabs";
import { CHART_COLORS } from "@/components/ui/tone";
import { ExpiryBadge } from "@/components/workflow/documents";
import { formatDate } from "@/lib/format";
import { ChartCard, KpiGrid, PrintTable, ReportSection, ReportTable } from "../components";
import {
  COMPLIANCE_STATUS,
  DOCUMENT_VALIDITY,
  REGISTRATION_STATUS,
  type ComplianceStatus,
  type DocumentValidity,
  type SupplierComplianceResult,
  type SupplierDocumentRow,
  type SupplierRow,
} from "../compute/suppliers";

const COMPLIANCE_ORDER: ComplianceStatus[] = ["non_compliant", "not_eligible", "expiring", "incomplete", "compliant"];
const VALIDITY_ORDER: DocumentValidity[] = ["expired", "expiring", "rejected", "pending", "valid"];

function documentSummary(row: SupplierRow): string {
  const parts = [`${row.counts.valid} valid`];

  if (row.counts.expiring) parts.push(`${row.counts.expiring} expiring`);
  if (row.counts.expired) parts.push(`${row.counts.expired} expired`);
  if (row.counts.pending) parts.push(`${row.counts.pending} pending`);
  if (row.counts.rejected) parts.push(`${row.counts.rejected} rejected`);

  return parts.join(" · ");
}

const SUPPLIER_COLUMNS: Column<SupplierRow>[] = [
  {
    key: "supplier",
    header: "Supplier",
    sortValue: (row) => row.name,
    cell: (row) => (
      <div className="min-w-56">
        <p className="font-medium text-slate-900">{row.name}</p>
        <p className="text-xs text-slate-500">
          {row.category} · {row.city}
        </p>
      </div>
    ),
  },
  { key: "registration", header: "Registration", sortValue: (row) => row.registration, cell: (row) => <StatusBadge label={REGISTRATION_STATUS[row.registration].label} tone={REGISTRATION_STATUS[row.registration].tone} /> },
  { key: "compliance", header: "Compliance", sortValue: (row) => COMPLIANCE_ORDER.indexOf(row.compliance), cell: (row) => <StatusBadge label={COMPLIANCE_STATUS[row.compliance].label} tone={COMPLIANCE_STATUS[row.compliance].tone} /> },
  { key: "documents", header: "Documents", cell: (row) => <span className="text-xs text-slate-600">{documentSummary(row)}</span>, hideBelow: "lg" },
  { key: "nearest", header: "Next expiry", sortValue: (row) => row.nearestExpiry ?? "9999", cell: (row) => (row.nearestExpiry ? <ExpiryBadge expiresAt={row.nearestExpiry} /> : <span className="text-xs text-slate-400">—</span>), hideBelow: "md" },
  { key: "bids", header: "Bids", align: "right", sortValue: (row) => row.participations, cell: (row) => <span className="tabular-nums">{row.participations}</span> },
  { key: "awards", header: "Awards", align: "right", sortValue: (row) => row.awards, cell: (row) => <span className="tabular-nums">{row.awards}</span>, hideBelow: "sm" },
];

const DOCUMENT_COLUMNS: Column<SupplierDocumentRow>[] = [
  { key: "document", header: "Document", sortValue: (row) => row.name, cell: (row) => <span className="font-medium text-slate-900">{row.name}</span> },
  { key: "supplier", header: "Supplier", sortValue: (row) => row.supplierName, cell: (row) => row.supplierName, hideBelow: "md" },
  { key: "expires", header: "Expires", sortValue: (row) => row.expiresAt ?? "9999", cell: (row) => <span className="whitespace-nowrap">{row.expiresAt ? formatDate(row.expiresAt) : "No expiry"}</span> },
  {
    key: "validity",
    header: "Validity",
    sortValue: (row) => VALIDITY_ORDER.indexOf(row.validity),
    cell: (row) =>
      row.validity === "expiring" || row.validity === "expired" ? <ExpiryBadge expiresAt={row.expiresAt ?? undefined} /> : <StatusBadge label={DOCUMENT_VALIDITY[row.validity].label} tone={DOCUMENT_VALIDITY[row.validity].tone} />,
  },
];

export function SuppliersView({ data }: { data: SupplierComplianceResult }) {
  const [tab, setTab] = useState("suppliers");

  const supplierFilters: TableFilter<SupplierRow>[] = [
    { key: "compliance", label: "Compliance", options: COMPLIANCE_ORDER.map((value) => ({ value, label: COMPLIANCE_STATUS[value].label })), predicate: (row, value) => row.compliance === value },
    { key: "registration", label: "Registration", options: Object.entries(REGISTRATION_STATUS).map(([value, meta]) => ({ value, label: meta.label })), predicate: (row, value) => row.registration === value },
  ];

  const documentFilters: TableFilter<SupplierDocumentRow>[] = [
    { key: "validity", label: "Validity", options: VALIDITY_ORDER.map((value) => ({ value, label: DOCUMENT_VALIDITY[value].label })), predicate: (row, value) => row.validity === value },
    { key: "supplier", label: "Supplier", options: data.rows.map((row) => ({ value: row.id, label: row.tradeName })), predicate: (row, value) => row.supplierId === value },
  ];

  const attention = data.documents.filter((document) => document.validity === "expiring" || document.validity === "expired").length;

  return (
    <div className="space-y-6">
      <KpiGrid>
        <StatCard label="Suppliers in view" value={data.totals.suppliers} icon={Users} tone="brand" hint={`${data.totals.approved} approved registrations`} />
        <StatCard label="Fully compliant" value={data.totals.compliant} icon={BadgeCheck} tone="success" hint={`${data.totals.notEligible} suspended or blacklisted`} />
        <StatCard label="Expiring within 30 days" value={data.totals.expiring} icon={CalendarClock} tone={data.totals.expiring > 0 ? "warning" : "success"} hint="Documents to renew soon" />
        <StatCard label="Expired documents" value={data.totals.expired} icon={FileWarning} tone={data.totals.expired > 0 ? "danger" : "success"} hint={`${data.totals.pending} pending review or rejected`} />
      </KpiGrid>

      {data.source === "snapshot" ? (
        <Alert tone="neutral" title="Document data source">
          Compliance snapshot as at 11 Sep 2026 <MockBadge>Snapshot</MockBadge>. When the Supplier Management document register is populated, this report reads it
          instead. The 30-day expiry window is pending BRHMC confirmation.
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-5">
        <ChartCard
          className="lg:col-span-2"
          title="Document validity"
          description="Eligibility documents on file, as of today."
          legend={data.validity.map((segment) => ({ label: segment.name, value: String(segment.value), color: segment.color }))}
        >
          <DonutChart data={data.validity.filter((segment) => segment.value > 0)} height={200} centerValue={String(data.documents.length)} centerLabel="documents" />
        </ChartCard>
        <ChartCard className="lg:col-span-3" title="Bid participation" description="Bids submitted in the selected period, by supplier.">
          {data.participation.length > 0 ? (
            <BarChartBasic data={data.participation} xKey="supplier" series={[{ key: "bids", label: "Bids", color: CHART_COLORS.brand }]} horizontal height={Math.max(180, data.participation.length * 40)} />
          ) : (
            <p className="py-10 text-center text-sm text-slate-500">No bid participation in the selected period.</p>
          )}
        </ChartCard>
      </div>

      <ReportSection title="Register" description={attention > 0 ? `${attention} document${attention === 1 ? "" : "s"} need follow-up before they lapse or have already lapsed.` : "No documents need follow-up."}>
        <div className="print:hidden">
          <Tabs
            className="mb-4"
            value={tab}
            onChange={setTab}
            tabs={[
              { id: "suppliers", label: "Suppliers", count: data.rows.length },
              { id: "documents", label: "Documents", count: data.documents.length },
            ]}
          />
        </div>
        <div className={tab === "suppliers" ? "" : "hidden print:block"}>
          <ReportTable
            printTitle="Suppliers"
            rows={data.rows}
            columns={SUPPLIER_COLUMNS}
            rowKey={(row) => row.id}
            rowHref={(row) => row.href}
            searchText={(row) => `${row.name} ${row.tradeName} ${row.category} ${row.philgepsRef}`}
            searchPlaceholder="Search supplier, category or PhilGEPS number…"
            filters={supplierFilters}
            initialSort={{ key: "compliance", direction: "asc" }}
            emptyTitle="No suppliers in this view"
            emptyDescription="When an office is selected, only suppliers who bid on its procurements are listed."
            caption="Supplier compliance"
          />
        </div>
        <div className={tab === "documents" ? "print:hidden" : "hidden"}>
          <ReportTable
            printTitle="Documents"
            rows={data.documents}
            columns={DOCUMENT_COLUMNS}
            rowKey={(row) => row.id}
            rowHref={(row) => row.href}
            searchText={(row) => `${row.name} ${row.supplierName}`}
            searchPlaceholder="Search document or supplier…"
            filters={documentFilters}
            initialSort={{ key: "validity", direction: "asc" }}
            emptyTitle="No documents on file"
            caption="Supplier documents"
          />
        </div>
        <div className="mt-6 hidden print:block">
          <PrintTable title="Documents" columns={DOCUMENT_COLUMNS} rows={data.documents} rowKey={(row) => row.id} />
        </div>
      </ReportSection>
    </div>
  );
}
