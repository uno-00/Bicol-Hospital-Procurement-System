"use client";

import { useMemo, useState } from "react";
import { Award as AwardIcon, CheckCircle2, FileCheck2, Gavel, PiggyBank } from "lucide-react";
import { Can, RequirePermission } from "@/components/access/guards";
import { Button } from "@/components/ui/button";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { AWARD_PERMISSIONS } from "@/features/contracts/award/award-sections";
import { PrepareRecommendationModal } from "@/features/contracts/award/prepare-recommendation-modal";
import { sumAmounts } from "@/lib/decimal";
import { formatDate, formatMoney, formatMoneyCompact, formatPercent } from "@/lib/format";
import { supplierName } from "@/mock/directory";
import { useCollection } from "@/mock/hooks";
import { savingsOf } from "@/mock/modules/contracts/logic";
import type { Award } from "@/mock/modules/contracts/types";
import { awardWorkflow } from "@/mock/modules/contracts/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { useSession } from "@/mock/session";

function keyDate(award: Award): { label: string; at: string } {
  if (award.noaIssuedAt) return { label: "NOA issued", at: award.noaIssuedAt };
  if (award.declinedAt) return { label: "Declined", at: award.declinedAt };
  if (award.approvedAt) return { label: "Approved", at: award.approvedAt };

  return { label: "Recommended", at: award.recommendedAt };
}

function AwardListContent() {
  const { user } = useSession();
  const awards = useCollection<Award>("awards");
  const [prepareOpen, setPrepareOpen] = useState(false);

  const rows = useMemo(() => (user ? awards.filter((award) => canSeeOffice(user, award.officeId)) : []), [awards, user]);

  const awaiting = rows.filter((award) => award.status === "recommended");
  const approved = rows.filter((award) => award.status === "approved");
  const issued = rows.filter((award) => award.status === "noa_issued");
  const decided = [...approved, ...issued];
  const decidedAbc = sumAmounts(decided.map((award) => award.abc));
  const decidedAmount = sumAmounts(decided.map((award) => award.amount));
  const totalSavings = savingsOf(decidedAbc, decidedAmount);

  const offices = Array.from(new Set(rows.map((award) => award.officeId)));
  const modes = Array.from(new Set(rows.map((award) => award.modeLabel)));

  const columns: Column<Award>[] = [
    {
      key: "title",
      header: "Award",
      sortValue: (award) => award.title,
      cell: (award) => (
        <div className="min-w-64">
          <p className="font-medium text-slate-900">{award.title}</p>
          <p className="text-xs text-slate-500">
            {award.noaNo ?? award.number} · {award.activityRef}
          </p>
        </div>
      ),
    },
    { key: "supplier", header: "Supplier", sortValue: (award) => supplierName(award.supplierId), cell: (award) => <span className="text-slate-700">{supplierName(award.supplierId)}</span>, hideBelow: "md" },
    { key: "office", header: "Office", sortValue: (award) => officeName(award.officeId, true), cell: (award) => officeName(award.officeId, true), hideBelow: "lg" },
    { key: "abc", header: "ABC", align: "right", sortValue: (award) => Number(award.abc), cell: (award) => <span className="tabular-nums text-slate-500">{formatMoney(award.abc)}</span>, hideBelow: "lg" },
    { key: "amount", header: "Award amount", align: "right", sortValue: (award) => Number(award.amount), cell: (award) => <span className="font-medium tabular-nums text-slate-900">{formatMoney(award.amount)}</span> },
    {
      key: "savings",
      header: "Savings",
      align: "right",
      sortValue: (award) => savingsOf(award.abc, award.amount).percent,
      cell: (award) => <span className="tabular-nums text-emerald-700">{formatPercent(savingsOf(award.abc, award.amount).percent)}</span>,
      hideBelow: "md",
    },
    { key: "status", header: "Status", sortValue: (award) => award.status, cell: (award) => <WorkflowStatusBadge workflow={awardWorkflow} status={award.status} /> },
    {
      key: "date",
      header: "Latest step",
      sortValue: (award) => keyDate(award).at,
      cell: (award) => (
        <span className="whitespace-nowrap text-xs text-slate-500">
          {keyDate(award).label} {formatDate(keyDate(award).at)}
        </span>
      ),
      hideBelow: "md",
    },
  ];

  const filters: TableFilter<Award>[] = [
    {
      key: "status",
      label: "Status",
      options: Object.entries(awardWorkflow.states).map(([value, state]) => ({ value, label: state.label })),
      predicate: (award, value) => award.status === value,
    },
    { key: "office", label: "Office", options: offices.map((value) => ({ value, label: officeName(value, true) })), predicate: (award, value) => award.officeId === value },
    { key: "mode", label: "Mode", options: modes.map((value) => ({ value, label: value })), predicate: (award, value) => award.modeLabel === value },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Award decisions"
        description="BAC award recommendations, the HoPE's decisions and the Notices of Award. The system checks the gates; the HoPE decides."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Award decisions" }]}
        actions={
          <Can anyOf={["award.recommendation.prepare"]}>
            <Button icon={FileCheck2} onClick={() => setPrepareOpen(true)}>
              Prepare recommendation
            </Button>
          </Can>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Awaiting HoPE decision" value={awaiting.length} icon={Gavel} tone="warning" hint={`${formatMoneyCompact(sumAmounts(awaiting.map((award) => award.amount)))} recommended`} />
        <StatCard label="Approved — NOA to issue" value={approved.length} icon={CheckCircle2} tone="info" hint="Notice of Award pending" />
        <StatCard label="Notices of Award issued" value={issued.length} icon={AwardIcon} tone="success" hint={`${formatMoneyCompact(sumAmounts(issued.map((award) => award.amount)))} awarded`} />
        <StatCard label="Savings vs ABC" value={formatMoneyCompact(totalSavings.amount)} icon={PiggyBank} tone="brand" hint={`${formatPercent(totalSavings.percent)} below the ABC on approved awards`} />
      </div>
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(award) => award.id}
        rowHref={(award) => routes.award(award.id)}
        searchText={(award) => `${award.title} ${award.number} ${award.noaNo ?? ""} ${award.activityRef} ${supplierName(award.supplierId)} ${award.bacResolutionNo}`}
        searchPlaceholder="Search by title, NOA, activity, supplier or resolution…"
        filters={filters}
        initialSort={{ key: "date", direction: "desc" }}
        emptyTitle="No award recommendations yet"
        emptyDescription="Awards appear here once the BAC records a resolution recommending award."
        caption="Award decisions"
      />
      <PrepareRecommendationModal open={prepareOpen} onClose={() => setPrepareOpen(false)} />
    </div>
  );
}

export default function AwardsPage() {
  return (
    <RequirePermission anyOf={AWARD_PERMISSIONS}>
      <AwardListContent />
    </RequirePermission>
  );
}
