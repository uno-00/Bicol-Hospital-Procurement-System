"use client";

import { useParams } from "next/navigation";
import { ArrowLeft, FileText, Printer } from "lucide-react";
import { AccessDenied, RequirePermission } from "@/components/access/guards";
import { Button, LinkButton } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { routes } from "@/config/routes";
import { HgdgChecklistForm, MarketScopingChecklist, ProjectProposalForm } from "@/features/planning/official-forms";
import { PROPOSAL_VIEW } from "@/features/planning/permissions";
import { NotFoundCard } from "@/features/planning/ui";
import { useRecord } from "@/mock/hooks";
import { fyAmount } from "@/mock/modules/planning/logic";
import type { Proposal } from "@/mock/modules/planning/types";
import { canSeeOffice, officeById, userById } from "@/mock/people";
import { useSession } from "@/mock/session";

function ProposalPrintContent() {
  const params = useParams<{ id: string }>();
  const { user } = useSession();
  const proposal = useRecord<Proposal>("proposals", params.id);

  if (!user) {
    return null;
  }

  if (!proposal) {
    return <NotFoundCard title="Proposal not found" description="There is no project proposal with this reference." href={routes.proposals} label="Back to proposals" icon={FileText} />;
  }

  if (!canSeeOffice(user, proposal.officeId)) {
    return <AccessDenied title="This proposal is outside your office scope" />;
  }

  const marketScoping = proposal.sections.marketScoping;
  const marketScopingStarted = (marketScoping.activities?.length ?? 0) > 0 || marketScoping.quotations.length > 0;
  const proponent = userById(proposal.proponentId);
  const office = officeById(proposal.officeId);

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <PageHeader
          title={`Print ${proposal.number}`}
          description="The proposal in the official Project Proposal form, followed by the Market Scoping Checklist and, when the project is eligible for HGDG, the HGDG checklist."
          breadcrumbs={[{ label: "Planning" }, { label: "Project Proposals", href: routes.proposals }, { label: proposal.number, href: routes.proposal(proposal.id) }, { label: "Print" }]}
          actions={
            <>
              <LinkButton href={routes.proposal(proposal.id)} variant="secondary" icon={ArrowLeft}>
                Back to the proposal
              </LinkButton>
              <Button icon={Printer} onClick={() => window.print()}>
                Print
              </Button>
            </>
          }
        />
        {proposal.status === "draft" || proposal.status === "returned" ? (
          <Alert tone="info" title="Not submitted yet">
            This proposal is still being prepared. Submit it before the printed copy is routed for signature.
          </Alert>
        ) : null}
      </div>

      <style>{`@media print { @page { size: A4 portrait; margin: 12mm; } }`}</style>
      <ProjectProposalForm proposal={proposal} />
      {marketScopingStarted ? (
        <div className="break-before-page">
          <MarketScopingChecklist
            section={marketScoping}
            projectName={proposal.title}
            officeId={proposal.officeId}
            representative={{ name: proposal.proponentName, title: proponent?.title ?? "End-User representative" }}
            estimate={proposal.estimatedAmount}
            preparedBy={{ name: proposal.proponentName, title: proponent?.title ?? "", date: proposal.submittedAt }}
            approvedBy={office?.headName ? { name: office.headName, title: `Head, ${office.shortName}` } : undefined}
          />
        </div>
      ) : null}
      {proposal.sections.hgdg.eligible ? (
        <div className="break-before-page">
          <HgdgChecklistForm section={proposal.sections.hgdg} projectName={proposal.title} fiscalYear={proposal.fiscalYear} fiscalYearAmount={fyAmount(proposal)} />
        </div>
      ) : null}
    </div>
  );
}

export default function ProposalPrintPage() {
  return (
    <RequirePermission anyOf={PROPOSAL_VIEW}>
      <ProposalPrintContent />
    </RequirePermission>
  );
}
