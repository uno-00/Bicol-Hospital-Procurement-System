"use client";

import Link from "next/link";
import { CalendarRange, FilePlus2, FileText, Inbox } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ProgressBar } from "@/components/ui/feedback";
import { TextLink } from "@/components/ui/text-link";
import { TONE_DOT } from "@/components/ui/tone";
import { routes } from "@/config/routes";
import type { DashboardWidget } from "@/features/dashboard/types";
import { CardSummary, ROW_LINK } from "@/features/dashboard/ui";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";
import { daysFromToday, toDate } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import { sectionsDone } from "@/mock/modules/planning/logic";
import type { BudgetCall, Proposal } from "@/mock/modules/planning/types";
import { budgetCallWorkflow, proposalWorkflow } from "@/mock/modules/planning/workflows";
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
      description={openCall ? (openCall.closesOn ? `${openCall.title} closes ${formatDate(openCall.closesOn)} — ${Math.max(0, daysFromToday(openCall.closesOn))} days left.` : `${openCall.title} is open; no closing date is set.`) : "No Budget Call is open right now."}
      padded={false}
      actions={
        <TextLink href={routes.proposals} arrow>
          All proposals
        </TextLink>
      }
      footer={
        openCall ? (
          <LinkButton href={routes.newProposal} size="sm" variant="secondary" icon={FilePlus2}>
            New proposal
          </LinkButton>
        ) : undefined
      }
    >
      {current.length > 0 ? (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-slate-100 px-5 py-2.5 text-xs tabular-nums text-slate-500">
          <span>
            {drafts} draft{drafts === 1 ? "" : "s"}
          </span>
          <span aria-hidden>·</span>
          <span>{inReview} in review</span>
          {returned > 0 ? (
            <>
              <span aria-hidden>·</span>
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                <span className={cn("size-1.5 rounded-full", TONE_DOT.warning)} aria-hidden />
                {returned} returned
              </span>
            </>
          ) : null}
        </p>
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
                <Link href={routes.proposal(proposal.id)} className={ROW_LINK}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-900">{proposal.title}</span>
                    <span className={cn("block text-xs tabular-nums", proposal.status === "returned" ? "font-medium text-slate-700" : "text-slate-500")}>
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
    <Card
      title="Proposals awaiting endorsement"
      padded={false}
      actions={
        <TextLink href={routes.proposals} arrow>
          All proposals
        </TextLink>
      }
    >
      <CardSummary value={items.length}>waiting in your division</CardSummary>
      {items.length === 0 ? (
        <EmptyState icon={Inbox} title="Nothing to endorse" description="Submitted proposals from your division appear here." compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.slice(0, 5).map((proposal) => (
            <li key={proposal.id}>
              <Link href={routes.proposal(proposal.id)} className={ROW_LINK}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900">{proposal.title}</span>
                  <span className="block text-xs tabular-nums text-slate-500">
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
      <Card title="Budget Call">
        <EmptyState icon={CalendarRange} title="No Budget Call yet" description="Create one to open the planning cycle." compact />
      </Card>
    );
  }

  const list = proposals.filter((proposal) => proposal.budgetCallId === call.id && canSeeOffice(user, proposal.officeId));
  const windowDays = Math.max(1, Math.round((toDate(call.closesOn).getTime() - toDate(call.opensOn).getTime()) / 86_400_000));
  const left = Math.max(0, daysFromToday(call.closesOn));
  const endorsed = list.filter((proposal) => proposal.status === "endorsed").length;
  const callMeta = stateMeta(budgetCallWorkflow, call.status);

  return (
    <Card
      title={`FY ${call.fiscalYear} Budget Call`}
      description={`${formatDate(call.opensOn)} – ${formatDate(call.closesOn)}`}
      actions={
        <TextLink href={routes.budgetCall(call.id)} arrow>
          Open call
        </TextLink>
      }
      footer={
        endorsed > 0 ? (
          <TextLink href={routes.proposals} arrow>
            {endorsed} endorsed proposal{endorsed === 1 ? "" : "s"} awaiting your review
          </TextLink>
        ) : undefined
      }
    >
      <div className="space-y-4">
        {call.status === "open" && call.closesOn ? (
          <ProgressBar value={windowDays - Math.min(windowDays, left)} max={windowDays} tone={left <= 7 ? "warning" : "neutral"} label={`${left} days left in the submission window`} showValue />
        ) : (
          <StatusBadge label={callMeta.label} tone={callMeta.tone} />
        )}
        <dl className="divide-y divide-slate-100 text-sm">
          {STATUS_ORDER.map((status) => (
            <div key={status} className="flex items-baseline justify-between gap-3 py-1.5">
              <dt className="text-slate-600">{stateMeta(proposalWorkflow, status).label}</dt>
              <dd className="font-medium tabular-nums text-slate-900">{list.filter((proposal) => proposal.status === status).length}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Card>
  );
}

export const planningWidgets: DashboardWidget[] = [
  { id: "planning-my-proposals", title: "My proposals", anyPermission: ["planning.proposal.create"], column: "main", order: 10, Component: MyProposals },
  { id: "planning-awaiting-endorsement", title: "Proposals awaiting endorsement", anyPermission: ["planning.proposal.endorse"], column: "main", order: 11, Component: AwaitingEndorsement },
  { id: "planning-budget-call", title: "Budget Call progress", anyPermission: ["planning.budget_call.open", "planning.budget_call.close"], column: "side", order: 12, Component: BudgetCallProgress },
];
