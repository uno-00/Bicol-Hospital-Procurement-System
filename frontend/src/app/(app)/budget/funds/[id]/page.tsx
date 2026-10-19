"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { ArrowLeft, Landmark, PencilLine } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { StatusBadge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DescriptionList, Money, RefCode } from "@/components/ui/data-display";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { DocumentList } from "@/components/workflow/documents";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { RecordLayout } from "@/components/workflow/record-layout";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { BUDGET_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { uploadBudgetDocument } from "@/lib/api/budget-commands";
import { FundFormModal } from "@/features/budget/fund-form";
import { FUND_VIEW_PERMISSIONS } from "@/features/budget/permissions";
import { BudgetStatusCard } from "@/features/budget/status-card";
import { BalanceBar, BalanceLegend, LinkedList, PendingValue, RelatedLink } from "@/features/budget/ui";
import { useBudgetData } from "@/features/budget/use-budget";
import { compareAmounts, subtractAmounts } from "@/lib/decimal";
import { formatDate, formatDateTime, formatMoneyCompact } from "@/lib/format";
import { newId, nowIso, updateRecord } from "@/mock/actions";
import { balanceFor, fundDrawn, ledgerBuckets, sumLines } from "@/mock/modules/budget/balances";
import { DIVISION_IDS } from "@/mock/modules/budget/constants";
import { allocationHref } from "@/mock/modules/budget/links";
import type { Allocation, Fund } from "@/mock/modules/budget/types";
import { allocationWorkflow, fundWorkflow } from "@/mock/modules/budget/workflows";
import { officeName, userName } from "@/mock/people";
import { documentRef } from "@/mock/seed-helpers";
import { actorOf, useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

type DrawRow = { allocation: Allocation; inForce: string; proposed: string };

const DRAW_COLUMNS: Column<DrawRow>[] = [
  {
    key: "allocation",
    header: "Allocation",
    sortValue: (row) => row.allocation.number,
    cell: (row) => (
      <div className="min-w-56">
        <RefCode className="block text-xs text-slate-500">{row.allocation.number}</RefCode>
        <p className="font-medium text-slate-900">{row.allocation.title}</p>
      </div>
    ),
  },
  {
    key: "status",
    header: "Status",
    sortValue: (row) => row.allocation.status,
    cell: (row) => {
      const meta = stateMeta(allocationWorkflow, row.allocation.status);

      return <StatusBadge label={meta.label} tone={meta.tone} />;
    },
  },
  { key: "division", header: "Division", sortValue: (row) => officeName(row.allocation.officeId, true), cell: (row) => officeName(row.allocation.officeId, true), hideBelow: "md" },
  { key: "inForce", header: "In force", align: "right", sortValue: (row) => Number(row.inForce), cell: (row) => <Money value={row.inForce} className="whitespace-nowrap font-medium text-slate-900" /> },
  {
    key: "proposed",
    header: "Proposed",
    align: "right",
    hideBelow: "xl",
    sortValue: (row) => Number(row.proposed),
    cell: (row) => <Money value={row.proposed} className={compareAmounts(row.proposed, row.inForce) === 0 ? "whitespace-nowrap text-slate-500" : "whitespace-nowrap text-slate-700"} />,
  },
];

const DOCUMENT_KINDS = ["Appropriation extract", "Allotment document", "Authority to use income", "Budget proposal reference", "Supporting document"];

function FundDetail() {
  const { id } = useParams<{ id: string }>();
  const { user, can } = useSession();
  const { funds, allocations, ledger } = useBudgetData();
  const [tab, setTab] = useState("overview");
  const [editing, setEditing] = useState(false);
  const fund = funds.find((candidate) => candidate.id === id);

  if (!user) {
    return null;
  }

  if (!fund) {
    return (
      <EmptyState
        icon={Landmark}
        title="Fund not found"
        description="The fund may have been removed, or the link is incorrect. Check the reference or go back to the list."
        action={
          <LinkButton href={routes.funds} variant="secondary" icon={ArrowLeft}>
            Back to funds
          </LinkButton>
        }
      />
    );
  }

  const current = fund;
  const sessionUser = user;
  const drawn = fundDrawn(fund, allocations);
  const unallocated = subtractAmounts(fund.amount, drawn);
  const buckets = ledgerBuckets(ledger, { fundId: fund.id });
  const draws: DrawRow[] = allocations
    .filter((allocation) => [...allocation.lines, ...(allocation.confirmedLines ?? [])].some((line) => line.fundId === fund.id))
    .map((allocation) => ({ allocation, inForce: sumLines(allocation.confirmedLines, fund.id), proposed: sumLines(allocation.lines, fund.id) }));
  const divisions = DIVISION_IDS.map((divisionId) => ({ divisionId, balance: balanceFor(allocations, ledger, fund.fiscalYear, divisionId, fund.id) })).filter((row) => compareAmounts(row.balance.allocated, "0") > 0);
  const canAmend = can("budget.fund.update") && fund.status !== "allocated";

  async function uploadDocument(file: { name: string; sizeKb: number; fileType: "pdf" | "docx" | "xlsx" | "jpg" | "png"; file?: File }, kind: string): Promise<string | void> {
    if (BUDGET_FROM_API) {
      if (!file.file) return "Choose the file again.";

      const outcome = await uploadBudgetDocument("funds", current.id, kind, file.file);

      return outcome.ok ? undefined : outcome.error;
    }

    const document = documentRef(newId("doc"), file.name, kind, nowIso(), sessionUser.name, { fileType: file.fileType, sizeKb: file.sizeKb, status: "pending_review" });

    updateRecord<Fund>("funds", current.id, (record) => ({ documents: [...record.documents, document] }), actorOf(sessionUser), `Uploaded ${file.name} to ${current.number}`, { historyAction: `Uploaded document: ${file.name}` });
  }

  const tabs = [
    { id: "overview", label: "Overview" },
    { id: "allocations", label: "Allocations drawn", count: draws.length },
    { id: "documents", label: "Documents", count: fund.documents.length },
    { id: "history", label: "History", count: fund.history.length },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={fund.title}
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Budget" }, { label: "Funds & GAA", href: routes.funds }, { label: fund.number }]}
        badges={<WorkflowStatusBadge workflow={fundWorkflow} status={fund.status} size="md" />}
        meta={
          <>
            <MetaItem>
              <RefCode>{fund.number}</RefCode>
            </MetaItem>
            <MetaItem>FY {fund.fiscalYear}</MetaItem>
            <MetaItem>{fund.classCode}</MetaItem>
            <MetaItem>{fund.source}</MetaItem>
            <MetaItem>
              Appropriation <Money value={fund.amount} className="font-medium text-slate-800" />
            </MetaItem>
            {fund.availableUntil ? <MetaItem>Available until {formatDate(fund.availableUntil)}</MetaItem> : null}
          </>
        }
        actions={
          canAmend ? (
            <Button variant="secondary" icon={PencilLine} onClick={() => setEditing(true)}>
              Amend details
            </Button>
          ) : undefined
        }
      />

      {fund.awaitingEnactment ? (
        <Alert tone="info" title="Awaiting enactment">
          This fund is prepared from the budget proposal and cannot be recorded or allocated yet. Once the appropriation is enacted, amend the amount, legal basis and allotment reference, then record it.
        </Alert>
      ) : null}

      <RecordLayout
        tabs={<Tabs tabs={tabs} value={tab} onChange={setTab} />}
        actions={<BudgetStatusCard workflow={fundWorkflow} record={fund} />}
        aside={
          <Card title="Linked records">
            <LinkedList>
              <RelatedLink label="Division allocations" reference="Allocations" href={routes.allocations} />
              <RelatedLink label="Reservations and commitments" reference="Ledger" href={routes.ledger} />
            </LinkedList>
          </Card>
        }
      >
        {tab === "overview" ? (
          <>
            <Card title="Distribution by division" description={`Confirmed amounts drawn from this fund, FY ${fund.fiscalYear}.`}>
              <div className="space-y-5">
                <DescriptionList
                  columns={3}
                  items={[
                    { label: "Appropriation", value: <Money value={fund.amount} className="font-medium" /> },
                    { label: "Allocated to divisions", value: <Money value={drawn} className="font-medium" /> },
                    { label: "Unallocated", value: <Money value={unallocated} className={compareAmounts(unallocated, "0") < 0 ? "font-semibold text-red-700" : "font-medium"} /> },
                    { label: "Committed on CAFs", value: <Money value={buckets.committed} /> },
                    { label: "Reserved on PRs", value: <Money value={buckets.reserved} /> },
                  ]}
                />
                <div className="border-t border-slate-100 pt-5">
                  {divisions.length === 0 ? (
                    <p className="text-sm text-slate-500">No division holds a confirmed amount on this fund yet.</p>
                  ) : (
                    <div className="space-y-4">
                      <ul className="space-y-3">
                        {divisions.map((row) => (
                          <li key={row.divisionId} className="grid gap-1.5 sm:grid-cols-[9rem_1fr_12rem] sm:items-center sm:gap-4">
                            <span className="text-sm font-medium text-slate-800">{officeName(row.divisionId, true)}</span>
                            <BalanceBar balance={row.balance} height="h-2" />
                            <span className="text-xs tabular-nums text-slate-600 sm:text-right">
                              <span className="font-semibold text-slate-900">{formatMoneyCompact(row.balance.available)}</span> available of {formatMoneyCompact(row.balance.allocated)}
                            </span>
                          </li>
                        ))}
                      </ul>
                      <BalanceLegend className="border-t border-slate-100 pt-3" />
                    </div>
                  )}
                </div>
              </div>
            </Card>

            <Card title="Fund details">
              <DescriptionList
                items={[
                  { label: "Classification", value: fund.classification },
                  { label: "Available until", value: fund.availableUntil ? formatDate(fund.availableUntil) : "End of the fiscal year" },
                  {
                    label: "Legal basis",
                    value: (
                      <span className="inline-flex flex-wrap items-center gap-2">
                        {fund.legalBasis} <PendingValue question="question B3" />
                      </span>
                    ),
                    span: 2,
                  },
                  {
                    label: "Allotment reference",
                    value: (
                      <span className="inline-flex flex-wrap items-center gap-2">
                        <RefCode>{fund.allotmentRef}</RefCode> <PendingValue question="question B3" />
                      </span>
                    ),
                    span: 2,
                  },
                  { label: "What it may be used for", value: fund.description, span: 2 },
                  { label: "Recorded by", value: fund.recordedById ? `${userName(fund.recordedById)}, ${formatDateTime(fund.recordedAt)}` : "Not yet recorded", span: 2 },
                ]}
              />
            </Card>
          </>
        ) : null}

        {tab === "allocations" ? (
          <DataTable
            rows={draws}
            columns={DRAW_COLUMNS}
            rowKey={(row) => row.allocation.id}
            rowHref={(row) => allocationHref(row.allocation.id)}
            initialSort={{ key: "allocation", direction: "asc" }}
            emptyTitle="No allocation draws on this fund yet"
            emptyDescription="Division allocations charged to this fund appear here once the Planning Unit prepares them."
            caption="Allocations drawn from this fund"
          />
        ) : null}

        {tab === "documents" ? (
          <Card title="Documents" description="Approved versions are never overwritten.">
            <DocumentList documents={fund.documents} canUpload={can("document.version.upload") || can("budget.fund.record")} kinds={DOCUMENT_KINDS} onUpload={uploadDocument} emptyText="No documents attached to this fund yet." />
          </Card>
        ) : null}

        {tab === "history" ? (
          <>
            <Card title="Fund history">
              <HistoryTimeline history={fund.history} workflow={fundWorkflow} />
            </Card>
            {can("audit.trail.view") ? (
              <Card title="Audit events">
                <AuditTrailPanel entityType="funds" entityId={fund.id} />
              </Card>
            ) : null}
          </>
        ) : null}
      </RecordLayout>

      <FundFormModal open={editing} onClose={() => setEditing(false)} fund={fund} />
    </div>
  );
}

export default function FundDetailPage() {
  return (
    <RequirePermission anyOf={FUND_VIEW_PERMISSIONS}>
      <FundDetail />
    </RequirePermission>
  );
}
