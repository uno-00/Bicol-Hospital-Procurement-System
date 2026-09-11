"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Award, FilePen, FileText, Stamp, TriangleAlert } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { Alert } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { ResolutionFormModal } from "@/features/bac/resolution-form-modal";
import { useActivityDirectory } from "@/features/bac/use-activity-directory";
import { sumAmounts } from "@/lib/decimal";
import { formatDate, formatMoneyCompact } from "@/lib/format";
import { useCollection } from "@/mock/hooks";
import { RESOLUTION_TYPE_META } from "@/mock/modules/bac/labels";
import type { BacResolution } from "@/mock/modules/bac/types";
import { resolutionWorkflow } from "@/mock/modules/bac/workflows";
import { canSeeOffice } from "@/mock/people";
import { useSession } from "@/mock/session";

function ResolutionsContent() {
  const { user, can } = useSession();
  const router = useRouter();
  const resolutions = useCollection<BacResolution>("bacResolutions");
  const { byId: activities } = useActivityDirectory();
  const [drafting, setDrafting] = useState(false);

  const visible = useMemo(() => resolutions.filter((resolution) => user && canSeeOffice(user, resolution.officeId)), [resolutions, user]);

  if (!user) {
    return null;
  }

  const awaiting = visible.filter((resolution) => resolution.status === "for_approval");
  const inPreparation = visible.filter((resolution) => resolution.status === "draft" || resolution.status === "returned");
  const approvedAwards = visible.filter((resolution) => resolution.status === "approved" && resolution.type === "recommend_award");

  const columns: Column<BacResolution>[] = [
    { key: "seq", header: "Resolution No.", sortValue: (row) => row.seq, cell: (row) => <span className="whitespace-nowrap font-medium text-slate-900">{row.seq}</span> },
    {
      key: "title",
      header: "Title",
      sortValue: (row) => row.title,
      cell: (row) => (
        <div className="min-w-72 max-w-xl">
          <p className="font-medium text-slate-900">{row.title}</p>
          <p className="mt-0.5 text-xs text-slate-500">Drafted by {row.draftedByName}</p>
        </div>
      ),
    },
    { key: "type", header: "Type", sortValue: (row) => RESOLUTION_TYPE_META[row.type].label, cell: (row) => <Badge tone={RESOLUTION_TYPE_META[row.type].tone}>{RESOLUTION_TYPE_META[row.type].label}</Badge>, hideBelow: "md" },
    {
      key: "activity",
      header: "Activity",
      hideBelow: "lg",
      sortValue: (row) => (row.activityId ? (activities.get(row.activityId)?.ref ?? row.activityId) : ""),
      cell: (row) => <span className="whitespace-nowrap text-xs text-slate-600">{row.activityId ? (activities.get(row.activityId)?.ref ?? row.activityId) : "—"}</span>,
    },
    { key: "date", header: "Dated", sortValue: (row) => row.resolvedOn, cell: (row) => <span className="whitespace-nowrap text-xs text-slate-600">{formatDate(row.resolvedOn)}</span>, hideBelow: "md" },
    { key: "status", header: "Status", sortValue: (row) => row.status, cell: (row) => <WorkflowStatusBadge workflow={resolutionWorkflow} status={row.status} /> },
  ];

  const filters: TableFilter<BacResolution>[] = [
    { key: "status", label: "Status", options: Object.entries(resolutionWorkflow.states).map(([value, state]) => ({ value, label: state.label })), predicate: (row, value) => row.status === value },
    { key: "type", label: "Type", options: Object.entries(RESOLUTION_TYPE_META).map(([value, meta]) => ({ value, label: meta.label })), predicate: (row, value) => row.type === value },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="BAC Resolutions"
        description="Decisions of the Bids and Awards Committee — modes, bidding documents, failures, post-qualification results and award recommendations — each linked to its activity and meeting."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "BAC & MYCA" }, { label: "Resolutions" }]}
        actions={
          can("bac.resolution.draft") ? (
            <Button icon={FilePen} onClick={() => setDrafting(true)}>
              Draft resolution
            </Button>
          ) : undefined
        }
      />

      {can("bac.resolution.approve") && awaiting.length > 0 ? (
        <Alert tone="warning" icon={TriangleAlert} title={`${awaiting.length} resolution${awaiting.length === 1 ? "" : "s"} awaiting your approval`}>
          {awaiting.map((resolution, index) => (
            <span key={resolution.id}>
              {index > 0 ? ", " : ""}
              <Link href={routes.bacResolution(resolution.id)} className="font-medium underline">
                No. {resolution.seq}
              </Link>
            </span>
          ))}
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Awaiting approval" value={awaiting.length} icon={Stamp} tone="warning" hint="Submitted to the BAC Chairperson" />
        <StatCard label="In preparation" value={inPreparation.length} icon={FilePen} tone="neutral" hint={`${visible.filter((resolution) => resolution.status === "returned").length} returned for revision`} />
        <StatCard label="Approved" value={visible.filter((resolution) => resolution.status === "approved").length} icon={FileText} tone="success" hint="Series of 2026" />
        <StatCard label="Award recommendations" value={approvedAwards.length} icon={Award} tone="violet" hint={`${formatMoneyCompact(sumAmounts(approvedAwards.map((resolution) => resolution.amount)))} recommended`} />
      </div>

      <DataTable
        rows={visible}
        columns={columns}
        rowKey={(row) => row.id}
        rowHref={(row) => routes.bacResolution(row.id)}
        searchText={(row) => `${row.seq} ${row.title} ${row.draftedByName} ${row.activityId ? (activities.get(row.activityId)?.ref ?? "") : ""}`}
        searchPlaceholder="Search number, title or activity…"
        filters={filters}
        initialSort={{ key: "seq", direction: "desc" }}
        emptyTitle="No resolutions yet"
        emptyDescription="Draft a resolution to record a BAC decision for the Chairperson's approval."
        caption="BAC resolutions"
      />

      <ResolutionFormModal
        open={drafting}
        onClose={() => setDrafting(false)}
        onSaved={(id) => {
          setDrafting(false);
          router.push(routes.bacResolution(id));
        }}
      />
    </div>
  );
}

export default function ResolutionsPage() {
  return (
    <RequirePermission anyOf={["bac.activity.view", "bac.resolution.draft", "bac.resolution.approve"]}>
      <ResolutionsContent />
    </RequirePermission>
  );
}
