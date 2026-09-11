"use client";

import { Suspense, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Briefcase, Building2, CalendarClock, Hash, Scale, Wallet } from "lucide-react";
import { AccessDenied, FullPageLoader, RequirePermission } from "@/components/access/guards";
import { Badge, MockBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DescriptionList, Money } from "@/components/ui/data-display";
import { EmptyState } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { DocumentList } from "@/components/workflow/documents";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { LifecycleStepper, TraceabilityChain } from "@/components/workflow/lifecycle";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { CalendarTab } from "@/features/procurement/activity-calendar";
import { ClarificationsTab } from "@/features/procurement/activity-clarifications";
import { downstreamLinks, effectiveStage, type LinkedRecordLite } from "@/features/procurement/activity-logic";
import { ModeDecisionTab } from "@/features/procurement/activity-mode";
import { ActivityRelatedCard, OverviewTab } from "@/features/procurement/activity-overview";
import { ActivityStatusCard } from "@/features/procurement/activity-panel";
import { PostingsTab } from "@/features/procurement/activity-postings";
import { ACTIVITY_VIEW_PERMISSIONS } from "@/features/procurement/permissions";
import type { CafLite } from "@/features/procurement/pr-logic";
import { patchActivity } from "@/features/procurement/store-ops";
import { formatPlanned } from "@/features/procurement/ui";
import { newId, nowIso } from "@/mock/actions";
import { useCollection, useRecord } from "@/mock/hooks";
import type { ProcurementActivity, PurchaseRequest } from "@/mock/modules/procurement/types";
import { activityDetailWorkflow } from "@/mock/modules/procurement/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { documentRef } from "@/mock/seed-helpers";
import { actorOf, useSession } from "@/mock/session";

const TAB_IDS = ["overview", "mode", "calendar", "postings", "clarifications", "documents", "history"];
const DOCUMENT_KINDS = ["BAC resolution", "Minutes", "Bidding documents", "Request for Quotation", "Invitation to Bid", "Bid bulletin", "Posting evidence (recorded by staff)", "Supporting document"];

