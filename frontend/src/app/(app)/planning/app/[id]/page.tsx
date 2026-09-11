"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { BookOpenCheck, FilePlus2, GitBranch, Hash, ListChecks, Lock, Wallet } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { Alert } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { APP_VIEW, RANKING_VIEW } from "@/features/planning/permissions";
import { NewAppVersionModal } from "@/features/planning/plan-dialogs";
import { FyBadge, NotFoundCard, PendingValidation, PlanningStatusCard, RecordLink, SummaryRow } from "@/features/planning/ui";
import { compareAmounts, sumAmounts } from "@/lib/decimal";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { toDate } from "@/mock/clock";
import { useCollection, useRecord } from "@/mock/hooks";
import { appLabel, buildAppItems, fundLabel } from "@/mock/modules/planning/logic";
import type { AppItem, IndicativeApp, Proposal, RankingRound } from "@/mock/modules/planning/types";
import { appWorkflow } from "@/mock/modules/planning/workflows";
import { officeName } from "@/mock/people";
import { useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

const MONTH = new Intl.DateTimeFormat("en-PH", { month: "short", year: "numeric", timeZone: "Asia/Manila" });

function monthLabel(value: string): string {
  return MONTH.format(toDate(`${value}-01`));
}

function AppContent() {
  const params = useParams<{ id: string }>();
  const { user, can, canAny } = useSession();
  const app = useRecord<IndicativeApp>("indicativeApps", params.id);
  const apps = useCollection<IndicativeApp>("indicativeApps");
  const rounds = useCollection<RankingRound>("rankingRounds");
  const proposals = useCollection<Proposal>("proposals");
  const [creating, setCreating] = useState(false);

  if (!user) {
    return null;
  }

  if (!app) {
    return <NotFoundCard title="Indicative APP not found" description="There is no Indicative APP version with this reference." href={routes.indicativeApp} label="Back to Indicative APP" icon={BookOpenCheck} />;
  }

  const locked = app.status === "locked";
  const versions = apps.filter((item) => item.fiscalYear === app.fiscalYear).sort((a, b) => b.version - a.version);
  const newer = versions.find((item) => item.previousVersionId === app.id);
  const sourceRounds = rounds.filter((round) => app.sourceRoundIds.includes(round.id));
  const preview = app.status === "draft" ? buildAppItems(app.id, app.fiscalYear, proposals, rounds) : [];
  const fyTotal = sumAmounts(app.items.map((item) => item.fyAmount));
  const mooe = sumAmounts(app.items.filter((item) => item.expenseClass === "MOOE").map((item) => item.abc));
  const co = sumAmounts(app.items.filter((item) => item.expenseClass === "CO").map((item) => item.abc));
  const modes = Array.from(new Set(app.items.map((item) => item.modeLabel))).map((label) => ({
    label,
    count: app.items.filter((item) => item.modeLabel === label).length,
    amount: sumAmounts(app.items.filter((item) => item.modeLabel === label).map((item) => item.abc)),
  }));

  const columns: Column<AppItem>[] = [
    { key: "no", header: "#", sortValue: (item) => item.itemNo, cell: (item) => <span className="tabular-nums text-slate-400">{item.itemNo}</span> },
    {
      key: "item",
      header: "Project",
      sortValue: (item) => item.title,
      cell: (item) => (
        <div className="min-w-60 max-w-md">
          <RecordLink href={routes.proposal(item.proposalId)} className="font-mono text-xs">
            {item.proposalNo}
          </RecordLink>
          <p className="font-medium text-slate-900">{item.title}</p>
          <p className="text-xs text-slate-500">
            {officeName(item.officeId, true)} · {item.category}
          </p>
        </div>
      ),
    },
    {
      key: "mode",
      header: "Mode",
      sortValue: (item) => item.modeLabel,
      cell: (item) => (
        <div className="flex max-w-44 flex-col items-start gap-1">
          <span className="text-sm text-slate-800">{item.modeLabel}</span>
          <span className="text-[11px] text-slate-400">Indicative — decided at procurement</span>
        </div>
      ),
      hideBelow: "md",
    },
    {
      key: "abc",
      header: "ABC",
      align: "right",
      sortValue: (item) => Number(item.abc),
      cell: (item) => (
        <div className="whitespace-nowrap text-right">
          <Money value={item.abc} className="font-medium text-slate-900" />
          {compareAmounts(item.abc, item.fyAmount) !== 0 ? <p className="text-xs text-slate-500">FY {app.fiscalYear}: {formatMoney(item.fyAmount)}</p> : null}
        </div>
      ),
    },
    {
      key: "schedule",
      header: "Schedule",
      sortValue: (item) => item.schedule.posting,
      cell: (item) => (
        <dl className="grid grid-cols-[auto_auto] gap-x-2 text-xs whitespace-nowrap">
          <dt className="text-slate-400">Posting</dt>
          <dd className="text-slate-700">{monthLabel(item.schedule.posting)}</dd>
          <dt className="text-slate-400">Opening</dt>
          <dd className="text-slate-700">{monthLabel(item.schedule.opening)}</dd>
          <dt className="text-slate-400">Award</dt>
          <dd className="text-slate-700">{monthLabel(item.schedule.award)}</dd>
          <dt className="text-slate-400">Signing</dt>
          <dd className="text-slate-700">{monthLabel(item.schedule.signing)}</dd>
        </dl>
      ),
      hideBelow: "lg",
    },
    {
      key: "flags",
      header: "Details",
      cell: (item) => (
        <div className="flex max-w-48 flex-col items-start gap-1 text-xs">
          <span className="text-slate-600">{fundLabel(item.fundSource, app.fiscalYear)}</span>
          <span className="flex flex-wrap gap-1">
            <Badge tone={item.expenseClass === "CO" ? "violet" : "info"}>{item.expenseClass}</Badge>
            {item.requiresMyca ? <Badge tone="warning">MYCA</Badge> : null}
            {item.rank ? <Badge tone="neutral">Rank {item.rank}</Badge> : null}
          </span>
          {item.finalAppItemId ? <RecordLink href={routes.finalApp}>Final APP {item.finalAppItemId.toUpperCase()}</RecordLink> : null}
        </div>
      ),
      hideBelow: "md",
    },
  ];

  const filters: TableFilter<AppItem>[] = [
    { key: "mode", label: "Mode", options: modes.map((mode) => ({ value: mode.label, label: mode.label })), predicate: (item, value) => item.modeLabel === value },
    { key: "class", label: "Class", options: [{ value: "MOOE", label: "MOOE" }, { value: "CO", label: "CO" }], predicate: (item, value) => item.expenseClass === value },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={app.title}
        breadcrumbs={[{ label: "Planning" }, { label: "Indicative APP", href: routes.indicativeApp }, { label: appLabel(app) }]}
        badges={
          <>
            <WorkflowStatusBadge workflow={appWorkflow} status={app.status} size="md" />
            <FyBadge fy={app.fiscalYear} />
            <Badge tone="neutral">Version {app.version}</Badge>
          </>
        }
        meta={
          <>
            <MetaItem icon={Hash}>{appLabel(app)}</MetaItem>
            <MetaItem icon={ListChecks}>{app.items.length} items</MetaItem>
            <MetaItem icon={Wallet}>
              Total ABC <Money value={app.totalAbc} className="font-medium text-slate-800" />
            </MetaItem>
          </>
        }
      />

      {locked ? (
        <Alert
          tone="violet"
          icon={Lock}
          title="Locked — read-only"
          action={
            can("planning.app.generate") && !newer ? (
              <Button size="sm" variant="secondary" icon={FilePlus2} onClick={() => setCreating(true)}>
                Start a new version
              </Button>
            ) : newer ? (
              <RecordLink href={routes.indicativeAppDetail(newer.id)}>Open {appLabel(newer)}</RecordLink>
            ) : undefined
          }
        >
          Locked on {formatDateTime(app.lockedAt)} by {app.lockedByName}. This version cannot be changed; any change needs a new version with a recorded reason.
        </Alert>
      ) : null}
      {app.revisionReason ? (
        <Alert tone="info" icon={GitBranch} title={`Version ${app.version}`}>
          {app.revisionReason}
        </Alert>
      ) : null}
      {app.status === "draft" ? (
        <Alert tone={preview.length > 0 ? "info" : "warning"} title="Not generated yet">
          {preview.length > 0
            ? `Generating now builds ${preview.length} item${preview.length === 1 ? "" : "s"} (${formatMoney(sumAmounts(preview.map((item) => item.abc)))}) from the approved proposals the HoPE selected for FY ${app.fiscalYear}.`
            : `No HoPE selection is recorded for FY ${app.fiscalYear} yet, so there is nothing to generate.`}
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <DataTable
            rows={app.items}
            columns={columns}
            rowKey={(item) => item.id}
            searchText={(item) => `${item.proposalNo} ${item.title} ${officeName(item.officeId)} ${item.modeLabel} ${item.category}`}
            searchPlaceholder="Search items…"
            filters={filters}
            initialSort={{ key: "no", direction: "asc" }}
            pageSize={15}
            emptyTitle="No items yet"
            emptyDescription="Items are generated from the HoPE-selected projects. Free-form items cannot be added."
            caption="Indicative APP items"
          />

          <Card title="History">
            <HistoryTimeline history={app.history} workflow={appWorkflow} />
          </Card>
          {can("audit.trail.view") ? (
            <Card title="Audit events (this session)">
              <AuditTrailPanel entityType="indicativeApps" entityId={app.id} />
            </Card>
          ) : null}
        </div>

        <div className="space-y-6">
          <PlanningStatusCard workflow={appWorkflow} record={app} />

          <Card title="Summary">
            <SummaryRow label="Total ABC" strong>
              <Money value={app.totalAbc} />
            </SummaryRow>
            <SummaryRow label={`FY ${app.fiscalYear} portion`}>
              <Money value={fyTotal} />
            </SummaryRow>
            <SummaryRow label="MOOE">
              <Money value={mooe} />
            </SummaryRow>
            <SummaryRow label="Capital Outlay">
              <Money value={co} />
            </SummaryRow>
            {modes.length > 0 ? (
              <div className="mt-3 border-t border-slate-100 pt-3">
                <p className="mb-1 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
                  By indicative mode <PendingValidation />
                </p>
                {modes.map((mode) => (
                  <SummaryRow key={mode.label} label={`${mode.label} (${mode.count})`}>
                    <Money value={mode.amount} />
                  </SummaryRow>
                ))}
              </div>
            ) : null}
          </Card>

          <Card title="Source selection">
            {sourceRounds.length === 0 ? (
              <p className="text-sm text-slate-500">Linked when the version is generated.</p>
            ) : (
              <ul className="space-y-3 text-sm">
                {sourceRounds.map((round) => (
                  <li key={round.id}>
                    {canAny(RANKING_VIEW) ? <RecordLink href={routes.rankingRound(round.id)}>{round.number}</RecordLink> : <span className="font-medium">{round.number}</span>} <span className="text-slate-600">— {round.title}</span>
                    {round.selection ? (
                      <p className="text-xs text-slate-500">
                        {round.selection.decidedByName}, {formatDate(round.selection.decidedAt)} · {round.selection.selectedCount} selected
                        {round.selection.deviates ? " · departs from rank order" : ""}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Versions">
            <ul className="space-y-2 text-sm">
              {versions.map((item) => {
                const meta = stateMeta(appWorkflow, item.status);

                return (
                  <li key={item.id} className="flex items-center justify-between gap-3">
                    {item.id === app.id ? <span className="font-medium text-slate-900">{appLabel(item)} (this version)</span> : <RecordLink href={routes.indicativeAppDetail(item.id)}>{appLabel(item)}</RecordLink>}
                    <StatusBadge label={meta.label} tone={meta.tone} />
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
      </div>

      <NewAppVersionModal open={creating} onClose={() => setCreating(false)} defaultFiscalYear={app.fiscalYear} />
    </div>
  );
}

export default function IndicativeAppDetailPage() {
  return (
    <RequirePermission anyOf={APP_VIEW}>
      <AppContent />
    </RequirePermission>
  );
}
