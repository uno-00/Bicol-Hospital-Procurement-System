"use client";

import { useMemo } from "react";
import { CalendarClock, Lock, Search, Users } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import type { Column, TableFilter } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { routes } from "@/config/routes";
import { PARTICIPATION_META } from "@/features/suppliers/labels";
import { OpportunityTable } from "@/features/suppliers/opportunity-table";
import { activeSubmission, compareOpportunities, daysToDeadline, participationFor, useOpportunities, type Opportunity } from "@/features/suppliers/opportunities";
import { effectiveParticipationStatus } from "@/features/suppliers/participation";
import { RequirePortalPermission, usePortal } from "@/features/suppliers/portal";
import { useCollection } from "@/mock/hooks";
import type { BidSubmissionRecord, ParticipationStatus, SupplierParticipation } from "@/mock/modules/suppliers/types";

function OpportunitiesContent() {
  const portal = usePortal();
  const opportunities = useOpportunities();
  const participations = useCollection<SupplierParticipation>("supplierParticipations");
  const submissions = useCollection<BidSubmissionRecord>("bidSubmissions");
  const supplierId = portal.supplierId;

  const rows = useMemo(() => [...opportunities].sort(compareOpportunities), [opportunities]);
  const mine = useMemo(() => {
    const statuses = new Map<string, ParticipationStatus>();

    for (const opportunity of opportunities) {
      const participation = participationFor(participations, supplierId, opportunity.activityId);

      if (participation) {
        statuses.set(opportunity.activityId, effectiveParticipationStatus(participation, activeSubmission(submissions, supplierId, opportunity.activityId)));
      }
    }

    return statuses;
  }, [opportunities, participations, submissions, supplierId]);

  const open = rows.filter((row) => row.phase === "open");
  const closingSoon = open.filter((row) => {
    const days = daysToDeadline(row);

    return days !== null && days <= 7;
  });
  const joinedOpen = open.filter((row) => mine.has(row.activityId));
  const sealed = open.filter((row) => mine.get(row.activityId) === "submitted");

  const extraColumns: Column<Opportunity>[] = [
    {
      key: "participation",
      header: "Your participation",
      sortValue: (row) => (mine.has(row.activityId) ? PARTICIPATION_META[mine.get(row.activityId) ?? "joined"].label : "~"),
      cell: (row) => {
        const status = mine.get(row.activityId);

        return status ? <StatusBadge label={PARTICIPATION_META[status].label} tone={PARTICIPATION_META[status].tone} /> : <span className="text-xs text-slate-400">Not joined</span>;
      },
      hideBelow: "lg",
    },
  ];

  const extraFilters: TableFilter<Opportunity>[] = [
    {
      key: "participation",
      label: "Participation",
      options: [
        { value: "joined", label: "Joined" },
        { value: "not_joined", label: "Not joined" },
      ],
      predicate: (row, value) => (value === "joined" ? mine.has(row.activityId) : !mine.has(row.activityId)),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Opportunities"
        description="Open and recently closed BRHMC procurement opportunities. Open one to see the scope, schedule, requirements, bid bulletins and clarifications, and to join or submit a sealed bid."
        breadcrumbs={[{ label: "Dashboard", href: routes.portal }, { label: "Opportunities" }]}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Open now" value={open.length} icon={Search} tone="brand" hint="Accepting participants" />
        <StatCard label="Closing within 7 days" value={closingSoon.length} icon={CalendarClock} tone={closingSoon.length > 0 ? "warning" : "neutral"} hint="Deadline for bids" />
        <StatCard label="Joined, still open" value={joinedOpen.length} icon={Users} tone="info" hint="Your active participations" />
        <StatCard label="Your sealed bids" value={sealed.length} icon={Lock} tone="violet" hint="Awaiting the authorised opening" href={portal.can("portal.bid.view_own_receipt") ? routes.portalSubmissions : undefined} />
      </div>

      <OpportunityTable
        rows={rows}
        hrefFor={(row) => routes.portalOpportunity(row.activityId)}
        extraColumns={extraColumns}
        extraFilters={extraFilters}
        emptyTitle="No opportunities published yet"
        emptyDescription="New invitations to bid appear here and in your notices."
        caption="Procurement opportunities"
      />

      <p className="flex items-center gap-1.5 text-xs text-slate-500">
        <CalendarClock className="size-3.5" aria-hidden />
        Dates and deadlines are shown in Philippine Standard Time. Closed opportunities stay listed for 120 days after posting.
      </p>
    </div>
  );
}

export default function PortalOpportunitiesPage() {
  return (
    <RequirePortalPermission anyOf={["portal.opportunity.view"]}>
      <OpportunitiesContent />
    </RequirePortalPermission>
  );
}
