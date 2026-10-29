"use client";

import { PROCUREMENT_FROM_API } from "@/config/env";
import { openActivity as openProcurementActivity, uploadPrDocument } from "@/lib/api/procurement-commands";
import { Suspense, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, FileSearch } from "lucide-react";
import { PrintableSheet, PrintButton } from "@/features/contracts/print";
import { PurchaseRequestForm } from "@/features/procurement/pr-form";
import { AccessDenied, FullPageLoader, RequirePermission } from "@/components/access/guards";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Money, RefCode } from "@/components/ui/data-display";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { DocumentList } from "@/components/workflow/documents";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { LifecycleStepper } from "@/components/workflow/lifecycle";
import { RecordLayout } from "@/components/workflow/record-layout";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { effectiveStage } from "@/features/procurement/activity-logic";
import { PR_VIEW_PERMISSIONS } from "@/features/procurement/permissions";
import { PrItemsSection, PrLinkedRecords, PrMarketSection, PrNextStepCard, PrTorSection } from "@/features/procurement/pr-parts";
import { cafFor, ppmpItemById, ppmpRemaining, type CafInfo, type CafLite } from "@/features/procurement/pr-logic";
import { openActivityFromPr, patchPurchaseRequest } from "@/features/procurement/store-ops";
import { formatDate } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { useCollection, useRecord } from "@/mock/hooks";
import type { ProcurementActivity, PurchaseRequest } from "@/mock/modules/procurement/types";
import { prWorkflow } from "@/mock/modules/procurement/workflows";
import { canSeeOffice, officeName, USERS } from "@/mock/people";
import { documentRef } from "@/mock/seed-helpers";
import { actorOf, useSession } from "@/mock/session";
import type { ActivityStage } from "@/mock/spine";

const DOCUMENT_KINDS = ["Purchase Request form", "Terms of Reference / specifications", "Market study", "Supplier quotation", "Supporting document"];

/** Where the request sits in the procurement lifecycle; none once rejected. */
function lifecycleStage(pr: PurchaseRequest, caf: CafInfo, activity: ProcurementActivity | undefined): ActivityStage | undefined {
  if (activity) {
    return activity.status;
  }

  switch (pr.status) {
    case "draft":
      return "draft_pr";
    case "submitted":
    case "endorsed":
      return "submitted";
    case "returned":
      return "returned";
    case "approved":
      return caf.state === "issued" ? "caf_issued" : "caf_pending";
    default:
      return undefined;
  }
}