function ActivityContent() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const { user, can } = useSession();
  const activity = useRecord<ProcurementActivity>("procurementActivities", id);
  const prs = useCollection<PurchaseRequest>("purchaseRequests");
  const cafs = useCollection<CafLite>("cafs");
  const openings = useCollection<LinkedRecordLite>("bidOpenings");
  const evaluations = useCollection<LinkedRecordLite>("bidEvaluations");
  const awards = useCollection<LinkedRecordLite>("awards");
  const contracts = useCollection<LinkedRecordLite>("contracts");
  const [tab, setTab] = useState<string | null>(null);

  if (!user) {
    return null;
  }

  if (!activity) {
    return (
      <EmptyState
        icon={Briefcase}
        title="Procurement activity not found"
        description="The link may be incorrect, or the activity is no longer available. Check the reference number in the list."
        action={
          <LinkButton href={routes.activities} variant="secondary" icon={ArrowLeft}>
            Back to procurement activities
          </LinkButton>
        }
      />
    );
  }

  if (!canSeeOffice(user, activity.officeId)) {
    return <AccessDenied title="This procurement activity is outside your office scope" />;
  }

  const current = activity;
  const sessionUser = user;
  const seesMode = can("procurement.mode.view") || can("procurement.mode.approve");
  const tabIds = TAB_IDS.filter((tabId) => tabId !== "mode" || seesMode);
  const requested = searchParams.get("tab");
  const activeTab = tab ?? (requested && tabIds.includes(requested) ? requested : "overview");
  const links = downstreamLinks(activity, { openings, evaluations, awards, contracts });
  const opening = links.find((link) => link.key === "opening");
  const linkedPrs = prs.filter((pr) => activity.prIds.includes(pr.id));
  const pendingQuestions = activity.clarifications.filter((item) => item.status === "pending").length;
  const closed = ["closed", "cancelled"].includes(activity.status);

  const tabs = [
    { id: "overview", label: "Overview" },
    ...(seesMode ? [{ id: "mode", label: "Mode decision" }] : []),
    { id: "calendar", label: "Calendar of Activities", count: activity.calendar.length },
    { id: "postings", label: "Postings & bulletins", count: activity.postings.length + activity.bulletins.length },
    { id: "clarifications", label: "Clarifications", count: pendingQuestions > 0 ? pendingQuestions : undefined },
    { id: "documents", label: "Documents", count: activity.documents.length },
    { id: "history", label: "History" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={activity.title}
        breadcrumbs={[{ label: "Procurement" }, { label: "Procurement activities", href: routes.activities }, { label: activity.referenceNo }]}
        badges={
          <>
            <WorkflowStatusBadge workflow={activityDetailWorkflow} status={activity.status} size="md" />
            <Badge tone={activity.mode.decidedCode ? "neutral" : "warning"}>{activity.mode.decidedCode ? activity.modeLabel : "Mode decision pending"}</Badge>
          </>
        }
        meta={
          <>
            <MetaItem icon={Hash}>{activity.referenceNo}</MetaItem>
            <MetaItem icon={Building2}>{officeName(activity.officeId)}</MetaItem>
            <MetaItem icon={Wallet}>
              ABC <Money value={activity.abc} className="font-medium text-slate-800" />
            </MetaItem>
            {activity.bidDeadline ? <MetaItem icon={CalendarClock}>Bid deadline {formatPlanned(activity.bidDeadline)}</MetaItem> : null}
          </>
        }
        actions={
          <>
            <LinkButton href={routes.activities} variant="secondary" icon={ArrowLeft}>
              All activities
            </LinkButton>
            {opening ? (
              <LinkButton href={opening.href} iconRight={ArrowRight}>
                Bid opening
              </LinkButton>
            ) : null}
          </>
        }
      />

      <Card title="Lifecycle" description="Where this procurement stands, and the records linked to it.">
        <div className="space-y-5">
          <LifecycleStepper stage={activity.status} interruptedAt={effectiveStage(activity)} />
          {activity.projectKey ? <TraceabilityChain projectKey={activity.projectKey} /> : null}
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Tabs tabs={tabs} value={activeTab} onChange={setTab} />

          {activeTab === "overview" ? <OverviewTab activity={activity} prs={prs} fundSource={linkedPrs[0]?.fundSource} /> : null}
          {activeTab === "mode" && seesMode ? <ModeDecisionTab activity={activity} /> : null}
          {activeTab === "calendar" ? <CalendarTab activity={activity} canManage={can("procurement.calendar.manage")} /> : null}
          {activeTab === "postings" ? (
            <PostingsTab activity={activity} canPublish={can("procurement.posting.publish")} canIssue={can("procurement.bulletin.issue")} canExtend={can("procurement.bulletin.extend_deadline")} />
          ) : null}
          {activeTab === "clarifications" ? <ClarificationsTab activity={activity} canRespond={can("procurement.clarification.respond")} /> : null}
          {activeTab === "documents" ? (
            <Card title="Documents" description="BAC resolutions, minutes, bidding documents, bulletins and posting evidence. Approved versions are never overwritten.">
              <DocumentList
                documents={activity.documents}
                canUpload={!closed && can("document.version.upload")}
                kinds={DOCUMENT_KINDS}
                onUpload={(file, kind) =>
                  patchActivity(
                    current.id,
                    { documents: [...current.documents, documentRef(newId("doc"), file.name, kind, nowIso(), sessionUser.name, { fileType: file.fileType, sizeKb: file.sizeKb, status: "pending_review" })] },
                    actorOf(sessionUser),
                    `Uploaded ${file.name} to ${current.referenceNo}`,
                    { historyAction: `Uploaded document: ${file.name}` },
                  )
                }
              />
            </Card>
          ) : null}
          {activeTab === "history" ? (
            <div className="space-y-6">
              <Card title="Activity history">
                <HistoryTimeline history={activity.history} workflow={activityDetailWorkflow} />
              </Card>
              {can("audit.trail.view") ? (
                <Card title="Audit events">
                  <AuditTrailPanel entityType="procurementActivities" entityId={activity.id} />
                </Card>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="space-y-6">
          <ActivityStatusCard activity={activity} onShowMode={() => setTab(seesMode ? "mode" : "overview")} />

          <Card title="Key facts" icon={Scale}>
            <DescriptionList
              columns={1}
              items={[
                { label: "Approved budget (ABC)", value: <Money value={activity.abc} className="font-semibold" /> },
                { label: "Procurement mode", value: activity.mode.decidedCode ? activity.modeLabel : "Pending decision", hint: activity.mode.decidedAt ? `Decided by ${activity.mode.decidedByName}` : `Recommendation only: ${activity.mode.recommendation.label}` },
                { label: "Bid deadline", value: formatPlanned(activity.bidDeadline) },
                { label: "Opening of bids", value: formatPlanned(activity.openingAt) },
                {
                  label: "PhilGEPS reference",
                  value: activity.philgepsRef ? (
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono">{activity.philgepsRef}</span>
                      <MockBadge>Recorded by staff</MockBadge>
                    </span>
                  ) : (
                    "Not yet recorded"
                  ),
                },
                { label: "Bid bulletins", value: activity.bulletins.length === 0 ? "None issued" : `${activity.bulletins.length} issued` },
              ]}
            />
          </Card>

          <ActivityRelatedCard activity={activity} links={links} cafs={cafs} />
        </div>
      </div>
    </div>
  );
}

export default function ProcurementActivityPage() {
  return (
    <RequirePermission anyOf={ACTIVITY_VIEW_PERMISSIONS}>
      <Suspense fallback={<FullPageLoader />}>
        <ActivityContent />
      </Suspense>
    </RequirePermission>
  );
}
