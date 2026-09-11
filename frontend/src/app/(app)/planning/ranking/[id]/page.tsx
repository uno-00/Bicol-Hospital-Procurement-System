"use client";

import { useParams } from "next/navigation";
import { Hash, ListOrdered, Scale, UserRound, Wallet } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { DescriptionList, Money, Stepper } from "@/components/ui/data-display";
import { Alert, ProgressBar } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { APP_VIEW, RANKING_VIEW } from "@/features/planning/permissions";
import { CriteriaCard, ScoringTable, SelectionPanel } from "@/features/planning/ranking";
import { FyBadge, NotFoundCard, PendingValidation, PlanningStatusCard, RecordLink } from "@/features/planning/ui";
import { sumAmounts } from "@/lib/decimal";
import { formatDateTime } from "@/lib/format";
import { useCollection, useRecord } from "@/mock/hooks";
import { appLabel, isFullyScored, roundAmount } from "@/mock/modules/planning/logic";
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

function Guidance({ round, scored }: { round: RankingRound; scored: number }) {
  switch (round.status) {
    case "draft":
      return (
        <Alert tone="info" title="Scoring has not started">
          Check the eligible projects, then start scoring. Once scoring starts, ranking users record a score for every criterion.
        </Alert>
      );
    case "scoring":
      return (
        <Alert tone="info" title="Scoring in progress — Planning Unit">
          {scored === round.entries.length
            ? "Every project is scored. Complete the ranking to compute the ranks; the HoPE is then notified."
            : `${round.entries.length - scored} project${round.entries.length - scored === 1 ? " is" : "s are"} not fully scored yet. Scores are saved as you choose them.`}
        </Alert>
      );
    case "completed":
      return (
        <Alert tone="warning" title="Awaiting the HoPE's selection">
          The ranked list recommends the projects that fit the funding envelope in rank order. The HoPE records the final selection; a different selection needs a reason.
        </Alert>
      );
    default:
      return null;
  }
}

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
  const scored = round.entries.filter((entry) => isFullyScored(entry, round.criteria)).length;
  const editable = round.status === "scoring" && can("planning.ranking.record");
  const eligibleAmount = sumAmounts(round.entries.map((entry) => entry.amount));
  const fyApps = apps.filter((app) => app.fiscalYear === round.fiscalYear).sort((a, b) => b.version - a.version);

  return (
    <div className="space-y-6">
      <PageHeader
        title={round.title}
        description={round.purpose}
        breadcrumbs={[{ label: "Planning" }, { label: "Ranking & Selection", href: routes.ranking }, { label: round.number }]}
        badges={
          <>
            <WorkflowStatusBadge workflow={rankingWorkflow} status={round.status} size="md" />
            <FyBadge fy={round.fiscalYear} />
            {round.selection?.deviates ? <Badge tone="warning">HoPE departed from rank order</Badge> : null}
          </>
        }
        meta={
          <>
            <MetaItem icon={Hash}>{round.number}</MetaItem>
            <MetaItem icon={Scale}>{round.entries.length} eligible projects</MetaItem>
            <MetaItem icon={Wallet}>
              Envelope <Money value={round.ceiling} className="font-medium text-slate-800" />
            </MetaItem>
            <MetaItem icon={UserRound}>Prepared by {round.createdByName}</MetaItem>
          </>
        }
      />

      <Card>
        <Stepper steps={STEPS} current={STEP_INDEX[round.status] ?? 0} />
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Guidance round={round} scored={scored} />
          <ScoringTable round={round} editable={editable} />
          <SelectionPanel key={`${round.id}-${round.status}`} round={round} />
          <Card title="History">
            <HistoryTimeline history={round.history} workflow={rankingWorkflow} />
          </Card>
          {can("audit.trail.view") ? (
            <Card title="Audit events (this session)">
              <AuditTrailPanel entityType="rankingRounds" entityId={round.id} />
            </Card>
          ) : null}
        </div>

        <div className="space-y-6">
          <PlanningStatusCard workflow={rankingWorkflow} record={round}>
            {round.status === "scoring" || round.status === "draft" ? <ProgressBar value={scored} max={Math.max(1, round.entries.length)} tone={scored === round.entries.length ? "success" : "info"} label={`${scored} of ${round.entries.length} projects fully scored`} /> : null}
          </PlanningStatusCard>

          <CriteriaCard round={round} />

          <Card title="Key facts">
            <DescriptionList
              columns={1}
              items={[
                { label: "Eligible amount", value: <Money value={eligibleAmount} />, hint: `FY ${round.fiscalYear} amounts of ${round.entries.length} projects` },
                {
                  label: "Funding envelope",
                  value: (
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      <Money value={round.ceiling} /> <PendingValidation />
                    </span>
                  ),
                },
                ...(round.status === "completed" || round.status === "selection_recorded"
                  ? [{ label: "Recommended within envelope", value: <Money value={roundAmount(round.entries, (entry) => entry.recommended === true)} />, hint: `${round.entries.filter((entry) => entry.recommended).length} projects` }]
                  : []),
                { label: "Budget Call", value: call ? <RecordLink href={routes.budgetCall(call.id)}>{call.title}</RecordLink> : "Not tied to a Budget Call" },
                { label: "Scoring started", value: formatDateTime(round.scoringStartedAt) },
                { label: "Completed", value: formatDateTime(round.completedAt), hint: round.completedByName },
              ]}
            />
          </Card>

          {canAny(APP_VIEW) && fyApps.length > 0 ? (
            <Card title={`Indicative APP FY ${round.fiscalYear}`}>
              <ul className="space-y-2 text-sm">
                {fyApps.map((app) => (
                  <li key={app.id} className="flex items-center justify-between gap-3">
                    <RecordLink href={routes.indicativeAppDetail(app.id)}>{appLabel(app)}</RecordLink>
                    <span className="text-xs text-slate-500">{stateMeta(appWorkflow, app.status).label}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </div>
      </div>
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
