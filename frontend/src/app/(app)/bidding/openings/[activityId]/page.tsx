"use client";

import { Suspense, useState } from "react";
import { useParams } from "next/navigation";
import { ArrowLeft, LockKeyhole } from "lucide-react";
import { AccessDenied, FullPageLoader, RequirePermission } from "@/components/access/guards";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Money, RefCode } from "@/components/ui/data-display";
import { EmptyState } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { TextLink } from "@/components/ui/text-link";
import { useToast } from "@/components/ui/toast";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { DocumentList } from "@/components/workflow/documents";
import { LifecycleStepper } from "@/components/workflow/lifecycle";
import { RecordLayout } from "@/components/workflow/record-layout";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { runOpeningAction } from "@/lib/api/procurement-commands";
import { LinkedRecordsCard, type LinkedItem } from "@/features/bidding/linked-records";
import { AttendancePanel, VideoEvidenceCard } from "@/features/bidding/opening/attendance";
import { ControlRoom, OpenBidsDialog, RehearsalPanel } from "@/features/bidding/opening/control-room";
import { activeSubmissionsOf, afterOpeningTransition } from "@/features/bidding/opening/effects";
import { ObserversPanel } from "@/features/bidding/opening/observers";
import { OpeningRecord } from "@/features/bidding/opening/opening-record";
import { SubmissionsTable } from "@/features/bidding/opening/submissions-table";
import { OPENING_VIEW_PERMISSIONS } from "@/features/bidding/permissions";
import { StatusActionsCard, type WaitingItem } from "@/features/bidding/status-card";
import { patchBiddingRecord } from "@/features/bidding/store-ops";
import { formatDateTime } from "@/lib/format";
import { newId, nowIso, runTransition } from "@/mock/actions";
import { toDate } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import { deadlinePassed } from "@/mock/modules/bidding/rules";
import type { ActivityLite, BidEvaluation, BidOpening, BidProtest, BidSubmission } from "@/mock/modules/bidding/types";
import { evaluationWorkflow, openingWorkflow } from "@/mock/modules/bidding/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import { SPINE_BY_KEY, STAGES, type ActivityStage } from "@/mock/spine";
import { documentRef } from "@/mock/seed-helpers";
import { evaluateActions, stateMeta } from "@/mock/workflow";

