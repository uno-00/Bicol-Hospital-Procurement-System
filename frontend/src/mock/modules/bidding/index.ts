import { routes } from "@/config/routes";
import { supplierName } from "@/mock/directory";
import { defineSource, type MockModule } from "@/mock/module-types";
import { officeName } from "@/mock/people";
import { PROTEST_KIND_LABELS } from "./constants";
import { BID_EVALUATIONS, BID_OPENINGS, BID_PROTESTS, BID_SUBMISSIONS, BIDDING_AUDIT, BIDDING_NOTIFICATIONS, POST_QUALIFICATIONS } from "./data";
import type { BidEvaluation, BidOpening, BidProtest, BidSubmission, PostQualification } from "./types";
import { evaluationWorkflow, openingWorkflow, postQualWorkflow, protestWorkflow, submissionWorkflow } from "./workflows";

/**
 * Bidding & Evaluation: sealed submissions, bid opening, evaluation, abstract,
 * ranking, post-qualification and protests (Phase 3B).
 */
export const biddingModule: MockModule = {
  id: "bidding",
  label: "Bidding",
  seed: {
    collections: {
      bidSubmissions: BID_SUBMISSIONS,
      bidOpenings: BID_OPENINGS,
      bidEvaluations: BID_EVALUATIONS,
      postQualifications: POST_QUALIFICATIONS,
      bidProtests: BID_PROTESTS,
    },
    notifications: BIDDING_NOTIFICATIONS,
    audit: BIDDING_AUDIT,
  },
  sources: [
    defineSource<BidOpening>({
      collection: "bidOpenings",
      entityLabel: "Bid opening",
      moduleLabel: "Bidding",
      viewPermission: "bidding.opportunity.view",
      workflow: openingWorkflow,
      title: (record) => `Bid opening — ${record.title}`,
      reference: (record) => record.activityRef,
      href: (record) => routes.bidOpening(record.activityId),
      searchText: (record) => `${record.modeLabel} ${officeName(record.officeId)} bid opening sealed`,
    }),
    defineSource<BidEvaluation>({
      collection: "bidEvaluations",
      entityLabel: "Bid evaluation",
      moduleLabel: "Bidding",
      viewPermission: "bidding.evaluation.view",
      workflow: evaluationWorkflow,
      title: (record) => `Evaluation — ${record.title}`,
      reference: (record) => record.activityRef,
      href: (record) => routes.evaluation(record.activityId),
      searchText: (record) => `${record.abstractNo ?? ""} ${record.bidders.map((bidder) => supplierName(bidder.supplierId)).join(" ")} evaluation abstract ranking`,
    }),
    defineSource<PostQualification>({
      collection: "postQualifications",
      entityLabel: "Post-qualification",
      moduleLabel: "Bidding",
      viewPermission: "bidding.evaluation.view",
      workflow: postQualWorkflow,
      title: (record) => `Post-qualification — ${supplierName(record.supplierId)} (rank ${record.rank})`,
      reference: (record) => record.activityRef,
      href: (record) => `${routes.evaluation(record.activityId)}?tab=postqual`,
      searchText: (record) => `${record.title} post-qualification`,
    }),
    defineSource<BidProtest>({
      collection: "bidProtests",
      entityLabel: "Protest / MR",
      moduleLabel: "Bidding",
      viewPermission: "bidding.evaluation.view",
      workflow: protestWorkflow,
      title: (record) => `${PROTEST_KIND_LABELS[record.kind]} — ${supplierName(record.supplierId)}`,
      reference: (record) => record.referenceNo,
      href: (record) => `${routes.protests}?id=${record.id}`,
      searchText: (record) => `${record.activityRef} ${record.title} ${record.contestedDecision}`,
    }),
    defineSource<BidSubmission>({
      collection: "bidSubmissions",
      entityLabel: "Bid submission",
      moduleLabel: "Bidding",
      viewPermission: "bidding.submission.view_metadata",
      workflow: submissionWorkflow,
      // Metadata only: never the amount.
      title: (record) => `Bid submission — ${supplierName(record.supplierId)}`,
      reference: (record) => record.receiptNo,
      href: (record) => routes.bidOpening(record.activityId),
      searchText: (record) => `${record.activityId} ${record.receiptHash.slice(0, 12)}`,
    }),
  ],
};
