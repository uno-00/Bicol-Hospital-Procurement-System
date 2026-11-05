"use client";

import { useState } from "react";
import { CalendarClock, CalendarPlus } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { routes } from "@/config/routes";
import { BudgetCallFormModal } from "@/features/planning/budget-call-form";
import { BUDGET_CALL_VIEW } from "@/features/planning/permissions";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";
import { DEMO_TODAY, daysFromToday } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import type { BudgetCall, Proposal } from "@/mock/modules/planning/types";
import { budgetCallWorkflow } from "@/mock/modules/planning/workflows";
import { canSeeOffice } from "@/mock/people";
import { useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

interface Row {
  call: BudgetCall;
  total: number;
  submitted: number;
  approved: number;
}

function BudgetCallsContent() {
  const { user, can } = useSession();
  const calls = useCollection<BudgetCall>("budgetCalls");
  const proposals = useCollection<Proposal>("proposals");
  const [creating, setCreating] = useState(false);

  if (!user) {
    return null;
  }

  const scoped = proposals.filter((proposal) => canSeeOffice(user, proposal.officeId));
  const rows: Row[] = calls.map((call) => {
    const mine = scoped.filter((proposal) => proposal.budgetCallId === call.id);

    return {
      call,
      total: mine.length,
      submitted: mine.filter((proposal) => proposal.status !== "draft").length,
      approved: mine.filter((proposal) => proposal.status === "approved").length,
    };
  });
  const openCall = calls.find((call) => call.status === "open");
  const openProposals = openCall ? scoped.filter((proposal) => proposal.budgetCallId === openCall.id) : [];
  // The year after the latest call; with no calls yet (a fresh database), next calendar year.
  const nextYear = calls.length > 0 ? Math.max(...calls.map((call) => call.fiscalYear)) + 1 : Number(DEMO_TODAY.slice(0, 4)) + 1;

  const columns: Column<Row>[] = [
    {
      key: "call",
      header: "Budget Call",
      sortValue: (row) => row.call.number,
      cell: (row) => (
        <div className="min-w-56">
          <p className="text-xs tabular-nums text-slate-500">{row.call.number}</p>
          <p className="font-medium text-slate-900">{row.call.title}</p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      sortValue: (row) => ["open", "draft", "closed"].indexOf(row.call.status),
      cell: (row) => {
        const meta = stateMeta(budgetCallWorkflow, row.call.status);

        return <StatusBadge label={meta.label} tone={meta.tone} />;
      },
    },
    { key: "fy", header: "Fiscal year", sortValue: (row) => row.call.fiscalYear, cell: (row) => <span className="tabular-nums">FY {row.call.fiscalYear}</span> },
    {
      key: "window",
      header: "Submission window",
      sortValue: (row) => row.call.opensOn,
      cell: (row) => {
        const daysLeft = Math.max(0, daysFromToday(row.call.closesOn));

        return (
          <div className="whitespace-nowrap">
            <p className="text-slate-800">
              {formatDate(row.call.opensOn)} – {formatDate(row.call.closesOn)}
            </p>
            {row.call.status === "open" ? <p className={cn("text-xs", daysLeft <= 7 ? "font-medium text-amber-700" : "text-slate-500")}>Closes in {daysLeft} days</p> : null}
          </div>
        );
      },
      hideBelow: "md",
    },
    {
      key: "proposals",
      header: "Proposals",
      align: "right",
      sortValue: (row) => row.total,
      cell: (row) => (
        <div className="whitespace-nowrap text-right">
          <p className="font-semibold tabular-nums text-slate-900">{row.total}</p>
          <p className="text-xs text-slate-500">
            {row.submitted} submitted · {row.approved} approved
          </p>
        </div>
      ),
    },
  ];

  const filters: TableFilter<Row>[] = [
    { key: "status", label: "Status", options: Object.entries(budgetCallWorkflow.states).map(([value, meta]) => ({ value, label: meta.label })), predicate: (row, value) => row.call.status === value },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Budget Calls"
        description="Each Budget Call opens a fiscal year's planning cycle and its window for project proposals."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Planning" }, { label: "Budget Calls" }]}
        actions={
          can("planning.budget_call.create") ? (
            <Button icon={CalendarPlus} onClick={() => setCreating(true)}>
              New Budget Call
            </Button>
          ) : undefined
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Open call"
          value={openCall ? `FY ${openCall.fiscalYear}` : "None"}
          tone="neutral"
          hint={openCall ? (openCall.closesOn ? `Closes ${formatDate(openCall.closesOn)} · ${Math.max(0, daysFromToday(openCall.closesOn))} days left` : "No closing date set") : "No call is accepting proposals"}
          href={openCall ? routes.budgetCall(openCall.id) : undefined}
        />
        <StatCard label="Proposals in the open call" value={openProposals.length} tone="neutral" hint={`${openProposals.filter((proposal) => proposal.status === "draft").length} still in draft`} href={routes.proposals} />
        <StatCard label="Awaiting endorsement" value={openProposals.filter((proposal) => proposal.status === "submitted").length} tone="neutral" hint="Submitted to the Division Heads" />
        <StatCard label="Approved so far" value={openProposals.filter((proposal) => proposal.status === "approved").length} tone="neutral" hint={`${openProposals.filter((proposal) => proposal.status === "endorsed").length} endorsed, awaiting approval`} />
      </div>

      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(row) => row.call.id}
        rowHref={(row) => routes.budgetCall(row.call.id)}
        searchText={(row) => `${row.call.number} ${row.call.title} ${row.call.fiscalYear}`}
        searchPlaceholder="Search Budget Calls…"
        filters={filters}
        initialSort={{ key: "fy", direction: "desc" }}
        emptyTitle="No Budget Calls yet"
        emptyDescription="The Budget Officer creates a Budget Call to start the planning cycle for a fiscal year."
        caption="Budget Calls"
      />

      {!openCall ? (
        <p className="flex items-center gap-2 text-sm text-slate-500">
          <CalendarClock className="size-4 text-slate-400" aria-hidden />
          Proposals can only be prepared while a Budget Call is open.
        </p>
      ) : null}

      <BudgetCallFormModal open={creating} onClose={() => setCreating(false)} defaultFiscalYear={nextYear} />
    </div>
  );
}

export default function BudgetCallsPage() {
  return (
    <RequirePermission anyOf={BUDGET_CALL_VIEW}>
      <BudgetCallsContent />
    </RequirePermission>
  );
}
