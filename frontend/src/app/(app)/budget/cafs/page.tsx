"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, FilePlus2, Hourglass, Inbox, Lock, Replace } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { routes } from "@/config/routes";
import { PrepareCafModal } from "@/features/budget/caf-modals";
import { prsAwaitingCaf, type PurchaseRequestLite } from "@/features/budget/external";
import { CAF_VIEW_PERMISSIONS } from "@/features/budget/permissions";
import { FundClassBadge, fundCode } from "@/features/budget/ui";
import { useBudgetData } from "@/features/budget/use-budget";
import { sumAmounts } from "@/lib/decimal";
import { formatDate, formatMoney, formatMoneyCompact } from "@/lib/format";
import { useCollection } from "@/mock/hooks";
import { BUDGET_FY, DIVISION_IDS } from "@/mock/modules/budget/constants";
import type { Caf } from "@/mock/modules/budget/types";
import { cafWorkflow } from "@/mock/modules/budget/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

function CafsContent() {
  const router = useRouter();
  const { user, can } = useSession();
  const { funds, cafs } = useBudgetData();
  const prs = useCollection<PurchaseRequestLite>("purchaseRequests");
  const [preparing, setPreparing] = useState<PurchaseRequestLite | null>(null);

  if (!user) {
    return null;
  }

  const rows = cafs.filter((caf) => canSeeOffice(user, caf.officeId));
  const intake = can("budget.caf.prepare") ? prsAwaitingCaf(prs, cafs).filter((pr) => canSeeOffice(user, pr.officeId)) : [];
  const prepared = rows.filter((caf) => caf.status === "prepared");
  const issued = rows.filter((caf) => caf.status === "issued" && caf.fiscalYear === BUDGET_FY);
  const superseded = rows.filter((caf) => caf.status === "superseded");
  const certified = sumAmounts(issued.filter((caf) => !caf.commitmentReleasedAt).map((caf) => caf.amount));
  const yearFunds = funds.filter((fund) => fund.fiscalYear === BUDGET_FY);

  const columns: Column<Caf>[] = [
    {
      key: "caf",
      header: "CAF",
      sortValue: (row) => row.number ?? `~${row.prNo}`,
      cell: (row) => (
        <div className="whitespace-nowrap">
          {row.number ? <p className="font-mono text-sm font-medium text-slate-900">{row.number}</p> : <p className="text-sm italic text-slate-500">Not yet numbered</p>}
          <p className="font-mono text-xs text-slate-500">{row.prNo}</p>
        </div>
      ),
    },
    {
      key: "title",
      header: "Purpose",
      sortValue: (row) => row.title,
      cell: (row) => (
        <div className="min-w-56 max-w-md">
          <p className="font-medium text-slate-900">{row.title}</p>
          <p className="text-xs text-slate-500">
            {officeName(row.officeId, true)} · {officeName(row.divisionId, true)}
          </p>
        </div>
      ),
    },
    { key: "fund", header: "Fund", hideBelow: "md", sortValue: (row) => fundCode(funds, row.fundId) ?? "", cell: (row) => <FundClassBadge code={fundCode(funds, row.fundId)} /> },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      sortValue: (row) => Number(row.amount),
      cell: (row) => (
        <span className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
          {row.amountLocked ? <Lock className="size-3.5 text-emerald-600" aria-label="Amount locked" /> : null}
          <Money value={row.amount} className="font-medium text-slate-900" />
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      sortValue: (row) => row.status,
      cell: (row) => {
        const meta = stateMeta(cafWorkflow, row.status);

        return (
          <div className="flex flex-wrap gap-1.5">
            <StatusBadge label={meta.label} tone={meta.tone} />
            {row.commitmentReleasedAt ? <Badge tone="neutral">Commitment released</Badge> : null}
            {row.supersedesId ? <Badge tone="violet">Replacement</Badge> : null}
          </div>
        );
      },
    },
    {
      key: "date",
      header: "Date",
      hideBelow: "lg",
      sortValue: (row) => row.issuedAt ?? row.preparedAt,
      cell: (row) => <span className="whitespace-nowrap text-xs text-slate-600">{row.issuedAt ? `Issued ${formatDate(row.issuedAt)}` : `Prepared ${formatDate(row.preparedAt)}`}</span>,
    },
  ];

  const filters: TableFilter<Caf>[] = [
    { key: "status", label: "Status", options: Object.entries(cafWorkflow.states).map(([value, meta]) => ({ value, label: meta.label })), predicate: (row, value) => row.status === value },
    { key: "fund", label: "Fund", options: yearFunds.map((fund) => ({ value: fund.id, label: fund.classCode })), predicate: (row, value) => row.fundId === value },
    {
      key: "division",
      label: "Division",
      options: DIVISION_IDS.filter((divisionId) => rows.some((row) => row.divisionId === divisionId)).map((value) => ({ value, label: officeName(value, true) })),
      predicate: (row, value) => row.divisionId === value,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Certificates of Availability of Funds"
        description="CAFs are prepared from approved Purchase Requests and issued by the Budget Officer. Issuing assigns the number and locks the certified amount; corrections are made only by superseding the CAF."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Budget" }, { label: "CAF" }]}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Awaiting issue" value={prepared.length} icon={Hourglass} tone="warning" hint={prepared.length > 0 ? formatMoneyCompact(sumAmounts(prepared.map((caf) => caf.amount))) : "Nothing waiting"} />
        <StatCard label={`Issued in FY ${BUDGET_FY}`} value={issued.length} icon={BadgeCheck} tone="success" hint="Numbered, amount locked" />
        <StatCard label="Certified and committed" value={formatMoneyCompact(certified)} icon={Lock} tone="brand" hint="Excludes released commitments" href={routes.ledger} />
        <StatCard label="Superseded" value={superseded.length} icon={Replace} tone="neutral" hint="Kept unchanged for the record" />
      </div>

      {can("budget.caf.prepare") ? (
        <Card title="Approved Purchase Requests awaiting a CAF" description="Prepared CAFs hold the amount as a reservation until they are issued." icon={Inbox} padded={false}>
          {intake.length === 0 ? (
            <EmptyState icon={Inbox} title="No approved Purchase Request is waiting" description="When the Procurement Unit approves a Purchase Request, it appears here for CAF preparation." compact />
          ) : (
            <ul className="divide-y divide-slate-100">
              {intake.map((pr) => (
                <li key={pr.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-xs text-slate-500">{pr.number}</p>
                    <p className="truncate text-sm font-medium text-slate-900">{pr.title}</p>
                    <p className="text-xs text-slate-500">
                      {officeName(pr.officeId, true)} · approved {formatDate(pr.approvedAt)}
                    </p>
                  </div>
                  <span className="text-sm font-semibold tabular-nums text-slate-900">{formatMoney(pr.total)}</span>
                  <Button size="sm" icon={FilePlus2} onClick={() => setPreparing(pr)}>
                    Prepare CAF
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}

      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(row) => row.id}
        rowHref={(row) => routes.caf(row.id)}
        searchText={(row) => `${row.number ?? ""} ${row.prNo} ${row.title} ${officeName(row.officeId)} ${row.objectOfExpenditure}`}
        searchPlaceholder="Search CAF, PR, purpose or office…"
        filters={filters}
        initialSort={{ key: "date", direction: "desc" }}
        emptyTitle="No CAFs in your scope"
        emptyDescription="A CAF is prepared once the Procurement Unit approves a Purchase Request."
        caption="Certificates of Availability of Funds"
      />

      <PrepareCafModal
        pr={preparing}
        onClose={() => setPreparing(null)}
        onPrepared={(id) => {
          setPreparing(null);
          router.push(routes.caf(id));
        }}
      />
    </div>
  );
}

export default function CafsPage() {
  return (
    <RequirePermission anyOf={CAF_VIEW_PERMISSIONS}>
      <CafsContent />
    </RequirePermission>
  );
}
