"use client";

import { useParams } from "next/navigation";
import { ListOrdered } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Money, RefCode, Stepper } from "@/components/ui/data-display";
import { ProgressBar } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { RecordLayout } from "@/components/workflow/record-layout";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { PLANNING_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { RankEntryTable, RankSelectionPanel } from "@/features/planning/rank-entry";
import { APP_VIEW, RANKING_VIEW } from "@/features/planning/permissions";
import { ScoringMethod, ScoringTable, SELECTION_ANCHOR, SelectionPanel } from "@/features/planning/ranking";
import { LinkedRecordList, LinkedRef, NotFoundCard, NotYet, PlanningStatusCard, type LinkedItem } from "@/features/planning/ui";
import { useCollection, useRecord } from "@/mock/hooks";
import { appLabel, isFullyScored } from "@/mock/modules/planning/logic";
import type { BudgetCall, IndicativeApp, RankingRound } from "@/mock/modules/planning/types";
import { appWorkflow, rankingWorkflow } from "@/mock/modules/planning/workflows";
import { useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

const STEPS = [
  { id: "draft", label: "Eligible projects", description: "Listed from approvals" },
  { id: "scoring", label: "Scoring", description: "Against the criteria" },
  { id: "completed", label: "Ranking completed", description: "Ranks computed" },
  { id: "selection", label: "HoPE selection", description: "Decision recorded" },
];

const STEP_INDEX: Record<string, number> = { draft: 0, scoring: 1, completed: 3, selection_recorded: 4 };

function RoundContent() {
  const params = useParams<{ id: string }>();
  const { user, can, canAny } = useSession();
  const round = useRecord<RankingRound>("rankingRounds", params.id);
  const calls = useCollection<BudgetCall>("budgetCalls");
  const apps = useCollection<IndicativeApp>("indicativeApps");

  if (!user) {
    return null;
  }

  if (!round) {
    return <NotFoundCard title="Ranking round not found" description="There is no ranking round with this reference." href={routes.ranking} label="Back to ranking rounds" icon={ListOrdered} />;
  }

  const call = calls.find((item) => item.id === round.budgetCallId);
  const scored = PLANNING_FROM_API ? round.entries.filter((entry) => entry.rank).length : round.entries.filter((entry) => isFullyScored(entry, round.criteria)).length;
  const editable = round.status === "scoring" && can("planning.ranking.record");
  const fyApps = apps.filter((app) => app.fiscalYear === round.fiscalYear).sort((a, b) => b.version - a.version);

  const linked: LinkedItem[] = [
    {
      label: "Budget Call",
      value: call ? <LinkedRef href={routes.budgetCall(call.id)}>{call.number}</LinkedRef> : <NotYet>Not tied to a Budget Call</NotYet>,
    },
    ...(canAny(APP_VIEW)
      ? [
          {
            label: `Indicative APP FY ${round.fiscalYear}`,
            value:
              fyApps.length > 0 ? (
                fyApps.map((app) => (
                  <LinkedRef key={app.id} href={routes.indicativeAppDetail(app.id)} detail={stateMeta(appWorkflow, app.status).label}>
                    {appLabel(app)}
                  </LinkedRef>
                ))
              ) : (
                <NotYet />
              ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={round.title}
        description={round.purpose}
        breadcrumbs={[{ label: "Planning" }, { label: "Ranking & Selection", href: routes.ranking }, { label: round.number }]}
        badges={<WorkflowStatusBadge workflow={rankingWorkflow} status={round.status} size="md" />}
        meta={
          <>
            <MetaItem>
              <RefCode>{round.number}</RefCode>
            </MetaItem>
            <MetaItem>FY {round.fiscalYear}</MetaItem>
            <MetaItem>{round.entries.length} eligible projects</MetaItem>
            {PLANNING_FROM_API ? null : (
              <MetaItem>
                Envelope <Money value={round.ceiling} className="font-medium text-slate-900" />
              </MetaItem>
            )}
            <MetaItem>Prepared by {round.createdByName}</MetaItem>
            {round.selection?.deviates ? <MetaItem>HoPE departed from rank order</MetaItem> : null}
          </>
        }
      />

      <RecordLayout
        lifecycle={<Stepper steps={STEPS} current={STEP_INDEX[round.status] ?? 0} />}
        actions={
          <PlanningStatusCard
            workflow={rankingWorkflow}
            record={round}
            skip={["record_selection"]}
            extraActions={
              round.status === "completed" && can("planning.selection.record") ? (
                <a href={`#${SELECTION_ANCHOR}`} className={buttonClasses("secondary")}>
                  Review and record selection
                </a>
              ) : undefined
            }
          >
            {round.status === "scoring" || round.status === "draft" ? <ProgressBar value={scored} max={Math.max(1, round.entries.length)} tone="brand" label={`${scored} of ${round.entries.length} projects ${PLANNING_FROM_API ? "ranked" : "fully scored"}`} /> : null}
          </PlanningStatusCard>
        }
        aside={
          <Card title="Linked records">
            <LinkedRecordList items={linked} />
          </Card>
        }
      >
        {PLANNING_FROM_API ? (
          <>
            <RankEntryTable key={`${round.id}-${round.status}-${round.updatedAt}`} round={round} />
            <RankSelectionPanel key={`${round.id}-${round.status}`} round={round} />
          </>
        ) : (
          <>
            <ScoringTable round={round} editable={editable} />
            <SelectionPanel key={`${round.id}-${round.status}`} round={round} />
            <ScoringMethod round={round} />
          </>
        )}
        <Card title="History">
          <HistoryTimeline history={round.history} workflow={rankingWorkflow} />
        </Card>
        {can("audit.trail.view") ? (
          <Card title="Audit events (this session)">
            <AuditTrailPanel entityType="rankingRounds" entityId={round.id} />
          </Card>
        ) : null}
      </RecordLayout>
    </div>
  );
}

export default function RankingRoundPage() {
  return (
    <RequirePermission anyOf={RANKING_VIEW}>
      <RoundContent />
    </RequirePermission>
  );
}
