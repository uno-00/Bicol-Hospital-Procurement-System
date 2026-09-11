"use client";

import { useMemo, useState } from "react";
import { ClipboardList, Clock, ExternalLink, UserCheck } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { StatusBadge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { ProgressBar } from "@/components/ui/feedback";
import { Drawer } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Segmented } from "@/components/ui/tabs";
import { routes } from "@/config/routes";
import { SampleValue } from "@/features/suppliers/disclosure";
import { DOCUMENT_STATE_META, supplierStatusMeta } from "@/features/suppliers/labels";
import { SupplierStatusPanel } from "@/features/suppliers/supplier-status-panel";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";
import { daysFromToday } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import { documentReadiness, REVIEW_TARGET_DAYS, type DocumentReadiness } from "@/mock/modules/suppliers/rules";
import type { SupplierProfile } from "@/mock/modules/suppliers/types";
import { canSeeOffice } from "@/mock/people";
import { useSession } from "@/mock/session";

type View = "awaiting" | "returned" | "rejected" | "all";

interface QueueRow {
  profile: SupplierProfile;
  readiness: DocumentReadiness;
  waitingDays: number;
}

const VIEWS: Array<{ id: View; label: string }> = [
  { id: "awaiting", label: "Awaiting review" },
  { id: "returned", label: "Returned" },
  { id: "rejected", label: "Rejected" },
  { id: "all", label: "All registrations" },
];

function inView(profile: SupplierProfile, view: View): boolean {
  if (view === "awaiting") return profile.status === "pending" || profile.status === "under_review";
  if (view === "returned") return profile.status === "returned";
  if (view === "rejected") return profile.status === "rejected";

  return true;
}

