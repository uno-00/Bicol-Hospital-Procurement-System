import { routes } from "@/config/routes";
import { addNotification, newId, nowIso } from "@/mock/actions";
import { COMPLETENESS_ITEMS, SPEC_TEMPLATES, TWG_NAMES } from "@/mock/modules/bidding/constants";
import type { ActivityLite, BidEvaluation, BidOpening, BidSubmission, EvaluationBidder, OpeningReading } from "@/mock/modules/bidding/types";
import { unsealAmount } from "@/mock/modules/bidding/vault";
import { actorOf, type SessionUser } from "@/mock/session";
import { addBiddingRecord, advanceActivity, patchBiddingRecord } from "../store-ops";

export interface OpeningEffectContext {
  opening: BidOpening;
  submissions: BidSubmission[];
  evaluations: BidEvaluation[];
  activities: ActivityLite[];
  user: SessionUser;
}

export function activeSubmissionsOf(submissions: BidSubmission[], activityId: string): BidSubmission[] {
  return submissions.filter((item) => item.activityId === activityId && item.status !== "withdrawn");
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function newEvaluation(opening: BidOpening, readings: OpeningReading[], user: SessionUser, existingIds: Set<string>): BidEvaluation {
  const at = nowIso();
  const specs = SPEC_TEMPLATES[opening.projectKey] ?? [];
  const preferredId = `bev-${opening.activityId.replace(/^act-/, "")}`;
  const due = new Date(Date.now() + 14 * 86_400_000).toISOString();
  const bidders: EvaluationBidder[] = readings.map((reading) => ({
    submissionId: reading.submissionId,
    supplierId: reading.supplierId,
    receiptNo: reading.receiptNo,
    amountAsRead: reading.amountAsRead,
    bidSecurity: reading.bidSecurity,
    completeness: { result: "pending", missing: [] },
    technical: { result: "pending", items: specs.map((spec) => ({ specId: spec.id, result: "pending" })), version: 0 },
    financial: { corrections: [] },
  }));

  return {
    id: existingIds.has(preferredId) ? newId("bev") : preferredId,
    status: "completeness",
    activityId: opening.activityId,
    activityRef: opening.activityRef,
    projectKey: opening.projectKey,
    title: opening.title,
    officeId: opening.officeId,
    abc: opening.abc,
    modeLabel: opening.modeLabel,
    openedAt: at,
    twgMemberIds: ["u-reyes"],
    twgMembers: TWG_NAMES[opening.projectKey] ?? ["Mark Anthony Reyes (Biomedical Engineer II)"],
    dueAt: due,
    specifications: specs,
    completenessItems: COMPLETENESS_ITEMS,
    bidders,
    documents: [],
    history: [
      {
        id: newId("his"),
        at,
        actorId: user.id,
        actorName: user.name,
        actorRole: user.primaryRole.name,
        action: "Evaluation opened after the authorised bid opening",
        toStatus: "completeness",
        note: `${plural(bidders.length, "bid")} carried over from the Bid Opening record.`,
      },
    ],
    createdAt: at,
    updatedAt: at,
  };
}

/**
 * Recorded follow-ups of an opening transition. In the live system these run
 * inside the same database transaction as the status change.
 */
export function afterOpeningTransition(toStatus: string, context: OpeningEffectContext): string | null {
  const { opening, user } = context;
  const actor = actorOf(user);
  const active = activeSubmissionsOf(context.submissions, opening.activityId);

  if (toStatus === "intake_closed") {
    patchBiddingRecord<BidOpening>(
      "bidOpenings",
      opening.id,
      { receivedCount: active.length },
      actor,
      `Recorded ${plural(active.length, "sealed submission")} at intake closure: ${opening.activityRef}`,
      { historyAction: `Recorded ${plural(active.length, "sealed submission")} at intake closure — now immutable` },
    );

    return `${plural(active.length, "sealed submission")} recorded with the closing time.`;
  }

  if (toStatus === "opened") {
    const readings: OpeningReading[] = active.map((item) => {
      const amount = item.bidAmount ?? unsealAmount(item, opening.abc);

      if (item.sealed || item.status === "submitted") {
        patchBiddingRecord<BidSubmission>(
          "bidSubmissions",
          item.id,
          { status: "opened", sealed: false, bidAmount: amount },
          actor,
          `Opened sealed bid ${item.receiptNo} at the authorised opening`,
          { historyAction: "Opened at the authorised bid opening — amount read and recorded" },
        );
      }

      return {
        submissionId: item.id,
        supplierId: item.supplierId,
        receiptNo: item.receiptNo,
        submittedAt: item.submittedAt,
        bidSecurity: item.bidSecurity,
        amountAsRead: amount,
        documentsCount: item.documentsCount,
      };
    });

    patchBiddingRecord<BidOpening>("bidOpenings", opening.id, { readings, recordVersion: 1, supersessions: [] }, actor, `Bid Opening record created: ${opening.activityRef}`);

    if (!context.evaluations.some((evaluation) => evaluation.activityId === opening.activityId)) {
      const evaluation = newEvaluation(opening, readings, user, new Set(context.evaluations.map((item) => item.id)));
      addBiddingRecord("bidEvaluations", evaluation, actor, `Evaluation opened: ${opening.activityRef}`);
    }

    advanceActivity(context.activities, opening.activityId, "opened", actor, "Bids opened at the authorised bid opening (Bidding & Evaluation)");

    addNotification({
      title: `Evaluation assigned — ${opening.activityRef}`,
      body: `${plural(readings.length, "bid")} opened for ${opening.title}. Record the completeness findings to begin the evaluation.`,
      href: routes.evaluation(opening.activityId),
      tone: "brand",
      module: "bidding",
      recipientRoleCodes: ["twg_evaluator", "bac_secretariat"],
    });

    return `${plural(readings.length, "bid")} read into the Bid Opening record. The evaluation is ready for the completeness check.`;
  }

  if (toStatus === "failed") {
    advanceActivity(context.activities, opening.activityId, "failed", actor, "Failed procurement declared at bid opening — no bids received (Bidding & Evaluation)");

    return "The procurement activity is marked failed; the BAC Secretariat prepares the next procedure.";
  }

  return null;
}
