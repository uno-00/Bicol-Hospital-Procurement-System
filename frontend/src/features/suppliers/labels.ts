import { Award, Bell, BellRing, FileBadge, FileClock, Gavel, Megaphone, MessageSquareText, Receipt, ShieldAlert, UserCheck, Users, type LucideIcon } from "lucide-react";
import type { DocumentState } from "@/mock/modules/suppliers/rules";
import type { BidSubmissionRecord, NoticeKind, ParticipationStatus, SupplierStatus } from "@/mock/modules/suppliers/types";
import { PARTICIPATION_STATES, SUPPLIER_STATES } from "@/mock/modules/suppliers/workflows";
import type { Tone } from "@/mock/types";

export function supplierStatusMeta(status: SupplierStatus): { label: string; tone: Tone } {
  const meta = SUPPLIER_STATES[status];

  return { label: meta?.label ?? status, tone: meta?.tone ?? "neutral" };
}

export const DOCUMENT_STATE_META: Record<DocumentState, { label: string; tone: Tone }> = {
  missing: { label: "Missing", tone: "danger" },
  expired: { label: "Expired", tone: "danger" },
  needs_correction: { label: "Needs correction", tone: "warning" },
  pending: { label: "Awaiting validation", tone: "info" },
  expiring: { label: "Expiring soon", tone: "warning" },
  valid: { label: "Valid", tone: "success" },
};

export const PARTICIPATION_META = Object.fromEntries(
  Object.entries(PARTICIPATION_STATES).map(([status, meta]) => [status, { label: meta.label, tone: meta.tone }]),
) as Record<ParticipationStatus, { label: string; tone: Tone }>;

export const SUBMISSION_META: Record<BidSubmissionRecord["status"], { label: string; tone: Tone }> = {
  submitted: { label: "Sealed", tone: "info" },
  opened: { label: "Opened", tone: "info" },
  responsive: { label: "Responsive", tone: "success" },
  non_responsive: { label: "Non-responsive", tone: "danger" },
  disqualified: { label: "Disqualified", tone: "danger" },
  withdrawn: { label: "Withdrawn", tone: "neutral" },
};

export const NOTICE_META: Record<NoticeKind, { label: string; icon: LucideIcon }> = {
  bid_bulletin: { label: "Bid bulletin", icon: Megaphone },
  clarification: { label: "Clarification", icon: MessageSquareText },
  noa: { label: "Notice of Award", icon: Award },
  award_result: { label: "Award result", icon: Gavel },
  registration: { label: "Registration", icon: UserCheck },
  document: { label: "Documents", icon: FileClock },
  participation: { label: "Participation", icon: Users },
  post_qualification: { label: "Post-qualification", icon: FileBadge },
  opening: { label: "Bid opening", icon: BellRing },
  opportunity: { label: "New opportunity", icon: Bell },
  eligibility: { label: "Eligibility", icon: ShieldAlert },
  receipt: { label: "Bid receipt", icon: Receipt },
};

/** 3f9a1c0b7e2d…9b8c7a6f */
export function shortHash(hash: string | undefined): string {
  if (!hash) {
    return "—";
  }

  return hash.length > 24 ? `${hash.slice(0, 12)}…${hash.slice(-8)}` : hash;
}

/** Five-point ratings rendered as a label, e.g. "4.6 / 5". */
/** City and province, leaving out whichever the supplier has not given. */
export function supplierPlace(profile: { city?: string; province?: string }): string {
  return [profile.city, profile.province].filter((part) => part && part !== "—").join(", ") || "—";
}

/** The scale comes from the configured rating method in connected mode; the sample data rates out of 5. */
export function ratingLabel(value: number, scaleMax = 5): string {
  return `${value.toFixed(1)} / ${scaleMax}`;
}
