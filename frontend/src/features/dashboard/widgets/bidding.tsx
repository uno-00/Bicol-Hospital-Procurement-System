"use client";

import Link from "next/link";
import { ClipboardCheck, LockKeyhole } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import type { DashboardWidget } from "@/features/dashboard/types";
import { CardSummary, DateBlock, ROW_LINK } from "@/features/dashboard/ui";
import { CountdownChip, QuorumChip } from "@/features/bidding/ui";
import { formatTime } from "@/lib/format";
import { DEMO_TODAY, toDate } from "@/mock/clock";
import { supplierName } from "@/mock/directory";
import { useCollection } from "@/mock/hooks";
import { effectiveNowMs, pendingCompleteness, pendingFinancial, pendingTechnical, postQualPending } from "@/mock/modules/bidding/rules";
import type { BidEvaluation, BidOpening, BidSubmission, PostQualification } from "@/mock/modules/bidding/types";
import { evaluationWorkflow, openingWorkflow } from "@/mock/modules/bidding/workflows";
import { canSeeOffice } from "@/mock/people";
import { useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

/** Dashboard cards contributed by the bidding module (owned by that module). */

/** BAC Chairperson / members: openings in the current month and those still ahead. */
function BidOpeningsThisMonth() {
  const { user } = useSession();
  const openings = useCollection<BidOpening>("bidOpenings");
  const month = DEMO_TODAY.slice(0, 7);

  if (!user) {
    return null;
  }

  const items = openings
    .filter((opening) => canSeeOffice(user, opening.officeId) && (opening.openingAt.startsWith(month) || opening.status === "scheduled" || opening.status === "intake_closed"))
    .sort((a, b) => a.openingAt.localeCompare(b.openingAt));

  return (
    <Card
      title="Bid openings this month"
      description="Authorised openings need a BAC quorum."
      padded={false}
      actions={
        <TextLink href={routes.bidOpenings} arrow>
          All openings
        </TextLink>
      }
    >
      {items.length === 0 ? (
        <EmptyState icon={LockKeyhole} title="No openings this month" compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((opening) => {
            const meta = stateMeta(openingWorkflow, opening.status);
            const at = opening.openedAt ?? opening.openingAt;

            return (
              <li key={opening.id}>
                <Link href={routes.bidOpening(opening.activityId)} className="row-link flex gap-4 px-5 py-3">
                  <DateBlock date={toDate(at)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-900">{opening.title}</span>
                    <span className="block text-xs tabular-nums text-slate-500">
                      {opening.activityRef} · {formatTime(at)}
                    </span>
                    <span className="mt-1.5 flex flex-wrap gap-1.5">
                      <StatusBadge label={meta.label} tone={meta.tone} />
                      {opening.status === "scheduled" || opening.status === "intake_closed" ? <CountdownChip target={opening.bidDeadline} nowMs={effectiveNowMs(opening)} /> : <QuorumChip opening={opening} />}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

interface AssignedItem {
  id: string;
  title: string;
  detail: string;
  href: string;
  stage: string;
  due?: string;
}

/** TWG: evaluations and post-qualifications waiting on the signed-in evaluator. */
function EvaluationsAssigned() {
  const { user } = useSession();
  const evaluations = useCollection<BidEvaluation>("bidEvaluations");
  const postQuals = useCollection<PostQualification>("postQualifications");

  if (!user) {
    return null;
  }

  const items: AssignedItem[] = [];

  for (const evaluation of evaluations) {
    if (!evaluation.twgMemberIds.includes(user.id) || !canSeeOffice(user, evaluation.officeId)) {
      continue;
    }

    const pending =
      evaluation.status === "completeness" ? pendingCompleteness(evaluation) : evaluation.status === "technical" ? pendingTechnical(evaluation) : evaluation.status === "financial" ? pendingFinancial(evaluation) : null;

    if (pending === null) {
      continue;
    }

    items.push({
      id: evaluation.id,
      title: evaluation.title,
      detail: pending.length > 0 ? `${pending.length} bid${pending.length === 1 ? "" : "s"} awaiting your results` : "All results recorded — ready to submit",
      href: routes.evaluation(evaluation.activityId),
      stage: stateMeta(evaluationWorkflow, evaluation.status).label,
      due: evaluation.dueAt,
    });
  }

  for (const record of postQuals) {
    if (record.twgLeadId !== user.id || record.status !== "in_progress" || !canSeeOffice(user, record.officeId)) {
      continue;
    }

    const pending = postQualPending(record);

    items.push({
      id: record.id,
      title: `${supplierName(record.supplierId)} — rank ${record.rank}`,
      detail: `${record.activityRef} · ${pending > 0 ? `${pending} checklist item${pending === 1 ? "" : "s"} to verify` : "Checklist complete — submit your findings"}`,
      href: `${routes.evaluation(record.activityId)}?tab=postqual`,
      stage: "Post-qualification",
      due: record.documentsDueAt,
    });
  }

  return (
    <Card
      title="Evaluations assigned to you"
      padded={false}
      actions={
        <TextLink href={routes.evaluations} arrow>
          All evaluations
        </TextLink>
      }
    >
      {items.length === 0 ? (
        <EmptyState icon={ClipboardCheck} title="Nothing assigned right now" description="Evaluations and post-qualifications assigned to you appear here." compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((item) => (
            <li key={item.id}>
              <Link href={item.href} className={ROW_LINK}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900">{item.title}</span>
                  <span className="block text-xs tabular-nums text-slate-500">{item.detail}</span>
                </span>
                <StatusBadge label={item.stage} tone="info" />
                {item.due ? <CountdownChip target={item.due} passedLabel="Overdue" /> : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** BAC Secretariat: sealed submission counts per open intake — counts only, no names or amounts. */
function SealedBidsReceived() {
  const { user } = useSession();
  const openings = useCollection<BidOpening>("bidOpenings");
  const submissions = useCollection<BidSubmission>("bidSubmissions");

  if (!user) {
    return null;
  }

  const rows = openings
    .filter((opening) => canSeeOffice(user, opening.officeId) && (opening.status === "scheduled" || opening.status === "intake_closed"))
    .map((opening) => ({ opening, sealed: submissions.filter((item) => item.activityId === opening.activityId && item.sealed && item.status === "submitted").length }))
    .sort((a, b) => a.opening.bidDeadline.localeCompare(b.opening.bidDeadline));
  const total = rows.reduce((sum, row) => sum + row.sealed, 0);

  return (
    <Card
      title="Sealed bids received"
      description="Counts only — contents stay sealed until the authorised opening."
      padded={false}
      actions={
        <TextLink href={routes.bidOpenings} arrow>
          Bid openings
        </TextLink>
      }
    >
      <CardSummary value={total}>
        sealed submission{total === 1 ? "" : "s"} held across {rows.length} open intake{rows.length === 1 ? "" : "s"}
      </CardSummary>
      {rows.length === 0 ? (
        <EmptyState icon={LockKeyhole} title="No bid intake open" compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {rows.map((row) => (
            <li key={row.opening.id}>
              <Link href={routes.bidOpening(row.opening.activityId)} className={ROW_LINK}>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs tabular-nums text-slate-500">{row.opening.activityRef}</span>
                  <span className="block truncate text-sm font-medium text-slate-900">{row.opening.title}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold tabular-nums text-slate-900" title={`${row.sealed} sealed submission${row.sealed === 1 ? "" : "s"}`}>
                  <LockKeyhole className="size-4 text-slate-400" aria-hidden />
                  {row.sealed}
                  <span className="sr-only"> sealed</span>
                </span>
                <CountdownChip target={row.opening.bidDeadline} nowMs={effectiveNowMs(row.opening)} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export const biddingWidgets: DashboardWidget[] = [
  { id: "bidding-openings-this-month", title: "Bid openings this month", anyPermission: ["bidding.opening.execute"], column: "side", order: 40, Component: BidOpeningsThisMonth },
  { id: "bidding-evaluations-assigned", title: "Evaluations assigned to you", anyPermission: ["bidding.evaluation.record"], column: "main", order: 41, Component: EvaluationsAssigned },
  { id: "bidding-sealed-received", title: "Sealed bids received", anyPermission: ["bidding.intake.close"], column: "side", order: 42, Component: SealedBidsReceived },
];
