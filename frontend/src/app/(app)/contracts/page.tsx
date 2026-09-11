"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, FilePlus2, FileSignature, PenLine, Truck } from "lucide-react";
import { Can, RequirePermission } from "@/components/access/guards";
import { Button } from "@/components/ui/button";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { ProgressBar } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { CONTRACT_VIEW_PERMISSIONS } from "@/features/contracts/contract/contract-ops";
import { NewContractModal } from "@/features/contracts/new-contract-modal";
import { compareAmounts, sumAmounts } from "@/lib/decimal";
import { formatDate, formatMoney, formatMoneyCompact } from "@/lib/format";
import { supplierName } from "@/mock/directory";
import { useCollection } from "@/mock/hooks";
import { deliveriesToInspect, milestoneProgress } from "@/mock/modules/contracts/logic";
import type { Contract } from "@/mock/modules/contracts/types";
import { contractWorkflow } from "@/mock/modules/contracts/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { useSession } from "@/mock/session";

const BEFORE_NTP = new Set(["draft", "legal_review", "for_signature", "signed"]);
const IN_IMPLEMENTATION = new Set(["ntp_issued", "implementing"]);
const FINISHED = new Set(["completed", "closed"]);

function ContractListContent() {
  const { user } = useSession();
  const contracts = useCollection<Contract>("contracts");
  const [newOpen, setNewOpen] = useState(false);

  const rows = useMemo(() => (user ? contracts.filter((contract) => canSeeOffice(user, contract.officeId)) : []), [contracts, user]);

  const active = rows.filter((contract) => contract.status !== "closed");
  const beforeNtp = rows.filter((contract) => BEFORE_NTP.has(contract.status));
  const implementing = rows.filter((contract) => IN_IMPLEMENTATION.has(contract.status));
  const finished = rows.filter((contract) => FINISHED.has(contract.status));
  const toInspect = implementing.reduce((total, contract) => total + deliveriesToInspect(contract).length, 0);
  const ratings = rows.flatMap((contract) => (contract.rating ? [Number(contract.rating.overall)] : []));
  const averageRating = ratings.length > 0 ? (ratings.reduce((sum, value) => sum + value, 0) / ratings.length).toFixed(2) : null;

  const suppliers = Array.from(new Set(rows.map((contract) => contract.supplierId)));
  const offices = Array.from(new Set(rows.map((contract) => contract.officeId)));

  const columns: Column<Contract>[] = [
    {
      key: "contract",
      header: "Contract",
      sortValue: (contract) => contract.number,
      cell: (contract) => (
        <div className="min-w-64">
          <p className="font-medium text-slate-900">{contract.title}</p>
          <p className="text-xs text-slate-500">
            {contract.number} · {contract.noaNo} · {officeName(contract.officeId, true)}
          </p>
        </div>
      ),
    },
    {
      key: "supplier",
      header: "Supplier",
      sortValue: (contract) => supplierName(contract.supplierId),
      cell: (contract) => <span className="text-slate-700">{supplierName(contract.supplierId)}</span>,
      hideBelow: "md",
    },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      sortValue: (contract) => Number(contract.amount),
      cell: (contract) => (
        <span className="whitespace-nowrap">
          <span className="font-medium tabular-nums text-slate-900">{formatMoney(contract.amount)}</span>
          {compareAmounts(contract.amount, contract.originalAmount) !== 0 ? <span className="block text-xs text-slate-500">Original {formatMoney(contract.originalAmount)}</span> : null}
        </span>
      ),
    },
    {
      key: "ntp",
      header: "NTP date",
      sortValue: (contract) => contract.ntp?.issuedAt ?? "",
      cell: (contract) =>
        contract.ntp ? (
          <span className="whitespace-nowrap text-slate-700">
            {formatDate(contract.ntp.issuedAt)}
            <span className="block text-xs text-slate-500">{contract.ntp.number}</span>
          </span>
        ) : (
          <span className="whitespace-nowrap text-xs text-slate-400">Not yet issued</span>
        ),
      hideBelow: "lg",
    },
    {
      key: "progress",
      header: "Progress",
      sortValue: (contract) => milestoneProgress(contract).percent,
      cell: (contract) => {
        const progress = milestoneProgress(contract);

        return (
          <div className="min-w-36">
            <ProgressBar value={progress.percent} tone={progress.percent === 100 ? "success" : "brand"} label={`${contract.number} progress`} />
            <p className="mt-1 text-xs tabular-nums text-slate-500">
              {progress.accepted} of {progress.total} milestones accepted
            </p>
          </div>
        );
      },
      hideBelow: "md",
    },
    {
      key: "completion",
      header: "Completion",
      sortValue: (contract) => contract.completedAt ?? contract.completionDate,
      cell: (contract) => (
        <span className="whitespace-nowrap text-xs text-slate-600">
          {contract.completedAt ? `Completed ${formatDate(contract.completedAt)}` : `${contract.ntp?.receivedAt ? "Due" : "Est."} ${formatDate(contract.completionDate)}`}
        </span>
      ),
      hideBelow: "lg",
    },
    { key: "status", header: "Status", sortValue: (contract) => contract.status, cell: (contract) => <WorkflowStatusBadge workflow={contractWorkflow} status={contract.status} /> },
  ];

  const filters: TableFilter<Contract>[] = [
    {
      key: "status",
      label: "Status",
      options: Object.entries(contractWorkflow.states).map(([value, state]) => ({ value, label: state.label })),
      predicate: (contract, value) => contract.status === value,
    },
    {
      key: "supplier",
      label: "Supplier",
      options: suppliers.map((value) => ({ value, label: supplierName(value) })).sort((a, b) => a.label.localeCompare(b.label)),
      predicate: (contract, value) => contract.supplierId === value,
    },
    { key: "office", label: "Office", options: offices.map((value) => ({ value, label: officeName(value, true) })), predicate: (contract, value) => contract.officeId === value },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contracts"
        description="Contracts prepared from issued Notices of Award: legal review, signatures, performance security, Notice to Proceed, deliveries, payment status and close-out."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Contracts" }]}
        actions={
          <Can anyOf={["contract.record.create"]}>
            <Button icon={FilePlus2} onClick={() => setNewOpen(true)}>
              New contract
            </Button>
          </Can>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active contract value" value={formatMoneyCompact(sumAmounts(active.map((contract) => contract.amount)))} icon={FileSignature} tone="brand" hint={`${active.length} active contract${active.length === 1 ? "" : "s"}`} />
        <StatCard label="Before the NTP" value={beforeNtp.length} icon={PenLine} tone="warning" hint="Draft, legal review, signature or NTP pending" />
        <StatCard label="In implementation" value={implementing.length} icon={Truck} tone="violet" hint={`${toInspect} deliver${toInspect === 1 ? "y" : "ies"} awaiting inspection or decision`} />
        <StatCard label="Completed and closed" value={finished.length} icon={CheckCircle2} tone="success" hint={averageRating ? `Average supplier rating ${averageRating} / 5` : "No supplier rated yet"} />
      </div>
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(contract) => contract.id}
        rowHref={(contract) => routes.contract(contract.id)}
        searchText={(contract) => `${contract.title} ${contract.number} ${contract.noaNo} ${contract.ntp?.number ?? ""} ${contract.activityRef} ${supplierName(contract.supplierId)}`}
        searchPlaceholder="Search by title, contract, NOA, NTP or supplier…"
        filters={filters}
        initialSort={{ key: "contract", direction: "desc" }}
        emptyTitle="No contracts yet"
        emptyDescription="A contract is prepared once the HoPE issues the Notice of Award. Use “New contract” to start one."
        caption="Contracts"
      />
      <NewContractModal open={newOpen} onClose={() => setNewOpen(false)} />
    </div>
  );
}

export default function ContractsPage() {
  return (
    <RequirePermission anyOf={CONTRACT_VIEW_PERMISSIONS}>
      <ContractListContent />
    </RequirePermission>
  );
}
