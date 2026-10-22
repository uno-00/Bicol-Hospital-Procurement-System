import { spineByActivity } from "@/mock/spine";
import type { BidSubmissionRecord, SupplierNotice, SupplierParticipation } from "@/mock/modules/suppliers/types";
import type { Tone } from "@/mock/types";
import { PARTICIPATION_META, SUBMISSION_META } from "./labels";

export interface ReceiptRow {
  key: string;
  activityId: string;
  activityRef: string;
  title: string;
  submittedAt: string;
  receiptNo: string;
  receiptHash?: string;
  statusLabel: string;
  statusTone: Tone;
  sealed: boolean;
  bidSecurity?: { form: string; amount: string } | null;
  documentsCount?: number;
  bidAmount?: string;
  outcome?: string;
  openingAt?: string;
  submission?: BidSubmissionRecord;
  participation?: SupplierParticipation;
}

const DECIDED = new Set(["awarded", "not_awarded", "disqualified"]);

/**
 * The supplier's own bid receipts: portal submissions recorded in the Bidding
 * module's bidSubmissions, plus earlier bids recorded on participation records.
 */
export function receiptsForSupplier(submissions: BidSubmissionRecord[], participations: SupplierParticipation[], supplierId: string): ReceiptRow[] {
  const mine = participations.filter((participation) => participation.supplierId === supplierId);
  const rows: ReceiptRow[] = [];

  for (const submission of submissions.filter((candidate) => candidate.supplierId === supplierId)) {
    const participation = mine.find((candidate) => candidate.activityId === submission.activityId);
    const project = spineByActivity(submission.activityId);
    const decided = participation && DECIDED.has(participation.status) && submission.status !== "withdrawn";
    const meta = decided && participation ? PARTICIPATION_META[participation.status] : SUBMISSION_META[submission.status];

    rows.push({
      key: submission.id,
      activityId: submission.activityId,
      activityRef: submission.activityRef ?? project?.activityRef ?? participation?.activityRef ?? submission.activityId,
      title: project?.title ?? participation?.activityTitle ?? submission.activityId,
      submittedAt: submission.submittedAt,
      receiptNo: submission.receiptNo,
      receiptHash: submission.receiptHash,
      statusLabel: meta.label,
      statusTone: meta.tone,
      sealed: submission.sealed && submission.status === "submitted",
      bidSecurity: submission.bidSecurity,
      documentsCount: submission.documentsCount,
      bidAmount: submission.sealed ? undefined : submission.bidAmount,
      outcome: submission.status === "withdrawn" ? "Withdrawn before the deadline; returned unopened." : participation?.outcome,
      openingAt: project?.keyDates.opening,
      submission,
      participation,
    });
  }

  for (const participation of mine) {
    if (!participation.receiptNo || rows.some((row) => row.receiptNo === participation.receiptNo)) {
      continue;
    }

    const project = spineByActivity(participation.activityId);
    const sealed = participation.status === "submitted";
    const meta = sealed ? SUBMISSION_META.submitted : participation.status === "opened" ? SUBMISSION_META.opened : PARTICIPATION_META[participation.status];

    rows.push({
      key: participation.id,
      activityId: participation.activityId,
      activityRef: participation.activityRef,
      title: project?.title ?? participation.activityTitle ?? participation.activityRef,
      submittedAt: participation.submittedAt ?? participation.joinedAt,
      receiptNo: participation.receiptNo,
      receiptHash: participation.receiptHash,
      statusLabel: meta.label,
      statusTone: meta.tone,
      sealed,
      outcome: participation.outcome,
      openingAt: project?.keyDates.opening,
      participation,
    });
  }

  return rows.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

/** Notices addressed to the supplier, to participants of its opportunities, or to every registered supplier. */
export function noticesForSupplier(notices: SupplierNotice[], participations: SupplierParticipation[], supplierId: string): SupplierNotice[] {
  const activities = new Set(participations.filter((participation) => participation.supplierId === supplierId).map((participation) => participation.activityId));

  return notices
    .filter(
      (notice) =>
        notice.audience === "all_registered" ||
        (notice.audience === "supplier" && notice.supplierId === supplierId) ||
        (notice.audience === "participants" && notice.activityId !== undefined && activities.has(notice.activityId)),
    )
    .sort((a, b) => b.sentAt.localeCompare(a.sentAt));
}
