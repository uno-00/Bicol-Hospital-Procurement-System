"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, CalendarClock, CalendarDays, FileSearch, FileText, Hash, History, Megaphone, Send, Tag, Wallet } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/data-display";
import { EmptyState } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { DocumentList } from "@/components/workflow/documents";
import { HistoryTimeline } from "@/components/workflow/history";
import { routes } from "@/config/routes";
import { ClarificationsPanel } from "@/features/suppliers/clarification-panel";
import { BulletinList, OpportunitySchedule } from "@/features/suppliers/opportunity-parts";
import { BacContactCard, KeyDatesCard, OpportunityOverview, OpportunityRequirements } from "@/features/suppliers/opportunity-sections";
import { activeSubmission, participationFor, useOpportunity } from "@/features/suppliers/opportunities";
import { ParticipationPanel } from "@/features/suppliers/participation-panel";
import { RequirePortalPermission, usePortal } from "@/features/suppliers/portal";
import { formatDateTime } from "@/lib/format";
import { useCollection } from "@/mock/hooks";
import type { BidSubmissionRecord, SupplierParticipation } from "@/mock/modules/suppliers/types";
import { supplierParticipationWorkflow } from "@/mock/modules/suppliers/workflows";

function OpportunityNotFound() {
  return (
    <Card>
      <EmptyState
        icon={FileSearch}
        title="Opportunity not found"
        description="It may not be published yet, or the link is incorrect."
        action={
          <LinkButton href={routes.portalOpportunities} variant="secondary" icon={ArrowLeft}>
            Back to opportunities
          </LinkButton>
        }
      />
    </Card>
  );
}

function OpportunityDetailContent() {
  const { id } = useParams<{ id: string }>();
  const portal = usePortal();
  const opportunity = useOpportunity(id);
  const participations = useCollection<SupplierParticipation>("supplierParticipations");
  const submissions = useCollection<BidSubmissionRecord>("bidSubmissions");
  const [tab, setTab] = useState("overview");

  if (!opportunity) {
    return <OpportunityNotFound />;
  }

  const profile = portal.profile;

  if (!profile) {
    return <EmptyState icon={FileSearch} title="Your supplier record could not be found" description="Sign out and sign in again. If the problem continues, contact the BAC Secretariat." />;
  }

  const participation = participationFor(participations, profile.id, opportunity.activityId);
  const submission = activeSubmission(submissions, profile.id, opportunity.activityId);
  const detail = opportunity.detail;
  const canSubmit = participation?.status === "joined" && !submission && opportunity.acceptingBids && portal.can("portal.bid.submit");

  const tabs = [
    { id: "overview", label: "Overview" },
    { id: "schedule", label: "Schedule" },
    { id: "requirements", label: "Requirements" },
    { id: "bulletins", label: "Bid bulletins", count: detail.bulletins.length },
    { id: "clarifications", label: "Clarifications", count: detail.publishedClarifications.length },
    { id: "documents", label: "Documents", count: opportunity.documents.length },
    ...(participation ? [{ id: "activity", label: "Your activity", count: participation.history.length }] : []),
  ];
  const activeTab = tabs.some((candidate) => candidate.id === tab) ? tab : "overview";

  return (
    <div className="space-y-6">
      <PageHeader
        title={opportunity.title}
        breadcrumbs={[{ label: "Dashboard", href: routes.portal }, { label: "Opportunities", href: routes.portalOpportunities }, { label: opportunity.reference }]}
        badges={
          <>
            <StatusBadge label={opportunity.statusLabel} tone={opportunity.statusTone} size="md" />
            {opportunity.detail.bulletins.length > 0 ? (
              <Badge tone="warning" icon={Megaphone}>
                {opportunity.detail.bulletins.length} bid bulletin{opportunity.detail.bulletins.length === 1 ? "" : "s"}
              </Badge>
            ) : null}
          </>
        }
        description={`${opportunity.category} · ${opportunity.modeLabel}`}
        meta={
          <>
            <MetaItem icon={Hash}>{opportunity.reference}</MetaItem>
            <MetaItem icon={Wallet}>
              ABC <Money value={opportunity.abc} className="font-medium text-slate-800" />
            </MetaItem>
            <MetaItem icon={CalendarClock}>{opportunity.deadline ? `Deadline ${formatDateTime(opportunity.deadline)}` : "Deadline not published"}</MetaItem>
            <MetaItem icon={Tag}>{opportunity.detail.lot}</MetaItem>
          </>
        }
        actions={
          canSubmit ? (
            <LinkButton href={routes.portalSubmit(opportunity.activityId)} icon={Send}>
              Submit sealed bid
            </LinkButton>
          ) : undefined
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Tabs tabs={tabs} value={activeTab} onChange={setTab} />
          {activeTab === "overview" ? <OpportunityOverview opportunity={opportunity} /> : null}
          {activeTab === "schedule" ? (
            <Card title="Schedule of bidding activities" icon={CalendarDays} description="Dates change only through a bid bulletin.">
              <OpportunitySchedule opportunity={opportunity} />
            </Card>
          ) : null}
          {activeTab === "requirements" ? <OpportunityRequirements opportunity={opportunity} /> : null}
          {activeTab === "bulletins" ? (
            <Card title="Bid bulletins" icon={Megaphone} description="Amendments and supplemental information. Every bulletin forms part of the bidding documents.">
              <BulletinList bulletins={detail.bulletins} />
            </Card>
          ) : null}
          {activeTab === "clarifications" ? <ClarificationsPanel opportunity={opportunity} profile={profile} participation={participation} portal={portal} /> : null}
          {activeTab === "documents" ? (
            <Card title="Bidding documents" icon={FileText} description="Documents issued by the BAC Secretariat for this opportunity.">
              <DocumentList documents={opportunity.documents} emptyText="No documents issued through the portal yet. Contact the BAC Secretariat for the bidding documents." />
            </Card>
          ) : null}
          {activeTab === "activity" && participation ? (
            <Card title="Your activity" icon={History} description="Every step of your participation, newest first.">
              <HistoryTimeline history={participation.history} workflow={supplierParticipationWorkflow} />
            </Card>
          ) : null}
        </div>

        <div className="space-y-6">
          <ParticipationPanel opportunity={opportunity} profile={profile} participation={participation} submission={submission} portal={portal} />
          <KeyDatesCard opportunity={opportunity} />
          <BacContactCard />
        </div>
      </div>
    </div>
  );
}

export default function PortalOpportunityPage() {
  return (
    <RequirePortalPermission anyOf={["portal.opportunity.view"]}>
      <OpportunityDetailContent />
    </RequirePortalPermission>
  );
}