function PurchaseRequestContent() {
  const { id } = useParams<{ id: string }>();
  const { user, can } = useSession();
  const router = useRouter();
  const toast = useToast();
  const pr = useRecord<PurchaseRequest>("purchaseRequests", id);
  const prs = useCollection<PurchaseRequest>("purchaseRequests");
  const activities = useCollection<ProcurementActivity>("procurementActivities");
  const cafs = useCollection<CafLite>("cafs");
  const awards = useCollection<{ id: string; activityId?: unknown }>("awards");
  const [tab, setTab] = useState("details");

  if (!user) {
    return null;
  }

  if (!pr) {
    return (
      <EmptyState
        icon={FileSearch}
        title="Purchase request not found"
        description="The link may be incorrect, or the request is no longer available. Check the PR number in the list."
        action={
          <LinkButton href={routes.purchaseRequests} variant="secondary" icon={ArrowLeft}>
            Back to purchase requests
          </LinkButton>
        }
      />
    );
  }

  if (!canSeeOffice(user, pr.officeId)) {
    return <AccessDenied title="This purchase request is outside your office scope" />;
  }

  const current = pr;
  const sessionUser = user;
  const caf = cafFor(pr, cafs);
  const activity = pr.activityId ? activities.find((item) => item.id === pr.activityId) : undefined;
  const item = ppmpItemById(pr.ppmpItemId);
  const remaining = item ? ppmpRemaining(item, prs, activities, pr.id) : pr.ppmpAvailable;
  const editable = (pr.status === "draft" || pr.status === "returned") && canSeeOffice(user, pr.officeId);
  const stage = lifecycleStage(pr, caf, activity);

  async function openActivity(): Promise<string | void> {
    if (PROCUREMENT_FROM_API) {
      const outcome = await openProcurementActivity(current.id);

      if (!outcome.ok) {
        return outcome.error;
      }

      toast.success("Procurement activity opened", "Request the mode decision from the BAC Chairperson next.");
      router.push(routes.activity(outcome.value));

      return;
    }

    const opened = openActivityFromPr({
      pr: current,
      caf,
      activities,
      otherActivityIds: awards.map((award) => (typeof award.activityId === "string" ? award.activityId : "")).filter(Boolean),
      actor: actorOf(sessionUser),
    });

    toast.success(`${opened.referenceNo} opened`, "The BAC Chairperson has been asked to decide the procurement mode.");
    router.push(routes.activity(opened.id));
  }

  const tabs = [
    { id: "details", label: "Details & items", count: pr.lineItems.length },
    { id: "market", label: "Market study", count: pr.marketStudy.quotations.length },
    { id: "tor", label: "TOR" },
    { id: "form", label: "PR form" },
    { id: "documents", label: "Documents", count: pr.documents.length },
    { id: "history", label: "History" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={pr.title}
        breadcrumbs={[{ label: "Procurement" }, { label: "Purchase requests", href: routes.purchaseRequests }, { label: pr.number }]}
        badges={<WorkflowStatusBadge workflow={prWorkflow} status={pr.status} size="md" />}
        meta={
          <>
            <MetaItem>
              <RefCode>{pr.number}</RefCode>
            </MetaItem>
            <MetaItem>{officeName(pr.officeId)}</MetaItem>
            <MetaItem>
              <Money value={pr.total} className="font-medium text-slate-800" />
            </MetaItem>
            <MetaItem>Requested by {pr.requestedByName}</MetaItem>
            <MetaItem>{pr.submittedAt ? `Submitted ${formatDate(pr.submittedAt)}` : `Created ${formatDate(pr.createdAt)}`}</MetaItem>
            <MetaItem>FY {pr.fiscalYear}</MetaItem>
          </>
        }
      />

      {pr.status === "returned" && pr.returnReason ? (
        <Alert tone="warning" title="Returned for correction">
          {pr.returnReason}
        </Alert>
      ) : null}
      {pr.status === "rejected" && pr.rejectReason ? (
        <Alert tone="danger" title="Rejected">
          {pr.rejectReason}
        </Alert>
      ) : null}

      <RecordLayout
        lifecycle={stage ? <LifecycleStepper stage={stage} interruptedAt={activity ? effectiveStage(activity) : undefined} /> : undefined}
        tabs={<Tabs tabs={tabs} value={tab} onChange={setTab} />}
        actions={<PrNextStepCard pr={pr} caf={caf} activity={activity} canOpen={can("procurement.activity.open")} onOpen={openActivity} />}
        aside={<PrLinkedRecords pr={pr} caf={caf} activity={activity} />}
      >
        {tab === "details" ? <PrItemsSection pr={pr} caf={caf} remaining={remaining} canEdit={editable && can("procurement.pr.update")} /> : null}
        {tab === "market" ? (
          <PrMarketSection pr={pr} canEdit={editable && (can("procurement.pr.update") || can("procurement.market_study.manage"))} canSeeSuppliers={can("supplier.record.view")} />
        ) : null}
        {tab === "tor" ? <PrTorSection pr={pr} canEdit={editable && (can("procurement.pr.update") || can("procurement.tor.manage"))} /> : null}
        {tab === "form" ? (
          <>
            <Card title="Purchase Request form" description="The request as a printed form, for signature on paper." actions={<PrintButton label="Print PR" />} />
            <PrintableSheet watermark={pr.status === "draft" ? "Draft" : undefined}>
              <PurchaseRequestForm
                pr={pr}
                requesterTitle={USERS.find((person) => person.id === pr.requestedById || person.email === pr.requestedById || person.name === pr.requestedByName)?.title}
                approverTitle={USERS.find((person) => person.name === pr.approvedByName)?.title}
              />
            </PrintableSheet>
          </>
        ) : null}
        {tab === "documents" ? (
          <Card title="Documents" description="An approved version is never overwritten.">
            <DocumentList
              documents={pr.documents}
              canUpload={pr.status !== "rejected" && (can("document.version.upload") || can("procurement.pr.update"))}
              kinds={DOCUMENT_KINDS}
              onUpload={async (file, kind) => {
                if (PROCUREMENT_FROM_API) {
                  if (!file.file) return "Choose the file again.";

                  const lower = kind.toLowerCase();
                  const outcome = await uploadPrDocument(current.id, lower.includes("terms") ? "tor" : lower.includes("market") ? "market_study" : lower.includes("specification") ? "specification" : "other", file.file);

                  return outcome.ok ? undefined : outcome.error;
                }

                patchPurchaseRequest(
                  current.id,
                  {
                    documents: [
                      ...current.documents,
                      documentRef(newId("doc"), file.name, kind, nowIso(), sessionUser.name, { fileType: file.fileType, sizeKb: file.sizeKb, status: current.status === "draft" ? "draft" : "pending_review" }),
                    ],
                  },
                  actorOf(sessionUser),
                  `Uploaded ${file.name} to ${current.number}`,
                  { historyAction: `Uploaded document: ${file.name}` },
                );
              }}
            />
          </Card>
        ) : null}
        {tab === "history" ? (
          <>
            <Card title="Request history">
              <HistoryTimeline history={pr.history} workflow={prWorkflow} />
            </Card>
            {can("audit.trail.view") ? (
              <Card title="Audit events">
                <AuditTrailPanel entityType="purchaseRequests" entityId={pr.id} />
              </Card>
            ) : null}
          </>
        ) : null}
      </RecordLayout>
    </div>
  );
}

export default function PurchaseRequestPage() {
  return (
    <RequirePermission anyOf={PR_VIEW_PERMISSIONS}>
      <Suspense fallback={<FullPageLoader />}>
        <PurchaseRequestContent />
      </Suspense>
    </RequirePermission>
  );
}
