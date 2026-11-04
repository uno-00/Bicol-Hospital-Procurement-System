"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, FileSearch } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { DocumentList } from "@/components/workflow/documents";
import { HistoryTimeline } from "@/components/workflow/history";
import { RecordLayout } from "@/components/workflow/record-layout";
import { routes } from "@/config/routes";
import { ClarificationsPanel } from "@/features/suppliers/clarification-panel";
import { BulletinList, OpportunitySchedule } from "@/features/suppliers/opportunity-parts";
import { BacContactCard, OpportunityMeta, OpportunityOverview, OpportunityRequirements } from "@/features/suppliers/opportunity-sections";
import { activeSubmission, participationFor, useOpportunity } from "@/features/suppliers/opportunities";
import { ParticipationPanel } from "@/features/suppliers/participation-panel";
import { BidForm, BidSecuringDeclaration } from "@/features/suppliers/bid-forms";
import { PrintableSheet, PrintButton } from "@/features/contracts/print";
import { RequirePortalPermission, usePortal } from "@/features/suppliers/portal";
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

  const tabs = [
    { id: "overview", label: "Overview" },
    { id: "schedule", label: "Schedule" },
    { id: "requirements", label: "Requirements" },
    { id: "bulletins", label: "Bid bulletins", count: detail.bulletins.length },
    { id: "clarifications", label: "Clarifications", count: detail.publishedClarifications.length },
    { id: "documents", label: "Documents", count: opportunity.documents.length },
    { id: "forms", label: "Bid forms" },
    ...(participation ? [{ id: "activity", label: "Your activity", count: participation.history.length }] : []),
  ];
  const activeTab = tabs.some((candidate) => candidate.id === tab) ? tab : "overview";

  return (
    <div className="space-y-6">
      <PageHeader
        title={opportunity.title}
        breadcrumbs={[{ label: "Dashboard", href: routes.portal }, { label: "Opportunities", href: routes.portalOpportunities }, { label: opportunity.reference }]}
        badges={<StatusBadge label={opportunity.statusLabel} tone={opportunity.statusTone} size="md" />}
        meta={<OpportunityMeta opportunity={opportunity} />}
      />

      <RecordLayout
        tabs={<Tabs tabs={tabs} value={activeTab} onChange={setTab} />}
        actions={<ParticipationPanel opportunity={opportunity} profile={profile} participation={participation} submission={submission} portal={portal} />}
        aside={<BacContactCard />}
      >
        {activeTab === "overview" ? <OpportunityOverview opportunity={opportunity} /> : null}
        {activeTab === "schedule" ? (
          <Card title="Schedule of bidding activities" description="All times are Philippine Standard Time. Dates change only through a bid bulletin.">
            <OpportunitySchedule opportunity={opportunity} />
          </Card>
        ) : null}
        {activeTab === "requirements" ? <OpportunityRequirements opportunity={opportunity} /> : null}
        {activeTab === "bulletins" ? (
          <Card title="Bid bulletins" description="Every bulletin forms part of the bidding documents.">
            <BulletinList bulletins={detail.bulletins} />
          </Card>
        ) : null}
        {activeTab === "clarifications" ? <ClarificationsPanel opportunity={opportunity} profile={profile} participation={participation} portal={portal} /> : null}
        {activeTab === "documents" ? (
          <Card title="Bidding documents" description="Issued by the BAC Secretariat for this opportunity.">
            <DocumentList documents={opportunity.documents} emptyText="No documents issued through the portal yet. Contact the BAC Secretariat for the bidding documents." />
          </Card>
        ) : null}
        {activeTab === "forms" ? (
          <div className="space-y-4">
            <Card
              title="Bid forms"
              description="The Bid Form and the Bid Securing Declaration in the wording of the Philippine Bidding Documents (GPPB), filled with this project and your company. Complete, sign and notarize them, then attach them to your bid. The Omnibus Sworn Statement and the Price Schedules are in the Philippine Bidding Documents on the GPPB website (gppb.gov.ph)."
              actions={<PrintButton label="Print bid forms" />}
            />
            <PrintableSheet>
              <BidForm reference={opportunity.reference} title={opportunity.title} bidder={profile.name} />
              <div className="break-before-page pt-10 print:pt-0">
                <BidSecuringDeclaration reference={opportunity.reference} bidder={profile.name} />
              </div>
            </PrintableSheet>
          </div>
        ) : null}
        {activeTab === "activity" && participation ? (
          <Card title="Your activity">
            <HistoryTimeline history={participation.history} workflow={supplierParticipationWorkflow} />
          </Card>
        ) : null}
      </RecordLayout>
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
