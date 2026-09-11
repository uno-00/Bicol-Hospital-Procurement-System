"use client";

import Link from "next/link";
import { useState } from "react";
import { useParams } from "next/navigation";
import { ArrowRight, BookOpenCheck, CalendarDays, CalendarRange, ClipboardList, FilePlus2, FileSpreadsheet, Hash, ListOrdered, Pencil, Send, UserRound } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { StatusBadge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DescriptionList, Money, Stepper } from "@/components/ui/data-display";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Alert, ProgressBar } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { DocumentList } from "@/components/workflow/documents";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { BudgetCallFormModal } from "@/features/planning/budget-call-form";
import { APP_VIEW, BP202_VIEW, BUDGET_CALL_VIEW, DBM_VIEW, PPMP_VIEW, RANKING_VIEW } from "@/features/planning/permissions";
import { patchPlanningRecord } from "@/features/planning/store-ops";
import { FyBadge, NotFoundCard, PlanningStatusCard } from "@/features/planning/ui";
import { cn } from "@/lib/cn";
import { sumAmounts } from "@/lib/decimal";
import { formatDate, formatDateTime } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { daysFromToday, toDate } from "@/mock/clock";
import { useCollection, useRecord } from "@/mock/hooks";
import { appLabel, bp202Label, fyAmount, latestVersion, ppmpLabel } from "@/mock/modules/planning/logic";
import type { Bp202Package, BudgetCall, DbmPackage, IndicativeApp, IndicativePpmp, Proposal, RankingRound } from "@/mock/modules/planning/types";
import { appWorkflow, budgetCallWorkflow, dbmWorkflow, ppmpWorkflow, proposalWorkflow, rankingWorkflow } from "@/mock/modules/planning/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { documentRef } from "@/mock/seed-helpers";
import { actorOf, useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

const CYCLE = [
  { id: "prepared", label: "Call prepared", description: "Dates and instructions" },
  { id: "open", label: "Open for proposals", description: "Proponents submit" },
  { id: "review", label: "Review and approval", description: "Division, then Planning" },
  { id: "ppmp", label: "Indicative PPMP", description: "Consolidated agency-wide" },
  { id: "ranking", label: "Ranking & selection", description: "HoPE decides" },
  { id: "app", label: "Indicative APP", description: "Approved and locked" },
  { id: "dbm", label: "DBM submission", description: "Recorded by staff" },
];

const STATUS_ORDER = ["draft", "submitted", "endorsed", "approved", "returned", "rejected"];

function BudgetCallContent() {
  const params = useParams<{ id: string }>();
  const { user, can, canAny } = useSession();
  const call = useRecord<BudgetCall>("budgetCalls", params.id);
  const proposals = useCollection<Proposal>("proposals");
  const ppmps = useCollection<IndicativePpmp>("indicativePpmps");
  const bp202s = useCollection<Bp202Package>("bp202Packages");
  const rounds = useCollection<RankingRound>("rankingRounds");
  const apps = useCollection<IndicativeApp>("indicativeApps");
  const dbms = useCollection<DbmPackage>("dbmPackages");
  const [editing, setEditing] = useState(false);

  if (!user) {
    return null;
  }

  if (!call) {
    return <NotFoundCard title="Budget Call not found" description="There is no Budget Call with this reference." href={routes.budgetCalls} label="Back to Budget Calls" icon={CalendarRange} />;
  }

  const current = call;
  const sessionUser = user;
  const fy = call.fiscalYear;
  const agencyWide = user.scope === "agency_wide";
  const callProposals = proposals.filter((proposal) => proposal.budgetCallId === call.id && canSeeOffice(user, proposal.officeId));
  const countOf = (status: string) => callProposals.filter((proposal) => proposal.status === status).length;
  const pendingReview = countOf("submitted") + countOf("endorsed");
  const approvedAmount = sumAmounts(callProposals.filter((proposal) => proposal.status === "approved").map((proposal) => fyAmount(proposal, fy)));
  const agencyPpmp = latestVersion(ppmps.filter((item) => item.fiscalYear === fy && item.scope === "agency"));
  const divisionPpmps = ppmps.filter((item) => item.fiscalYear === fy && item.scope === "division" && item.status !== "superseded");
  const bp202 = latestVersion(bp202s.filter((item) => item.fiscalYear === fy && item.status === "generated"));
  const fyRounds = rounds.filter((round) => round.fiscalYear === fy);
  const app = latestVersion(apps.filter((item) => item.fiscalYear === fy));
  const lockedApp = latestVersion(apps.filter((item) => item.fiscalYear === fy && item.status === "locked"));
  const dbm = dbms.find((item) => item.fiscalYear === fy);

  const done = [
    true,
    call.status === "closed",
    call.status === "closed" && pendingReview === 0,
    agencyPpmp !== undefined && agencyPpmp.status !== "draft",
    fyRounds.some((round) => round.status === "selection_recorded"),
    lockedApp !== undefined,
    dbm?.status === "submission_recorded",
  ];
  const firstOpen = done.findIndex((value) => !value);
  const stage = call.status === "draft" ? 0 : firstOpen === -1 ? CYCLE.length : firstOpen;
  const windowDays = Math.max(1, Math.round((toDate(call.closesOn).getTime() - toDate(call.opensOn).getTime()) / 86_400_000));
  const elapsed = Math.min(windowDays, Math.max(0, windowDays - daysFromToday(call.closesOn)));

  const columns: Column<Proposal>[] = [
    {
      key: "proposal",
      header: "Proposal",
      sortValue: (proposal) => proposal.number,
      cell: (proposal) => (
        <div className="min-w-56 max-w-md">
          <p className="font-mono text-xs text-slate-500">{proposal.number}</p>
          <p className="font-medium text-slate-900">{proposal.title}</p>
          <p className="text-xs text-slate-500">{officeName(proposal.officeId, true)}</p>
        </div>
      ),
    },
    { key: "amount", header: `FY ${fy} amount`, align: "right", sortValue: (proposal) => Number(fyAmount(proposal, fy)), cell: (proposal) => <Money value={fyAmount(proposal, fy)} className="whitespace-nowrap" /> },
    {
      key: "status",
      header: "Status",
      sortValue: (proposal) => STATUS_ORDER.indexOf(proposal.status),
      cell: (proposal) => {
        const meta = stateMeta(proposalWorkflow, proposal.status);

        return <StatusBadge label={meta.label} tone={meta.tone} />;
      },
    },
  ];

  const outputs = [
    {
      key: "ppmp",
      icon: ClipboardList,
      label: "Indicative PPMP",
      href: `${routes.indicativePpmp}?fy=${fy}`,
      visible: canAny(PPMP_VIEW),
      detail: agencyPpmp ? `${ppmpLabel(agencyPpmp)} · ${stateMeta(ppmpWorkflow, agencyPpmp.status).label}` : divisionPpmps.length > 0 ? `${divisionPpmps.length} division PPMP(s) in progress` : "Not prepared yet",
    },
    { key: "bp202", icon: FileSpreadsheet, label: "BP202 / WFP", href: `${routes.bp202}?fy=${fy}`, visible: canAny(BP202_VIEW), detail: bp202 ? `${bp202Label(bp202)} generated ${formatDate(bp202.generatedAt)}` : "Not generated yet" },
    {
      key: "ranking",
      icon: ListOrdered,
      label: "Ranking & HoPE selection",
      href: fyRounds.length === 1 ? routes.rankingRound(fyRounds[0].id) : routes.ranking,
      visible: canAny(RANKING_VIEW),
      detail: fyRounds.length > 0 ? fyRounds.map((round) => `${round.number} · ${stateMeta(rankingWorkflow, round.status).label}`).join("; ") : "No ranking round yet",
    },
    { key: "app", icon: BookOpenCheck, label: "Indicative APP", href: app ? routes.indicativeAppDetail(app.id) : routes.indicativeApp, visible: canAny(APP_VIEW), detail: app ? `${appLabel(app)} · ${stateMeta(appWorkflow, app.status).label}` : "Not generated yet" },
    { key: "dbm", icon: Send, label: "DBM submission package", href: dbm ? `${routes.dbmPackages}?id=${dbm.id}` : routes.dbmPackages, visible: canAny(DBM_VIEW), detail: dbm ? `${dbm.number} · ${stateMeta(dbmWorkflow, dbm.status).label}` : "Not created yet" },
  ].filter((item) => item.visible);

  return (
    <div className="space-y-6">
      <PageHeader
        title={call.title}
        breadcrumbs={[{ label: "Planning" }, { label: "Budget Calls", href: routes.budgetCalls }, { label: call.number }]}
        badges={
          <>
            <WorkflowStatusBadge workflow={budgetCallWorkflow} status={call.status} size="md" />
            <FyBadge fy={fy} />
          </>
        }
        meta={
          <>
            <MetaItem icon={Hash}>{call.number}</MetaItem>
            <MetaItem icon={CalendarDays}>
              {formatDate(call.opensOn)} – {formatDate(call.closesOn)}
            </MetaItem>
            <MetaItem icon={UserRound}>Prepared by {call.createdByName}</MetaItem>
          </>
        }
        actions={
          call.status === "open" && can("planning.proposal.create") ? (
            <LinkButton href={routes.newProposal} icon={FilePlus2}>
              New proposal
            </LinkButton>
          ) : undefined
        }
      />

      <Card title={`FY ${fy} planning cycle`} description="Where this Budget Call stands, from the call to the DBM submission.">
        <Stepper steps={CYCLE} current={stage} />
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          {call.status === "open" ? (
            <Card title="Submission window" description={`Proposals are accepted until ${formatDate(call.closesOn)}.`}>
              <ProgressBar value={elapsed} max={windowDays} tone={daysFromToday(call.closesOn) <= 7 ? "warning" : "brand"} label={`${Math.max(0, daysFromToday(call.closesOn))} days left of ${windowDays}`} showValue />
            </Card>
          ) : null}

          <Card
            title="Proposals by status"
            description={agencyWide ? "All proposals received under this call." : "Proposals in your office scope under this call."}
            actions={
              <Link href={routes.proposals} className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
                All proposals <ArrowRight className="size-4" aria-hidden />
              </Link>
            }
          >
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {STATUS_ORDER.map((status) => {
                const meta = stateMeta(proposalWorkflow, status);

                return (
                  <div key={status} className="rounded-lg border border-slate-200 px-4 py-3">
                    <StatusBadge label={meta.label} tone={meta.tone} />
                    <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">{countOf(status)}</p>
                  </div>
                );
              })}
            </div>
            <p className="mt-4 text-sm text-slate-600">
              Approved FY {fy} amount so far: <Money value={approvedAmount} className="font-semibold text-slate-900" />
            </p>
          </Card>

          <DataTable
            rows={callProposals}
            columns={columns}
            rowKey={(proposal) => proposal.id}
            rowHref={(proposal) => routes.proposal(proposal.id)}
            searchText={(proposal) => `${proposal.number} ${proposal.title} ${officeName(proposal.officeId)} ${proposal.proponentName}`}
            searchPlaceholder="Search proposals in this call…"
            filters={[{ key: "status", label: "Status", options: STATUS_ORDER.map((value) => ({ value, label: stateMeta(proposalWorkflow, value).label })), predicate: (proposal, value) => proposal.status === value }]}
            initialSort={{ key: "status", direction: "asc" }}
            pageSize={8}
            emptyTitle="No proposals under this call"
            emptyDescription={call.status === "open" ? "Proposals appear here as proponents create them." : call.status === "draft" ? "Proponents can start once the call is opened." : undefined}
            caption={`Proposals under ${call.number}`}
          />

          <div className="grid gap-6 md:grid-cols-2">
            <Card title="Instructions to proponents">
              <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-700">
                {call.instructions.map((instruction) => (
                  <li key={instruction}>{instruction}</li>
                ))}
              </ol>
            </Card>
            <Card title="Eligibility">
              {call.eligibility.length === 0 ? (
                <p className="text-sm text-slate-500">No eligibility rules recorded.</p>
              ) : (
                <ul className="list-disc space-y-2 pl-5 text-sm text-slate-700">
                  {call.eligibility.map((rule) => (
                    <li key={rule}>{rule}</li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card title="Documents" description="The Budget Call memorandum, templates and advisories.">
            <DocumentList
              documents={call.documents}
              canUpload={can("planning.budget_call.create") && can("document.version.upload")}
              kinds={["Budget Call memorandum", "Template", "Advisory"]}
              onUpload={(file, kind) =>
                patchPlanningRecord<BudgetCall>(
                  "budgetCalls",
                  current.id,
                  (record) => ({ documents: [...record.documents, documentRef(newId("doc"), file.name, kind, nowIso(), sessionUser.name, { fileType: file.fileType, sizeKb: file.sizeKb, status: "pending_review" })] }),
                  actorOf(sessionUser),
                  `Uploaded ${file.name} to ${current.number}`,
                  { historyAction: `Uploaded document: ${file.name}` },
                )
              }
            />
          </Card>

          <Card title="History">
            <HistoryTimeline history={call.history} workflow={budgetCallWorkflow} />
          </Card>
          {can("audit.trail.view") ? (
            <Card title="Audit events (this session)">
              <AuditTrailPanel entityType="budgetCalls" entityId={call.id} />
            </Card>
          ) : null}
        </div>

        <div className="space-y-6">
          <PlanningStatusCard workflow={budgetCallWorkflow} record={call}>
            {call.status === "draft" && can("planning.budget_call.create") ? (
              <Button variant="secondary" size="sm" icon={Pencil} onClick={() => setEditing(true)}>
                Edit dates and instructions
              </Button>
            ) : null}
            {call.status === "closed" && pendingReview > 0 ? (
              <Alert tone="info" title="Review continues">
                {pendingReview} proposal{pendingReview === 1 ? " is" : "s are"} still with the Division Heads or the Planning Unit.
              </Alert>
            ) : null}
          </PlanningStatusCard>

          <Card title={`FY ${fy} planning outputs`} description="Shortcuts to the plans built from the approved proposals.">
            <ul className="space-y-1">
              {outputs.map((item) => {
                const Icon = item.icon;

                return (
                  <li key={item.key}>
                    <Link href={item.href} className="flex items-start gap-3 rounded-lg px-2 py-2 hover:bg-slate-50">
                      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                        <Icon className="size-4" aria-hidden />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-slate-900">{item.label}</span>
                        <span className="block text-xs text-slate-500">{item.detail}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card title="Key facts">
            <DescriptionList
              columns={1}
              items={[
                { label: "Fiscal year", value: `FY ${fy}` },
                { label: "Opened", value: formatDateTime(call.openedAt), hint: call.status === "draft" ? `Planned for ${formatDate(call.opensOn)}` : undefined },
                { label: "Closing date", value: formatDate(call.closesOn), hint: call.status === "open" ? `${Math.max(0, daysFromToday(call.closesOn))} days left` : undefined },
                { label: "Closed", value: formatDateTime(call.closedAt) },
                { label: "Proposals", value: <span className={cn("tabular-nums")}>{callProposals.length}</span>, hint: agencyWide ? undefined : "In your office scope" },
              ]}
            />
          </Card>
        </div>
      </div>

      <BudgetCallFormModal open={editing} onClose={() => setEditing(false)} call={call} defaultFiscalYear={fy} />
    </div>
  );
}

export default function BudgetCallPage() {
  return (
    <RequirePermission anyOf={BUDGET_CALL_VIEW}>
      <BudgetCallContent />
    </RequirePermission>
  );
}
