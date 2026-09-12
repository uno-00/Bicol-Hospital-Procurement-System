"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ArrowRight, FileSearch } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { DocumentList } from "@/components/workflow/documents";
import { RecordLayout } from "@/components/workflow/record-layout";
import { routes } from "@/config/routes";
import { PublicDisclosureNote } from "@/features/suppliers/disclosure";
import { BulletinList, OpportunitySchedule, PublishedClarificationList } from "@/features/suppliers/opportunity-parts";
import { BacContactCard, OpportunityMeta, OpportunityOverview, OpportunityRequirements } from "@/features/suppliers/opportunity-sections";
import { useOpportunity, type Opportunity } from "@/features/suppliers/opportunities";

function ParticipateCard({ opportunity }: { opportunity: Opportunity }) {
  const signIn = `${routes.portalLogin}?next=${encodeURIComponent(routes.portalOpportunity(opportunity.activityId))}`;

  return (
    <Card title="Sign in to participate">
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          {opportunity.joinable
            ? "Approved suppliers join the opportunity, receive every bid bulletin, ask clarifications and submit a sealed bid online. Bids stay encrypted and unreadable until the authorised opening."
            : "This opportunity is no longer open to new participants. Suppliers who took part follow the results in the portal."}
        </p>
        <LinkButton href={signIn} className="w-full" iconRight={ArrowRight}>
          Sign in to the supplier portal
        </LinkButton>
        <p className="text-center text-xs text-slate-500">
          New supplier?{" "}
          <Link href={routes.portalRegister} className="text-link">
            Register your company
          </Link>
        </p>
      </div>
    </Card>
  );
}

/** Public opportunity page — only what the Invitation to Bid publishes. No bidder identities, no sealed information. */
export default function PublicOpportunityPage() {
  const { id } = useParams<{ id: string }>();
  const opportunity = useOpportunity(id);

  if (!opportunity) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <Card>
          <EmptyState
            icon={FileSearch}
            title="Opportunity not found"
            description="It may have been removed from the public list, or the link is incorrect."
            action={
              <LinkButton href={routes.publicOpportunities} variant="secondary" icon={ArrowLeft}>
                Back to bid opportunities
              </LinkButton>
            }
          />
        </Card>
      </div>
    );
  }

  const detail = opportunity.detail;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title={opportunity.title}
        breadcrumbs={[{ label: "Bid opportunities", href: routes.publicOpportunities }, { label: opportunity.reference }]}
        badges={<StatusBadge label={opportunity.statusLabel} tone={opportunity.statusTone} size="md" />}
        meta={<OpportunityMeta opportunity={opportunity} />}
      />

      <RecordLayout actions={<ParticipateCard opportunity={opportunity} />} aside={<BacContactCard />}>
        <OpportunityOverview opportunity={opportunity} />
        <Card title="Schedule of bidding activities" description="All times are Philippine Standard Time. Dates change only through a bid bulletin.">
          <OpportunitySchedule opportunity={opportunity} />
        </Card>
        <OpportunityRequirements opportunity={opportunity} />
        <Card title="Bid bulletins" description="Every bulletin forms part of the bidding documents.">
          <BulletinList bulletins={detail.bulletins} />
        </Card>
        <Card title="Answered clarifications" description="Published to every prospective bidder. The names of those who asked are never shown.">
          <PublishedClarificationList items={detail.publishedClarifications} />
        </Card>
        <Card title="Bidding documents">
          <DocumentList documents={opportunity.documents} emptyText="Bidding documents are issued to participants through the supplier portal." />
        </Card>
      </RecordLayout>

      <PublicDisclosureNote />
    </div>
  );
}
