"use client";

import { useParams } from "next/navigation";
import { ArrowLeft, FileSearch, Lock } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Money, RefCode } from "@/components/ui/data-display";
import { EmptyState } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { routes } from "@/config/routes";
import { BidSubmissionWizard } from "@/features/suppliers/bid-wizard";
import { activeSubmission, participationFor, useOpportunity } from "@/features/suppliers/opportunities";
import { RequirePortalPermission, usePortal } from "@/features/suppliers/portal";
import { formatDateTime } from "@/lib/format";
import { useCollection } from "@/mock/hooks";
import type { BidSubmissionRecord, SupplierParticipation } from "@/mock/modules/suppliers/types";

function SubmitBidContent() {
  const { id } = useParams<{ id: string }>();
  const portal = usePortal();
  const opportunity = useOpportunity(id);
  const participations = useCollection<SupplierParticipation>("supplierParticipations");
  const submissions = useCollection<BidSubmissionRecord>("bidSubmissions");

  if (!opportunity) {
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

  const profile = portal.profile;

  if (!profile) {
    return <EmptyState icon={FileSearch} title="Your supplier record could not be found" description="Sign out and sign in again. If the problem continues, contact the BAC Secretariat." />;
  }

  const participation = participationFor(participations, profile.id, opportunity.activityId);
  const existing = activeSubmission(submissions, profile.id, opportunity.activityId);

  return (
    <div className="space-y-6">
      <PageHeader
        title={opportunity.negotiated ? "Submit a quotation" : "Submit a sealed bid"}
        description={opportunity.title}
        breadcrumbs={[
          { label: "Dashboard", href: routes.portal },
          { label: "Opportunities", href: routes.portalOpportunities },
          { label: opportunity.reference, href: routes.portalOpportunity(opportunity.activityId) },
          { label: opportunity.negotiated ? "Submit quotation" : "Submit bid" },
        ]}
        badges={<StatusBadge label={opportunity.statusLabel} tone={opportunity.statusTone} size="md" />}
        meta={
          <>
            <MetaItem>
              <RefCode>{opportunity.reference}</RefCode>
            </MetaItem>
            <MetaItem>
              ABC <Money value={opportunity.abc} className="font-medium text-slate-800" />
            </MetaItem>
            <MetaItem>Deadline {formatDateTime(opportunity.deadline)}</MetaItem>
            <MetaItem>Opening {formatDateTime(opportunity.openingAt)}</MetaItem>
            <MetaItem>
              <Lock className="size-3.5 text-slate-400" aria-hidden />
              Sealed until the opening
            </MetaItem>
          </>
        }
      />

      <BidSubmissionWizard key={opportunity.activityId} opportunity={opportunity} profile={profile} participation={participation} existingSubmission={existing} portal={portal} />
    </div>
  );
}

export default function SubmitBidPage() {
  return (
    <RequirePortalPermission anyOf={["portal.opportunity.view"]}>
      <SubmitBidContent />
    </RequirePortalPermission>
  );
}
