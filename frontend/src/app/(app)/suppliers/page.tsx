"use client";

import { useMemo } from "react";
import { Building2, CalendarClock, CircleCheck, ShieldAlert, UserCheck } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { routes } from "@/config/routes";
import { SampleChecklistNote } from "@/features/suppliers/disclosure";
import { ratingLabel, supplierStatusMeta } from "@/features/suppliers/labels";
import { formatDate } from "@/lib/format";
import { useCollection } from "@/mock/hooks";
import { documentReadiness, EXPIRY_WARNING_DAYS, type DocumentReadiness } from "@/mock/modules/suppliers/rules";
import type { SupplierParticipation, SupplierProfile } from "@/mock/modules/suppliers/types";
import { SUPPLIER_STATES } from "@/mock/modules/suppliers/workflows";
import { canSeeOffice } from "@/mock/people";
import { useSession } from "@/mock/session";

interface RegistryRow {
  profile: SupplierProfile;
  readiness: DocumentReadiness;
  participations: number;
  rating?: number;
}

function DocumentFlags({ readiness }: { readiness: DocumentReadiness }) {
  const flags: Array<{ label: string; tone: "danger" | "warning" | "info" }> = [];

  if (readiness.expired.length > 0) flags.push({ label: `${readiness.expired.length} expired`, tone: "danger" });
  if (readiness.missing.length > 0) flags.push({ label: `${readiness.missing.length} missing`, tone: "danger" });
  if (readiness.expiring.length + readiness.pendingExpiring.length > 0) flags.push({ label: `${readiness.expiring.length + readiness.pendingExpiring.length} expiring`, tone: "warning" });
  if (readiness.needsCorrection.length > 0) flags.push({ label: `${readiness.needsCorrection.length} to correct`, tone: "warning" });
  if (readiness.pending.length > 0) flags.push({ label: `${readiness.pending.length} to validate`, tone: "info" });

  if (flags.length === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
        <CircleCheck className="size-3.5" aria-hidden /> All current
      </span>
    );
  }

  return (
    <div className="flex flex-wrap gap-1">
      {flags.map((flag) => (
        <Badge key={flag.label} tone={flag.tone}>
          {flag.label}
        </Badge>
      ))}
    </div>
  );
}

