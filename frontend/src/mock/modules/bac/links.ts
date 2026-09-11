import { routes } from "@/config/routes";

/** Deep links into the BAC screens (drawers are opened by query string). */

export type CommitteeTab = "bac" | "twg" | "assignments";

export function committeeTabHref(tab: CommitteeTab): string {
  return `${routes.bacCommittees}?tab=${tab}`;
}

export function assignmentHref(assignmentId: string): string {
  return `${routes.bacCommittees}?tab=assignments&assignment=${encodeURIComponent(assignmentId)}`;
}

export function meetingHref(meetingId: string): string {
  return `${routes.bacMeetings}?meeting=${encodeURIComponent(meetingId)}`;
}
