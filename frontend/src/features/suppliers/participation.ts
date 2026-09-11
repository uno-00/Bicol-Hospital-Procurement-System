import type { BidSubmissionRecord, ParticipationStatus, SupplierParticipation } from "@/mock/modules/suppliers/types";

/**
 * Participation status as the supplier and staff see it, combining the
 * participation record with the Bidding module's submission (when present).
 */
export function effectiveParticipationStatus(participation: SupplierParticipation, submission: BidSubmissionRecord | undefined): ParticipationStatus {
  if (!submission) {
    return participation.status;
  }

  if (submission.status === "disqualified" && participation.status !== "awarded") {
    return "disqualified";
  }

  if ((participation.status === "joined" || participation.status === "submitted") && ["opened", "responsive", "non_responsive"].includes(submission.status)) {
    return "opened";
  }

  if (participation.status === "joined" && submission.status === "submitted") {
    return "submitted";
  }

  return participation.status;
}
