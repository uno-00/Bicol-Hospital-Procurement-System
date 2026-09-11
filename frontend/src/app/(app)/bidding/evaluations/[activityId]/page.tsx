"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { AlertOctagon, ArrowLeft, Building2, CalendarClock, ExternalLink, Gauge, Gavel, Hash, LockKeyholeOpen, Users, Wallet } from "lucide-react";
import { AccessDenied, FullPageLoader, RequirePermission } from "@/components/access/guards";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Avatar, DescriptionList, Money, Stepper } from "@/components/ui/data-display";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { DocumentList } from "@/components/workflow/documents";
import { TraceabilityChain } from "@/components/workflow/lifecycle";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { AbstractTab } from "@/features/bidding/evaluation/abstract-tab";
import { BidderCards } from "@/features/bidding/evaluation/bidder-cards";
import { CompletenessTab } from "@/features/bidding/evaluation/completeness-tab";
import { afterEvaluationTransition } from "@/features/bidding/evaluation/effects";
import { FinancialTab } from "@/features/bidding/evaluation/financial-tab";
import { PostQualTab } from "@/features/bidding/evaluation/postqual-tab";
import { RankingTab } from "@/features/bidding/evaluation/ranking-tab";
import { TechnicalTab } from "@/features/bidding/evaluation/technical-tab";
import { EVALUATION_VIEW_PERMISSIONS } from "@/features/bidding/permissions";
import { ActivityProtests } from "@/features/bidding/protests/activity-protests";
import { StatusActionsCard } from "@/features/bidding/status-card";
import { patchBiddingRecord } from "@/features/bidding/store-ops";
import { CountdownChip } from "@/features/bidding/ui";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { useCollection } from "@/mock/hooks";
import { biddersInContention, pendingCompleteness, pendingFinancial, pendingTechnical } from "@/mock/modules/bidding/rules";
import type { ActivityLite, BidEvaluation, BidOpening, BidProtest, BidSubmission, EvaluationStatus, PostQualification } from "@/mock/modules/bidding/types";
import { evaluationWorkflow } from "@/mock/modules/bidding/workflows";
import { supplierName } from "@/mock/directory";
import { canSeeOffice, officeName } from "@/mock/people";
import { documentRef } from "@/mock/seed-helpers";
import { actorOf, useSession } from "@/mock/session";
import { SPINE_BY_KEY } from "@/mock/spine";

const TAB_IDS = ["completeness", "technical", "financial", "abstract", "ranking", "postqual", "protests", "documents", "history"];

const STEPS = [
  { id: "completeness", label: "Completeness", description: "Required documents" },
  { id: "technical", label: "Technical", description: "Pass / fail per specification" },
  { id: "financial", label: "Financial", description: "Calculated bid price" },
  { id: "completed", label: "Abstract & ranking", description: "BAC Chairperson" },
  { id: "ranked", label: "Post-qualification", description: "In rank order" },
];

const STAGE_INDEX: Record<EvaluationStatus, number> = { completeness: 0, technical: 1, financial: 2, completed: 3, ranked: 4, failed: 0 };

const DEFAULT_TAB: Record<EvaluationStatus, string> = { completeness: "completeness", technical: "technical", financial: "financial", completed: "abstract", ranked: "postqual", failed: "abstract" };

function names(list: Array<{ supplierId: string }>): string {
  return list.map((item) => supplierName(item.supplierId)).join(", ");
}

