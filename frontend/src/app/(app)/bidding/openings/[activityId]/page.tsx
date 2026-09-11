"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Building2, CalendarClock, ExternalLink, Gavel, Hash, LockKeyhole, MapPin, Wallet } from "lucide-react";
import { AccessDenied, FullPageLoader, RequirePermission } from "@/components/access/guards";
import { Badge, MockBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DescriptionList, Money } from "@/components/ui/data-display";
import { EmptyState } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { DocumentList } from "@/components/workflow/documents";
import { LifecycleStepper, TraceabilityChain } from "@/components/workflow/lifecycle";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { AttendancePanel, VideoEvidenceCard } from "@/features/bidding/opening/attendance";
import { ControlRoom } from "@/features/bidding/opening/control-room";
import { activeSubmissionsOf, afterOpeningTransition } from "@/features/bidding/opening/effects";
import { ObserversPanel } from "@/features/bidding/opening/observers";
import { OpeningRecord } from "@/features/bidding/opening/opening-record";
import { SubmissionsTable } from "@/features/bidding/opening/submissions-table";
import { OPENING_VIEW_PERMISSIONS } from "@/features/bidding/permissions";
import { StatusActionsCard } from "@/features/bidding/status-card";
import { patchBiddingRecord } from "@/features/bidding/store-ops";
import { formatDateTime } from "@/lib/format";
import { newId, nowIso, runTransition } from "@/mock/actions";
import { toDate } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import type { ActivityLite, BidEvaluation, BidOpening, BidSubmission } from "@/mock/modules/bidding/types";
import { openingWorkflow } from "@/mock/modules/bidding/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import { SPINE_BY_KEY, STAGES, type ActivityStage } from "@/mock/spine";
import { documentRef } from "@/mock/seed-helpers";
import { evaluateActions } from "@/mock/workflow";

