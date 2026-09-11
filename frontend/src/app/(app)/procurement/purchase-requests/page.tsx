"use client";

import { ClipboardList, FilePlus2, Hourglass, PencilLine, ShoppingCart } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { StatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Money } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { routes } from "@/config/routes";
import { PR_VIEW_PERMISSIONS } from "@/features/procurement/permissions";
import { cafFor, prNextStep, type CafInfo, type CafLite, type PrNextStep } from "@/features/procurement/pr-logic";
import { formatDate } from "@/lib/format";
import { sumAmounts } from "@/lib/decimal";
import { useCollection } from "@/mock/hooks";
import type { ProcurementActivity, PurchaseRequest } from "@/mock/modules/procurement/types";
import { prWorkflow } from "@/mock/modules/procurement/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

interface PrRow {
  pr: PurchaseRequest;
  caf: CafInfo;
  activity?: ProcurementActivity;
  next: PrNextStep;
}

function PurchaseRequestsContent() {
  const { user, can } = useSession();
  const prs = useCollection<PurchaseRequest>("purchaseRequests");
  const activities = useCollection<ProcurementActivity>("procurementActivities");
  const cafs = useCollection<CafLite>("cafs");

  if (!user) {
    return null;
  }

  const rows: PrRow[] = prs
    .filter((pr) => canSeeOffice(user, pr.officeId))
    .map((pr) => {
      const caf = cafFor(pr, cafs);
      const activity = pr.activityId ? activities.find((item) => item.id === pr.activityId) : undefined;

      return { pr, caf, activity, next: prNextStep(pr, caf, activity) };
    });

  const inPreparation = rows.filter((row) => row.pr.status === "draft" || row.pr.status === "returned");
  const underReview = rows.filter((row) => row.pr.status === "submitted" || row.pr.status === "endorsed");
  const awaitingCaf = rows.filter((row) => row.pr.status === "approved" && !row.activity && row.caf.state !== "issued");
  const approved = rows.filter((row) => row.pr.status === "approved");

  const columns: Column<PrRow>[] = [
    {
      key: "number",
      header: "Purchase request",
      sortValue: (row) => row.pr.number,
      cell: (row) => (
        <div className="min-w-64 max-w-md">
          <p className="font-mono text-xs text-slate-500">{row.pr.number}</p>
          <p className="font-medium text-slate-900">{row.pr.title}</p>
          <p className="text-xs text-slate-500">Requested by {row.pr.requestedByName}</p>
        </div>
      ),
    },
    { key: "office", header: "Office", sortValue: (row) => officeName(row.pr.officeId, true), cell: (row) => officeName(row.pr.officeId, true), hideBelow: "md" },
    { key: "ppmp", header: "PPMP item", sortValue: (row) => row.pr.ppmpItemRef, cell: (row) => <span className="whitespace-nowrap font-mono text-xs text-slate-600">{row.pr.ppmpItemRef}</span>, hideBelow: "lg" },
    { key: "total", header: "Amount", align: "right", sortValue: (row) => Number(row.pr.total), cell: (row) => <Money value={row.pr.total} className="whitespace-nowrap font-medium text-slate-900" /> },
    {
      key: "status",
      header: "Status",
      sortValue: (row) => row.pr.status,
      cell: (row) => {
        const meta = stateMeta(prWorkflow, row.pr.status);

        return (
          <div className="space-y-1">
            <StatusBadge label={meta.label} tone={meta.tone} />
            {row.pr.status === "approved" ? <p className="text-xs text-slate-500">{row.next.label}</p> : null}
          </div>
        );
      },
    },
    {
      key: "updated",
      header: "Last updated",
      sortValue: (row) => row.pr.updatedAt,
      cell: (row) => <span className="whitespace-nowrap text-xs text-slate-500">{formatDate(row.pr.updatedAt)}</span>,
      hideBelow: "md",
    },
  ];

  const offices = Array.from(new Set(rows.map((row) => row.pr.officeId))).sort((a, b) => officeName(a, true).localeCompare(officeName(b, true)));
  const years = Array.from(new Set(rows.map((row) => row.pr.fiscalYear))).sort((a, b) => b - a);

  const filters: TableFilter<PrRow>[] = [
    {
      key: "status",
      label: "Status",
      options: Object.entries(prWorkflow.states).map(([value, meta]) => ({ value, label: meta.label })),
      predicate: (row, value) => row.pr.status === value,
    },
    { key: "office", label: "Office", options: offices.map((value) => ({ value, label: officeName(value, true) })), predicate: (row, value) => row.pr.officeId === value },
    { key: "year", label: "Fiscal year", options: years.map((value) => ({ value: String(value), label: `FY ${value}` })), predicate: (row, value) => String(row.pr.fiscalYear) === value },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Purchase requests"
        description="Requests raised from approved Final PPMP items. Each is endorsed by the division head and approved by the Procurement Unit before the Budget Section certifies the funds."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Procurement" }, { label: "Purchase requests" }]}
        actions={
          can("procurement.pr.create") ? (
            <LinkButton href={routes.newPurchaseRequest} icon={FilePlus2}>
              New purchase request
            </LinkButton>
          ) : undefined
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Being prepared" value={inPreparation.length} icon={PencilLine} tone="neutral" hint="Drafts and returned requests" />
        <StatCard label="Under review" value={underReview.length} icon={ClipboardList} tone="info" hint="Awaiting endorsement or approval" />
        <StatCard label="Approved — awaiting CAF" value={awaitingCaf.length} icon={Hourglass} tone="warning" hint="With the Budget Section" />
        <StatCard label="Approved requests" value={approved.length} icon={ShoppingCart} tone="success" hint={<Money value={sumAmounts(approved.map((row) => row.pr.total))} />} />
      </div>

      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(row) => row.pr.id}
        rowHref={(row) => routes.purchaseRequest(row.pr.id)}
        searchText={(row) => `${row.pr.number} ${row.pr.title} ${row.pr.requestedByName} ${row.pr.ppmpItemRef} ${officeName(row.pr.officeId)} ${row.pr.category}`}
        searchPlaceholder="Search PR number, title, requester or PPMP item…"
        filters={filters}
        initialSort={{ key: "updated", direction: "desc" }}
        emptyTitle="No purchase requests in your scope"
        emptyDescription={
          can("procurement.pr.create")
            ? "Raise a purchase request from an approved Final PPMP item of your office."
            : "Purchase requests of the offices you oversee will appear here once they are created."
        }
        emptyAction={
          can("procurement.pr.create") ? (
            <LinkButton href={routes.newPurchaseRequest} variant="secondary" icon={FilePlus2}>
              New purchase request
            </LinkButton>
          ) : undefined
        }
        caption="Purchase requests"
      />
    </div>
  );
}

export default function PurchaseRequestsPage() {
  return (
    <RequirePermission anyOf={PR_VIEW_PERMISSIONS}>
      <PurchaseRequestsContent />
    </RequirePermission>
  );
}