/** What happens next, and who acts — shown above the tabs. */
function StageGuidance({ evaluation }: { evaluation: BidEvaluation }) {
  switch (evaluation.status) {
    case "completeness": {
      const pending = pendingCompleteness(evaluation);

      return (
        <Alert tone="info" title="Completeness check — BAC Secretariat / TWG">
          {pending.length > 0 ? `Record the documents found in each bid. Pending: ${names(pending)}.` : "Every bid has findings. Close the completeness check to start the technical evaluation."}
        </Alert>
      );
    }
    case "technical": {
      const pending = pendingTechnical(evaluation);

      return (
        <Alert tone="info" title="Technical evaluation — TWG">
          {pending.length > 0 ? `Record pass or fail for every specification. Pending: ${names(pending)}.` : "All technical results are recorded. Submit them to start the financial evaluation."}
        </Alert>
      );
    }
    case "financial": {
      const pending = pendingFinancial(evaluation);

      return (
        <Alert tone="info" title="Financial evaluation — TWG, then the BAC Chairperson">
          {pending.length > 0 ? `Record the calculated bid price for each responsive bid. Pending: ${names(pending)}.` : "Calculated prices are recorded. The BAC Chairperson completes the evaluation."}
        </Alert>
      );
    }
    case "completed":
      return (
        <Alert tone="warning" title="Bid Abstract and ranking">
          {evaluation.abstractGeneratedAt ? "The Bid Abstract is generated. The BAC Chairperson records the ranking; post-qualification of rank 1 starts immediately." : "The BAC Secretariat generates the Bid Abstract; the BAC Chairperson then records the ranking."}
        </Alert>
      );
    case "failed":
      return (
        <Alert tone="danger" icon={AlertOctagon} title="Declared a failed procurement">
          {evaluation.failureReason ?? "No bidder remained in contention."} All proceedings are preserved; the BAC Secretariat prepares the applicable next procedure.
        </Alert>
      );
    default:
      return null;
  }
}

