"use client";

import { CalendarClock, CalendarX2 } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { routes } from "@/config/routes";
import { PROPOSAL_CREATE } from "@/features/planning/permissions";
import { ProposalWizard } from "@/features/planning/proposal-wizard";
import { formatDate } from "@/lib/format";
import { daysFromToday } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import type { BudgetCall } from "@/mock/modules/planning/types";

function NewProposalContent() {
  const calls = useCollection<BudgetCall>("budgetCalls");
  const openCall = calls.find((call) => call.status === "open");
  const latest = [...calls].sort((a, b) => b.fiscalYear - a.fiscalYear)[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title="New project proposal"
        description={openCall ? "Save it as a draft at any point; submit it when every part is complete." : "Proposals are prepared under an open Budget Call."}
        breadcrumbs={[{ label: "Planning" }, { label: "Project Proposals", href: routes.proposals }, { label: "New proposal" }]}
      />

      {openCall ? (
        <>
          <Alert tone="info" icon={CalendarClock} title={`${openCall.title} is open`}>
            {openCall.closesOn ? `Submissions close on ${formatDate(openCall.closesOn)} — ${Math.max(0, daysFromToday(openCall.closesOn))} days from today.` : "No closing date is set yet."} Your Division Head endorses the proposal before the Budget Officer reviews it.
          </Alert>
          <ProposalWizard call={openCall} />
        </>
      ) : (
        <Card>
          <EmptyState
            icon={CalendarX2}
            title="No Budget Call is open"
            description={
              latest
                ? `${latest.title} ${latest.status === "closed" ? `closed on ${formatDate(latest.closesOn)}` : "has not been opened yet"}. New proposals can be prepared when the Budget Officer opens the next call.`
                : "New proposals can be prepared when the Budget Officer opens a Budget Call."
            }
            action={
              <LinkButton href={routes.budgetCalls} variant="secondary">
                View Budget Calls
              </LinkButton>
            }
          />
        </Card>
      )}
    </div>
  );
}

export default function NewProposalPage() {
  return (
    <RequirePermission anyOf={PROPOSAL_CREATE}>
      <NewProposalContent />
    </RequirePermission>
  );
}
