"use client";

import Link from "next/link";
import { CalendarRange, FilePlus2, FileText, Gavel, Inbox } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ProgressBar } from "@/components/ui/feedback";
import { routes } from "@/config/routes";
import type { DashboardWidget } from "@/features/dashboard/types";
import { ViewAllLink } from "@/features/planning/ui";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";
import { daysFromToday, toDate } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import { appLabel, sectionsDone } from "@/mock/modules/planning/logic";
import type { BudgetCall, IndicativeApp, Proposal, RankingRound } from "@/mock/modules/planning/types";
import { appWorkflow, budgetCallWorkflow, proposalWorkflow, rankingWorkflow } from "@/mock/modules/planning/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

/** Dashboard cards contributed by the planning module (owned by that module). */

const STATUS_ORDER = ["draft", "submitted", "endorsed", "approved", "returned", "rejected"];

function ago(value: string | undefined): string {
  if (!value) {
    return "—";
  }

  const days = -daysFromToday(value);

  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
}

/** End users: their own proposals under the open call. */
function MyProposals() {
  const { user } = useSession();
  const proposals = useCollection<Proposal>("proposals");
  const calls = useCollection<BudgetCall>("budgetCalls");

  if (!user) {
    return null;
  }

  const openCall = calls.find((call) => call.status === "open");
  const mine = proposals.filter((proposal) => proposal.proponentId === user.id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const current = openCall ? mine.filter((proposal) => proposal.budgetCallId === openCall.id) : [];
  const list = (current.length > 0 ? current : mine).slice(0, 5);
  const returned = current.filter((proposal) => proposal.status === "returned").length;
  const drafts = current.filter((proposal) => proposal.status === "draft").length;
  const inReview = current.filter((proposal) => proposal.status === "submitted" || proposal.status === "endorsed").length;

  return (
    <Card
      title="My proposals"
      description={openCall ? `${openCall.title} closes ${formatDate(openCall.closesOn)} — ${Math.max(0, daysFromToday(openCall.closesOn))} days left.` : "No Budget Call is open right now."}
      icon={FileText}
      padded={false}
      actions={<ViewAllLink href={routes.proposals} label="All proposals" />}
      footer={
        openCall ? (
          <LinkButton href={routes.newProposal} size="sm" variant="secondary" icon={FilePlus2}>
            New proposal
          </LinkButton>
        ) : undefined
      }
    >
      {current.length > 0 ? (
        <div className="flex flex-wrap gap-2 border-b border-slate-100 px-5 py-3">
          <Badge tone="neutral">{drafts} draft{drafts === 1 ? "" : "s"}</Badge>
          <Badge tone="info">{inReview} in review</Badge>
          {returned > 0 ? <Badge tone="warning">{returned} returned</Badge> : null}
        </div>
      ) : null}
      {list.length === 0 ? (
        <EmptyState icon={FileText} title="No proposals yet" description={openCall ? "Start a proposal for the open Budget Call." : "Your proposals appear here."} compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {list.map((proposal) => {
            const meta = stateMeta(proposalWorkflow, proposal.status);
            const done = sectionsDone(proposal);

            return (
              <li key={proposal.id}>
                <Link href={routes.proposal(proposal.id)} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3 hover:bg-slate-50">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-900">{proposal.title}</span>
                    <span className={cn("block text-xs", proposal.status === "returned" ? "font-medium text-amber-700" : "text-slate-500")}>
                      {proposal.number} · {proposal.status === "returned" ? "Returned — correct and resubmit" : proposal.status === "draft" ? `${done} of 4 sections complete` : `Updated ${formatDate(proposal.updatedAt)}`}
                    </span>
                  </span>
                  <StatusBadge label={meta.label} tone={meta.tone} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/** Division Heads: submitted proposals in their division waiting for endorsement. */
function AwaitingEndorsement() {
  const { user } = useSession();
  const proposals = useCollection<Proposal>("proposals");

  if (!user) {
    return null;
  }

  const items = proposals.filter((proposal) => proposal.status === "submitted" && canSeeOffice(user, proposal.officeId)).sort((a, b) => (a.submittedAt ?? "").localeCompare(b.submittedAt ?? ""));

  return (
    <Card title="Proposals awaiting endorsement" description="Endorse, return with a reason, or reject." icon={Inbox} padded={false} actions={<ViewAllLink href={routes.proposals} label="All proposals" />}>
      <div className="flex items-baseline gap-2 border-b border-slate-100 px-5 py-4">
        <span className="text-3xl font-semibold tabular-nums text-slate-900">{items.length}</span>
        <span className="text-sm text-slate-500">waiting in your division</span>
      </div>
      {items.length === 0 ? (
        <EmptyState icon={Inbox} title="Nothing to endorse" description="Submitted proposals from your division appear here." compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.slice(0, 5).map((proposal) => (
            <li key={proposal.id}>
              <Link href={routes.proposal(proposal.id)} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3 hover:bg-slate-50">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900">{proposal.title}</span>
                  <span className="block text-xs text-slate-500">
                    {proposal.number} · {officeName(proposal.officeId, true)} · {proposal.proponentName}
                  </span>
                </span>
                <span className="text-xs text-slate-500">Submitted {ago(proposal.submittedAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Planning Officer: progress of the open Budget Call. */
function BudgetCallProgress() {
  const { user } = useSession();
  const calls = useCollection<BudgetCall>("budgetCalls");
  const proposals = useCollection<Proposal>("proposals");

  if (!user) {
    return null;
  }

  const call = calls.find((item) => item.status === "open") ?? [...calls].sort((a, b) => b.fiscalYear - a.fiscalYear)[0];

  if (!call) {
    return (
      <Card title="Budget Call" icon={CalendarRange}>
        <EmptyState icon={CalendarRange} title="No Budget Call yet" description="Create one to open the planning cycle." compact />
      </Card>
    );
  }

  const list = proposals.filter((proposal) => proposal.budgetCallId === call.id && canSeeOffice(user, proposal.officeId));
  const windowDays = Math.max(1, Math.round((toDate(call.closesOn).getTime() - toDate(call.opensOn).getTime()) / 86_400_000));
  const left = Math.max(0, daysFromToday(call.closesOn));
  const endorsed = list.filter((proposal) => proposal.status === "endorsed").length;

  return (
    <Card title={`FY ${call.fiscalYear} Budget Call`} description={`${formatDate(call.opensOn)} – ${formatDate(call.closesOn)}`} icon={CalendarRange} actions={<ViewAllLink href={routes.budgetCall(call.id)} label="Open call" />}>
      <div className="space-y-4">
        {call.status === "open" ? (
          <ProgressBar value={windowDays - Math.min(windowDays, left)} max={windowDays} tone={left <= 7 ? "warning" : "brand"} label={`${left} days left in the submission window`} showValue />
        ) : (
          <StatusBadge label={stateMeta(budgetCallWorkflow, call.status).label} tone={stateMeta(budgetCallWorkflow, call.status).tone} />
        )}
        <div className="grid grid-cols-3 gap-2">
          {STATUS_ORDER.map((status) => {
            const meta = stateMeta(proposalWorkflow, status);

            return (
              <div key={status} className="rounded-lg border border-slate-200 px-3 py-2">
                <p className="text-[11px] font-medium text-slate-500">{meta.label}</p>
                <p className="text-lg font-semibold tabular-nums text-slate-900">{list.filter((proposal) => proposal.status === status).length}</p>
              </div>
            );
          })}
        </div>
        {endorsed > 0 ? (
          <Link href={routes.proposals} className="flex items-center justify-between rounded-lg bg-brand-50 px-4 py-2.5 text-sm font-medium text-brand-800 hover:bg-brand-100">
            {endorsed} endorsed proposal{endorsed === 1 ? "" : "s"} awaiting your review
            <span aria-hidden>→</span>
          </Link>
        ) : null}
      </div>
    </Card>
  );
}

/** HoPE: rankings waiting for selection and Indicative APPs waiting for approval. */
function PlanningDecisions() {
  const { user } = useSession();
  const rounds = useCollection<RankingRound>("rankingRounds");
  const apps = useCollection<IndicativeApp>("indicativeApps");

  if (!user) {
    return null;
  }

  const selections = rounds.filter((round) => round.status === "completed");
  const approvals = apps.filter((app) => app.status === "generated");
  const inScoring = rounds.filter((round) => round.status === "scoring");
  const recent = [...rounds].filter((round) => round.selection).sort((a, b) => (b.selection?.decidedAt ?? "").localeCompare(a.selection?.decidedAt ?? ""))[0];

  return (
    <Card title="Planning decisions" description="The system recommends; you decide." icon={Gavel} padded={false} actions={<ViewAllLink href={routes.ranking} label="Ranking & selection" />}>
      {selections.length === 0 && approvals.length === 0 ? (
        <EmptyState icon={Gavel} title="No decisions waiting" description={inScoring.length > 0 ? `${inScoring.map((round) => round.number).join(", ")} still in scoring — you are notified when ranked.` : "Ranked lists and Indicative APPs awaiting you appear here."} compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {selections.map((round) => (
            <li key={round.id}>
              <Link href={routes.rankingRound(round.id)} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3 hover:bg-slate-50">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900">Record selection — {round.title}</span>
                  <span className="block text-xs text-slate-500">
                    {round.number} · {round.entries.filter((entry) => entry.recommended).length} recommended within the envelope
                  </span>
                </span>
                <StatusBadge label={stateMeta(rankingWorkflow, round.status).label} tone={stateMeta(rankingWorkflow, round.status).tone} />
              </Link>
            </li>
          ))}
          {approvals.map((app) => (
            <li key={app.id}>
              <Link href={routes.indicativeAppDetail(app.id)} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3 hover:bg-slate-50">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900">Approve {appLabel(app)}</span>
                  <span className="block text-xs text-slate-500">{app.items.length} items generated from your selection</span>
                </span>
                <StatusBadge label={stateMeta(appWorkflow, app.status).label} tone={stateMeta(appWorkflow, app.status).tone} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {recent?.selection ? (
        <div className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
          Last selection: <span className="font-medium text-slate-700">{recent.number}</span>, {formatDate(recent.selection.decidedAt)} — {recent.selection.selectedCount} projects,{" "}
          {recent.selection.deviates ? "departed from the rank order with a recorded reason." : "followed the rank order."}
        </div>
      ) : null}
    </Card>
  );
}

export const planningWidgets: DashboardWidget[] = [
  { id: "planning-my-proposals", title: "My proposals", anyPermission: ["planning.proposal.create"], size: "half", order: 10, Component: MyProposals },
  { id: "planning-awaiting-endorsement", title: "Proposals awaiting endorsement", anyPermission: ["planning.proposal.endorse"], size: "half", order: 11, Component: AwaitingEndorsement },
  { id: "planning-budget-call", title: "Budget Call progress", anyPermission: ["planning.budget_call.open", "planning.budget_call.close"], size: "half", order: 12, Component: BudgetCallProgress },
  { id: "planning-decisions", title: "Planning decisions", anyPermission: ["planning.selection.record", "planning.app.approve"], size: "half", order: 13, Component: PlanningDecisions },
];
