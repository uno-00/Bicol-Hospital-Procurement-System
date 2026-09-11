"use client";

import Link from "next/link";
import { useState } from "react";
import { useParams } from "next/navigation";
import { ArrowLeft, Building2, ClipboardCheck, Hash, ListChecks, Trash2, UserRound, Wallet } from "lucide-react";
import { AccessDenied, RequirePermission } from "@/components/access/guards";
import { Badge } from "@/components/ui/badge";
import { IconButton, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DescriptionList, Money } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { Alert, EmptyState, ProgressBar } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { DocumentList } from "@/components/workflow/documents";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { afterPpmpApproved, removePpmpItem } from "@/features/budget/effects";
import type { PurchaseRequestLite } from "@/features/budget/external";
import { FINAL_PPMP_VIEW_PERMISSIONS } from "@/features/budget/permissions";
import { BudgetStatusCard } from "@/features/budget/status-card";
import { FundClassBadge, RelatedLink, fundCode } from "@/features/budget/ui";
import { useBudgetData } from "@/features/budget/use-budget";
import { compareAmounts, percentOf, subtractAmounts } from "@/lib/decimal";
import { formatDateTime, formatMoney, formatPercent } from "@/lib/format";
import { newId, nowIso, updateRecord } from "@/mock/actions";
import { useCollection } from "@/mock/hooks";
import { allocatedInForce, itemsTotal } from "@/mock/modules/budget/balances";
import { QUARTERS } from "@/mock/modules/budget/constants";
import { allocationHref } from "@/mock/modules/budget/links";
import { currentApp, isCurrentPpmp } from "@/mock/modules/budget/selectors";
import type { FinalPpmp, PpmpItem } from "@/mock/modules/budget/types";
import { finalPpmpWorkflow } from "@/mock/modules/budget/workflows";
import { canSeeOffice, officeName, userName } from "@/mock/people";
import { documentRef } from "@/mock/seed-helpers";
import { actorOf, useSession } from "@/mock/session";
import { SPINE_BY_KEY } from "@/mock/spine";

const DOCUMENT_KINDS = ["Signed Final PPMP", "Work and Financial Plan", "Justification", "Supporting document"];

function lastReason(ppmp: FinalPpmp, code: string): string | undefined {
  return [...ppmp.history].reverse().find((entry) => entry.actionCode === code)?.reason;
}