function RegistryContent() {
  const { user, can } = useSession();
  const suppliers = useCollection<SupplierProfile>("suppliers");
  const participations = useCollection<SupplierParticipation>("supplierParticipations");
  const seesDocuments = can("supplier.document.view");
  const seesParticipation = can("supplier.participation.view");

  const rows = useMemo<RegistryRow[]>(() => {
    if (!user) {
      return [];
    }

    const counts = new Map<string, number>();

    for (const participation of participations) {
      counts.set(participation.supplierId, (counts.get(participation.supplierId) ?? 0) + 1);
    }

    return suppliers
      .filter((profile) => canSeeOffice(user, profile.officeId))
      .map((profile) => {
        const latest = [...profile.performance].sort((a, b) => b.ratedAt.localeCompare(a.ratedAt))[0];

        return { profile, readiness: documentReadiness(profile), participations: counts.get(profile.id) ?? 0, rating: latest?.overall };
      });
  }, [user, suppliers, participations]);

  const approved = rows.filter((row) => row.profile.status === "approved");
  const awaiting = rows.filter((row) => row.profile.status === "pending" || row.profile.status === "under_review");
  const returned = rows.filter((row) => row.profile.status === "returned");
  const barred = rows.filter((row) => row.profile.status === "suspended" || row.profile.status === "blacklisted");
  const expiringDocuments = approved.reduce((total, row) => total + row.readiness.expiring.length + row.readiness.pendingExpiring.length + row.readiness.expired.length, 0);
  const categories = Array.from(new Set(rows.map((row) => row.profile.category))).sort();

  const columns: Column<RegistryRow>[] = [
    {
      key: "name",
      header: "Supplier",
      sortValue: (row) => row.profile.name,
      cell: (row) => (
        <div className="min-w-56">
          <p className="font-medium text-slate-900">{row.profile.name}</p>
          <p className="text-xs text-slate-500">
            {row.profile.number}
            {row.profile.tradeName ? ` · ${row.profile.tradeName}` : ""}
          </p>
        </div>
      ),
    },
    { key: "category", header: "Category", sortValue: (row) => row.profile.category, cell: (row) => row.profile.category, hideBelow: "md" },
    {
      key: "location",
      header: "Location",
      sortValue: (row) => `${row.profile.province} ${row.profile.city}`,
      cell: (row) => (
        <span className="whitespace-nowrap">
          {row.profile.city}, {row.profile.province}
        </span>
      ),
      hideBelow: "lg",
    },
    {
      key: "status",
      header: "Status",
      sortValue: (row) => supplierStatusMeta(row.profile.status).label,
      cell: (row) => {
        const meta = supplierStatusMeta(row.profile.status);

        return <StatusBadge label={meta.label} tone={meta.tone} />;
      },
    },
    ...(seesDocuments
      ? [
          {
            key: "documents",
            header: "Documents",
            sortValue: (row: RegistryRow) => -(row.readiness.expired.length * 100 + row.readiness.missing.length * 50 + row.readiness.expiring.length * 10 + row.readiness.pending.length),
            cell: (row: RegistryRow) => <DocumentFlags readiness={row.readiness} />,
          },
        ]
      : []),
    ...(seesParticipation
      ? [{ key: "participations", header: "Participations", align: "right" as const, sortValue: (row: RegistryRow) => row.participations, cell: (row: RegistryRow) => <span className="tabular-nums">{row.participations}</span>, hideBelow: "lg" as const }]
      : []),
    {
      key: "rating",
      header: "Rating",
      align: "right",
      sortValue: (row) => row.rating ?? 0,
      cell: (row) => (row.rating !== undefined ? <span className="tabular-nums">{ratingLabel(row.rating)}</span> : <span className="text-xs text-slate-400">Not yet rated</span>),
      hideBelow: "md",
    },
    { key: "updated", header: "Last updated", sortValue: (row) => row.profile.updatedAt, cell: (row) => <span className="whitespace-nowrap text-xs text-slate-500">{formatDate(row.profile.updatedAt)}</span>, hideBelow: "lg" },
  ];

  const filters: TableFilter<RegistryRow>[] = [
    {
      key: "status",
      label: "Status",
      options: Object.entries(SUPPLIER_STATES).map(([value, meta]) => ({ value, label: meta.label })),
      predicate: (row, value) => row.profile.status === value,
    },
    { key: "category", label: "Category", options: categories.map((value) => ({ value, label: value })), predicate: (row, value) => row.profile.category === value },
    ...(seesDocuments
      ? [
          {
            key: "documents",
            label: "Documents",
            options: [
              { value: "expired", label: "Expired" },
              { value: "expiring", label: `Expiring within ${EXPIRY_WARNING_DAYS} days` },
              { value: "pending", label: "Awaiting validation" },
              { value: "attention", label: "Missing or needs correction" },
              { value: "current", label: "All current" },
            ],
            predicate: (row: RegistryRow, value: string) => {
              const readiness = row.readiness;

              if (value === "expired") return readiness.expired.length > 0;
              if (value === "expiring") return readiness.expiring.length + readiness.pendingExpiring.length > 0;
              if (value === "pending") return readiness.pending.length > 0;
              if (value === "attention") return readiness.missing.length + readiness.needsCorrection.length > 0;

              return readiness.valid.length === readiness.total;
            },
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Supplier registry"
        description="Registered and applicant suppliers, their document validity and standing. Registration is not automatic eligibility — each opportunity applies its own checks."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Suppliers" }, { label: "Supplier registry" }]}
        badges={seesDocuments ? <SampleChecklistNote compact /> : undefined}
        actions={
          can("supplier.registration.review") ? (
            <LinkButton href={routes.supplierRegistrations} icon={UserCheck}>
              Registration reviews
            </LinkButton>
          ) : undefined
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Approved suppliers" value={approved.length} icon={Building2} tone="success" hint={`${rows.length} companies on record`} />
        <StatCard
          label="Awaiting review"
          value={awaiting.length}
          icon={UserCheck}
          tone="info"
          hint={`${returned.length} returned for correction`}
          href={can("supplier.registration.review") ? routes.supplierRegistrations : undefined}
        />
        <StatCard label="Suspended or blacklisted" value={barred.length} icon={ShieldAlert} tone="danger" hint="Cannot join or bid" />
        <StatCard label="Expired or expiring documents" value={expiringDocuments} icon={CalendarClock} tone="warning" hint={`Approved suppliers, next ${EXPIRY_WARNING_DAYS} days`} />
      </div>

      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(row) => row.profile.id}
        rowHref={(row) => routes.supplier(row.profile.id)}
        searchText={(row) => `${row.profile.name} ${row.profile.tradeName ?? ""} ${row.profile.number} ${row.profile.tin} ${row.profile.philgepsRef} ${row.profile.city} ${row.profile.province} ${row.profile.lineOfBusiness}`}
        searchPlaceholder="Search name, TIN, PhilGEPS or registration no.…"
        filters={filters}
        initialSort={{ key: "name", direction: "asc" }}
        emptyTitle="No suppliers on record yet"
        emptyDescription="Suppliers appear here when they register through the supplier portal."
        caption="Supplier registry"
      />
    </div>
  );
}

export default function SupplierRegistryPage() {
  return (
    <RequirePermission anyOf={["supplier.record.view"]}>
      <RegistryContent />
    </RequirePermission>
  );
}
