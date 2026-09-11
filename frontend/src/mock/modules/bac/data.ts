import { routes } from "@/config/routes";
import type { AuditEvent, NotificationItem } from "@/mock/types";
import { assignmentHref, meetingHref } from "./links";

export { BAC_COMMITTEES, TWG_ASSIGNMENTS } from "./data-committees";
export { BAC_MEETINGS } from "./data-meetings";
export { BAC_RESOLUTIONS } from "./data-resolutions";
export { MYCA_REQUESTS } from "./data-myca";

/** Seed notifications and audit events of the BAC & MYCA module. */

export const BAC_NOTIFICATIONS: NotificationItem[] = [
  {
    id: "ntf-bac-mtg-040",
    at: "2026-09-11T07:30:00+08:00",
    title: "BAC meeting today at 2:00 PM",
    body: "TWG technical evaluation report — Automated Hematology Analyzer (BRHMC-CB-2026-012), BAC Conference Room.",
    href: meetingHref("mtg-2026-040"),
    tone: "info",
    module: "bac",
    recipientRoleCodes: ["bac_chair", "bac_member", "bac_secretariat", "twg_evaluator"],
    readBy: [],
  },
  {
    id: "ntf-bac-res-121",
    at: "2026-09-10T16:10:00+08:00",
    title: "BAC Resolution No. 2026-121 awaiting your approval",
    body: "Recommending Competitive Bidding for the Hemodialysis Machines with Water Treatment System (BRHMC-CB-2026-018). Submitted by Carmela De Guzman.",
    href: routes.bacResolution("res-2026-121"),
    tone: "warning",
    module: "bac",
    recipientRoleCodes: ["bac_chair"],
    readBy: [],
  },
  {
    id: "ntf-bac-min-039",
    at: "2026-09-10T16:25:00+08:00",
    title: "Minutes ready for approval",
    body: "Post-qualification review of the second-ranked bidder, Hospital Linen and Patient Gowns — meeting of 10 Sep 2026.",
    href: meetingHref("mtg-2026-039"),
    tone: "warning",
    module: "bac",
    recipientRoleCodes: ["bac_chair"],
    readBy: [],
  },
  {
    id: "ntf-bac-coi-017",
    at: "2026-09-09T14:00:00+08:00",
    title: "Conflict of interest declared — TWG for Air-Conditioning Units",
    body: "Engr. Lorna Dimaano declared a conflict. Designate a replacement before confirming the TWG assignment.",
    href: assignmentHref("twa-2026-017"),
    tone: "danger",
    module: "bac",
    recipientRoleCodes: ["bac_secretariat"],
    readBy: [],
  },
  {
    id: "ntf-bac-prebid-043",
    at: "2026-09-09T11:00:00+08:00",
    title: "Pre-bid conference on 17 Sep 2026",
    body: "Type II Patient Transport Ambulance (BRHMC-CB-2026-016), 9:00 AM, hybrid.",
    href: meetingHref("mtg-2026-043"),
    tone: "info",
    module: "bac",
    recipientRoleCodes: ["bac_chair", "bac_member", "observer"],
    readBy: [],
  },
  {
    id: "ntf-bac-res-119",
    at: "2026-09-07T10:40:00+08:00",
    title: "BAC Resolution No. 2026-119 returned for revision",
    body: "Attach the TWG review of the revised mattress specifications and confirm the ABC before resubmitting.",
    href: routes.bacResolution("res-2026-119"),
    tone: "warning",
    module: "bac",
    recipientRoleCodes: ["bac_secretariat", "bac_member"],
    readBy: [],
  },
  {
    id: "ntf-bac-coi-015",
    at: "2026-08-31T15:30:00+08:00",
    title: "Your conflict-of-interest declaration is needed",
    body: "You were assigned to the TWG for the Digital Radiography System Upgrade (BRHMC-CB-2026-015). Sign your declaration so the TWG can start.",
    href: assignmentHref("twa-2026-015"),
    tone: "brand",
    module: "bac",
    recipientUserIds: ["u-reyes"],
    readBy: [],
  },
  {
    id: "ntf-myca-005",
    at: "2026-09-08T14:45:00+08:00",
    title: "MYCA request awaiting your endorsement",
    body: "MYCA-2026-005 — CT Scanner Replacement (128-Slice), FY 2028–2029, from the Department of Radiology.",
    href: routes.mycaRequest("myca-2026-005"),
    tone: "warning",
    module: "myca",
    recipientUserIds: ["u-castillo"],
    readBy: [],
  },
  {
    id: "ntf-myca-004",
    at: "2026-09-05T10:10:00+08:00",
    title: "MYCA request returned for correction",
    body: "MYCA-2026-004 — Hospital Linen Rental and Laundry Services. See the reason recorded by the Chief Nurse.",
    href: routes.mycaRequest("myca-2026-004"),
    tone: "warning",
    module: "myca",
    recipientUserIds: ["u-umali"],
    readBy: [],
  },
  {
    id: "ntf-myca-003",
    at: "2026-08-28T11:00:00+08:00",
    title: "MYCA request endorsed — record the DBM issuance when received",
    body: "MYCA-2026-003 — Nurse Call and Patient Monitoring Network Upgrade, FY 2027–2028.",
    href: routes.mycaRequest("myca-2026-003"),
    tone: "brand",
    module: "myca",
    recipientRoleCodes: ["budget_officer"],
    readBy: [],
  },
];