function OpeningContent() {
  const params = useParams<{ activityId: string }>();
  const activityId = params.activityId;
  const { user, can, canAny } = useSession();
  const toast = useToast();
  const openings = useCollection<BidOpening>("bidOpenings");
  const allSubmissions = useCollection<BidSubmission>("bidSubmissions");
  const evaluations = useCollection<BidEvaluation>("bidEvaluations");
  const activities = useCollection<ActivityLite>("procurementActivities");
  const protests = useCollection<BidProtest>("bidProtests");
  const [tab, setTab] = useState<string | null>(null);
  const [confirmingOpen, setConfirmingOpen] = useState(false);

  const opening = openings.find((item) => item.activityId === activityId);

  if (!user) {
    return null;
  }

  if (!opening) {
    return (
      <EmptyState
        icon={LockKeyhole}
        title="No bid opening for this procurement"
        description="An opening record is created when the opportunity is posted with a bid deadline. Check the reference or go back to the list."
        action={
          <LinkButton href={routes.bidOpenings} variant="secondary" icon={ArrowLeft}>
            Back to bid openings
          </LinkButton>
        }
      />
    );
  }

  if (!canSeeOffice(user, opening.officeId)) {
    return <AccessDenied title="This opening is outside your office scope" />;
  }

  const current = opening;
  const sessionUser = user;
  const submissions = allSubmissions.filter((item) => item.activityId === activityId).sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  const active = activeSubmissionsOf(allSubmissions, activityId);
  const sealedCount = active.filter((item) => item.sealed).length;
  const evaluation = evaluations.find((item) => item.activityId === activityId);
  const project = SPINE_BY_KEY.get(opening.projectKey);
  const activity = activities.find((item) => item.id === activityId);
  const activityStage = (activity?.status ?? project?.stage) as ActivityStage | undefined;
  const preparing = opening.status === "scheduled" || opening.status === "intake_closed";
  const openAvailability = evaluateActions(openingWorkflow, opening, actorOf(user)).find((item) => item.action.code === "open_bids");
  const activeTab = tab ?? (opening.status === "opened" ? "record" : "submissions");
  const canSimulate = canAny(["bidding.intake.close", "bidding.opening.execute", "bidding.opening.prepare"]);
  const showRehearsal = !PROCUREMENT_FROM_API && preparing && (canSimulate || Boolean(opening.simulatedNow)) && (Boolean(opening.simulatedNow) || !deadlinePassed(opening));
  const activityProtests = protests.filter((item) => item.activityId === activityId);
  const unresolvedProtests = activityProtests.filter((item) => item.status !== "resolved").length;

  function handleDone(toStatus: string) {
    const message = afterOpeningTransition(toStatus, { opening: current, submissions: allSubmissions, evaluations, activities, user: sessionUser });

    if (toStatus === "opened") {
      setTab("record");
    }

    if (message) {
      toast.info(toStatus === "intake_closed" ? "Submissions frozen" : toStatus === "opened" ? "Opening record created" : STAGES.failed.label, message);
    }
  }

  async function confirmOpen(): Promise<string | void> {
    if (PROCUREMENT_FROM_API) {
      // The backend checks the quorum, observers, video and key custody, then unseals and records the opening.
      const outcome = await runOpeningAction(current, "open_bids");

      if (!outcome.ok) {
        return outcome.error;
      }

      toast.success("Bids opened. Amounts have been read and recorded.");
      setTab("record");

      return;
    }

    const result = runTransition(openingWorkflow, current.id, "open_bids", actorOf(sessionUser));

    if (!result.ok) {
      return result.reasons.join(" ");
    }

    toast.success(result.message);
    handleDone(result.toStatus);
  }

  function simulateDeadline() {
    const simulated = new Date(toDate(current.bidDeadline).getTime() + 60_000).toISOString();

    patchBiddingRecord<BidOpening>("bidOpenings", current.id, { simulatedNow: simulated }, actorOf(sessionUser), `Rehearsal: bid deadline treated as reached for ${current.activityRef}`);
    toast.info("Rehearsal started", "This opening now behaves as if the deadline has just passed.");
  }

  function resetSimulation() {
    patchBiddingRecord<BidOpening>("bidOpenings", current.id, { simulatedNow: undefined }, actorOf(sessionUser), `Rehearsal ended for ${current.activityRef}`);
    toast.info("Rehearsal ended", "The countdown runs to the actual deadline again.");
  }

  const tabs = [
    { id: "submissions", label: "Sealed submissions", count: active.length },
    { id: "attendance", label: "Attendance & quorum" },
    { id: "observers", label: "Observers", count: opening.observers.length },
    ...(opening.status === "opened" ? [{ id: "record", label: "Opening record" }] : []),
    { id: "documents", label: "Documents", count: opening.documents.length },
    { id: "history", label: "History" },
  ];

  const waiting: WaitingItem[] =
    opening.status === "scheduled" && can("bidding.opening.execute")
      ? [{ key: "open_bids_after_intake", label: "Open bids", reason: "Available once bid intake is closed at the deadline. Amounts stay sealed for everyone, administrators included, until then." }]
      : [];

  const linked: LinkedItem[] = [
    evaluation ? { label: "Evaluation", value: stateMeta(evaluationWorkflow, evaluation.status).label, href: routes.evaluation(opening.activityId) } : { label: "Evaluation", value: "Not yet" },
    activityProtests.length > 0
      ? {
          label: "Protests",
          value: unresolvedProtests > 0 ? `${unresolvedProtests} unresolved` : `${activityProtests.length} resolved`,
          href: evaluation ? `${routes.evaluation(opening.activityId)}?tab=protests` : routes.protests,
        }
      : { label: "Protests", value: "None filed" },
  ];

  return (
    <div>
      <PageHeader
        title={opening.title}
        breadcrumbs={[{ label: "Bidding & Evaluation" }, { label: "Bid openings", href: routes.bidOpenings }, { label: opening.activityRef }]}
        badges={<WorkflowStatusBadge workflow={openingWorkflow} status={opening.status} size="md" />}
        meta={
          <>
            <MetaItem>{opening.modeLabel}</MetaItem>
            <MetaItem>
              <RefCode>{opening.activityRef}</RefCode>
            </MetaItem>
            <MetaItem>{officeName(opening.officeId)}</MetaItem>
            <MetaItem>
              ABC <Money value={opening.abc} className="font-medium text-slate-800" />
            </MetaItem>
            <MetaItem>Opening {formatDateTime(opening.openingAt)}</MetaItem>
            <MetaItem>{opening.venue}</MetaItem>
          </>
        }
      />

      <RecordLayout
        lifecycle={activityStage ? <LifecycleStepper stage={activityStage} interruptedAt="receiving" /> : undefined}
        actions={
          <StatusActionsCard
            workflow={openingWorkflow}
            record={opening}
            onDone={PROCUREMENT_FROM_API ? (toStatus) => (toStatus === "opened" ? setTab("record") : undefined) : handleDone}
            runner={PROCUREMENT_FROM_API ? (actionCode, reason) => runOpeningAction(current, actionCode, reason) : undefined}
            intercept={{ open_bids: () => setConfirmingOpen(true) }}
            waiting={waiting}
            footer={
              showRehearsal ? (
                <RehearsalPanel opening={opening} onSimulate={simulateDeadline} onResetSimulation={resetSimulation} />
              ) : opening.status === "opened" && evaluation ? (
                <TextLink href={routes.evaluation(opening.activityId)} arrow>
                  Open evaluation
                </TextLink>
              ) : undefined
            }
          >
            {opening.status === "failed" && opening.failureReason ? (
              <p className="text-sm text-slate-700">
                <span className="text-slate-500">Reason recorded: </span>
                {opening.failureReason}
              </p>
            ) : null}
          </StatusActionsCard>
        }
        aside={
          <LinkedRecordsCard
            projectKey={opening.projectKey}
            items={linked}
            fallback={[{ label: "Procurement activity", value: <RefCode>{opening.activityRef}</RefCode>, href: routes.activity(opening.activityId) }]}
          />
        }
      >
        {preparing ? <ControlRoom opening={opening} activeCount={active.length} sealedCount={sealedCount} /> : null}

        <Tabs tabs={tabs} value={activeTab} onChange={setTab} />

        {activeTab === "submissions" ? (
          <div className="space-y-3">
            <SubmissionsTable submissions={submissions} canSeeMetadata={can("bidding.submission.view_metadata")} canSeeContents={can("bidding.submission.access_after_opening")} />
            <p className="flex items-start gap-1.5 text-xs text-slate-500">
              <LockKeyhole className="mt-0.5 size-3.5 shrink-0 text-slate-400" aria-hidden />
              Receipt hashes let each supplier confirm that its sealed package is unchanged. The amount stays encrypted, with no readable value stored, until the opening transaction.
            </p>
          </div>
        ) : null}

        {activeTab === "attendance" ? (
          <div className="space-y-6">
            <AttendancePanel opening={opening} editable={preparing && can("bidding.opening.prepare")} />
            <VideoEvidenceCard opening={opening} editable={preparing && can("bidding.opening.prepare")} />
          </div>
        ) : null}

        {activeTab === "observers" ? <ObserversPanel opening={opening} editable={preparing && can("bidding.opening.record_observer")} /> : null}

        {activeTab === "record" ? <OpeningRecord opening={opening} canSupersede={can("bidding.opening.supersede_record")} /> : null}

        {activeTab === "documents" ? (
          <Card title="Documents">
            <DocumentList
              documents={opening.documents}
              canUpload={!PROCUREMENT_FROM_API && can("document.version.upload")}
              kinds={["Minutes of opening", "Attendance sheet", "Abstract as read", "Bid bulletin", "Observer invitation", "Supporting document"]}
              onUpload={(file, kind) =>
                patchBiddingRecord<BidOpening>(
                  "bidOpenings",
                  current.id,
                  { documents: [...current.documents, documentRef(newId("doc"), file.name, kind, nowIso(), sessionUser.name, { fileType: file.fileType, sizeKb: file.sizeKb, status: "pending_review" })] },
                  actorOf(sessionUser),
                  `Uploaded ${file.name} to ${current.activityRef} opening`,
                  { historyAction: `Uploaded document: ${file.name}` },
                )
              }
            />
          </Card>
        ) : null}

        {activeTab === "history" ? (
          <div className="space-y-6">
            <Card title="Opening history">
              <HistoryTimeline history={opening.history} workflow={openingWorkflow} />
            </Card>
            {can("audit.trail.view") ? (
              <Card title="Audit events (this session)">
                <AuditTrailPanel entityType="bidOpenings" entityId={opening.id} />
              </Card>
            ) : null}
          </div>
        ) : null}
      </RecordLayout>

      <OpenBidsDialog
        open={confirmingOpen}
        onClose={() => setConfirmingOpen(false)}
        opening={opening}
        activeCount={active.length}
        stepUp={openAvailability?.stepUp ?? true}
        onConfirm={confirmOpen}
      />
    </div>
  );
}

export default function BidOpeningPage() {
  return (
    <RequirePermission anyOf={OPENING_VIEW_PERMISSIONS}>
      <Suspense fallback={<FullPageLoader />}>
        <OpeningContent />
      </Suspense>
    </RequirePermission>
  );
}
