"use client";

import { Suspense, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Building2, CalendarClock, CircleAlert, CheckCircle2, FileSearch, Hash, Info, UserRound, Wallet } from "lucide-react";
import { AccessDenied, FullPageLoader, RequirePermission } from "@/components/access/guards";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DescriptionList, Money } from "@/components/ui/data-display";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { DocumentList } from "@/components/workflow/documents";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { TraceabilityChain } from "@/components/workflow/lifecycle";
import { WorkflowActions, WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { PR_VIEW_PERMISSIONS } from "@/features/procurement/permissions";
import { PrFundingCard, PrItemsSection, PrMarketSection, PrTorSection } from "@/features/procurement/pr-parts";
import { cafFor, ppmpItemById, ppmpRemaining, prNextStep, type CafLite } from "@/features/procurement/pr-logic";
import { openActivityFromPr, patchPurchaseRequest } from "@/features/procurement/store-ops";
import { formatDate, formatDateTime } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { useCollection, useRecord } from "@/mock/hooks";
import type { ProcurementActivity, PurchaseRequest } from "@/mock/modules/procurement/types";
import { prReadinessIssues, prWorkflow } from "@/mock/modules/procurement/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { documentRef } from "@/mock/seed-helpers";
import { actorOf, useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

const DOCUMENT_KINDS = ["Purchase Request form", "Terms of Reference / specifications", "Market study", "Supplier quotation", "Supporting document"];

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
  const next = prNextStep(pr, caf, activity);
  const item = ppmpItemById(pr.ppmpItemId);
  const remaining = item ? ppmpRemaining(item, prs, activities, pr.id) : pr.ppmpAvailable;
  const editable = (pr.status === "draft" || pr.status === "returned") && canSeeOffice(user, pr.officeId);
  const readiness = pr.status === "draft" || pr.status === "returned" ? prReadinessIssues(pr) : [];
  const meta = stateMeta(prWorkflow, pr.status);
  const openBlocker = caf.state !== "issued" ? "Available once the Budget Section issues the CAF for this request." : null;

  function openActivity(): string | void {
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
    { id: "documents", label: "Documents", count: pr.documents.length },
    { id: "history", label: "History" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={pr.title}
        breadcrumbs={[{ label: "Procurement" }, { label: "Purchase requests", href: routes.purchaseRequests }, { label: pr.number }]}
        badges={
          <>
            <WorkflowStatusBadge workflow={prWorkflow} status={pr.status} size="md" />
            <Badge tone="neutral">FY {pr.fiscalYear}</Badge>
          </>
        }
        meta={
          <>
            <MetaItem icon={Hash}>{pr.number}</MetaItem>
            <MetaItem icon={Building2}>{officeName(pr.officeId)}</MetaItem>
            <MetaItem icon={Wallet}>
              <Money value={pr.total} className="font-medium text-slate-800" />
            </MetaItem>
            <MetaItem icon={UserRound}>{pr.requestedByName}</MetaItem>
            <MetaItem icon={CalendarClock}>{pr.submittedAt ? `Submitted ${formatDate(pr.submittedAt)}` : `Created ${formatDate(pr.createdAt)}`}</MetaItem>
          </>
        }
        actions={
          <LinkButton href={routes.purchaseRequests} variant="secondary" icon={ArrowLeft}>
            All requests
          </LinkButton>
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
      {pr.status === "approved" ? (
        <Alert tone={next.tone} title={next.label}>
          {next.detail}
        </Alert>
      ) : null}

      {pr.projectKey ? (
        <Card title="Traceability" description="The approved plan this request comes from and the records that follow it.">
          <TraceabilityChain projectKey={pr.projectKey} />
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Tabs tabs={tabs} value={tab} onChange={setTab} />

          {tab === "details" ? <PrItemsSection pr={pr} remaining={remaining} canEdit={editable && can("procurement.pr.update")} /> : null}
          {tab === "market" ? (
            <PrMarketSection pr={pr} canEdit={editable && (can("procurement.pr.update") || can("procurement.market_study.manage"))} canSeeSuppliers={can("supplier.record.view")} />
          ) : null}
          {tab === "tor" ? <PrTorSection pr={pr} canEdit={editable && (can("procurement.pr.update") || can("procurement.tor.manage"))} /> : null}
          {tab === "documents" ? (
            <Card title="Documents" description="Versioned attachments. An approved version is never overwritten.">
              <DocumentList
                documents={pr.documents}
                canUpload={pr.status !== "rejected" && (can("document.version.upload") || can("procurement.pr.update"))}
                kinds={DOCUMENT_KINDS}
                onUpload={(file, kind) =>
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
                  )
                }
              />
            </Card>
          ) : null}
          {tab === "history" ? (
            <div className="space-y-6">
              <Card title="Request history">
                <HistoryTimeline history={pr.history} workflow={prWorkflow} />
              </Card>
              {can("audit.trail.view") ? (
                <Card title="Audit events">
                  <AuditTrailPanel entityType="purchaseRequests" entityId={pr.id} />
                </Card>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="space-y-6">
          <Card title="Status & actions">
            <div className="space-y-4">
              <div>
                <WorkflowStatusBadge workflow={prWorkflow} status={pr.status} size="md" />
                {pr.status === "approved" ? <p className="mt-2 text-sm font-medium text-slate-800">{next.label}</p> : null}
                {meta.description ? <p className="mt-2 text-sm text-slate-600">{meta.description}</p> : null}
              </div>
              {pr.status === "draft" || pr.status === "returned" ? (
                <div className="rounded-lg border border-slate-200 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Ready to submit?</p>
                  {readiness.length === 0 ? (
                    <p className="mt-1.5 flex items-start gap-2 text-sm text-emerald-700">
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
                      Everything required is complete.
                    </p>
                  ) : (
                    <ul className="mt-1.5 space-y-1.5 text-sm text-slate-700">
                      {readiness.map((issue) => (
                        <li key={issue} className="flex items-start gap-2">
                          <CircleAlert className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden />
                          {issue}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}
              <WorkflowActions workflow={prWorkflow} record={pr} />
              <p className="flex items-start gap-1.5 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                The requester, endorser and approver must be different people. Every action is recorded in the history and audit trail.
              </p>
            </div>
          </Card>

          <PrFundingCard pr={pr} caf={caf} activity={activity} openBlocker={openBlocker} canOpen={can("procurement.activity.open")} onOpen={openActivity} />

          <Card title="Key facts">
            <DescriptionList
              columns={1}
              items={[
                { label: "Request total", value: <Money value={pr.total} className="font-semibold" /> },
                { label: "Final PPMP item", value: <span className="font-mono text-xs">{pr.ppmpItemRef}</span>, hint: item ? `${item.title} · ${item.schedule}` : undefined },
                { label: "Fund source", value: pr.fundSource },
                { label: "Submitted", value: pr.submittedAt ? formatDateTime(pr.submittedAt) : "Not yet submitted" },
                ...(pr.endorsedAt ? [{ label: "Endorsed", value: formatDateTime(pr.endorsedAt), hint: pr.endorsedByName }] : []),
                ...(pr.approvedAt ? [{ label: "Approved", value: formatDateTime(pr.approvedAt), hint: pr.approvedByName }] : []),
              ]}
            />
          </Card>
        </div>
      </div>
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
