import { routes } from "@/config/routes";
import { addNotification, newId, nowIso, type Actor } from "@/mock/actions";
import { supplierName } from "@/mock/directory";
import { postQualChecklist } from "@/mock/modules/bidding/constants";
import { computeRanking } from "@/mock/modules/bidding/rules";
import type { ActivityLite, BidEvaluation, BidSubmission, EvaluationBidder, PostQualification, PostQualStanding, RankingEntry, SubmissionStatus } from "@/mock/modules/bidding/types";
import { actorOf, type SessionUser } from "@/mock/session";
import { addBiddingRecord, advanceActivity, patchBiddingRecord } from "../store-ops";

/** Replace one bidder's evaluation entry, with a history line and optional correction reason. */
export function updateBidder(evaluation: BidEvaluation, next: EvaluationBidder, actor: Actor, summary: string, historyAction: string, reason?: string): void {
  patchBiddingRecord<BidEvaluation>(
    "bidEvaluations",
    evaluation.id,
    { bidders: evaluation.bidders.map((bidder) => (bidder.submissionId === next.submissionId ? next : bidder)) },
    actor,
    summary,
    { historyAction, reason, auditAction: reason ? "bidding.evaluation.correct" : undefined },
  );
}

/** Keep the shared submission status in step with the evaluation finding. */
export function syncSubmission(submissions: BidSubmission[], submissionId: string, status: SubmissionStatus, actor: Actor, historyAction: string, remarks?: string): void {
  const current = submissions.find((item) => item.id === submissionId);

  if (!current || current.status === status || current.status === "withdrawn") {
    return;
  }

  patchBiddingRecord<BidSubmission>("bidSubmissions", submissionId, { status, ...(remarks !== undefined ? { remarks } : {}) }, actor, `${historyAction}: ${current.receiptNo}`, { historyAction });
}

const DOCUMENTS_DUE_DAYS = 5;

function newPostQual(evaluation: BidEvaluation, entry: RankingEntry, user: SessionUser, existingIds: Set<string>): PostQualification {
  const at = nowIso();
  const preferredId = `bpq-${evaluation.activityId.replace(/^act-/, "")}-${entry.rank}`;

  return {
    id: existingIds.has(preferredId) ? newId("bpq") : preferredId,
    status: "in_progress",
    activityId: evaluation.activityId,
    activityRef: evaluation.activityRef,
    projectKey: evaluation.projectKey,
    title: evaluation.title,
    officeId: evaluation.officeId,
    evaluationId: evaluation.id,
    submissionId: entry.submissionId,
    supplierId: entry.supplierId,
    rank: entry.rank,
    calculatedAmount: entry.calculatedAmount,
    noticeSentAt: at,
    documentsDueAt: new Date(Date.now() + DOCUMENTS_DUE_DAYS * 86_400_000).toISOString(),
    twgLeadId: evaluation.twgMemberIds[0] ?? "u-reyes",
    checklist: postQualChecklist(),
    documents: [],
    history: [
      {
        id: newId("his"),
        at,
        actorId: user.id,
        actorName: user.name,
        actorRole: user.primaryRole.name,
        action: entry.rank === 1 ? "Post-qualification opened for the rank 1 bidder" : `Post-qualification opened for the next-ranked bidder (rank ${entry.rank})`,
        toStatus: "in_progress",
        note: `Notice of post-qualification to be served by the BAC Secretariat (recorded by staff — not transmitted). Documents due in ${DOCUMENTS_DUE_DAYS} calendar days (pending BRHMC confirmation).`,
      },
    ],
    createdAt: at,
    updatedAt: at,
  };
}

export interface EvaluationEffectContext {
  evaluation: BidEvaluation;
  postQuals: PostQualification[];
  activities: ActivityLite[];
  user: SessionUser;
}

/** Recorded follow-ups of an evaluation transition. */
export function afterEvaluationTransition(toStatus: string, context: EvaluationEffectContext): string | null {
  const { evaluation, user } = context;
  const actor = actorOf(user);

  if (toStatus === "technical") {
    advanceActivity(context.activities, evaluation.activityId, "evaluating", actor, "Evaluation started — completeness check closed (Bidding & Evaluation)");

    return "The procurement activity now shows the evaluation under way.";
  }

  if (toStatus === "ranked") {
    const first = computeRanking(evaluation)[0];

    if (first && !context.postQuals.some((item) => item.evaluationId === evaluation.id && item.rank === 1)) {
      addBiddingRecord("postQualifications", newPostQual(evaluation, first, user, new Set(context.postQuals.map((item) => item.id))), actor, `Post-qualification opened: ${supplierName(first.supplierId)} (rank 1)`);
      addNotification({
        title: `Post-qualify the rank 1 bidder — ${evaluation.activityRef}`,
        body: `${supplierName(first.supplierId)} has the lowest calculated responsive bid. Verify its legal, technical and financial documents.`,
        href: `${routes.evaluation(evaluation.activityId)}?tab=postqual`,
        tone: "brand",
        module: "bidding",
        recipientRoleCodes: ["twg_evaluator"],
      });
    }

    advanceActivity(context.activities, evaluation.activityId, "post_qualifying", actor, "Post-qualification started — ranking recorded (Bidding & Evaluation)");

    return first ? `Rank 1: ${supplierName(first.supplierId)}. Post-qualification has started.` : null;
  }

  if (toStatus === "failed") {
    advanceActivity(context.activities, evaluation.activityId, "failed", actor, "Failed procurement declared after evaluation (Bidding & Evaluation)");

    return "The procurement activity is marked failed; the BAC Secretariat prepares the next procedure.";
  }

  return null;
}

