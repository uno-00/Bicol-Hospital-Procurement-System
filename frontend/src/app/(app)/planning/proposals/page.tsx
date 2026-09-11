"use client";

import { CornerUpLeft, FilePlus2, FileText, Inbox, Stamp } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Money } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { routes } from "@/config/routes";
import { PROPOSAL_VIEW } from "@/features/planning/permissions";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";
import { daysFromToday } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import { PRIORITY_META, sectionsDone } from "@/mock/modules/planning/logic";
import type { BudgetCall, Proposal } from "@/mock/modules/planning/types";
import { proposalWorkflow } from "@/mock/modules/planning/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

interface Row {
  proposal: Proposal;
  done: number;
  mine: boolean;
}

const STATUS_ORDER = ["returned", "draft", "submitted", "endorsed", "approved", "rejected"];

function ProposalsContent() {
  const { user, can } = useSession();
  const proposals = useCollection<Proposal>("proposals");
  const calls = useCollection<BudgetCall>("budgetCalls");

  if (!user) {
    return null;
  }

  const openCall = calls.find((call) => call.status === "open");
  const rows: Row[] = proposals
    .filter((proposal) => canSeeOffice(user, proposal.officeId))
    .map((proposal) => ({ proposal, done: sectionsDone(proposal), mine: proposal.proponentId === user.id }));
  const inOpenCall = rows.filter((row) => row.proposal.budgetCallId === openCall?.id);
  const count = (status: string) => rows.filter((row) => row.proposal.status === status && (!openCall || row.proposal.budgetCallId === openCall.id)).length;
  const officeIds = Array.from(new Set(rows.map((row) => row.proposal.officeId))).sort((a, b) => officeName(a, true).localeCompare(officeName(b, true)));
  const sortedCalls = [...calls].sort((a, b) => b.fiscalYear - a.fiscalYear);

  const columns: Column<Row>[] = [
    {
      key: "proposal",
      header: "Proposal",
      sortValue: (row) => row.proposal.number,
      cell: (row) => (
        <div className="min-w-64 max-w-md">
          <p className="font-mono text-xs text-slate-500">{row.proposal.number}</p>
          <p className="font-medium text-slate-900">{row.proposal.title}</p>
          <p className="text-xs text-slate-500">
            {officeName(row.proposal.officeId, true)} · {row.proposal.category}
          </p>
        </div>
      ),
    },
    {
      key: "fy",
      header: "FY",
      sortValue: (row) => row.proposal.fiscalYear,
      cell: (row) => <span className="tabular-nums text-slate-700">{row.proposal.fiscalYear}</span>,
      hideBelow: "md",
    },
    {
      key: "proponent",
      header: "Proponent",
      sortValue: (row) => row.proposal.proponentName,
      cell: (row) => (
        <div>
          <p className="text-slate-800">{row.proposal.proponentName}</p>
          <Badge tone={PRIORITY_META[row.proposal.priority].tone}>{PRIORITY_META[row.proposal.priority].label} priority</Badge>
        </div>
      ),
      hideBelow: "lg",
    },
    {
      key: "amount",
      header: "Estimate",
      align: "right",
      sortValue: (row) => Number(row.proposal.estimatedAmount),
      cell: (row) => (
        <div>
          <Money value={row.proposal.estimatedAmount} className="font-medium text-slate-900" />
          {row.proposal.yearAmounts.length > 1 ? <p className="text-xs text-slate-500">{row.proposal.yearAmounts.length} fiscal years · MYCA</p> : null}
        </div>
      ),
    },
    {
      key: "sections",
      header: "Sections",
      sortValue: (row) => row.done,
      cell: (row) => (
        <div className="w-24">
          <p className="text-xs text-slate-600">
            <span className="font-semibold tabular-nums text-slate-900">{row.done}</span> of 4 complete
          </p>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div className={cn("h-full rounded-full", row.done === 4 ? "bg-emerald-500" : "bg-amber-500")} style={{ width: `${(row.done / 4) * 100}%` }} />
          </div>
        </div>
      ),
      hideBelow: "md",
    },
    {
      key: "status",
      header: "Status",
      sortValue: (row) => STATUS_ORDER.indexOf(row.proposal.status),
      cell: (row) => {
        const meta = stateMeta(proposalWorkflow, row.proposal.status);

        return <StatusBadge label={meta.label} tone={meta.tone} />;
      },
    },
    {
      key: "updated",
      header: "Updated",
      sortValue: (row) => row.proposal.updatedAt,
      cell: (row) => <span className="whitespace-nowrap text-xs text-slate-500">{formatDate(row.proposal.updatedAt)}</span>,
      hideBelow: "lg",
    },
  ];

  const filters: TableFilter<Row>[] = [
    { key: "call", label: "Budget Call", options: sortedCalls.map((call) => ({ value: call.id, label: `FY ${call.fiscalYear}` })), predicate: (row, value) => row.proposal.budgetCallId === value },
    { key: "status", label: "Status", options: Object.entries(proposalWorkflow.states).map(([value, meta]) => ({ value, label: meta.label })), predicate: (row, value) => row.proposal.status === value },
    { key: "office", label: "Office", options: officeIds.map((id) => ({ value: id, label: officeName(id, true) })), predicate: (row, value) => row.proposal.officeId === value },
    { key: "mine", label: "Proponent", options: [{ value: "me", label: "My proposals" }], predicate: (row) => row.mine },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Project Proposals"
        description="Proposals answering each Budget Call, from draft through division endorsement and Planning Unit approval."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Planning" }, { label: "Project Proposals" }]}
        actions={
          can("planning.proposal.create") ? (
            <LinkButton href={routes.newProposal} icon={FilePlus2}>
              New proposal
            </LinkButton>
          ) : undefined
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={openCall ? `FY ${openCall.fiscalYear} proposals` : "Open Budget Call"}
          value={openCall ? inOpenCall.length : "None"}
          icon={FileText}
          tone="brand"
          hint={openCall ? `${openCall.number} closes in ${Math.max(0, daysFromToday(openCall.closesOn))} days` : "No call is accepting proposals"}
          href={openCall ? routes.budgetCall(openCall.id) : routes.budgetCalls}
        />
        <StatCard label="Awaiting endorsement" value={count("submitted")} icon={Inbox} tone="info" hint="With the Division Heads" />
        <StatCard label="Awaiting planning approval" value={count("endorsed")} icon={Stamp} tone="violet" hint="With the Planning Unit" />
        <StatCard label="Returned for correction" value={count("returned")} icon={CornerUpLeft} tone="warning" hint="Proponents to correct and resubmit" />
      </div>

      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(row) => row.proposal.id}
        rowHref={(row) => routes.proposal(row.proposal.id)}
        searchText={(row) => `${row.proposal.number} ${row.proposal.title} ${row.proposal.proponentName} ${officeName(row.proposal.officeId)} ${row.proposal.category}`}
        searchPlaceholder="Search number, title, proponent or office…"
        filters={filters}
        initialSort={{ key: "updated", direction: "desc" }}
        emptyTitle="No proposals in your scope yet"
        emptyDescription={openCall ? `Proposals for ${openCall.title} appear here once they are created.` : "Proposals appear here once a Budget Call is opened."}
        emptyAction={
          can("planning.proposal.create") && openCall ? (
            <LinkButton href={routes.newProposal} icon={FilePlus2} variant="secondary">
              Start a proposal
            </LinkButton>
          ) : undefined
        }
        caption="Project proposals"
      />
    </div>
  );
}

export default function ProposalsPage() {
  return (
    <RequirePermission anyOf={PROPOSAL_VIEW}>
      <ProposalsContent />
    </RequirePermission>
  );
}