function OpeningContent() {
  const params = useParams<{ activityId: string }>();
  const activityId = params.activityId;
  const { user, can, canAny } = useSession();
  const toast = useToast();
  const openings = useCollection<BidOpening>("bidOpenings");
  const allSubmissions = useCollection<BidSubmission>("bidSubmissions");
  const evaluations = useCollection<BidEvaluation>("bidEvaluations");
  const activities = useCollection<ActivityLite>("procurementActivities");
  const [tab, setTab] = useState<string | null>(null);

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
  const withdrawn = submissions.length - active.length;
  const evaluation = evaluations.find((item) => item.activityId === activityId);
  const project = SPINE_BY_KEY.get(opening.projectKey);
  const activity = activities.find((item) => item.id === activityId);
  const activityStage = (activity?.status ?? project?.stage) as ActivityStage | undefined;
  const preparing = opening.status === "scheduled" || opening.status === "intake_closed";
  const availability = evaluateActions(openingWorkflow, opening, actorOf(user));
  const openAvailability = availability.find((item) => item.action.code === "open_bids");
  const activeTab = tab ?? (opening.status === "opened" ? "record" : "submissions");

  function handleDone(toStatus: string) {
    const message = afterOpeningTransition(toStatus, { opening: current, submissions: allSubmissions, evaluations, activities, user: sessionUser });

    if (toStatus === "opened") {
      setTab("record");
    }

    if (message) {
      toast.info(toStatus === "intake_closed" ? "Submissions frozen" : toStatus === "opened" ? "Opening record created" : STAGES.failed.label, message);
    }
  }

  function confirmOpen(): string | void {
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

  return (
    <div className="space-y-6">
      <PageHeader
        title={opening.title}
        breadcrumbs={[{ label: "Bidding & Evaluation" }, { label: "Bid openings", href: routes.bidOpenings }, { label: opening.activityRef }]}
        badges={
          <>
            <WorkflowStatusBadge workflow={openingWorkflow} status={opening.status} size="md" />
            <Badge tone="neutral">{opening.modeLabel}</Badge>
          </>
        }
        meta={
          <>
            <MetaItem icon={Hash}>{opening.activityRef}</MetaItem>
            <MetaItem icon={Building2}>{officeName(opening.officeId)}</MetaItem>
            <MetaItem icon={Wallet}>
              ABC <Money value={opening.abc} className="font-medium text-slate-800" />
            </MetaItem>
            <MetaItem icon={CalendarClock}>Opening {formatDateTime(opening.openingAt)}</MetaItem>
            <MetaItem icon={MapPin}>{opening.venue}</MetaItem>
          </>
        }
        actions={
          <>
            <LinkButton href={routes.activity(opening.activityId)} variant="secondary" icon={ExternalLink}>
              Procurement activity
            </LinkButton>
            {evaluation ? (
              <LinkButton href={routes.evaluation(opening.activityId)} iconRight={ArrowRight}>
                Evaluation
              </LinkButton>
            ) : null}
          </>
        }
      />

      <ControlRoom
        opening={opening}
        activeCount={active.length}
        sealedCount={sealedCount}
        openAvailability={openAvailability}
        onConfirmOpen={confirmOpen}
        canSimulate={canAny(["bidding.intake.close", "bidding.opening.execute", "bidding.opening.prepare"])}
        onSimulate={simulateDeadline}
        onResetSimulation={resetSimulation}
        evaluationHref={evaluation ? routes.evaluation(opening.activityId) : undefined}
        onShowRecord={() => setTab("record")}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Tabs tabs={tabs} value={activeTab} onChange={setTab} />

          {activeTab === "submissions" ? (
            <div className="space-y-3">
              <SubmissionsTable submissions={submissions} canSeeMetadata={can("bidding.submission.view_metadata")} canSeeContents={can("bidding.submission.access_after_opening")} />
              <p className="flex items-start gap-1.5 text-xs text-slate-500">
                <LockKeyhole className="mt-0.5 size-3.5 shrink-0" aria-hidden />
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
            <Card title="Documents" description="Invitation, bulletins, minutes, attendance and abstract of bids as read.">
              <DocumentList
                documents={opening.documents}
                canUpload={can("document.version.upload")}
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

          {project ? (
            <Card title="Procurement context" description="Where this procurement sits in the lifecycle, and its linked records.">
              <div className="space-y-5">
                {activityStage ? <LifecycleStepper stage={activityStage} interruptedAt="receiving" /> : null}
                <TraceabilityChain projectKey={project.key} />
              </div>
            </Card>
          ) : null}
        </div>

        <div className="space-y-6">
          <StatusActionsCard workflow={openingWorkflow} record={opening} onDone={handleDone} />

          <Card title="Key facts">
            <DescriptionList
              columns={1}
              items={[
                { label: "Approved budget (ABC)", value: <Money value={opening.abc} /> },
                { label: "Bid deadline", value: formatDateTime(opening.bidDeadline) },
                { label: "Scheduled opening", value: formatDateTime(opening.openingAt) },
                { label: "Submissions", value: `${active.length} active${withdrawn > 0 ? ` · ${withdrawn} withdrawn` : ""}`, hint: sealedCount > 0 ? `${sealedCount} still sealed` : undefined },
                {
                  label: "Key custody",
                  value: (
                    <span className="flex flex-wrap items-center gap-1.5">
                      Server-held key <MockBadge>Pending BRHMC decision</MockBadge>
                    </span>
                  ),
                },
              ]}
            />
          </Card>

          <Card title="Related">
            <ul className="space-y-2 text-sm">
              <li>
                <Link href={routes.activity(opening.activityId)} className="inline-flex items-center gap-1.5 font-medium text-brand-700 hover:underline">
                  <ExternalLink className="size-4" aria-hidden /> Procurement activity {opening.activityRef}
                </Link>
              </li>
              {evaluation ? (
                <li>
                  <Link href={routes.evaluation(opening.activityId)} className="inline-flex items-center gap-1.5 font-medium text-brand-700 hover:underline">
                    <ArrowRight className="size-4" aria-hidden /> Evaluation and ranking
                  </Link>
                </li>
              ) : null}
              <li>
                <Link href={routes.protests} className="inline-flex items-center gap-1.5 font-medium text-brand-700 hover:underline">
                  <Gavel className="size-4" aria-hidden /> Protests and motions
                </Link>
              </li>
            </ul>
          </Card>
        </div>
      </div>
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