function audit(id: string, at: string, actorId: string, actorName: string, action: string, entityType: string, entityId: string, entityLabel: string, summary: string, reason?: string): AuditEvent {
  return { id, at, actorId, actorName, action, entityType, entityId, entityLabel, officeId: entityType === "mycaRequests" ? undefined : "off-bac", summary, reason, ipAddress: "10.20.4.31" };
}

export const BAC_AUDIT: AuditEvent[] = [
  audit("aud-bac-01", "2026-04-01T09:15:00+08:00", "u-deguzman", "Carmela De Guzman", "bacCommittees.updated", "bacCommittees", "bac-gs", "BAC-GS", "Composition changed — Office Order No. 2026-021"),
  audit("aud-bac-02", "2026-09-03T08:50:00+08:00", "u-bautista", "Dr. Eduardo Bautista", "bac.resolution.approve", "bacResolutions", "res-2026-118", "BAC Res. No. 2026-118", "Approve resolution: BAC Res. No. 2026-118"),
  audit(
    "aud-bac-03",
    "2026-09-07T10:40:00+08:00",
    "u-bautista",
    "Dr. Eduardo Bautista",
    "bac.resolution.return",
    "bacResolutions",
    "res-2026-119",
    "BAC Res. No. 2026-119",
    "Return for revision: BAC Res. No. 2026-119",
    "Attach the TWG's review of the revised mattress specifications and state whether the ABC remains ₱5,400,000.00 under the Final APP 2026 before this is approved.",
  ),
  audit("aud-bac-04", "2026-09-07T17:00:00+08:00", "u-deguzman", "Carmela De Guzman", "bac.meeting.cancel", "bacMeetings", "mtg-2026-038", "BAC-MTG-2026-038", "Cancel meeting: BAC-MTG-2026-038"),
  audit("aud-bac-05", "2026-09-09T14:00:00+08:00", "u-deguzman", "Carmela De Guzman", "twgAssignments.updated", "twgAssignments", "twa-2026-017", "TWG-2026-017", "Conflict of interest declared — Engr. Lorna Dimaano"),
  audit("aud-bac-06", "2026-09-10T16:25:00+08:00", "u-deguzman", "Carmela De Guzman", "bac.meeting.submit_minutes", "bacMeetings", "mtg-2026-039", "BAC-MTG-2026-039", "Submit minutes for approval: BAC-MTG-2026-039"),
  audit("aud-bac-07", "2026-09-10T16:10:00+08:00", "u-deguzman", "Carmela De Guzman", "bac.resolution.submit", "bacResolutions", "res-2026-121", "BAC Res. No. 2026-121", "Submit for approval: BAC Res. No. 2026-121"),
  audit("aud-myca-01", "2026-07-24T09:45:00+08:00", "u-ramos", "Joselito Ramos", "myca.request.record_issuance", "mycaRequests", "myca-2026-002", "MYCA-2026-002", "Record MYCA issuance: MYCA-2026-002"),
  audit(
    "aud-myca-02",
    "2026-09-05T10:10:00+08:00",
    "u-banez",
    "Leonora Bañez, RN",
    "myca.request.return",
    "mycaRequests",
    "myca-2026-004",
    "MYCA-2026-004",
    "Return for correction: MYCA-2026-004",
    "Attach the market study of linen rental rates and the approved FY 2027 PPMP line, and explain how the service covers the new 50-bed annex from 2028.",
  ),
  audit("aud-myca-03", "2026-09-08T14:45:00+08:00", "u-morales", "Dr. Joel Morales", "myca.request.submit", "mycaRequests", "myca-2026-005", "MYCA-2026-005", "Submit for endorsement: MYCA-2026-005"),
];