export interface PostQualEffectContext {
  postQual: PostQualification;
  evaluation?: BidEvaluation;
  postQuals: PostQualification[];
  submissions: BidSubmission[];
  user: SessionUser;
  hasUnresolvedProtest: boolean;
}

export interface EffectMessage {
  title: string;
  message: string;
  tone: "success" | "info" | "warning";
}

/** Recorded follow-ups of a post-qualification decision, including the next-ranked fallback. */
export function afterPostQualTransition(toStatus: string, context: PostQualEffectContext): EffectMessage | null {
  const { postQual, evaluation, user } = context;

  if (!evaluation) {
    return null;
  }

  const actor = actorOf(user);
  const supplier = supplierName(postQual.supplierId);
  const ranking = evaluation.ranking ?? [];

  const withStanding = (entries: RankingEntry[], submissionId: string, standing: PostQualStanding) =>
    entries.map((entry) => (entry.submissionId === submissionId ? { ...entry, postQual: standing } : entry));

  if (toStatus === "for_decision" || toStatus === "in_progress") {
    patchBiddingRecord<BidEvaluation>("bidEvaluations", evaluation.id, { ranking: withStanding(ranking, postQual.submissionId, toStatus) }, actor, `Post-qualification of ${supplier} — ${toStatus === "for_decision" ? "findings submitted" : "returned to the TWG"}`);

    return null;
  }

  if (toStatus === "passed") {
    patchBiddingRecord<BidEvaluation>("bidEvaluations", evaluation.id, { ranking: withStanding(ranking, postQual.submissionId, "passed") }, actor, `Post-qualification passed: ${supplier}`, {
      historyAction: `Post-qualification passed — ${supplier} (rank ${postQual.rank})`,
    });

    return {
      title: "Bidder post-qualified",
      message: context.hasUnresolvedProtest
        ? `${supplier} passed. The award recommendation stays blocked until the pending protest or motion is resolved.`
        : `${supplier} passed. The BAC may now prepare its award recommendation in the Award module.`,
      tone: context.hasUnresolvedProtest ? "warning" : "success",
    };
  }

  if (toStatus === "failed") {
    const next = ranking.find((entry) => entry.rank === postQual.rank + 1);
    let updated = withStanding(ranking, postQual.submissionId, "failed");

    if (next) {
      updated = withStanding(updated, next.submissionId, "in_progress");
    }

    patchBiddingRecord<BidEvaluation>("bidEvaluations", evaluation.id, { ranking: updated }, actor, `Post-qualification failed: ${supplier}`, {
      historyAction: next
        ? `Rank ${postQual.rank} failed post-qualification — ${supplier}; rank ${next.rank} moved to post-qualification`
        : `Rank ${postQual.rank} failed post-qualification — ${supplier}; no ranked bidder remains`,
    });
    syncSubmission(context.submissions, postQual.submissionId, "disqualified", actor, "Post-disqualified at post-qualification", "Post-disqualified — see the post-qualification record for the reason.");

    if (next && !context.postQuals.some((item) => item.evaluationId === evaluation.id && item.rank === next.rank)) {
      addBiddingRecord("postQualifications", newPostQual(evaluation, next, user, new Set(context.postQuals.map((item) => item.id))), actor, `Post-qualification opened: ${supplierName(next.supplierId)} (rank ${next.rank})`);
      addNotification({
        title: `Post-qualify the next-ranked bidder — ${evaluation.activityRef}`,
        body: `${supplier} failed post-qualification. ${supplierName(next.supplierId)} (rank ${next.rank}) is now being post-qualified.`,
        href: `${routes.evaluation(evaluation.activityId)}?tab=postqual`,
        tone: "warning",
        module: "bidding",
        recipientRoleCodes: ["twg_evaluator", "bac_secretariat"],
      });

      return { title: "Next-ranked bidder", message: `${supplierName(next.supplierId)} (rank ${next.rank}) is now being post-qualified. The process never skips to award.`, tone: "info" };
    }

    return { title: "No ranked bidder remains", message: "The BAC Chairperson may declare a failed procurement from the evaluation, with the reason recorded.", tone: "warning" };
  }

  return null;
}
