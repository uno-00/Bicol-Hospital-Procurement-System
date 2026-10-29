"use client";

import Link from "next/link";
import { useState } from "react";
import { useParams } from "next/navigation";
import { ArrowLeft, BookCheck, Lock, Printer } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DescriptionList, Money, RefCode } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { DocumentList } from "@/components/workflow/documents";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { RecordLayout } from "@/components/workflow/record-layout";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { BUDGET_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { uploadBudgetDocument } from "@/lib/api/budget-commands";
import { afterAppLocked } from "@/features/budget/effects";
import { FINAL_APP_VIEW_PERMISSIONS } from "@/features/budget/permissions";
import { BudgetStatusCard } from "@/features/budget/status-card";
import { FundClassBadge, LinkedList, RecordLink, RelatedLink, SupplementalAppCard, fundCode } from "@/features/budget/ui";
import { useBudgetData } from "@/features/budget/use-budget";
import { compareAmounts, sumAmounts } from "@/lib/decimal";
import { formatDate, formatMoney } from "@/lib/format";
import { newId, nowIso, updateRecord } from "@/mock/actions";
import { QUARTERS } from "@/mock/modules/budget/constants";
import { appChanges, type AppChange } from "@/mock/modules/budget/selectors";
import type { AppItem, FinalApp, FinalPpmp } from "@/mock/modules/budget/types";
import { finalAppWorkflow } from "@/mock/modules/budget/workflows";
import { officeName, userName } from "@/mock/people";
import { documentRef } from "@/mock/seed-helpers";
import { actorOf, useSession } from "@/mock/session";
import { SPINE_BY_KEY } from "@/mock/spine";

const DOCUMENT_KINDS = ["Approved APP", "Draft APP", "BAC resolution", "Supporting document"];

const CHANGE_LABEL: Record<AppChange["kind"], string> = { added: "Added", changed: "Changed", removed: "Removed" };

function AppDetail() {
  const { id } = useParams<{ id: string }>();
  const { user, can, canAny } = useSession();
  const toast = useToast();
  const { funds, finalApps, finalPpmps } = useBudgetData();
  const [tab, setTab] = useState("items");
  const app = finalApps.find((candidate) => candidate.id === id);

  if (!user) {
    return null;
  }

  if (!app) {
    return (
      <EmptyState
        icon={BookCheck}
        title="Final APP version not found"
        description="The version may have been removed, or the link is incorrect. Check the reference or go back to the list."
        action={
          <LinkButton href={routes.finalApp} variant="secondary" icon={ArrowLeft}>
            Back to Final APP
          </LinkButton>
        }
      />
    );
  }

  const current = app;
  const sessionUser = user;
  const previous = finalApps.find((candidate) => candidate.id === app.supersedesId);
  const successor = finalApps.find((candidate) => candidate.id === app.supersededById);
  const changes = appChanges(previous, app);
  const changeById = new Map(changes.map((change) => [change.id, change]));
  const total = sumAmounts(app.items.map((entry) => entry.abc));
  const isRecord = app.status === "locked" && !app.supersededById;
  const sources = app.sourcePpmpIds.map((sourceId) => finalPpmps.find((ppmp) => ppmp.id === sourceId)).filter((ppmp): ppmp is FinalPpmp => ppmp !== undefined);
  const fundTotals = funds
    .filter((fund) => fund.fiscalYear === app.fiscalYear)
    .map((fund) => ({ fund, amount: sumAmounts(app.items.filter((entry) => entry.fundId === fund.id).map((entry) => entry.abc)) }))
    .filter((row) => compareAmounts(row.amount, "0") > 0);
  const returnReason = app.status === "draft" ? [...app.history].reverse().find((entry) => entry.actionCode === "return")?.reason : undefined;
  const canSeePpmp = canAny(["planning.ppmp.view", "budget.final_ppmp.manage", "budget.final_ppmp.approve"]);
  const milestone = app.lockedAt
    ? `Locked ${formatDate(app.lockedAt)} by ${userName(app.lockedById)}`
    : app.approvedAt
      ? `Approved ${formatDate(app.approvedAt)} by ${userName(app.approvedById)}`
      : `Consolidated ${formatDate(app.createdAt)} by ${userName(app.preparedById)}`;

  function handleDone(toStatus: string) {
    if (toStatus !== "locked") {
      return;
    }

    const superseded = afterAppLocked(current.id, actorOf(sessionUser));

    if (superseded) {
      toast.info("Previous version superseded", `${superseded} is kept unchanged for the record. ${current.number} is now the Final APP of record.`);
    }
  }

  async function uploadDocument(file: { name: string; sizeKb: number; fileType: "pdf" | "docx" | "xlsx" | "jpg" | "png"; file?: File }, kind: string): Promise<string | void> {
    if (BUDGET_FROM_API) {
      if (!file.file) return "Choose the file again.";

      const outcome = await uploadBudgetDocument("finalApps", current.id, kind, file.file);

      return outcome.ok ? undefined : outcome.error;
    }

    const document = documentRef(newId("doc"), file.name, kind, nowIso(), sessionUser.name, { fileType: file.fileType, sizeKb: file.sizeKb, status: "pending_review" });

    updateRecord<FinalApp>("finalApps", current.id, (record) => ({ documents: [...record.documents, document] }), actorOf(sessionUser), `Uploaded ${file.name} to ${current.number}`, {
      historyAction: `Uploaded document: ${file.name}`,
    });
  }

  const columns: Column<AppItem>[] = [
    {
      key: "ref",
      header: "APP item",
      sortValue: (row) => row.id,
      cell: (row) => (
        <div className="whitespace-nowrap">
          <RefCode className="block text-xs font-medium text-slate-900">{row.id.toUpperCase()}</RefCode>
          <RefCode className="block text-xs text-slate-500">{row.ppmpItemId.toUpperCase()}</RefCode>
        </div>
      ),
    },
    {
      key: "description",
      header: "Description",
      sortValue: (row) => row.description,
      cell: (row) => {
        const project = row.projectKey ? SPINE_BY_KEY.get(row.projectKey) : undefined;
        const change = changeById.get(row.id);

        return (
          <div className="min-w-56 max-w-md">
            <p className="font-medium text-slate-900">{row.description}</p>
            <p className="text-xs text-slate-500">
              {officeName(row.officeId, true)} · {row.category}
              {project ? (
                <>
                  {" · "}
                  {can("procurement.pr.view") ? (
                    <RecordLink href={routes.purchaseRequest(project.prId)} muted>
                      {project.prNo}
                    </RecordLink>
                  ) : (
                    <RefCode>{project.prNo}</RefCode>
                  )}
                </>
              ) : null}
            </p>
            {change ? <p className="mt-1 text-xs font-medium text-slate-600">{change.kind === "added" ? "New in this version" : change.detail}</p> : null}
          </div>
        );
      },
    },
    { key: "division", header: "Division", hideBelow: "lg", sortValue: (row) => officeName(row.divisionId, true), cell: (row) => <span className="text-slate-600">{officeName(row.divisionId, true)}</span> },
    { key: "mode", header: "Mode", hideBelow: "md", sortValue: (row) => row.modeLabel, cell: (row) => <span className="text-xs text-slate-600">{row.modeLabel}</span> },
    { key: "abc", header: "ABC", align: "right", sortValue: (row) => Number(row.abc), cell: (row) => <Money value={row.abc} className="whitespace-nowrap font-medium text-slate-900" /> },
    { key: "quarter", header: "Qtr", sortValue: (row) => row.quarter, cell: (row) => <span className="text-slate-600">{row.quarter}</span> },
    { key: "fund", header: "Fund", sortValue: (row) => fundCode(funds, row.fundId) ?? "", cell: (row) => <FundClassBadge code={fundCode(funds, row.fundId)} /> },
  ];

  const filters: TableFilter<AppItem>[] = [
    { key: "fund", label: "Fund", options: fundTotals.map((row) => ({ value: row.fund.id, label: row.fund.classCode })), predicate: (row, value) => row.fundId === value },
    { key: "mode", label: "Mode", options: Array.from(new Set(app.items.map((entry) => entry.modeLabel))).map((value) => ({ value, label: value })), predicate: (row, value) => row.modeLabel === value },
    { key: "quarter", label: "Quarter", options: QUARTERS.map((value) => ({ value, label: value })), predicate: (row, value) => row.quarter === value },
    {
      key: "division",
      label: "Division",
      options: Array.from(new Set(app.items.map((entry) => entry.divisionId))).map((value) => ({ value, label: officeName(value, true) })),
      predicate: (row, value) => row.divisionId === value,
    },
  ];

  const tabs = [
    { id: "items", label: "Items", count: app.items.length },
    ...(previous ? [{ id: "changes", label: `Changes from version ${previous.version}`, count: changes.length }] : []),
    { id: "sources", label: "Source Final PPMPs", count: sources.length },
    { id: "documents", label: "Documents", count: app.documents.length },
    { id: "history", label: "History", count: app.history.length },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${app.title} — version ${app.version}`}
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Budget" }, { label: "Final APP", href: routes.finalApp }, { label: app.number }]}
        badges={<WorkflowStatusBadge workflow={finalAppWorkflow} status={app.status} size="md" />}
        actions={
          app.items.length > 0 ? (
            <LinkButton href={routes.finalAppPrint(app.id)} variant="secondary" icon={Printer}>
              Print APP form
            </LinkButton>
          ) : undefined
        }
        meta={
          <>
            <MetaItem>
              <RefCode>{app.number}</RefCode>
            </MetaItem>
            {isRecord ? <MetaItem>Version of record</MetaItem> : null}
            {successor ? <MetaItem>Superseded</MetaItem> : null}
            <MetaItem>FY {app.fiscalYear}</MetaItem>
            <MetaItem>
              Total ABC <Money value={total} className="font-medium text-slate-800" />
            </MetaItem>
            <MetaItem>{milestone}</MetaItem>
          </>
        }
      />

      {app.status === "locked" ? (
        <Alert tone="info" icon={Lock} title={successor ? `Superseded by ${successor.number}` : "Locked — read-only"}>
          This version is never edited; changes are made through a new controlled version consolidated from approved Final PPMPs.
          {successor ? (
            <>
              {" "}
              <Link href={routes.finalAppDetail(successor.id)} className="text-link">
                Open {successor.number}
              </Link>
            </>
          ) : null}
        </Alert>
      ) : null}
      {returnReason ? (
        <Alert tone="warning" title="Returned by the HoPE">
          “{returnReason}”
        </Alert>
      ) : null}
      {app.revisionNote ? (
        <Alert tone="info" title={previous ? `Controlled revision of ${previous.number}` : "What this version changes"}>
          {app.revisionNote}
        </Alert>
      ) : null}

      <RecordLayout
        tabs={<Tabs tabs={tabs} value={tab} onChange={setTab} />}
        actions={<BudgetStatusCard workflow={finalAppWorkflow} record={app} onDone={handleDone} />}
        aside={
          previous || successor ? (
            <Card title="Linked records">
              <LinkedList>
                {previous ? <RelatedLink label="Previous version" reference={previous.number} href={routes.finalAppDetail(previous.id)} /> : null}
                {successor ? <RelatedLink label="Superseded by" reference={successor.number} href={routes.finalAppDetail(successor.id)} /> : null}
              </LinkedList>
            </Card>
          ) : undefined
        }
      >
        {tab === "items" ? (
          <>
            {fundTotals.length > 0 ? (
              <Card title="By fund source">
                <DescriptionList columns={3} items={fundTotals.map((row) => ({ label: row.fund.title, value: <Money value={row.amount} className="font-medium" /> }))} />
              </Card>
            ) : null}
            <DataTable
              rows={app.items}
              columns={columns}
              rowKey={(row) => row.id}
              searchText={(row) => `${row.id} ${row.ppmpItemId} ${row.description} ${row.category} ${officeName(row.officeId)}`}
              searchPlaceholder="Search APP item, PPMP item or description…"
              filters={filters}
              initialSort={{ key: "ref", direction: "asc" }}
              pageSize={15}
              emptyTitle="No items in this version"
              caption="Final APP items"
            />
          </>
        ) : null}

        {tab === "changes" ? (
          <Card title={`Changes from ${previous?.number ?? "the previous version"}`} padded={false}>
            {changes.length === 0 ? (
              <EmptyState title="No line changed" description="The lines, amounts, schedule and modes are the same as the previous version." compact />
            ) : (
              <ul className="divide-y divide-slate-100">
                {changes.map((change) => (
                  <li key={`${change.kind}-${change.id}`} className="flex items-start gap-3 px-5 py-3">
                    <span className="w-16 shrink-0 pt-px text-xs font-medium text-slate-600">{CHANGE_LABEL[change.kind]}</span>
                    <div className="min-w-0 flex-1">
                      <RefCode className="block text-xs text-slate-500">{change.id.toUpperCase()}</RefCode>
                      <p className="text-sm font-medium text-slate-900">{change.description}</p>
                      <p className="text-xs text-slate-600">{change.detail}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ) : null}

        {tab === "sources" ? (
          <Card title="Source Final PPMPs" description="Every line comes unchanged from these approved plans." padded={false} className="overflow-hidden">
            <ul className="divide-y divide-slate-100">
              {sources.map((ppmp) => {
                const body = (
                  <>
                    <div className="min-w-0">
                      <RefCode className="block text-sm font-medium text-slate-900">{ppmp.number}</RefCode>
                      <p className="text-xs text-slate-500">{officeName(ppmp.officeId)}</p>
                    </div>
                    <span className="text-sm tabular-nums text-slate-700">
                      {ppmp.items.length} lines · {formatMoney(sumAmounts(ppmp.items.map((entry) => entry.amount)))}
                    </span>
                  </>
                );

                return (
                  <li key={ppmp.id}>
                    {canSeePpmp ? (
                      <Link href={routes.finalPpmpDetail(ppmp.id)} className="row-link flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                        {body}
                      </Link>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        ) : null}

        {tab === "documents" ? (
          <Card title="Documents">
            <DocumentList
              documents={app.documents}
              canUpload={app.status !== "locked" && (can("planning.app.generate") || can("document.version.upload"))}
              kinds={DOCUMENT_KINDS}
              onUpload={uploadDocument}
              emptyText="No documents attached to this version yet."
            />
          </Card>
        ) : null}

        {tab === "history" ? (
          <>
            <Card title="Version history">
              <HistoryTimeline history={app.history} workflow={finalAppWorkflow} />
            </Card>
            {can("audit.trail.view") ? (
              <Card title="Audit events">
                <AuditTrailPanel entityType="finalApps" entityId={app.id} />
              </Card>
            ) : null}
          </>
        ) : null}

        <SupplementalAppCard />
      </RecordLayout>
    </div>
  );
}

export default function FinalAppDetailPage() {
  return (
    <RequirePermission anyOf={FINAL_APP_VIEW_PERMISSIONS}>
      <AppDetail />
    </RequirePermission>
  );
}
