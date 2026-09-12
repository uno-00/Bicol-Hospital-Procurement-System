"use client";

import { useMemo } from "react";
import { ArrowRight, Building2 } from "lucide-react";
import { LinkButton } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { routes } from "@/config/routes";
import { PublicDisclosureNote } from "@/features/suppliers/disclosure";
import { OpportunityTable } from "@/features/suppliers/opportunity-table";
import { compareOpportunities, daysToDeadline, useOpportunities } from "@/features/suppliers/opportunities";
import { sumAmounts } from "@/lib/decimal";
import { formatMoneyCompact } from "@/lib/format";

/** Public list of BRHMC bid opportunities — no sign-in needed. */
export default function PublicOpportunitiesPage() {
  const opportunities = useOpportunities();
  const rows = useMemo(() => [...opportunities].sort(compareOpportunities), [opportunities]);
  const open = rows.filter((row) => row.phase === "open");
  const closingSoon = open.filter((row) => {
    const days = daysToDeadline(row);

    return days !== null && days <= 7;
  });
  const openValue = sumAmounts(open.map((row) => row.abc));

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title="Bid opportunities"
        description="Sign in to the supplier portal to join an opportunity, ask clarifications and submit a sealed bid."
        breadcrumbs={[{ label: "BRHMC Procurement", href: routes.publicOpportunities }, { label: "Bid opportunities" }]}
        actions={
          <>
            <LinkButton href={routes.portalRegister} variant="secondary" icon={Building2}>
              Register your company
            </LinkButton>
            <LinkButton href={routes.portalLogin} iconRight={ArrowRight}>
              Supplier portal
            </LinkButton>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Open opportunities" value={open.length} tone="neutral" hint="Accepting participants" />
        <StatCard label="Closing within 7 days" value={closingSoon.length} tone="warning" hint="Deadline for bids" />
        <StatCard label="Combined ABC of open opportunities" value={formatMoneyCompact(openValue)} tone="neutral" hint="Approved budgets for the contracts" />
      </div>

      <OpportunityTable
        rows={rows}
        hrefFor={(row) => routes.publicOpportunity(row.activityId)}
        emptyTitle="No opportunities published"
        emptyDescription="Invitations to bid appear here when the BAC Secretariat publishes them."
        caption="BRHMC bid opportunities"
      />

      <p className="text-xs text-slate-500">Closed opportunities stay listed for 120 days after posting. All dates and times are Philippine Standard Time.</p>

      <PublicDisclosureNote />
    </div>
  );
}
