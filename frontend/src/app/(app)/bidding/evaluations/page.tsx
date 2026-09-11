"use client";

import { Award, ClipboardCheck, Gauge, Gavel } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Money } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { routes } from "@/config/routes";
import { POSTQUAL_STANDING } from "@/features/bidding/evaluation/bidder-cards";
import { EVALUATION_VIEW_PERMISSIONS } from "@/features/bidding/permissions";
import { CountdownChip } from "@/features/bidding/ui";
import { formatDate } from "@/lib/format";
import { supplierName } from "@/mock/directory";
import { useCollection } from "@/mock/hooks";
import { biddersInContention } from "@/mock/modules/bidding/rules";
import type { BidEvaluation, BidProtest, PostQualification, RankingEntry } from "@/mock/modules/bidding/types";
import { evaluationWorkflow } from "@/mock/modules/bidding/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

interface EvaluationRow {
  evaluation: BidEvaluation;
  inContention: number;
  current?: RankingEntry;
  protests: number;
  assigned: boolean;
}

const ACTIVE_STAGES = ["completeness", "technical", "financial"];

function EvaluationsContent() {
  const { user } = useSession();
  const evaluations = useCollection<BidEvaluation>("bidEvaluations");
  const postQuals = useCollection<PostQualification>("postQualifications");
  const protests = useCollection<BidProtest>("bidProtests");

  if (!user) {
    return null;
  }

  const rows: EvaluationRow[] = evaluations
    .filter((evaluation) => canSeeOffice(user, evaluation.officeId))
    .map((evaluation) => ({
      evaluation,
      inContention: biddersInContention(evaluation),
      current: evaluation.ranking?.find((entry) => entry.postQual === "in_progress" || entry.postQual === "for_decision") ?? evaluation.ranking?.find((entry) => entry.postQual === "passed"),
      protests: protests.filter((protest) => protest.activityId === evaluation.activityId && protest.status !== "resolved").length,
      assigned: evaluation.twgMemberIds.includes(user.id),
    }));

  const underEvaluation = rows.filter((row) => ACTIVE_STAGES.includes(row.evaluation.status)).length;
  const awaitingRanking = rows.filter((row) => row.evaluation.status === "completed").length;
  const activePostQual = postQuals.filter((item) => (item.status === "in_progress" || item.status === "for_decision") && canSeeOffice(user, item.officeId)).length;
  const pendingProtests = protests.filter((item) => item.status !== "resolved" && canSeeOffice(user, item.officeId)).length;

  const columns: Column<EvaluationRow>[] = [
    {
      key: "activity",
      header: "Procurement",
      sortValue: (row) => row.evaluation.activityRef,
      cell: (row) => (
        <div className="min-w-64 max-w-md">
          <p className="font-mono text-xs text-slate-500">{row.evaluation.activityRef}</p>
          <p className="font-medium text-slate-900">{row.evaluation.title}</p>
          <p className="text-xs text-slate-500">
            {officeName(row.evaluation.officeId, true)} · opened {formatDate(row.evaluation.openedAt)}
          </p>
        </div>
      ),
    },
    {
      key: "stage",
      header: "Stage",
      sortValue: (row) => ["completeness", "technical", "financial", "completed", "ranked", "failed"].indexOf(row.evaluation.status),
      cell: (row) => {
        const meta = stateMeta(evaluationWorkflow, row.evaluation.status);

        return <StatusBadge label={meta.label} tone={meta.tone} />;
      },
    },
    {
      key: "bidders",
      header: "Bids",
      align: "center",
      sortValue: (row) => row.evaluation.bidders.length,
      cell: (row) => (
        <span className="whitespace-nowrap text-xs text-slate-600">
          <span className="font-semibold text-slate-900">{row.evaluation.bidders.length}</span> opened · {row.inContention} in contention
        </span>
      ),
      hideBelow: "md",
    },
    {
      key: "lowest",
      header: "Lowest calculated bid",
      align: "right",
      sortValue: (row) => Number(row.evaluation.ranking?.[0]?.calculatedAmount ?? 0),
      cell: (row) =>
        row.evaluation.ranking?.[0] ? (
          <div>
            <Money value={row.evaluation.ranking[0].calculatedAmount} className="font-medium text-slate-900" />
            <p className="text-xs text-slate-500">{supplierName(row.evaluation.ranking[0].supplierId)}</p>
          </div>
        ) : (
          <span className="text-xs text-slate-400">After ranking</span>
        ),
      hideBelow: "lg",
    },
    {
      key: "postqual",
      header: "Post-qualification",
      cell: (row) =>
        row.current ? (
          <div className="space-y-1">
            <StatusBadge label={POSTQUAL_STANDING[row.current.postQual].label} tone={POSTQUAL_STANDING[row.current.postQual].tone} />
            <p className="text-xs text-slate-500">
              Rank {row.current.rank} · {supplierName(row.current.supplierId)}
            </p>
          </div>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
    },
    {
      key: "flags",
      header: "Flags",
      cell: (row) => (
        <div className="flex flex-wrap gap-1.5">
          {row.protests > 0 ? (
            <Badge tone="warning" icon={Gavel}>
              {row.protests} protest{row.protests === 1 ? "" : "s"}
            </Badge>
          ) : null}
          {row.assigned && ACTIVE_STAGES.includes(row.evaluation.status) ? <Badge tone="brand">Assigned to you</Badge> : null}
          {row.evaluation.dueAt && ACTIVE_STAGES.includes(row.evaluation.status) ? <CountdownChip target={row.evaluation.dueAt} passedLabel="Overdue" /> : null}
        </div>
      ),
      hideBelow: "md",
    },
  ];

  const filters: TableFilter<EvaluationRow>[] = [
    {
      key: "stage",
      label: "Stage",
      options: Object.entries(evaluationWorkflow.states).map(([value, meta]) => ({ value, label: meta.label })),
      predicate: (row, value) => row.evaluation.status === value,
    },
    { key: "assigned", label: "Assignment", options: [{ value: "me", label: "Assigned to me" }], predicate: (row) => row.assigned },
    { key: "protest", label: "Protests", options: [{ value: "open", label: "Unresolved protest" }], predicate: (row) => row.protests > 0 },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Evaluations"
        description="Completeness, technical and financial evaluation, Bid Abstract, ranking and post-qualification of opened bids."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Bidding & Evaluation" }, { label: "Evaluations" }]}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Under evaluation" value={underEvaluation} icon={Gauge} tone="violet" hint="Completeness, technical or financial" />
        <StatCard label="Awaiting abstract or ranking" value={awaitingRanking} icon={ClipboardCheck} tone="warning" hint="BAC Secretariat and Chairperson" />
        <StatCard label="Post-qualifications active" value={activePostQual} icon={Award} tone="info" hint="In progress or awaiting decision" />
        <StatCard label="Protests pending" value={pendingProtests} icon={Gavel} tone="danger" hint="Blocking award recommendations" href={routes.protests} />
      </div>

      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(row) => row.evaluation.id}
        rowHref={(row) => routes.evaluation(row.evaluation.activityId)}
        searchText={(row) => `${row.evaluation.activityRef} ${row.evaluation.title} ${officeName(row.evaluation.officeId)} ${row.evaluation.bidders.map((bidder) => supplierName(bidder.supplierId)).join(" ")}`}
        searchPlaceholder="Search reference, title or bidder…"
        filters={filters}
        initialSort={{ key: "stage", direction: "asc" }}
        emptyTitle="No evaluations yet"
        emptyDescription="An evaluation opens automatically after an authorised bid opening."
        caption="Bid evaluations"
      />
    </div>
  );
}

export default function EvaluationsPage() {
  return (
    <RequirePermission anyOf={EVALUATION_VIEW_PERMISSIONS}>
      <EvaluationsContent />
    </RequirePermission>
  );
}