function ReviewDrawer({ row, onClose }: { row: QueueRow | null; onClose: () => void }) {
  if (!row) {
    return null;
  }

  const { profile, readiness } = row;
  const validated = readiness.valid.length + readiness.expiring.length;

  return (
    <Drawer
      open
      onClose={onClose}
      title={profile.name}
      description={`${profile.number} · ${profile.category}`}
      width="lg"
      footer={
        <LinkButton href={`${routes.supplier(profile.id)}?tab=documents`} variant="secondary" icon={ExternalLink}>
          Open the full record
        </LinkButton>
      }
    >
      <div className="space-y-6">
        <div className="rounded-xl border border-slate-200 p-4">
          <ProgressBar label="Documents validated" value={validated} max={readiness.total} showValue tone={validated === readiness.total ? "success" : "brand"} />
          <ul className="mt-4 divide-y divide-slate-100 text-sm">
            {readiness.items.map((item) => (
              <li key={item.requirement.code} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="block truncate text-slate-800">{item.requirement.shortLabel}</span>
                  {item.current ? (
                    <span className="block truncate text-xs text-slate-500">
                      {item.current.referenceNo}
                      {item.current.expiresAt ? ` · until ${formatDate(item.current.expiresAt)}` : ""}
                    </span>
                  ) : null}
                </span>
                <StatusBadge label={DOCUMENT_STATE_META[item.state].label} tone={DOCUMENT_STATE_META[item.state].tone} />
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-slate-500">Validate individual documents on the Documents tab of the full record.</p>
        </div>
        <SupplierStatusPanel profile={profile} />
      </div>
    </Drawer>
  );
}

function RegistrationsContent() {
  const { user } = useSession();
  const suppliers = useCollection<SupplierProfile>("suppliers");
  const [view, setView] = useState<View>("awaiting");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const allRows = useMemo<QueueRow[]>(() => {
    if (!user) {
      return [];
    }

    return suppliers
      .filter((profile) => canSeeOffice(user, profile.officeId))
      .map((profile) => ({ profile, readiness: documentReadiness(profile), waitingDays: Math.max(0, -daysFromToday(profile.resubmittedAt ?? profile.submittedAt)) }));
  }, [user, suppliers]);

  const rows = allRows.filter((row) => inView(row.profile, view));
  const selected = allRows.find((row) => row.profile.id === selectedId) ?? null;
  const awaiting = allRows.filter((row) => inView(row.profile, "awaiting"));
  const overdue = awaiting.filter((row) => row.waitingDays > REVIEW_TARGET_DAYS);
  const readyToDecide = awaiting.filter((row) => row.profile.status === "under_review" && row.readiness.pending.length === 0);

  const columns: Column<QueueRow>[] = [
    {
      key: "supplier",
      header: "Applicant",
      sortValue: (row) => row.profile.name,
      cell: (row) => (
        <div className="min-w-56">
          <p className="font-medium text-slate-900">{row.profile.name}</p>
          <p className="text-xs text-slate-500">
            {row.profile.number} · {row.profile.city}, {row.profile.province}
          </p>
        </div>
      ),
    },
    { key: "category", header: "Category", sortValue: (row) => row.profile.category, cell: (row) => row.profile.category, hideBelow: "lg" },
    {
      key: "submitted",
      header: "Submitted",
      sortValue: (row) => row.profile.resubmittedAt ?? row.profile.submittedAt,
      cell: (row) => (
        <div className="whitespace-nowrap text-xs">
          <p className="text-slate-700">{formatDate(row.profile.resubmittedAt ?? row.profile.submittedAt)}</p>
          {inView(row.profile, "awaiting") ? (
            <p className={cn("font-medium", row.waitingDays > REVIEW_TARGET_DAYS ? "text-rose-700" : "text-slate-500")}>
              {row.waitingDays === 0 ? "Today" : `${row.waitingDays} day${row.waitingDays === 1 ? "" : "s"} waiting`}
            </p>
          ) : null}
          {row.profile.resubmittedAt ? <p className="text-slate-500">Resubmitted</p> : null}
        </div>
      ),
      hideBelow: "md",
    },
    {
      key: "status",
      header: "Status",
      sortValue: (row) => supplierStatusMeta(row.profile.status).label,
      cell: (row) => <StatusBadge label={supplierStatusMeta(row.profile.status).label} tone={supplierStatusMeta(row.profile.status).tone} />,
    },
    {
      key: "documents",
      header: "Documents",
      sortValue: (row) => row.readiness.valid.length + row.readiness.expiring.length,
      cell: (row) => {
        const validated = row.readiness.valid.length + row.readiness.expiring.length;
        const problems = row.readiness.missing.length + row.readiness.expired.length + row.readiness.needsCorrection.length;

        return (
          <div className="w-40">
            <ProgressBar value={validated} max={row.readiness.total} tone={problems > 0 ? "warning" : validated === row.readiness.total ? "success" : "brand"} />
            <p className="mt-1 text-xs text-slate-500">
              {validated}/{row.readiness.total} validated
              {problems > 0 ? <span className="text-rose-700"> · {problems} to fix</span> : row.readiness.pending.length > 0 ? ` · ${row.readiness.pending.length} to check` : ""}
            </p>
          </div>
        );
      },
      hideBelow: "sm",
    },
    {
      key: "action",
      header: "",
      align: "right",
      cell: (row) => (
        <Button
          size="xs"
          variant={inView(row.profile, "awaiting") ? "primary" : "secondary"}
          icon={ClipboardList}
          onClick={(event) => {
            event.stopPropagation();
            setSelectedId(row.profile.id);
          }}
        >
          {inView(row.profile, "awaiting") ? "Review" : "Details"}
        </Button>
      ),
    },
  ];

  const categories = Array.from(new Set(rows.map((row) => row.profile.category))).sort();
  const filters: TableFilter<QueueRow>[] = [
    { key: "category", label: "Category", options: categories.map((value) => ({ value, label: value })), predicate: (row, value) => row.profile.category === value },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Registration reviews"
        description="Validate each document, then approve, return for correction, or reject. Suppliers see every decision and reason in the portal."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Supplier registry", href: routes.suppliers }, { label: "Registration reviews" }]}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Awaiting review" value={awaiting.length} icon={UserCheck} tone="info" hint="Pending and under review" />
        <StatCard label="Ready for a decision" value={readyToDecide.length} icon={ClipboardList} tone="brand" hint="Under review, all documents checked" />
        <StatCard
          label="Past the review target"
          value={overdue.length}
          icon={Clock}
          tone={overdue.length > 0 ? "danger" : "success"}
          hint={
            <SampleValue>
              Target {REVIEW_TARGET_DAYS} days
            </SampleValue>
          }
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented options={VIEWS} value={view} onChange={(value) => setView(value as View)} />
        <p className="text-xs text-slate-500">
          {rows.length} registration{rows.length === 1 ? "" : "s"}
        </p>
      </div>

      <DataTable
        key={view}
        rows={rows}
        columns={columns}
        rowKey={(row) => row.profile.id}
        rowHref={(row) => routes.supplier(row.profile.id)}
        searchText={(row) => `${row.profile.name} ${row.profile.tradeName ?? ""} ${row.profile.number} ${row.profile.tin}`}
        searchPlaceholder="Search applicant, TIN or registration no.…"
        filters={filters}
        initialSort={{ key: "submitted", direction: "asc" }}
        emptyTitle={view === "awaiting" ? "No registrations are waiting for review" : "No registrations in this view"}
        emptyDescription={view === "awaiting" ? "New and resubmitted registrations from the supplier portal appear here." : "Try another view above."}
        caption="Supplier registrations"
      />

      <ReviewDrawer row={selected} onClose={() => setSelectedId(null)} />
    </div>
  );
}

export default function SupplierRegistrationsPage() {
  return (
    <RequirePermission anyOf={["supplier.registration.review", "supplier.registration.approve"]}>
      <RegistrationsContent />
    </RequirePermission>
  );
}