function EvaluationContent() {
  const params = useParams<{ activityId: string }>();
  const searchParams = useSearchParams();
  const activityId = params.activityId;
  const { user, can } = useSession();
  const toast = useToast();
  const evaluations = useCollection<BidEvaluation>("bidEvaluations");
  const submissions = useCollection<BidSubmission>("bidSubmissions");
  const postQuals = useCollection<PostQualification>("postQualifications");
  const protests = useCollection<BidProtest>("bidProtests");
  const openings = useCollection<BidOpening>("bidOpenings");
  const activities = useCollection<ActivityLite>("procurementActivities");
  const [tab, setTab] = useState<string | null>(null);

  const evaluation = evaluations.find((item) => item.activityId === activityId);
  const opening = openings.find((item) => item.activityId === activityId);

  if (!user) {
    return null;
  }

  if (!evaluation) {
    return (
      <EmptyState
        icon={Gauge}
        title="No evaluation for this procurement yet"
        description={opening ? "The evaluation starts after the authorised bid opening. Until then every bid stays sealed." : "Check the reference or go back to the list."}
        action={
          <LinkButton href={opening ? routes.bidOpening(activityId) : routes.evaluations} variant="secondary" icon={ArrowLeft}>
            {opening ? "Go to the bid opening" : "Back to evaluations"}
          </LinkButton>
        }
      />
    );
  }

  if (!canSeeOffice(user, evaluation.officeId)) {
    return <AccessDenied title="This evaluation is outside your office scope" />;
  }

  const current = evaluation;
  const sessionUser = user;
  const requestedTab = searchParams.get("tab");
  const activeTab = tab ?? (requestedTab && TAB_IDS.includes(requestedTab) ? requestedTab : DEFAULT_TAB[evaluation.status]);
  const activityProtests = protests.filter((item) => item.activityId === activityId).sort((a, b) => b.filedAt.localeCompare(a.filedAt));
  const unresolved = activityProtests.filter((item) => item.status !== "resolved");
  const evaluationPostQuals = postQuals.filter((item) => item.evaluationId === evaluation.id);
  const project = SPINE_BY_KEY.get(evaluation.projectKey);
  const failedFrom = evaluation.history.find((entry) => entry.toStatus === "failed")?.fromStatus as EvaluationStatus | undefined;
  const stepIndex = evaluation.status === "failed" ? STAGE_INDEX[failedFrom ?? "completeness"] : STAGE_INDEX[evaluation.status];
  const hideOnPrint = activeTab === "abstract" ? "print:hidden" : undefined;
  const rankOne = evaluation.ranking?.find((entry) => entry.postQual === "passed");

  function handleDone(toStatus: string) {
    const message = afterEvaluationTransition(toStatus, { evaluation: current, postQuals, activities, user: sessionUser });
    const nextTab = DEFAULT_TAB[toStatus as EvaluationStatus];

    if (nextTab) {
      setTab(nextTab);
    }

    if (message) {
      toast.info("Recorded", message);
    }
  }

  const tabs = [
    { id: "completeness", label: "Completeness" },
    { id: "technical", label: "Technical" },
    { id: "financial", label: "Financial" },
    { id: "abstract", label: "Bid Abstract" },
    { id: "ranking", label: "Ranking" },
    { id: "postqual", label: "Post-qualification", count: evaluationPostQuals.length || undefined },
    { id: "protests", label: "Protests", count: activityProtests.length || undefined },
    { id: "documents", label: "Documents", count: evaluation.documents.length },
    { id: "history", label: "History" },
  ];

  return (
    <div className="space-y-6">
      <div className={hideOnPrint}>
        <PageHeader
          title={evaluation.title}
          breadcrumbs={[{ label: "Bidding & Evaluation" }, { label: "Evaluations", href: routes.evaluations }, { label: evaluation.activityRef }]}
          badges={
            <>
              <WorkflowStatusBadge workflow={evaluationWorkflow} status={evaluation.status} size="md" />
              <Badge tone="neutral">{evaluation.modeLabel}</Badge>
              {unresolved.length > 0 ? (
                <Badge tone="warning" icon={Gavel}>
                  Protest pending
                </Badge>
              ) : null}
            </>
          }
          meta={
            <>
              <MetaItem icon={Hash}>{evaluation.activityRef}</MetaItem>
              <MetaItem icon={Building2}>{officeName(evaluation.officeId)}</MetaItem>
              <MetaItem icon={Wallet}>
                ABC <Money value={evaluation.abc} className="font-medium text-slate-800" />
              </MetaItem>
              <MetaItem icon={LockKeyholeOpen}>Opened {formatDateTime(evaluation.openedAt)}</MetaItem>
              <MetaItem icon={Users}>
                {evaluation.bidders.length} bid{evaluation.bidders.length === 1 ? "" : "s"} · {biddersInContention(evaluation)} in contention
              </MetaItem>
              {evaluation.dueAt && ["completeness", "technical", "financial"].includes(evaluation.status) ? (
                <MetaItem icon={CalendarClock}>
                  TWG due <CountdownChip target={evaluation.dueAt} passedLabel="Overdue" />
                </MetaItem>
              ) : null}
            </>
          }
          actions={
            <>
              <LinkButton href={routes.bidOpening(evaluation.activityId)} variant="secondary" icon={LockKeyholeOpen}>
                Opening record
              </LinkButton>
              <LinkButton href={routes.activity(evaluation.activityId)} variant="secondary" icon={ExternalLink}>
                Procurement activity
              </LinkButton>
            </>
          }
        />
      </div>

      <Card className={hideOnPrint}>
        <Stepper steps={STEPS} current={evaluation.status === "ranked" ? 4 : stepIndex} failed={evaluation.status === "failed"} />
      </Card>

      <div className={hideOnPrint}>
        <BidderCards evaluation={evaluation} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <div className={cn("space-y-4", hideOnPrint)}>
            <StageGuidance evaluation={evaluation} />
            <Tabs tabs={tabs} value={activeTab} onChange={setTab} />
          </div>

          {activeTab === "completeness" ? <CompletenessTab evaluation={evaluation} submissions={submissions} editable={evaluation.status === "completeness" && can("bidding.completeness.record")} /> : null}
          {activeTab === "technical" ? <TechnicalTab evaluation={evaluation} submissions={submissions} editable={evaluation.status === "technical" && can("bidding.evaluation.record")} /> : null}
          {activeTab === "financial" ? <FinancialTab evaluation={evaluation} submissions={submissions} editable={evaluation.status === "financial" && can("bidding.evaluation.record")} /> : null}
          {activeTab === "abstract" ? <AbstractTab evaluation={evaluation} opening={opening} canGenerate={can("bidding.abstract.generate")} /> : null}
          {activeTab === "ranking" ? <RankingTab evaluation={evaluation} /> : null}
          {activeTab === "postqual" ? <PostQualTab evaluation={evaluation} postQuals={evaluationPostQuals} submissions={submissions} unresolvedProtests={unresolved} /> : null}
          {activeTab === "protests" ? <ActivityProtests protests={activityProtests} /> : null}
          {activeTab === "documents" ? (
            <Card title="Documents" description="TWG reports, worksheets, abstracts and clarification requests.">
              <DocumentList
                documents={evaluation.documents}
                canUpload={can("document.version.upload")}
                kinds={["TWG report", "TWG worksheet", "Bid Abstract", "Clarification request", "Supporting document"]}
                onUpload={(file, kind) =>
                  patchBiddingRecord<BidEvaluation>(
                    "bidEvaluations",
                    current.id,
                    { documents: [...current.documents, documentRef(newId("doc"), file.name, kind, nowIso(), sessionUser.name, { fileType: file.fileType, sizeKb: file.sizeKb, status: "pending_review" })] },
                    actorOf(sessionUser),
                    `Uploaded ${file.name} to the evaluation of ${current.activityRef}`,
                    { historyAction: `Uploaded document: ${file.name}` },
                  )
                }
              />
            </Card>
          ) : null}
          {activeTab === "history" ? (
            <div className="space-y-6">
              <Card title="Evaluation history">
                <HistoryTimeline history={evaluation.history} workflow={evaluationWorkflow} />
              </Card>
              {can("audit.trail.view") ? (
                <Card title="Audit events (this session)">
                  <AuditTrailPanel entityType="bidEvaluations" entityId={evaluation.id} />
                </Card>
              ) : null}
            </div>
          ) : null}

          {project ? (
            <Card title="Traceability" description="Linked records from the proposal to the contract." className={hideOnPrint}>
              <TraceabilityChain projectKey={project.key} />
            </Card>
          ) : null}
        </div>

        <div className={cn("space-y-6", hideOnPrint)}>
          <StatusActionsCard workflow={evaluationWorkflow} record={evaluation} onDone={handleDone}>
            {unresolved.length > 0 ? (
              <Alert tone="warning" icon={Gavel} title="Award recommendation blocked">
                {unresolved.map((item) => item.referenceNo).join(", ")} unresolved. Evaluation may continue, but no award recommendation can be prepared.
              </Alert>
            ) : null}
          </StatusActionsCard>

          <Card title="Key facts">
            <DescriptionList
              columns={1}
              items={[
                { label: "Approved budget (ABC)", value: <Money value={evaluation.abc} /> },
                { label: "Bid Abstract", value: evaluation.abstractNo ?? "Not yet generated", hint: evaluation.abstractGeneratedAt ? `${formatDateTime(evaluation.abstractGeneratedAt)} · ${evaluation.abstractGeneratedBy}` : undefined },
                { label: "Ranking", value: evaluation.rankedAt ? `Recorded ${formatDateTime(evaluation.rankedAt)}` : "Not yet recorded", hint: evaluation.rankedBy },
                {
                  label: "Lowest calculated responsive bid",
                  value: evaluation.ranking?.[0] ? (
                    <span>
                      <Money value={evaluation.ranking[0].calculatedAmount} className="font-semibold" /> · {supplierName(evaluation.ranking[0].supplierId)}
                    </span>
                  ) : (
                    "After ranking"
                  ),
                },
                ...(rankOne ? [{ label: "Post-qualified bidder", value: supplierName(rankOne.supplierId), hint: `Rank ${rankOne.rank}` }] : []),
              ]}
            />
          </Card>

          <Card title="Technical Working Group" description="Assigned evaluators for this procurement.">
            <ul className="space-y-3">
              {evaluation.twgMembers.map((member) => (
                <li key={member} className="flex items-center gap-3 text-sm">
                  <Avatar name={member} size="sm" />
                  <span className="text-slate-700">{member}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-slate-500">Assignment and conflict-of-interest declarations are kept by BAC Administration.</p>
          </Card>

          <Card title="Related">
            <ul className="space-y-2 text-sm">
              <li>
                <Link href={routes.bidOpening(evaluation.activityId)} className="font-medium text-brand-700 hover:underline">
                  Bid opening and opening record
                </Link>
              </li>
              <li>
                <Link href={routes.activity(evaluation.activityId)} className="font-medium text-brand-700 hover:underline">
                  Procurement activity {evaluation.activityRef}
                </Link>
              </li>
              <li>
                <Link href={routes.protests} className="font-medium text-brand-700 hover:underline">
                  Protests and motions for reconsideration
                </Link>
              </li>
              {rankOne ? (
                <li>
                  <Link href={routes.awards} className="font-medium text-brand-700 hover:underline">
                    Award recommendation (Award module)
                  </Link>
                </li>
              ) : null}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function EvaluationPage() {
  return (
    <RequirePermission anyOf={EVALUATION_VIEW_PERMISSIONS}>
      <Suspense fallback={<FullPageLoader />}>
        <EvaluationContent />
      </Suspense>
    </RequirePermission>
  );
}
