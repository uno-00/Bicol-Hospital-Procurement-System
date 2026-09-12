import type { Tone } from "@/mock/types";
import type { AttendeeKind, CommitteeKind, DeclarationStatus, MeetingType, MemberRole, ResolutionType } from "./types";

/** Display labels shared by the BAC & MYCA seed data and screens. */

export const BAC_COMMITTEE_ID = "bac-gs";

/** Demo account of the Head of the Procuring Entity, for the approval block on printed resolutions. */
export const HOPE_USER_ID = "u-lim";

export const BRHMC_CITY = "Legazpi City";

/** Committee roles are categories, so they carry no status colour. */
export const MEMBER_ROLE_META: Record<MemberRole, { label: string; tone: Tone; order: number }> = {
  chairperson: { label: "Chairperson", tone: "neutral", order: 1 },
  vice_chairperson: { label: "Vice-Chairperson", tone: "neutral", order: 2 },
  member: { label: "Member", tone: "neutral", order: 3 },
  provisional_member: { label: "Provisional member", tone: "neutral", order: 4 },
  secretariat_head: { label: "Head, BAC Secretariat", tone: "neutral", order: 5 },
  secretariat_member: { label: "BAC Secretariat", tone: "neutral", order: 6 },
  twg_head: { label: "TWG Head", tone: "neutral", order: 1 },
  twg_member: { label: "TWG Member", tone: "neutral", order: 2 },
};

export const ROLE_OPTIONS: Record<CommitteeKind, MemberRole[]> = {
  bac: ["chairperson", "vice_chairperson", "member", "provisional_member", "secretariat_head", "secretariat_member"],
  twg: ["twg_head", "twg_member", "provisional_member"],
};

const VOTING_ROLES = new Set<MemberRole>(["chairperson", "vice_chairperson", "member", "provisional_member"]);

/** Only BAC members vote; the Secretariat and TWG members do not. */
export function isVotingRole(role: MemberRole, kind: CommitteeKind): boolean {
  return kind === "bac" && VOTING_ROLES.has(role);
}

/** Meeting types are categories, so they carry no status colour. */
export const MEETING_TYPE_META: Record<MeetingType, { label: string; tone: Tone }> = {
  regular: { label: "Regular meeting", tone: "neutral" },
  special: { label: "Special meeting", tone: "neutral" },
  pre_procurement: { label: "Pre-procurement conference", tone: "neutral" },
  pre_bid: { label: "Pre-bid conference", tone: "neutral" },
  bid_opening: { label: "Bid opening", tone: "neutral" },
  evaluation: { label: "Evaluation", tone: "neutral" },
  post_qualification: { label: "Post-qualification review", tone: "neutral" },
  mode_decision: { label: "Mode decision session", tone: "neutral" },
};

export const ATTENDEE_KIND_LABELS: Record<AttendeeKind, string> = {
  member: "BAC members",
  secretariat: "BAC Secretariat",
  twg: "Technical Working Group",
  observer: "Observers",
  resource: "Resource persons",
};

/** Resolution types are categories, so they carry no status colour. */
export const RESOLUTION_TYPE_META: Record<ResolutionType, { label: string; tone: Tone }> = {
  recommend_award: { label: "Recommendation of award", tone: "neutral" },
  declare_failure: { label: "Declaration of failure", tone: "neutral" },
  postqual_result: { label: "Post-qualification result", tone: "neutral" },
  recommend_mode: { label: "Mode of procurement", tone: "neutral" },
  bidding_documents: { label: "Bidding documents", tone: "neutral" },
  other: { label: "Other BAC matter", tone: "neutral" },
};

export const DECLARATION_META: Record<DeclarationStatus, { label: string; tone: Tone }> = {
  pending: { label: "Declaration pending", tone: "info" },
  no_conflict: { label: "No conflict declared", tone: "success" },
  conflict: { label: "Conflict declared", tone: "danger" },
};

export const PROCUREMENT_MODES = [
  "Competitive Bidding",
  "Limited Source Bidding",
  "Direct Contracting",
  "Direct Acquisition",
  "Repeat Order",
  "Negotiated — Small Value Procurement",
  "Negotiated — Emergency Cases",
  "Direct Sales",
];

export const MEETING_VENUES = [
  "BAC Conference Room, 2F Administrative Building",
  "OMCC Conference Room, 3F Administrative Building",
  "Hybrid — BAC Conference Room and video conference",
  "Bid Opening Hall, Ground Floor, Administrative Building",
];

export const MYCA_FUND_SOURCES = [
  "GAA 2026 — Capital Outlay",
  "GAA 2026 — Maintenance and Other Operating Expenses",
  "Retained Hospital Income 2026",
  "GAA 2027 — Capital Outlay (proposed)",
  "GAA 2027 — Maintenance and Other Operating Expenses (proposed)",
  "GAA 2028 — Capital Outlay (proposed)",
  "GAA 2028 — Maintenance and Other Operating Expenses (proposed)",
];

export const MYCA_ISSUERS = ["Department of Budget and Management — Central Office", "Department of Budget and Management — Regional Office V"];