function PpmpDetail() {
  const { id } = useParams<{ id: string }>();
  const { user, can } = useSession();
  const toast = useToast();
  const { funds, allocations, finalPpmps, finalApps, cafs } = useBudgetData();
  const prs = useCollection<PurchaseRequestLite>("purchaseRequests");
  const [tab, setTab] = useState("items");
  const [removing, setRemoving] = useState<PpmpItem | null>(null);
  const ppmp = finalPpmps.find((candidate) => candidate.id === id);

  if (!user) {
    return null;
  }

  if (!ppmp) {
    return (
      <EmptyState
        icon={ClipboardCheck}
        title="Final PPMP not found"
        description="The plan may have been removed, or the link is incorrect. Check the reference or go back to the list."
        action={
          <LinkButton href={routes.finalPpmp} variant="secondary" icon={ArrowLeft}>
            Back to Final PPMPs
          </LinkButton>
        }
      />
    );
  }

  if (!canSeeOffice(user, ppmp.officeId)) {
    return <AccessDenied title="This Final PPMP is outside your office scope" />;
  }

  const current = ppmp;
  const sessionUser = user;
  const previous = finalPpmps.find((candidate) => candidate.id === ppmp.supersedesId);
  const successor = finalPpmps.find((candidate) => candidate.id === ppmp.supersededById);
  const versions = finalPpmps.filter((candidate) => candidate.officeId === ppmp.officeId && candidate.fiscalYear === ppmp.fiscalYear).sort((a, b) => a.version - b.version);
  const previousIds = new Set(previous?.items.map((entry) => entry.id) ?? []);
  const total = itemsTotal(ppmp.items);
  const allocated = allocatedInForce(allocations, ppmp.fiscalYear, ppmp.officeId);
  const over = compareAmounts(total, allocated) > 0;
  const fundRows = funds
    .filter((fund) => fund.fiscalYear === ppmp.fiscalYear && fund.status !== "draft")
    .map((fund) => ({ fund, planned: itemsTotal(ppmp.items, fund.id), allocated: allocatedInForce(allocations, ppmp.fiscalYear, ppmp.officeId, fund.id) }))
    .filter((row) => compareAmounts(row.planned, "0") > 0 || compareAmounts(row.allocated, "0") > 0);
  const editable = (ppmp.status === "draft" || ppmp.status === "returned") && can("budget.final_ppmp.manage");
  const returnReason = ppmp.status === "returned" ? lastReason(ppmp, "return") : undefined;
  const annual = allocations.find((allocation) => allocation.officeId === ppmp.officeId && allocation.fiscalYear === ppmp.fiscalYear && allocation.kind === "annual");
  const appOfRecord = currentApp(finalApps, ppmp.fiscalYear);
  const prByItem = new Map<string, { prId: string; prNo: string }>();

  for (const caf of cafs) {
    if (caf.ppmpItemId) {
      prByItem.set(caf.ppmpItemId, { prId: caf.prId, prNo: caf.prNo });
    }
  }

  for (const pr of prs) {
    if (pr.ppmpItemId && pr.status !== "rejected" && !prByItem.has(pr.ppmpItemId)) {
      prByItem.set(pr.ppmpItemId, { prId: pr.id, prNo: pr.number });
    }
  }

  function prFor(item: PpmpItem): { prId: string; prNo: string } | undefined {
    const project = item.projectKey ? SPINE_BY_KEY.get(item.projectKey) : undefined;

    return project ? { prId: project.prId, prNo: project.prNo } : prByItem.get(item.id);
  }

  function handleDone(toStatus: string) {
    if (toStatus !== "approved") {
      return;
    }

    const superseded = afterPpmpApproved(current.id, actorOf(sessionUser));

    if (superseded) {
      toast.info("Previous version superseded", `${superseded} is kept unchanged for the record. The BAC Secretariat can now consolidate a new Final APP version.`);
    }
  }

  function uploadDocument(file: { name: string; sizeKb: number; fileType: "pdf" | "docx" | "xlsx" | "jpg" | "png" }, kind: string) {
    const document = documentRef(newId("doc"), file.name, kind, nowIso(), sessionUser.name, { fileType: file.fileType, sizeKb: file.sizeKb, status: "pending_review" });

    updateRecord<FinalPpmp>("finalPpmps", current.id, (record) => ({ documents: [...record.documents, document] }), actorOf(sessionUser), `Uploaded ${file.name} to ${current.number}`, {
      historyAction: `Uploaded document: ${file.name}`,
    });
  }

  const columns: Column<PpmpItem>[] = [
    {
      key: "ref",
      header: "Item",
      sortValue: (row) => row.id,
      cell: (row) => {
        const pr = prFor(row);

        return (
          <div className="whitespace-nowrap">
            <p className="font-mono text-xs font-medium text-slate-900">{row.id.toUpperCase()}</p>
            {pr ? (
              can("procurement.pr.view") ? (
                <Link href={routes.purchaseRequest(pr.prId)} onClick={(event) => event.stopPropagation()} className="text-xs text-brand-700 hover:underline">
                  {pr.prNo}
                </Link>
              ) : (
                <span className="text-xs text-slate-500">{pr.prNo}</span>
              )
            ) : null}
          </div>
        );
      },
    },
    {
      key: "description",
      header: "Description",
      sortValue: (row) => row.description,
      cell: (row) => (
        <div className="min-w-56 max-w-md">
          <p className="font-medium text-slate-900">{row.description}</p>
          <p className="text-xs text-slate-500">
            {officeName(row.officeId, true)} · {row.category}
          </p>
          {previous && !previousIds.has(row.id) ? (
            <Badge tone="violet" className="mt-1">
              New in this revision
            </Badge>
          ) : null}
        </div>
      ),
    },
    {
      key: "quantity",
      header: "Quantity",
      hideBelow: "lg",
      cell: (row) => (
        <span className="whitespace-nowrap text-xs text-slate-600">
          {row.quantity.toLocaleString()} {row.unit} × {formatMoney(row.unitCost)}
        </span>
      ),
    },
    { key: "amount", header: "Amount", align: "right", sortValue: (row) => Number(row.amount), cell: (row) => <Money value={row.amount} className="whitespace-nowrap font-medium text-slate-900" /> },
    { key: "fund", header: "Fund", sortValue: (row) => fundCode(funds, row.fundId) ?? "", cell: (row) => <FundClassBadge code={fundCode(funds, row.fundId)} /> },
    { key: "quarter", header: "Qtr", sortValue: (row) => row.quarter, cell: (row) => <span className="text-slate-600">{row.quarter}</span> },
    { key: "mode", header: "Mode", hideBelow: "lg", sortValue: (row) => row.modeLabel, cell: (row) => <span className="text-xs text-slate-600">{row.modeLabel}</span> },
    ...(editable
      ? [
          {
            key: "actions",
            header: "",
            align: "right" as const,
            cell: (row: PpmpItem) =>
              prFor(row) ? (
                <span className="text-[11px] text-slate-400" title="This line already carries a Purchase Request">
                  Has PR
                </span>
              ) : (
                <IconButton
                  icon={Trash2}
                  size="sm"
                  label={`Remove ${row.id.toUpperCase()} from this revision`}
                  onClick={(event) => {
                    event.stopPropagation();
                    setRemoving(row);
                  }}
                />
              ),
          },
        ]
      : []),
  ];

  const filters: TableFilter<PpmpItem>[] = [
    { key: "fund", label: "Fund", options: fundRows.map((row) => ({ value: row.fund.id, label: row.fund.classCode })), predicate: (row, value) => row.fundId === value },
    { key: "quarter", label: "Quarter", options: QUARTERS.map((value) => ({ value, label: value })), predicate: (row, value) => row.quarter === value },
    { key: "mode", label: "Mode", options: Array.from(new Set(ppmp.items.map((entry) => entry.modeLabel))).map((value) => ({ value, label: value })), predicate: (row, value) => row.modeLabel === value },
    ...(previous
      ? [
          {
            key: "change",
            label: "Change",
            options: [
              { value: "new", label: "New in this revision" },
              { value: "carried", label: "Carried over" },
            ],
            predicate: (row: PpmpItem, value: string) => (value === "new" ? !previousIds.has(row.id) : previousIds.has(row.id)),
          },
        ]
      : []),
  ];

  const tabs = [
    { id: "items", label: "Items", count: ppmp.items.length },
    { id: "documents", label: "Documents", count: ppmp.documents.length },
    { id: "history", label: "History", count: ppmp.history.length },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={ppmp.title}
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Budget" }, { label: "Final PPMP / WFP", href: routes.finalPpmp }, { label: ppmp.number }]}
        badges={
          <>
            <WorkflowStatusBadge workflow={finalPpmpWorkflow} status={ppmp.status} size="md" />
            {ppmp.version > 1 ? <Badge tone="violet">Revision {ppmp.version}</Badge> : null}
            {isCurrentPpmp(ppmp) ? <Badge tone="brand">Current version</Badge> : null}
            {ppmp.supersededById ? <Badge tone="neutral">Superseded</Badge> : null}
          </>
        }
        meta={
          <>
            <MetaItem icon={Hash}>{ppmp.number}</MetaItem>
            <MetaItem icon={Building2}>{officeName(ppmp.officeId)}</MetaItem>
            <MetaItem icon={UserRound}>Prepared by {ppmp.preparedByName}</MetaItem>
            <MetaItem icon={ListChecks}>{ppmp.items.length} items</MetaItem>
            <MetaItem icon={Wallet}>
              <Money value={total} className="font-medium text-slate-800" />
            </MetaItem>
          </>
        }
      />

      {returnReason ? (
        <Alert tone="warning" title="Returned for correction">
          “{returnReason}”
        </Alert>
      ) : null}
      {successor ? (
        <Alert tone="neutral" title={`Superseded by ${successor.number}`}>
          This version is kept unchanged for the record.{" "}
          <Link href={routes.finalPpmpDetail(successor.id)} className="font-medium text-brand-700 hover:underline">
            Open the current version
          </Link>
        </Alert>
      ) : null}
      {ppmp.revisionNote ? (
        <Alert tone="violet" title={previous ? `Controlled revision of ${previous.number}` : "Revision note"}>
          {ppmp.revisionNote}
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Card title="Total against the allocation" description="Compared with the division's confirmed allocation in force, per fund." icon={Wallet}>
            <div className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className={over ? "text-2xl font-semibold tabular-nums text-rose-700" : "text-2xl font-semibold tabular-nums text-slate-900"}>{formatMoney(total)}</p>
                  <p className="text-sm text-slate-500">of {formatMoney(allocated)} allocated</p>
                </div>
                <p className={over ? "text-sm font-medium text-rose-700" : "text-sm font-medium text-emerald-700"}>
                  {over ? `${formatMoney(subtractAmounts(total, allocated))} over` : `${formatMoney(subtractAmounts(allocated, total))} headroom`}
                </p>
              </div>
              <ProgressBar value={Math.min(100, percentOf(total, allocated))} tone={over ? "danger" : "brand"} />
              <div className="overflow-x-auto rounded-lg border border-slate-200 scroll-thin">
                <table className="min-w-full divide-y divide-slate-100 text-sm">
                  <thead className="bg-slate-50/80 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-2 text-left font-semibold">Fund</th>
                      <th className="px-4 py-2 text-right font-semibold">Items</th>
                      <th className="px-4 py-2 text-right font-semibold">Allocation</th>
                      <th className="px-4 py-2 text-right font-semibold">Difference</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {fundRows.map((row) => {
                      const difference = subtractAmounts(row.allocated, row.planned);
                      const short = compareAmounts(difference, "0") < 0;

                      return (
                        <tr key={row.fund.id}>
                          <td className="px-4 py-2.5">
                            <span className="flex items-center gap-2">
                              <FundClassBadge code={row.fund.classCode} />
                              <span className="text-slate-700">{row.fund.title}</span>
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums">{formatMoney(row.planned)}</td>
                          <td className="px-4 py-2.5 text-right tabular-nums">{formatMoney(row.allocated)}</td>
                          <td className={short ? "px-4 py-2.5 text-right font-semibold tabular-nums text-rose-700" : "px-4 py-2.5 text-right tabular-nums text-emerald-700"}>
                            {short ? `${formatMoney(subtractAmounts(row.planned, row.allocated))} over` : formatMoney(difference)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-slate-500">{formatPercent(percentOf(total, allocated), 1)} of the allocation is planned. Approval needs every fund line within the division&apos;s allocation.</p>
            </div>
          </Card>

          <Tabs tabs={tabs} value={tab} onChange={setTab} />

          {tab === "items" ? (
            <DataTable
              rows={ppmp.items}
              columns={columns}
              rowKey={(row) => row.id}
              searchText={(row) => `${row.id} ${row.description} ${row.category} ${officeName(row.officeId)}`}
              searchPlaceholder="Search item, description or office…"
              filters={filters}
              initialSort={{ key: "ref", direction: "asc" }}
              pageSize={15}
              emptyTitle="No items in this plan"
              emptyDescription="Add the division's procurement lines before submitting for budget approval."
              caption="Final PPMP items"
            />
          ) : null}

          {tab === "documents" ? (
            <Card title="Documents" description="Signed plan, Work and Financial Plan and justifications.">
              <DocumentList
                documents={ppmp.documents}
                canUpload={ppmp.status !== "approved" && (can("budget.final_ppmp.manage") || can("document.version.upload"))}
                kinds={DOCUMENT_KINDS}
                onUpload={uploadDocument}
                emptyText="No documents attached yet."
              />
            </Card>
          ) : null}

          {tab === "history" ? (
            <div className="space-y-6">
              <Card title="Plan history">
                <HistoryTimeline history={ppmp.history} workflow={finalPpmpWorkflow} />
              </Card>
              {can("audit.trail.view") ? (
                <Card title="Audit events">
                  <AuditTrailPanel entityType="finalPpmps" entityId={ppmp.id} />
                </Card>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="min-w-0 space-y-6">
          <BudgetStatusCard workflow={finalPpmpWorkflow} record={ppmp} onDone={handleDone} />

          <Card title="Key facts">
            <DescriptionList
              columns={1}
              items={[
                { label: "Fiscal year", value: `FY ${ppmp.fiscalYear}` },
                { label: "Version", value: ppmp.version > 1 ? `Revision ${ppmp.version}` : "Original" },
                { label: "Prepared by", value: ppmp.preparedByName },
                { label: "Approved", value: ppmp.approvedById ? `${userName(ppmp.approvedById)}, ${formatDateTime(ppmp.approvedAt)}` : "Not yet approved" },
              ]}
            />
          </Card>

          <Card title="Versions">
            <ul className="space-y-2">
              {versions.map((version) => (
                <li key={version.id} className="flex items-center justify-between gap-2 text-sm">
                  {version.id === ppmp.id ? (
                    <span className="font-medium text-slate-900">{version.number}</span>
                  ) : (
                    <Link href={routes.finalPpmpDetail(version.id)} className="font-medium text-brand-700 hover:underline">
                      {version.number}
                    </Link>
                  )}
                  <span className="flex items-center gap-1.5">
                    {isCurrentPpmp(version) ? <Badge tone="brand">Current</Badge> : null}
                    <WorkflowStatusBadge workflow={finalPpmpWorkflow} status={version.status} />
                  </span>
                </li>
              ))}
            </ul>
          </Card>

          <Card title="Related">
            <ul className="divide-y divide-slate-100">
              {annual && can("budget.allocation.view") ? <RelatedLink label="Division allocation" reference={annual.number} href={allocationHref(annual.id)} /> : null}
              {appOfRecord && can("planning.app.view") ? <RelatedLink label="Final APP of record" reference={appOfRecord.number} href={routes.finalAppDetail(appOfRecord.id)} /> : null}
              {can("budget.balance.view") ? <RelatedLink label="Balances" reference="Ledger" href={routes.ledger} /> : null}
            </ul>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title={removing ? `Remove ${removing.id.toUpperCase()}?` : "Remove item?"}
        message={
          removing ? (
            <>
              <span className="font-medium text-slate-800">{removing.description}</span> ({formatMoney(removing.amount)}) is removed from this revision only. The approved version stays unchanged.
            </>
          ) : undefined
        }
        confirmLabel="Remove item"
        requireReason
        reasonLabel="Reason (e.g. re-phased to the next fiscal year)"
        onConfirm={({ reason }) => {
          if (!removing) {
            return;
          }

          const error = removePpmpItem(current.id, removing.id, reason, actorOf(sessionUser));

          if (error) {
            return error;
          }

          toast.success("Item removed", `${removing.id.toUpperCase()} was removed from ${current.number}. Resubmit when the plan is ready.`);
        }}
      />
    </div>
  );
}

export default function FinalPpmpDetailPage() {
  return (
    <RequirePermission anyOf={FINAL_PPMP_VIEW_PERMISSIONS}>
      <PpmpDetail />
    </RequirePermission>
  );
}
