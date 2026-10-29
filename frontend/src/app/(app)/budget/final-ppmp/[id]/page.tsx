"use client";

import Link from "next/link";
import { useState } from "react";
import { useParams } from "next/navigation";
import { ArrowLeft, ClipboardCheck, Pencil, Printer, Trash2 } from "lucide-react";
import { AccessDenied, RequirePermission } from "@/components/access/guards";
import { Badge } from "@/components/ui/badge";
import { IconButton, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Money, RefCode } from "@/components/ui/data-display";
import { DataTable, THEAD_CLASS, TH_CLASS, type Column, type TableFilter } from "@/components/ui/data-table";
import { Alert, EmptyState, ProgressBar } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { DocumentList } from "@/components/workflow/documents";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { RecordLayout } from "@/components/workflow/record-layout";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { BUDGET_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { removeFinalPpmpItem, uploadBudgetDocument } from "@/lib/api/budget-commands";
import { afterPpmpApproved, removePpmpItem } from "@/features/budget/effects";
import type { PurchaseRequestLite } from "@/features/budget/external";
import { FINAL_PPMP_VIEW_PERMISSIONS } from "@/features/budget/permissions";
import { EditPpmpLineModal, ReviseFinalPpmpButton } from "@/features/budget/final-ppmp-actions";
import { BudgetStatusCard } from "@/features/budget/status-card";
import { FundClassBadge, LinkedList, RecordLink, RelatedLink, fundCode } from "@/features/budget/ui";
import { useBudgetData } from "@/features/budget/use-budget";
import { cn } from "@/lib/cn";
import { compareAmounts, percentOf, subtractAmounts } from "@/lib/decimal";
import { formatDate, formatMoney, formatPercent } from "@/lib/format";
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
  const [editing, setEditing] = useState<PpmpItem | null>(null);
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

  async function uploadDocument(file: { name: string; sizeKb: number; fileType: "pdf" | "docx" | "xlsx" | "jpg" | "png"; file?: File }, kind: string): Promise<string | void> {
    if (BUDGET_FROM_API) {
      if (!file.file) return "Choose the file again.";

      const outcome = await uploadBudgetDocument("finalPpmps", current.id, kind, file.file);

      return outcome.ok ? undefined : outcome.error;
    }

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
            <RefCode className="block text-xs font-medium text-slate-900">{row.id.toUpperCase()}</RefCode>
            {pr ? (
              can("procurement.pr.view") ? (
                <RecordLink href={routes.purchaseRequest(pr.prId)} muted className="text-xs">
                  {pr.prNo}
                </RecordLink>
              ) : (
                <RefCode className="text-xs text-slate-500">{pr.prNo}</RefCode>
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
          {previous && !previousIds.has(row.id) ? <p className="mt-1 text-xs font-medium text-slate-600">New in this revision</p> : null}
        </div>
      ),
    },
    {
      key: "quantity",
      header: "Quantity",
      hideBelow: "lg",
      cell: (row) => (
        <span className="whitespace-nowrap text-xs tabular-nums text-slate-600">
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
                <span className="text-xs text-slate-500" title="This line already carries a Purchase Request">
                  Has PR
                </span>
              ) : (
                <span className="inline-flex gap-1">
                  <IconButton
                    icon={Pencil}
                    size="sm"
                    label={`Edit fund, quarter, quantity or unit cost of ${row.id.toUpperCase()}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      setEditing(row);
                    }}
                  />
                  <IconButton
                    icon={Trash2}
                    size="sm"
                    label={`Remove ${row.id.toUpperCase()} from this revision`}
                    onClick={(event) => {
                      event.stopPropagation();
                      setRemoving(row);
                    }}
                  />
                </span>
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

  const linkRows = [
    annual && can("budget.allocation.view") ? <RelatedLink key="allocation" label="Division allocation" reference={annual.number} href={allocationHref(annual.id)} /> : null,
    appOfRecord && can("planning.app.view") ? <RelatedLink key="app" label="Final APP of record" reference={appOfRecord.number} href={routes.finalAppDetail(appOfRecord.id)} /> : null,
    can("budget.balance.view") ? <RelatedLink key="ledger" label="Balances" reference="Ledger" href={routes.ledger} /> : null,
  ].filter((row) => row !== null);

  return (
    <div className="space-y-6">
      <PageHeader
        title={ppmp.title}
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Budget" }, { label: "Final PPMP / WFP", href: routes.finalPpmp }, { label: ppmp.number }]}
        badges={<WorkflowStatusBadge workflow={finalPpmpWorkflow} status={ppmp.status} size="md" />}
        actions={
          ppmp.items.length > 0 ? (
            <LinkButton href={routes.finalPpmpPrint(ppmp.id)} variant="secondary" icon={Printer}>
              Print PPMP form
            </LinkButton>
          ) : undefined
        }
        meta={
          <>
            <MetaItem>
              <RefCode>{ppmp.number}</RefCode>
            </MetaItem>
            <MetaItem>{ppmp.version > 1 ? `Revision ${ppmp.version}` : "Original"}</MetaItem>
            {isCurrentPpmp(ppmp) ? <MetaItem>Current version</MetaItem> : null}
            {ppmp.supersededById ? <MetaItem>Superseded</MetaItem> : null}
            <MetaItem>{officeName(ppmp.officeId)}</MetaItem>
            <MetaItem>FY {ppmp.fiscalYear}</MetaItem>
            <MetaItem>Prepared by {ppmp.preparedByName}</MetaItem>
            <MetaItem>
              <Money value={total} className="font-medium text-slate-800" />
            </MetaItem>
            {ppmp.approvedById ? (
              <MetaItem>
                Approved {formatDate(ppmp.approvedAt)} by {userName(ppmp.approvedById)}
              </MetaItem>
            ) : null}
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
          <Link href={routes.finalPpmpDetail(successor.id)} className="text-link">
            Open the current version
          </Link>
        </Alert>
      ) : null}
      {ppmp.revisionNote ? (
        <Alert tone="info" title={previous ? `Controlled revision of ${previous.number}` : "Revision note"}>
          {ppmp.revisionNote}
        </Alert>
      ) : null}

      <RecordLayout
        tabs={<Tabs tabs={tabs} value={tab} onChange={setTab} />}
        actions={<BudgetStatusCard workflow={finalPpmpWorkflow} record={ppmp} onDone={handleDone} extraActions={<ReviseFinalPpmpButton ppmp={ppmp} />} />}
        aside={
          linkRows.length > 0 || versions.length > 1 ? (
            <Card title="Linked records">
              {linkRows.length > 0 ? <LinkedList>{linkRows}</LinkedList> : null}
              {versions.length > 1 ? (
                <div className={cn(linkRows.length > 0 && "mt-4 border-t border-slate-100 pt-4")}>
                  <p className="text-xs font-medium text-slate-500">Versions</p>
                  <ul className="mt-2 space-y-2">
                    {versions.map((version) => (
                      <li key={version.id} className="flex items-center justify-between gap-2 text-sm">
                        {version.id === ppmp.id ? (
                          <span className="font-medium tabular-nums text-slate-900">
                            {version.number} <span className="font-normal text-slate-500">(this version)</span>
                          </span>
                        ) : (
                          <RecordLink href={routes.finalPpmpDetail(version.id)}>{version.number}</RecordLink>
                        )}
                        <span className="flex items-center gap-2">
                          {isCurrentPpmp(version) ? <Badge tone="neutral">Current</Badge> : null}
                          <WorkflowStatusBadge workflow={finalPpmpWorkflow} status={version.status} />
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </Card>
          ) : undefined
        }
      >
        {tab === "items" ? (
          <>
            <Card title="Total against the allocation">
              <div className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className={over ? "text-2xl font-semibold tabular-nums text-red-700" : "text-2xl font-semibold tabular-nums text-slate-900"}>{formatMoney(total)}</p>
                    <p className="text-sm text-slate-500">of {formatMoney(allocated)} allocated</p>
                  </div>
                  <p className={over ? "text-sm font-medium tabular-nums text-red-700" : "text-sm tabular-nums text-slate-600"}>
                    {over ? `${formatMoney(subtractAmounts(total, allocated))} over` : `${formatMoney(subtractAmounts(allocated, total))} headroom`}
                  </p>
                </div>
                <ProgressBar value={Math.min(100, percentOf(total, allocated))} tone={over ? "danger" : "neutral"} />
                <div className="overflow-x-auto rounded-lg border border-slate-200 scroll-thin">
                  <table className="min-w-full divide-y divide-slate-100 text-sm">
                    <thead className={THEAD_CLASS}>
                      <tr>
                        <th className={TH_CLASS}>Fund</th>
                        <th className={cn(TH_CLASS, "text-right")}>Items</th>
                        <th className={cn(TH_CLASS, "text-right")}>Allocation</th>
                        <th className={cn(TH_CLASS, "text-right")}>Difference</th>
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
                                <FundClassBadge code={row.fund.classCode} className="w-10 shrink-0" />
                                <span className="text-slate-700">{row.fund.title}</span>
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums">{formatMoney(row.planned)}</td>
                            <td className="px-4 py-2.5 text-right tabular-nums">{formatMoney(row.allocated)}</td>
                            <td className={short ? "px-4 py-2.5 text-right font-semibold tabular-nums text-red-700" : "px-4 py-2.5 text-right tabular-nums text-slate-700"}>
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
          </>
        ) : null}

        {tab === "documents" ? (
          <Card title="Documents">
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
          <>
            <Card title="Plan history">
              <HistoryTimeline history={ppmp.history} workflow={finalPpmpWorkflow} />
            </Card>
            {can("audit.trail.view") ? (
              <Card title="Audit events">
                <AuditTrailPanel entityType="finalPpmps" entityId={ppmp.id} />
              </Card>
            ) : null}
          </>
        ) : null}
      </RecordLayout>

      <EditPpmpLineModal ppmp={current} item={editing} funds={funds} onClose={() => setEditing(null)} />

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
        onConfirm={async ({ reason }) => {
          if (!removing) {
            return;
          }

          if (BUDGET_FROM_API) {
            const outcome = await removeFinalPpmpItem(current, removing.id, reason);

            if (!outcome.ok) {
              return outcome.error;
            }

            toast.success("Item removed", `The line was removed from ${current.number}. Resubmit when the plan is ready.`);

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
