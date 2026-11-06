"use client";

import { Suspense, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, Gauge, Gavel } from "lucide-react";
import { AccessDenied, FullPageLoader, RequirePermission } from "@/components/access/guards";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Money, RefCode, Stepper } from "@/components/ui/data-display";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { DocumentList } from "@/components/workflow/documents";
import { RecordLayout } from "@/components/workflow/record-layout";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { AbstractTab } from "@/features/bidding/evaluation/abstract-tab";
import { BidderCards } from "@/features/bidding/evaluation/bidder-cards";
import { CompletenessTab } from "@/features/bidding/evaluation/completeness-tab";
import { afterEvaluationTransition } from "@/features/bidding/evaluation/effects";
import { FinancialTab } from "@/features/bidding/evaluation/financial-tab";
import { PostQualTab } from "@/features/bidding/evaluation/postqual-tab";
import { RankingTab } from "@/features/bidding/evaluation/ranking-tab";
import { TechnicalTab } from "@/features/bidding/evaluation/technical-tab";
import { LinkedRecordsCard, type LinkedItem } from "@/features/bidding/linked-records";
import { EVALUATION_VIEW_PERMISSIONS } from "@/features/bidding/permissions";
import { ActivityProtests } from "@/features/bidding/protests/activity-protests";
import { StatusActionsCard } from "@/features/bidding/status-card";
import { patchBiddingRecord } from "@/features/bidding/store-ops";
import { CountdownChip } from "@/features/bidding/ui";
import { runEvaluationAction } from "@/lib/api/procurement-commands";
import { formatDateTime } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { supplierName } from "@/mock/directory";
import { useCollection } from "@/mock/hooks";
import { biddersInContention, computeRanking, pendingCompleteness, pendingFinancial, pendingTechnical } from "@/mock/modules/bidding/rules";
import type { ActivityLite, BidEvaluation, BidOpening, BidProtest, BidSubmission, EvaluationStatus, PostQualification } from "@/mock/modules/bidding/types";
import { evaluationWorkflow, openingWorkflow } from "@/mock/modules/bidding/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { documentRef } from "@/mock/seed-helpers";
import { actorOf, useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

const TAB_IDS = ["completeness", "technical", "financial", "abstract", "ranking", "postqual", "protests", "documents", "history"];

const STEPS = [
  { id: "completeness", label: "Completeness", description: "Required documents" },
  { id: "technical", label: "Technical", description: "Pass / fail per specification" },
  { id: "financial", label: "Financial", description: "Calculated bid price" },
  { id: "completed", label: "Abstract & ranking", description: "BAC Chairperson" },
  { id: "ranked", label: "Post-qualification", description: "In rank order" },
];

const STAGE_INDEX: Record<EvaluationStatus, number> = { opened: 0, completeness: 0, technical: 1, financial: 2, completed: 3, ranked: 4, failed: 0 };

const DEFAULT_TAB: Record<EvaluationStatus, string> = { opened: "completeness", completeness: "completeness", technical: "technical", financial: "financial", completed: "abstract", ranked: "postqual", failed: "abstract" };

/** When the Bid Abstract is printed, the stepper and the side column (marked data-print-hide) are left out. */
const PRINT_ABSTRACT_ONLY = "print:[&_div:has(>[data-print-hide])]:hidden";

/** The bidders' names for a sentence that adds its own full stop (so "Inc." does not end in "..").*/
function names(list: Array<{ supplierId: string }>): string {
  return list
    .map((item) => supplierName(item.supplierId))
    .join(", ")
    .replace(/\.$/, "");
}

/** What happens next at this stage, and who acts. */
function stageGuidance(evaluation: BidEvaluation): { who?: string; text: string } | null {
  switch (evaluation.status) {
    case "opened":
      return { who: "With the BAC Secretariat and TWG", text: "Start the evaluation, then record the completeness of each bid. The BAC confirms each bidder's eligibility." };
    case "completeness": {
      const pending = pendingCompleteness(evaluation);

      if (PROCUREMENT_FROM_API) {
        const eligibility = evaluation.bidders.filter((bidder) => bidder.completeness.result === "complete" && bidder.eligibility?.result === "pending");

        return {
          who: "With the BAC Secretariat and TWG, and the BAC for eligibility",
          text: [pending.length > 0 ? `Record the documents found in each bid. Pending: ${names(pending)}.` : null, eligibility.length > 0 ? `Eligibility to be confirmed by the BAC: ${names(eligibility)}.` : null].filter(Boolean).join(" "),
        };
      }

      return {
        who: "With the BAC Secretariat and TWG",
        text: pending.length > 0 ? `Record the documents found in each bid. Pending: ${names(pending)}.` : "Every bid has findings. Close the completeness check to start the technical evaluation.",
      };
    }
    case "technical": {
      const pending = pendingTechnical(evaluation);

      return {
        who: "With the TWG",
        text: pending.length > 0 ? `Record pass or fail for every specification. Pending: ${names(pending)}.` : "All technical results are recorded. Submit them to start the financial evaluation.",
      };
    }
    case "financial": {
      const pending = pendingFinancial(evaluation);

      return {
        who: "With the TWG, then the BAC Chairperson",
        text: pending.length > 0 ? `Record the calculated bid price for each responsive bid. Pending: ${names(pending)}.` : "Calculated prices are recorded. The BAC Chairperson completes the evaluation.",
      };
    }
    case "completed":
      return {
        who: "With the BAC Secretariat, then the BAC Chairperson",
        text: evaluation.abstractGeneratedAt
          ? "The Bid Abstract is generated. The BAC Chairperson records the ranking; post-qualification of rank 1 starts immediately."
          : "The BAC Secretariat generates the Bid Abstract; the BAC Chairperson then records the ranking.",
      };
    case "failed":
      return {
        text: `${evaluation.failureReason ?? "No bidder remained in contention."} All proceedings are preserved; the BAC Secretariat prepares the applicable next procedure.`,
      };
    default:
      return null;
  }
}

function TwgMembers({ members }: { members: string[] }) {
  return (
    <div>
      <p className="text-[13px] text-slate-500">Technical Working Group</p>
      <ul className="mt-2 space-y-2">
        {members.map((member) => {
          const split = member.indexOf(" (");
          const name = split > 0 ? member.slice(0, split) : member;
          const role = split > 0 ? member.slice(split + 2).replace(/\)$/, "") : undefined;

          return (
            <li key={member} className="text-sm">
              <span className="block text-slate-800">{name}</span>
              {role ? <span className="block text-xs text-slate-500">{role}</span> : null}
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs text-slate-500">Assignments and conflict-of-interest declarations are kept by BAC Administration.</p>
    </div>
  );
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
        title={opening ? "No evaluation for this procurement yet" : "This evaluation is not available to you"}
        description={
          opening
            ? "The evaluation starts after the authorised bid opening. Until then every bid stays sealed."
            : "The reference may be wrong, or the procurement is outside your assignments. A TWG member sees a procurement once BAC Administration assigns their TWG to it."
        }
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
  const failedFrom = evaluation.history.find((entry) => entry.toStatus === "failed")?.fromStatus as EvaluationStatus | undefined;
  const stepIndex = evaluation.status === "failed" ? STAGE_INDEX[failedFrom ?? "completeness"] : STAGE_INDEX[evaluation.status];
  const printAbstract = activeTab === "abstract";
  const hideOnPrint = printAbstract ? "print:hidden" : undefined;
  const guidance = stageGuidance(evaluation);
  const evaluating = ["completeness", "technical", "financial"].includes(evaluation.status);
  // Connected mode: findings of a reached stage can be recorded or corrected (with a reason) while the activity is under evaluation.
  const stageOpen = (stage: "completeness" | "technical" | "financial") =>
    PROCUREMENT_FROM_API ? evaluation.activityState === "evaluating" && STAGE_INDEX[evaluation.status] >= STAGE_INDEX[stage] && evaluation.status !== "ranked" : evaluation.status === stage;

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

  const linked: LinkedItem[] = opening ? [{ label: "Bid opening", value: stateMeta(openingWorkflow, opening.status).label, href: routes.bidOpening(evaluation.activityId) }] : [];

  return (
    <div>
      <div className={hideOnPrint}>
        <PageHeader
          title={evaluation.title}
          breadcrumbs={[{ label: "Bidding & Evaluation" }, { label: "Evaluations", href: routes.evaluations }, { label: evaluation.activityRef }]}
          badges={
            <>
              <WorkflowStatusBadge workflow={evaluationWorkflow} status={evaluation.status} size="md" />
              {unresolved.length > 0 ? (
                <MetaItem>
                  <span className="size-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden />
                  Protest pending
                </MetaItem>
              ) : null}
            </>
          }
          meta={
            <>
              <MetaItem>{evaluation.modeLabel}</MetaItem>
              <MetaItem>
                <RefCode>{evaluation.activityRef}</RefCode>
              </MetaItem>
              <MetaItem>{officeName(evaluation.officeId)}</MetaItem>
              <MetaItem>
                ABC <Money value={evaluation.abc} className="font-medium text-slate-800" />
              </MetaItem>
              <MetaItem>Opened {formatDateTime(evaluation.openedAt)}</MetaItem>
              <MetaItem>
                {evaluation.bidders.length} bid{evaluation.bidders.length === 1 ? "" : "s"} · {biddersInContention(evaluation)} in contention
              </MetaItem>
              {evaluation.dueAt && evaluating ? (
                <MetaItem>
                  TWG due <CountdownChip target={evaluation.dueAt} passedLabel="Overdue" passedTone="warning" />
                </MetaItem>
              ) : null}
            </>
          }
        />
      </div>

      <div className={printAbstract ? PRINT_ABSTRACT_ONLY : undefined}>
        <RecordLayout
          lifecycle={
            <div data-print-hide>
              <Stepper steps={STEPS} current={evaluation.status === "ranked" ? 4 : stepIndex} failed={evaluation.status === "failed"} />
            </div>
          }
          actions={
            <div data-print-hide>
              <StatusActionsCard
                workflow={evaluationWorkflow}
                record={evaluation}
                onDone={PROCUREMENT_FROM_API ? (toStatus) => setTab(DEFAULT_TAB[toStatus as EvaluationStatus] ?? null) : handleDone}
                runner={PROCUREMENT_FROM_API ? (actionCode, reason) => runEvaluationAction(current, actionCode, reason, computeRanking(current).map((entry) => entry.submissionId)) : undefined}
                description={
                  guidance ? (
                    <div>
                      {guidance.who ? <p className="text-[13px] text-slate-500">{guidance.who}</p> : null}
                      <p className="mt-0.5 text-sm text-slate-700">{guidance.text}</p>
                    </div>
                  ) : undefined
                }
                footer={<TwgMembers members={evaluation.twgMembers} />}
              >
                {unresolved.length > 0 ? (
                  <Alert tone="warning" icon={Gavel} title="Award recommendation blocked">
                    {unresolved.map((item) => item.referenceNo).join(", ")} unresolved. Evaluation may continue, but no award recommendation can be prepared.
                  </Alert>
                ) : null}
              </StatusActionsCard>
            </div>
          }
          aside={
            <div data-print-hide>
              <LinkedRecordsCard
                projectKey={evaluation.projectKey}
                items={linked}
                fallback={[{ label: "Procurement activity", value: <RefCode>{evaluation.activityRef}</RefCode>, href: routes.activity(evaluation.activityId) }]}
              />
            </div>
          }
        >
          <div className={hideOnPrint}>
            <BidderCards evaluation={evaluation} />
          </div>

          <div className={hideOnPrint}>
            <Tabs tabs={tabs} value={activeTab} onChange={setTab} />
          </div>

          {activeTab === "completeness" ? <CompletenessTab evaluation={evaluation} submissions={submissions} editable={stageOpen("completeness") && can("bidding.completeness.record")} /> : null}
          {activeTab === "technical" ? <TechnicalTab evaluation={evaluation} submissions={submissions} editable={stageOpen("technical") && can("bidding.evaluation.record")} /> : null}
          {activeTab === "financial" ? <FinancialTab evaluation={evaluation} submissions={submissions} editable={stageOpen("financial") && can("bidding.evaluation.record")} /> : null}
          {activeTab === "abstract" ? <AbstractTab evaluation={evaluation} opening={opening} canGenerate={can("bidding.abstract.generate")} /> : null}
          {activeTab === "ranking" ? <RankingTab evaluation={evaluation} /> : null}
          {activeTab === "postqual" ? <PostQualTab evaluation={evaluation} postQuals={evaluationPostQuals} submissions={submissions} unresolvedProtests={unresolved} /> : null}
          {activeTab === "protests" ? <ActivityProtests protests={activityProtests} /> : null}
          {activeTab === "documents" ? (
            <Card title="Documents">
              <DocumentList
                documents={evaluation.documents}
                canUpload={!PROCUREMENT_FROM_API && can("document.version.upload")}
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
        </RecordLayout>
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
