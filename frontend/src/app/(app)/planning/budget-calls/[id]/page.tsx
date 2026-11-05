"use client";

import { useState, type ReactNode } from "react";
import { useParams } from "next/navigation";
import { CalendarRange, FilePlus2, Pencil } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { StatusBadge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { Money, RefCode, Stepper } from "@/components/ui/data-display";
import { DataTable, type Column } from "@/components/ui/data-table";
import { ProgressBar } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { RichText } from "@/components/ui/rich-text";
import { StatCard } from "@/components/ui/stat-card";
import { TextLink } from "@/components/ui/text-link";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { DocumentList } from "@/components/workflow/documents";
import { RecordLayout } from "@/components/workflow/record-layout";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { useToast } from "@/components/ui/toast";
import { PLANNING_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { approveDocument, uploadBudgetCallDocument } from "@/lib/api/planning-commands";
import { BudgetCallFormModal } from "@/features/planning/budget-call-form";
import { APP_VIEW, BP202_VIEW, BUDGET_CALL_VIEW, DBM_VIEW, PPMP_VIEW, RANKING_VIEW } from "@/features/planning/permissions";
import { accountTypeOf, reviewerAccountFor } from "@/features/planning/review-accounts";
import { patchPlanningRecord } from "@/features/planning/store-ops";
import { LinkedRecordList, LinkedRef, NotFoundCard, NotYet, PlanningStatusCard } from "@/features/planning/ui";
import { sumAmounts } from "@/lib/decimal";
import { formatDate } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { daysFromToday, toDate } from "@/mock/clock";
import { useCollection, useRecord } from "@/mock/hooks";
import { appLabel, bp202Label, BUDGET_CALL_DOCUMENT_KINDS, fyAmount, latestVersion, ppmpLabel } from "@/mock/modules/planning/logic";
import type { Bp202Package, BudgetCall, DbmPackage, IndicativeApp, IndicativePpmp, Proposal, RankingRound } from "@/mock/modules/planning/types";
import { appWorkflow, budgetCallWorkflow, dbmWorkflow, ppmpWorkflow, proposalWorkflow, rankingWorkflow } from "@/mock/modules/planning/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { documentRef } from "@/mock/seed-helpers";
import { actorOf, useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

const CYCLE = [
  { id: "prepared", label: "Call prepared", description: "Dates and instructions" },
  { id: "open", label: "Open for proposals", description: "Proponents submit" },
  { id: "review", label: "Review and approval", description: "Division, then Budget" },
  { id: "ppmp", label: "Indicative PPMP", description: "Consolidated agency-wide" },
  { id: "ranking", label: "Ranking & selection", description: "HoPE decides" },
  { id: "app", label: "Indicative APP", description: "Approved and locked" },
  { id: "dbm", label: "DBM submission", description: "Recorded by staff" },
];

const STATUS_ORDER = ["draft", "submitted", "endorsed", "approved", "returned", "rejected"];

interface Output {
  key: string;
  label: string;
  visible: boolean;
  value: ReactNode;
}

function BudgetCallContent() {
  const params = useParams<{ id: string }>();
  const { user, can, canAny } = useSession();
  const toast = useToast();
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
  const daysLeft = Math.max(0, daysFromToday(call.closesOn));
  const elapsed = Math.min(windowDays, Math.max(0, windowDays - daysFromToday(call.closesOn)));
  const canStartProposal = call.status === "open" && can("planning.proposal.create");
  const canEditCall = call.status === "draft" && can("planning.budget_call.create");
  const accountType = accountTypeOf(user);
  const pendingForMe = call.documents.filter((document) => document.status === "pending_review" && document.reviewBy === accountType).length;

  const columns: Column<Proposal>[] = [
    {
      key: "proposal",
      header: "Proposal",
      sortValue: (proposal) => proposal.number,
      cell: (proposal) => (
        <div className="min-w-56 max-w-md">
          <p className="text-xs tabular-nums text-slate-500">{proposal.number}</p>
          <p className="font-medium text-slate-900">{proposal.title}</p>
          <p className="text-xs text-slate-500">{officeName(proposal.officeId, true)}</p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      sortValue: (proposal) => STATUS_ORDER.indexOf(proposal.status),
      cell: (proposal) => {
        const meta = stateMeta(proposalWorkflow, proposal.status);

        return <StatusBadge label={meta.label} tone={meta.tone} />;
      },
    },
    { key: "amount", header: `FY ${fy} amount`, align: "right", sortValue: (proposal) => Number(fyAmount(proposal, fy)), cell: (proposal) => <Money value={fyAmount(proposal, fy)} className="whitespace-nowrap" /> },
  ];

  const outputs: Output[] = [
    {
      key: "ppmp",
      label: "Indicative PPMP",
      visible: canAny(PPMP_VIEW),
      value: agencyPpmp ? (
        <LinkedRef href={routes.indicativePpmpDetail(agencyPpmp.id)} detail={stateMeta(ppmpWorkflow, agencyPpmp.status).label}>
          {ppmpLabel(agencyPpmp)}
        </LinkedRef>
      ) : divisionPpmps.length > 0 ? (
        <LinkedRef href={`${routes.indicativePpmp}?fy=${fy}`} detail="Agency-wide plan not prepared yet">
          {divisionPpmps.length} division PPMP{divisionPpmps.length === 1 ? "" : "s"}
        </LinkedRef>
      ) : (
        <NotYet>Not prepared yet</NotYet>
      ),
    },
    {
      key: "bp202",
      label: "BP202 / WFP",
      visible: canAny(BP202_VIEW),
      value: bp202 ? (
        <LinkedRef href={`${routes.bp202}?fy=${fy}`} detail={`Generated ${formatDate(bp202.generatedAt)}`}>
          {bp202Label(bp202)}
        </LinkedRef>
      ) : (
        <NotYet>Not generated yet</NotYet>
      ),
    },
    {
      key: "ranking",
      label: "Ranking round",
      visible: canAny(RANKING_VIEW),
      value:
        fyRounds.length > 0 ? (
          fyRounds.map((round) => (
            <LinkedRef key={round.id} href={routes.rankingRound(round.id)} detail={stateMeta(rankingWorkflow, round.status).label}>
              {round.number}
            </LinkedRef>
          ))
        ) : (
          <NotYet>No ranking round yet</NotYet>
        ),
    },
    {
      key: "app",
      label: "Indicative APP",
      visible: canAny(APP_VIEW),
      value: app ? (
        <LinkedRef href={routes.indicativeAppDetail(app.id)} detail={stateMeta(appWorkflow, app.status).label}>
          {appLabel(app)}
        </LinkedRef>
      ) : (
        <NotYet>Not generated yet</NotYet>
      ),
    },
    {
      key: "dbm",
      label: "DBM package",
      visible: canAny(DBM_VIEW),
      value: dbm ? (
        <LinkedRef href={`${routes.dbmPackages}?id=${dbm.id}`} detail={stateMeta(dbmWorkflow, dbm.status).label}>
          {dbm.number}
        </LinkedRef>
      ) : (
        <NotYet>Not created yet</NotYet>
      ),
    },
  ].filter((item) => item.visible);

  return (
    <div className="space-y-6">
      <PageHeader
        title={call.title}
        breadcrumbs={[{ label: "Planning" }, { label: "Budget Calls", href: routes.budgetCalls }, { label: call.number }]}
        badges={<WorkflowStatusBadge workflow={budgetCallWorkflow} status={call.status} size="md" />}
        meta={
          <>
            <MetaItem>
              <RefCode>{call.number}</RefCode>
            </MetaItem>
            <MetaItem>FY {fy}</MetaItem>
            <MetaItem>
              {formatDate(call.opensOn)} – {formatDate(call.closesOn)}
            </MetaItem>
            <MetaItem>Prepared by {call.createdByName}</MetaItem>
          </>
        }
      />

      <RecordLayout
        lifecycle={<Stepper steps={CYCLE} current={stage} />}
        actions={
          <PlanningStatusCard
            workflow={budgetCallWorkflow}
            record={call}
            extraActions={
              canStartProposal || canEditCall ? (
                <>
                  {canStartProposal ? (
                    <LinkButton href={routes.newProposal} icon={FilePlus2}>
                      New proposal
                    </LinkButton>
                  ) : null}
                  {canEditCall ? (
                    <Button variant="secondary" icon={Pencil} onClick={() => setEditing(true)}>
                      Edit dates and instructions
                    </Button>
                  ) : null}
                </>
              ) : undefined
            }
          >
            {call.status === "open" && call.closesOn ? <ProgressBar value={elapsed} max={windowDays} tone={daysLeft <= 7 ? "warning" : "neutral"} label={`${daysLeft} days left of ${windowDays}`} showValue /> : null}
            {call.status === "closed" && pendingReview > 0 ? (
              <p className="text-sm text-slate-600">
                Review continues: {pendingReview} proposal{pendingReview === 1 ? " is" : "s are"} still with the Division Heads or the Budget Officer.
              </p>
            ) : null}
          </PlanningStatusCard>
        }
        aside={
          outputs.length > 0 ? (
            <Card title="Linked records">
              <LinkedRecordList items={outputs.map((item) => ({ label: item.label, value: item.value }))} />
            </Card>
          ) : undefined
        }
      >
        <section className="space-y-4">
          <SectionHeader
            title="Proposals"
            description={
              <>
                {agencyWide ? "All proposals received under this call." : "Proposals in your office scope under this call."} Approved for FY {fy} so far: <Money value={approvedAmount} className="font-medium text-slate-700" />
              </>
            }
            actions={
              <TextLink href={routes.proposals} arrow>
                All proposals
              </TextLink>
            }
          />
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6">
            {STATUS_ORDER.map((status) => (
              <StatCard key={status} label={stateMeta(proposalWorkflow, status).label} value={countOf(status)} tone={status === "returned" ? "warning" : "neutral"} />
            ))}
          </div>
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
        </section>

        <div>
          <Card title="Instructions to proponents">
            {call.instructionsHtml ? (
              <RichText html={call.instructionsHtml} />
            ) : (
              <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-700">
                {call.instructions.map((instruction) => (
                  <li key={instruction}>{instruction}</li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        <Card
          title="Documents"
          description={pendingForMe > 0 ? `${pendingForMe} version${pendingForMe === 1 ? " is" : "s are"} waiting for the review of your ${accountType}.` : "A version uploaded by Planning waits for the Budget Account’s review, and the other way round."}
        >
          <DocumentList
            documents={call.documents}
            canUpload={(can("planning.budget_call.create") || can("planning.proposal.review")) && can("document.version.upload")}
            kinds={BUDGET_CALL_DOCUMENT_KINDS}
            onUpload={async (file, kind) => {
              if (PLANNING_FROM_API) {
                if (!file.file) return "Choose the file again.";

                const outcome = await uploadBudgetCallDocument(current, kind, reviewerAccountFor(accountType), file.file);

                return outcome.ok ? undefined : outcome.error;
              }

              patchPlanningRecord<BudgetCall>(
                "budgetCalls",
                current.id,
                (record) => ({
                  documents: [
                    ...record.documents,
                    { ...documentRef(newId("doc"), file.name, kind, nowIso(), sessionUser.name, { fileType: file.fileType, sizeKb: file.sizeKb, status: "pending_review" }), reviewBy: reviewerAccountFor(accountType) },
                  ],
                }),
                actorOf(sessionUser),
                `Uploaded ${file.name} to ${current.number} — pending review of the ${reviewerAccountFor(accountType)}`,
                { historyAction: `Uploaded document: ${file.name} (pending review of the ${reviewerAccountFor(accountType)})` },
              );
            }}
            canReview={(document) => can("document.version.approve") && document.reviewBy === accountType}
            onReview={async (document) => {
              if (PLANNING_FROM_API) {
                const outcome = await approveDocument(document.id);

                if (!outcome.ok) toast.error("Review not recorded", outcome.error);

                return;
              }

              patchPlanningRecord<BudgetCall>(
                "budgetCalls",
                current.id,
                (record) => ({ documents: record.documents.map((item) => (item.id === document.id ? { ...item, status: "approved" as const, reviewedBy: sessionUser.name, reviewedAt: nowIso() } : item)) }),
                actorOf(sessionUser),
                `Reviewed ${document.name} on ${current.number} as the ${accountType}`,
                { historyAction: `Document reviewed: ${document.name} (${accountType})`, auditAction: "document.version.approve" },
              );
            }}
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
      </RecordLayout>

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
