"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, FilePlus2, Gavel, Hourglass, ShieldAlert } from "lucide-react";
import { FullPageLoader, RequirePermission } from "@/components/access/guards";
import { Badge, MockBadge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { Alert } from "@/components/ui/feedback";
import { Drawer } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { routes } from "@/config/routes";
import { PROTEST_VIEW_PERMISSIONS } from "@/features/bidding/permissions";
import { ProtestDetail } from "@/features/bidding/protests/protest-detail";
import { ProtestForm } from "@/features/bidding/protests/protest-form";
import { formatDate } from "@/lib/format";
import { DEMO_TODAY } from "@/mock/clock";
import { supplierName } from "@/mock/directory";
import { useCollection } from "@/mock/hooks";
import { PROTEST_KIND_LABELS } from "@/mock/modules/bidding/constants";
import type { BidOpening, BidProtest, BidSubmission } from "@/mock/modules/bidding/types";
import { protestWorkflow } from "@/mock/modules/bidding/workflows";
import { canSeeOffice } from "@/mock/people";
import { useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

function ProtestsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedId = searchParams.get("id");
  const { user, can } = useSession();
  const protests = useCollection<BidProtest>("bidProtests");
  const openings = useCollection<BidOpening>("bidOpenings");
  const submissions = useCollection<BidSubmission>("bidSubmissions");
  const [creating, setCreating] = useState(false);

  if (!user) {
    return null;
  }

  const rows = protests.filter((protest) => canSeeOffice(user, protest.officeId));
  const selected = rows.find((protest) => protest.id === selectedId);
  const filed = rows.filter((protest) => protest.status === "filed").length;
  const underReview = rows.filter((protest) => protest.status === "under_review").length;
  const resolvedThisYear = rows.filter((protest) => protest.status === "resolved" && (protest.resolvedAt ?? "").startsWith(DEMO_TODAY.slice(0, 4))).length;
  const blocked = new Set(rows.filter((protest) => protest.status !== "resolved").map((protest) => protest.activityId)).size;

  const columns: Column<BidProtest>[] = [
    {
      key: "reference",
      header: "Reference",
      sortValue: (protest) => protest.referenceNo,
      cell: (protest) => (
        <div>
          <p className="font-mono text-sm font-medium text-slate-900">{protest.referenceNo}</p>
          <p className="text-xs text-slate-500">{PROTEST_KIND_LABELS[protest.kind]}</p>
        </div>
      ),
    },
    {
      key: "activity",
      header: "Procurement",
      sortValue: (protest) => protest.activityRef,
      cell: (protest) => (
        <div className="min-w-56 max-w-sm">
          <p className="font-mono text-xs text-slate-500">{protest.activityRef}</p>
          <p className="truncate font-medium text-slate-900" title={protest.title}>
            {protest.title}
          </p>
        </div>
      ),
    },
    { key: "supplier", header: "Filed by", sortValue: (protest) => supplierName(protest.supplierId), cell: (protest) => <span className="text-slate-700">{supplierName(protest.supplierId)}</span>, hideBelow: "md" },
    { key: "filed", header: "Filed", sortValue: (protest) => protest.filedAt, cell: (protest) => <span className="whitespace-nowrap text-xs text-slate-600">{formatDate(protest.filedAt)}</span> },
    { key: "contested", header: "Contested decision", cell: (protest) => <span className="line-clamp-2 max-w-xs text-xs text-slate-600">{protest.contestedDecision}</span>, hideBelow: "lg" },
    {
      key: "status",
      header: "Status",
      sortValue: (protest) => protest.status,
      cell: (protest) => {
        const meta = stateMeta(protestWorkflow, protest.status);

        return (
          <div className="flex flex-wrap gap-1.5">
            <StatusBadge label={meta.label} tone={meta.tone} />
            {protest.decision ? <Badge tone={protest.decision === "granted" ? "info" : "neutral"}>{protest.decision === "granted" ? "Granted" : "Denied"}</Badge> : null}
          </div>
        );
      },
    },
  ];

  const activityOptions = Array.from(new Map(rows.map((protest) => [protest.activityId, protest.activityRef])).entries()).map(([value, label]) => ({ value, label }));

  const filters: TableFilter<BidProtest>[] = [
    { key: "status", label: "Status", options: Object.entries(protestWorkflow.states).map(([value, meta]) => ({ value, label: meta.label })), predicate: (protest, value) => protest.status === value },
    { key: "kind", label: "Type", options: Object.entries(PROTEST_KIND_LABELS).map(([value, label]) => ({ value, label })), predicate: (protest, value) => protest.kind === value },
    { key: "activity", label: "Procurement", options: activityOptions, predicate: (protest, value) => protest.activityId === value },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Protests and motions for reconsideration"
        description="Filings by bidders against BAC decisions. An unresolved filing blocks the award recommendation for its procurement."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Bidding & Evaluation" }, { label: "Protests" }]}
        actions={
          can("bidding.protest.record") ? (
            <Button icon={FilePlus2} onClick={() => setCreating(true)}>
              Record filing
            </Button>
          ) : undefined
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Filed — awaiting review" value={filed} icon={Hourglass} tone="warning" hint="Recorded by the BAC Secretariat" />
        <StatCard label="Under review" value={underReview} icon={Gavel} tone="violet" hint="Taken up by the BAC Chairperson" />
        <StatCard label={`Resolved in ${DEMO_TODAY.slice(0, 4)}`} value={resolvedThisYear} icon={CheckCircle2} tone="success" hint="Decision and basis recorded" />
        <StatCard label="Procurements blocked" value={blocked} icon={ShieldAlert} tone="danger" hint="No award recommendation until resolved" />
      </div>

      <Alert tone="info" icon={Gavel} title="How a filing affects the procurement">
        <p>
          While a protest or motion for reconsideration is filed or under review, the award recommendation for that procurement cannot be prepared (FR-BID-009). Evaluation and post-qualification may
          continue. A resolved filing records the decision — granted or denied — with its basis.
        </p>
        <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
          <MockBadge /> Filing periods, suspension length and who resolves each filing are pending BRHMC confirmation (question A8).
        </p>
      </Alert>

      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(protest) => protest.id}
        rowHref={(protest) => `${routes.protests}?id=${protest.id}`}
        searchText={(protest) => `${protest.referenceNo} ${protest.activityRef} ${protest.title} ${supplierName(protest.supplierId)} ${protest.contestedDecision}`}
        searchPlaceholder="Search reference, procurement or bidder…"
        filters={filters}
        initialSort={{ key: "filed", direction: "desc" }}
        emptyTitle="No protests or motions filed"
        emptyDescription="Filings received by the BAC Secretariat are recorded here and block the related award recommendation until resolved."
        caption="Protests and motions for reconsideration"
      />

      <Drawer
        open={selected !== undefined}
        onClose={() => router.replace(routes.protests, { scroll: false })}
        title={selected ? `${selected.referenceNo} · ${supplierName(selected.supplierId)}` : ""}
        description={selected ? `${PROTEST_KIND_LABELS[selected.kind]} on ${selected.activityRef}` : undefined}
        width="lg"
      >
        {selected ? <ProtestDetail protest={selected} /> : null}
      </Drawer>

      {creating ? (
        <ProtestForm
          openings={openings.filter((opening) => canSeeOffice(user, opening.officeId))}
          submissions={submissions}
          protests={protests}
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            router.push(`${routes.protests}?id=${id}`, { scroll: false });
          }}
        />
      ) : null}
    </div>
  );
}

export default function ProtestsPage() {
  return (
    <RequirePermission anyOf={PROTEST_VIEW_PERMISSIONS}>
      <Suspense fallback={<FullPageLoader />}>
        <ProtestsContent />
      </Suspense>
    </RequirePermission>
  );
}
