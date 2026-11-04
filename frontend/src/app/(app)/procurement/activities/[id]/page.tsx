"use client";

import { PROCUREMENT_FROM_API } from "@/config/env";
import { uploadActivityDocument } from "@/lib/api/procurement-commands";
import { Suspense, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, Briefcase } from "lucide-react";
import { AccessDenied, FullPageLoader, RequirePermission } from "@/components/access/guards";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Money, RefCode } from "@/components/ui/data-display";
import { EmptyState } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { DocumentList } from "@/components/workflow/documents";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { LifecycleStepper } from "@/components/workflow/lifecycle";
import { RecordLayout } from "@/components/workflow/record-layout";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { CalendarTab } from "@/features/procurement/activity-calendar";
import { ClarificationsTab } from "@/features/procurement/activity-clarifications";
import { downstreamLinks, effectiveStage, type LinkedRecordLite } from "@/features/procurement/activity-logic";
import { ModeDecisionTab } from "@/features/procurement/activity-mode";
import { ActivityLinkedRecords, OverviewTab } from "@/features/procurement/activity-overview";
import { ActivityStatusCard } from "@/features/procurement/activity-panel";
import { PostingsTab } from "@/features/procurement/activity-postings";
import { ItbDocument } from "@/features/procurement/itb-document";
import { PrintableSheet, PrintButton } from "@/features/contracts/print";
import { userWithRole } from "@/features/planning/official-forms";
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
  const linkedPrs = prs.filter((pr) => activity.prIds.includes(pr.id));
  const pendingQuestions = activity.clarifications.filter((item) => item.status === "pending").length;
  const closed = ["closed", "cancelled"].includes(activity.status);
  const modeDecided = Boolean(activity.mode.decidedCode && activity.modeLabel);

  const tabs = [
    { id: "overview", label: "Overview" },
    ...(seesMode ? [{ id: "mode", label: "Mode decision" }] : []),
    { id: "calendar", label: "Calendar of Activities", count: activity.calendar.length },
    { id: "postings", label: "Postings & bulletins", count: activity.postings.length + activity.bulletins.length },
    ...(modeDecided ? [{ id: "itb", label: "Invitation to Bid" }] : []),
    { id: "clarifications", label: "Clarifications", count: pendingQuestions > 0 ? pendingQuestions : undefined },
    { id: "documents", label: "Documents", count: activity.documents.length },
    { id: "history", label: "History" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={activity.title}
        breadcrumbs={[{ label: "Procurement" }, { label: "Procurement activities", href: routes.activities }, { label: activity.referenceNo }]}
        badges={<WorkflowStatusBadge workflow={activityDetailWorkflow} status={activity.status} size="md" />}
        meta={
          <>
            <MetaItem>
              <RefCode>{activity.referenceNo}</RefCode>
            </MetaItem>
            <MetaItem>{officeName(activity.officeId)}</MetaItem>
            <MetaItem>
              ABC <Money value={activity.abc} className="font-medium text-slate-800" />
            </MetaItem>
            {modeDecided ? <MetaItem>{activity.modeLabel}</MetaItem> : null}
            {activity.bidDeadline ? <MetaItem>Bid deadline {formatPlanned(activity.bidDeadline)}</MetaItem> : null}
          </>
        }
      />

      <RecordLayout
        lifecycle={<LifecycleStepper stage={activity.status} interruptedAt={effectiveStage(activity)} />}
        tabs={<Tabs tabs={tabs} value={activeTab} onChange={setTab} />}
        actions={<ActivityStatusCard activity={activity} links={links} onShowMode={seesMode ? () => setTab("mode") : undefined} />}
        aside={<ActivityLinkedRecords activity={activity} links={links} cafs={cafs} />}
      >
        {activeTab === "overview" ? <OverviewTab activity={activity} prs={prs} fundSource={linkedPrs[0]?.fundSource} /> : null}
        {activeTab === "mode" && seesMode ? <ModeDecisionTab activity={activity} /> : null}
        {activeTab === "calendar" ? <CalendarTab activity={activity} canManage={can("procurement.calendar.manage")} /> : null}
        {activeTab === "postings" ? (
          <PostingsTab activity={activity} canPublish={can("procurement.posting.publish")} canIssue={can("procurement.bulletin.issue")} canExtend={can("procurement.bulletin.extend_deadline")} />
        ) : null}
        {activeTab === "itb" && modeDecided ? (
          <div className="space-y-4">
            <Card title="Invitation to Bid" description="In the wording of the Philippine Bidding Documents for Goods, Section I, filled from this activity and its Calendar of Activities. Blanks are completed by hand." actions={<PrintButton label="Print ITB" />} />
            <PrintableSheet>
              <ItbDocument activity={activity} fundSource={linkedPrs[0]?.fundSource} contactName={userWithRole("bac_secretariat")?.name} />
            </PrintableSheet>
          </div>
        ) : null}
        {activeTab === "clarifications" ? <ClarificationsTab activity={activity} canRespond={can("procurement.clarification.respond")} /> : null}
        {activeTab === "documents" ? (
          <Card title="Documents" description="Approved versions are never overwritten.">
            <DocumentList
              documents={activity.documents}
              canUpload={!closed && can("document.version.upload")}
              kinds={DOCUMENT_KINDS}
              onUpload={async (file, kind) => {
                if (PROCUREMENT_FROM_API) {
                  if (!file.file) return "Choose the file again.";

                  const outcome = await uploadActivityDocument(current.id, kind, file.file);

                  return outcome.ok ? undefined : outcome.error;
                }

                patchActivity(
                  current.id,
                  { documents: [...current.documents, documentRef(newId("doc"), file.name, kind, nowIso(), sessionUser.name, { fileType: file.fileType, sizeKb: file.sizeKb, status: "pending_review" })] },
                  actorOf(sessionUser),
                  `Uploaded ${file.name} to ${current.referenceNo}`,
                  { historyAction: `Uploaded document: ${file.name}` },
                );
              }}
            />
          </Card>
        ) : null}
        {activeTab === "history" ? (
          <>
            <Card title="Activity history">
              <HistoryTimeline history={activity.history} workflow={activityDetailWorkflow} />
            </Card>
            {can("audit.trail.view") ? (
              <Card title="Audit events">
                <AuditTrailPanel entityType="procurementActivities" entityId={activity.id} />
              </Card>
            ) : null}
          </>
        ) : null}
      </RecordLayout>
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
