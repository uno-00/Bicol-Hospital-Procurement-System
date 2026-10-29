"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { BookOpenCheck, FilePlus2, GitBranch, Printer } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Money, RefCode } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { Alert } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { TextLink } from "@/components/ui/text-link";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { RecordLayout } from "@/components/workflow/record-layout";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { APP_VIEW, RANKING_VIEW } from "@/features/planning/permissions";
import { NewAppVersionModal } from "@/features/planning/plan-dialogs";
import { LinkedRecordList, LinkedRef, NotFoundCard, NotYet, PendingValidation, PlanningStatusCard, RecordLink, SummaryRow, type LinkedItem } from "@/features/planning/ui";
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
    { key: "no", header: "#", sortValue: (item) => item.itemNo, cell: (item) => <span className="tabular-nums text-slate-500">{item.itemNo}</span> },
    {
      key: "item",
      header: "Project",
      sortValue: (item) => item.title,
      cell: (item) => (
        <div className="min-w-60 max-w-md">
          <RecordLink href={routes.proposal(item.proposalId)} muted className="text-xs">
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
      header: "Indicative mode",
      sortValue: (item) => item.modeLabel,
      cell: (item) => <span className="block max-w-44 text-sm text-slate-800">{item.modeLabel}</span>,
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
          {compareAmounts(item.abc, item.fyAmount) !== 0 ? (
            <p className="text-xs tabular-nums text-slate-500">
              FY {app.fiscalYear}: {formatMoney(item.fyAmount)}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "schedule",
      header: "Schedule",
      sortValue: (item) => item.schedule.posting,
      cell: (item) => (
        <dl className="grid grid-cols-[auto_auto] gap-x-2 text-xs whitespace-nowrap">
          <dt className="text-slate-500">Posting</dt>
          <dd className="text-slate-700">{monthLabel(item.schedule.posting)}</dd>
          <dt className="text-slate-500">Opening</dt>
          <dd className="text-slate-700">{monthLabel(item.schedule.opening)}</dd>
          <dt className="text-slate-500">Award</dt>
          <dd className="text-slate-700">{monthLabel(item.schedule.award)}</dd>
          <dt className="text-slate-500">Signing</dt>
          <dd className="text-slate-700">{monthLabel(item.schedule.signing)}</dd>
        </dl>
      ),
      hideBelow: "lg",
    },
    {
      key: "flags",
      header: "Details",
      cell: (item) => (
        <div className="flex max-w-48 flex-col items-start gap-0.5 text-xs text-slate-600">
          <span>{fundLabel(item.fundSource, app.fiscalYear)}</span>
          <span>{[item.expenseClass, item.requiresMyca ? "MYCA" : null, item.rank ? `Rank ${item.rank}` : null].filter(Boolean).join(" · ")}</span>
          {item.finalAppItemId ? (
            <RecordLink href={routes.finalApp} muted>
              Final APP {item.finalAppItemId.toUpperCase()}
            </RecordLink>
          ) : null}
        </div>
      ),
      hideBelow: "xl",
    },
  ];

  const filters: TableFilter<AppItem>[] = [
    { key: "mode", label: "Mode", options: modes.map((mode) => ({ value: mode.label, label: mode.label })), predicate: (item, value) => item.modeLabel === value },
    { key: "class", label: "Class", options: [{ value: "MOOE", label: "MOOE" }, { value: "CO", label: "CO" }], predicate: (item, value) => item.expenseClass === value },
  ];

  const linked: LinkedItem[] = [
    {
      label: "Source selection",
      value:
        sourceRounds.length === 0 ? (
          <NotYet>Linked when generated</NotYet>
        ) : (
          sourceRounds.map((round) => (
            <LinkedRef
              key={round.id}
              href={canAny(RANKING_VIEW) ? routes.rankingRound(round.id) : undefined}
              detail={
                round.selection
                  ? `${round.selection.selectedCount} selected · ${formatDate(round.selection.decidedAt)}${round.selection.deviates ? " · departs from rank order" : ""}`
                  : round.title
              }
            >
              {round.number}
            </LinkedRef>
          ))
        ),
    },
    {
      label: "Versions",
      value: versions.map((item) => (
        <LinkedRef key={item.id} href={item.id === app.id ? undefined : routes.indicativeAppDetail(item.id)} detail={stateMeta(appWorkflow, item.status).label}>
          {item.id === app.id ? `${appLabel(item)} (this version)` : appLabel(item)}
        </LinkedRef>
      )),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={app.title}
        breadcrumbs={[{ label: "Planning" }, { label: "Indicative APP", href: routes.indicativeApp }, { label: appLabel(app) }]}
        badges={<WorkflowStatusBadge workflow={appWorkflow} status={app.status} size="md" />}
        actions={
          app.items.length > 0 ? (
            <LinkButton href={routes.indicativeAppPrint(app.id)} variant="secondary" icon={Printer}>
              Print APP form
            </LinkButton>
          ) : undefined
        }
        meta={
          <>
            <MetaItem>
              <RefCode>{app.number}</RefCode>
            </MetaItem>
            <MetaItem>Version {app.version}</MetaItem>
            <MetaItem>{app.items.length} items</MetaItem>
            <MetaItem>
              Total ABC <Money value={app.totalAbc} className="font-medium text-slate-900" />
            </MetaItem>
          </>
        }
      />

      <RecordLayout
        actions={
          <PlanningStatusCard
            workflow={appWorkflow}
            record={app}
            extraActions={
              locked && can("planning.app.generate") && !newer ? (
                <Button variant="secondary" icon={FilePlus2} onClick={() => setCreating(true)}>
                  Start a new version
                </Button>
              ) : undefined
            }
          >
            {app.status === "draft" ? (
              <p className="text-sm text-slate-600">
                {preview.length > 0
                  ? `Generating now builds ${preview.length} item${preview.length === 1 ? "" : "s"} (${formatMoney(sumAmounts(preview.map((item) => item.abc)))}) from the approved proposals the HoPE selected for FY ${app.fiscalYear}.`
                  : `No HoPE selection is recorded for FY ${app.fiscalYear} yet, so there is nothing to generate.`}
              </p>
            ) : null}
            {locked ? (
              <p className="text-sm text-slate-600">
                Locked on {formatDateTime(app.lockedAt)} by {app.lockedByName}.
                {newer ? (
                  <>
                    {" "}
                    Replaced by{" "}
                    <TextLink href={routes.indicativeAppDetail(newer.id)} variant="inline">
                      {appLabel(newer)}
                    </TextLink>
                    .
                  </>
                ) : null}
              </p>
            ) : null}
          </PlanningStatusCard>
        }
        aside={
          <Card title="Linked records">
            <LinkedRecordList items={linked} />
          </Card>
        }
      >
        {app.revisionReason ? (
          <Alert tone="info" icon={GitBranch} title={`Version ${app.version}`}>
            {app.revisionReason}
          </Alert>
        ) : null}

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

        <Card title="Summary">
          <div className="grid gap-x-10 gap-y-4 sm:grid-cols-2">
            <div>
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
            </div>
            {modes.length > 0 ? (
              <div>
                <p className="flex items-center gap-1.5 py-1.5 text-[13px] font-medium text-slate-500">
                  By indicative mode <PendingValidation />
                </p>
                {modes.map((mode) => (
                  <SummaryRow key={mode.label} label={`${mode.label} (${mode.count})`}>
                    <Money value={mode.amount} />
                  </SummaryRow>
                ))}
                <p className="mt-1 text-xs text-slate-500">Indicative only; the mode is decided at procurement.</p>
              </div>
            ) : null}
          </div>
        </Card>

        <Card title="History">
          <HistoryTimeline history={app.history} workflow={appWorkflow} />
        </Card>
        {can("audit.trail.view") ? (
          <Card title="Audit events (this session)">
            <AuditTrailPanel entityType="indicativeApps" entityId={app.id} />
          </Card>
        ) : null}
      </RecordLayout>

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
