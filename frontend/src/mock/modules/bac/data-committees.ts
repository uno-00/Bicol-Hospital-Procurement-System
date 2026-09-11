import { documentRef, historyEntry } from "@/mock/seed-helpers";
import { SPINE_BY_KEY, type SpineProject } from "@/mock/spine";
import type { BacCommittee, CommitteeMember, TwgAssignment, TwgAssignmentMember } from "./types";

/**
 * Committees, composition history and TWG assignments. All people without a
 * demo account are fictional.
 */

export function spineProject(key: string): SpineProject {
  const project = SPINE_BY_KEY.get(key);

  if (!project) {
    throw new Error(`Unknown SPINE project ${key}`);
  }

  return project;
}

const DEGUZMAN = "Carmela De Guzman";

/* ---------------------------- BAC for Goods and Services ---------------------------- */

const BAC_2026_JAN: CommitteeMember[] = [
  { key: "mem-bautista", userId: "u-bautista", name: "Dr. Eduardo Bautista", position: "Medical Specialist IV, Department of Family and Community Medicine", role: "chairperson", voting: true, since: "2026-01-02" },
  { key: "mem-navarro", userId: "u-navarro", name: "Engr. Patricia Navarro", position: "Engineer IV, Engineering and Facilities Management Section", role: "vice_chairperson", voting: true, since: "2026-01-02" },
  { key: "mem-esguerra", name: "Dr. Mariano Esguerra", position: "Medical Specialist III, Department of Surgery", role: "member", voting: true, since: "2026-01-02" },
  { key: "mem-ebio", name: "Rosalinda Ebio, CPA", position: "Administrative Officer V, Finance Service", role: "member", voting: true, since: "2026-01-02" },
  { key: "mem-llamas", name: "Corazon Llamas, RN", position: "Nurse VI, Nursing Service", role: "member", voting: true, since: "2026-01-02" },
  { key: "mem-deguzman", userId: "u-deguzman", name: DEGUZMAN, position: "Administrative Officer V, Head of the BAC Secretariat", role: "secretariat_head", voting: false, since: "2026-01-02" },
  { key: "mem-bellen", name: "Joy Bellen", position: "Administrative Assistant III, BAC Secretariat", role: "secretariat_member", voting: false, since: "2026-01-02" },
];

const BAC_2026_APR: CommitteeMember[] = BAC_2026_JAN.map((member) =>
  member.key === "mem-llamas"
    ? { key: "mem-sarmiento", name: "Nelia Sarmiento, RN", position: "Nurse V, Nursing Service", role: "member", voting: true, since: "2026-04-01" }
    : member,
);

const BAC_GS: BacCommittee = {
  id: "bac-gs",
  status: "active",
  code: "BAC-GS",
  name: "Bids and Awards Committee for Goods and Services",
  shortName: "BAC (Goods & Services)",
  kind: "bac",
  mandate:
    "Conducts pre-procurement and pre-bid conferences, determines eligibility, receives and opens bids, evaluates and post-qualifies, and recommends the award of contracts for goods and services to the Head of the Procuring Entity.",
  officeId: "off-bac",
  versions: [
    {
      version: 1,
      officeOrderNo: "2025-118",
      effectiveFrom: "2026-01-02",
      effectiveTo: "2026-03-31",
      members: BAC_2026_JAN,
      reason: "Reconstitution of the BAC for calendar year 2026 by the Head of the Procuring Entity.",
      recordedById: "u-deguzman",
      recordedByName: DEGUZMAN,
      recordedAt: "2026-01-05T10:00:00+08:00",
    },
    {
      version: 2,
      officeOrderNo: "2026-021",
      effectiveFrom: "2026-04-01",
      effectiveTo: null,
      members: BAC_2026_APR,
      reason: "Compulsory retirement of Corazon Llamas, RN on 31 March 2026. Nelia Sarmiento, RN designated as regular member.",
      recordedById: "u-deguzman",
      recordedByName: DEGUZMAN,
      recordedAt: "2026-04-01T09:15:00+08:00",
    },
  ],
  documents: [
    documentRef("doc-bac-oo-2025-118", "Office Order No. 2025-118 — Reconstitution of the BAC for CY 2026.pdf", "Office Order", "2026-01-05T09:40:00+08:00", DEGUZMAN, { status: "superseded", sizeKb: 312 }),
    documentRef("doc-bac-oo-2026-021", "Office Order No. 2026-021 — Designation of BAC Member.pdf", "Office Order", "2026-04-01T09:05:00+08:00", DEGUZMAN, { sizeKb: 204 }),
  ],
  history: [
    historyEntry("his-bac-gs-1", "2026-01-05T10:00:00+08:00", "u-deguzman", "Committee constituted — Office Order No. 2025-118", { code: "constitute" }),
    historyEntry("his-bac-gs-2", "2026-04-01T09:15:00+08:00", "u-deguzman", "Composition changed — Office Order No. 2026-021", {
      code: "change_composition",
      reason: "Compulsory retirement of Corazon Llamas, RN on 31 March 2026. Nelia Sarmiento, RN designated as regular member.",
    }),
  ],
  createdAt: "2026-01-05T10:00:00+08:00",
  updatedAt: "2026-04-01T09:15:00+08:00",
};

/* ---------------------------- Technical Working Groups ---------------------------- */

function twg(id: string, code: string, name: string, shortName: string, mandate: string, officeOrderNo: string, members: CommitteeMember[]): BacCommittee {
  return {
    id,
    status: "active",
    code,
    name,
    shortName,
    kind: "twg",
    mandate,
    parentCommitteeId: "bac-gs",
    officeId: "off-bac",
    versions: [
      {
        version: 1,
        officeOrderNo,
        effectiveFrom: "2026-01-15",
        effectiveTo: null,
        members,
        reason: "Creation of the Technical Working Group for CY 2026 upon recommendation of the BAC.",
        recordedById: "u-deguzman",
        recordedByName: DEGUZMAN,
        recordedAt: "2026-01-15T14:00:00+08:00",
      },
    ],
    documents: [documentRef(`doc-${id}-oo`, `Office Order No. ${officeOrderNo} — ${name}.pdf`, "Office Order", "2026-01-15T13:40:00+08:00", DEGUZMAN, { sizeKb: 188 })],
    history: [historyEntry(`his-${id}-1`, "2026-01-15T14:00:00+08:00", "u-deguzman", `Committee constituted — Office Order No. ${officeOrderNo}`, { code: "constitute" })],
    createdAt: "2026-01-15T14:00:00+08:00",
    updatedAt: "2026-01-15T14:00:00+08:00",
  };
}

const TWG_MEDEQ = twg(
  "twg-medeq",
  "TWG-ME",
  "Technical Working Group — Medical Equipment",
  "TWG Medical Equipment",
  "Technical support to the BAC for medical, laboratory and imaging equipment: specifications review, market scoping, evaluation and post-qualification.",
  "2026-004",
  [
    { key: "twg-reyes", userId: "u-reyes", name: "Mark Anthony Reyes", position: "Biomedical Engineer II, Engineering and Facilities Management Section", role: "twg_head", voting: false, since: "2026-01-15" },
    { key: "twg-oliveros", name: "Dr. Katrina Oliveros", position: "Medical Specialist II, Department of Internal Medicine", role: "twg_member", voting: false, since: "2026-01-15" },
    { key: "twg-salcedo", name: "Dr. Arvin Salcedo", position: "Medical Specialist II, Department of Radiology", role: "twg_member", voting: false, since: "2026-01-15" },
  ],
);

const TWG_FACILITIES = twg(
  "twg-facilities",
  "TWG-FI",
  "Technical Working Group — Facilities and Infrastructure",
  "TWG Facilities",
  "Technical support for building systems, air-conditioning, electrical and facility equipment procurements, including site inspection during post-qualification.",
  "2026-005",
  [
    { key: "twg-robles", name: "Engr. Dante Robles", position: "Engineer IV, Head of the Engineering and Facilities Management Section", role: "twg_head", voting: false, since: "2026-01-15" },
    { key: "twg-dimaano", name: "Engr. Lorna Dimaano", position: "Engineer II, Engineering and Facilities Management Section", role: "twg_member", voting: false, since: "2026-01-15" },
    { key: "twg-buenaflor", name: "Arch. Jericho Buenaflor", position: "Architect II, Engineering and Facilities Management Section", role: "twg_member", voting: false, since: "2026-01-15" },
  ],
);

const TWG_SUPPLIES = twg(
  "twg-supplies",
  "TWG-SG",
  "Technical Working Group — Supplies and General Goods",
  "TWG Supplies",
  "Technical support for medical and surgical supplies, linen, PPE and general goods: inspection of items submitted with bids, specifications compliance and post-qualification.",
  "2026-006",
  [
    { key: "twg-rosales", name: "Evangeline Rosales", position: "Supply Officer IV, Supply and Property Management Unit", role: "twg_head", voting: false, since: "2026-01-15" },
    { key: "twg-paderna", name: "Jocelyn Paderna, RN", position: "Nurse IV, Central Sterile Supply Section", role: "twg_member", voting: false, since: "2026-01-15" },
    { key: "twg-aguilar", name: "Ramon Aguilar", position: "Administrative Officer III, Procurement Unit", role: "twg_member", voting: false, since: "2026-01-15" },
  ],
);

export const BAC_COMMITTEES: BacCommittee[] = [BAC_GS, TWG_MEDEQ, TWG_FACILITIES, TWG_SUPPLIES];

/* ---------------------------- TWG assignments ---------------------------- */

function signed(at: string, recordedByName: string, selfDeclared: boolean): TwgAssignmentMember["declaration"] {
  return { status: "no_conflict", at, recordedByName, selfDeclared };
}

const PENDING: TwgAssignmentMember["declaration"] = { status: "pending" };

const HEMA = spineProject("hema");
const DR = spineProject("dr");
const LINEN = spineProject("linen");
const AIRCON = spineProject("aircon");
const CTMAINT = spineProject("ctmaint");

export const TWG_ASSIGNMENTS: TwgAssignment[] = [
  {
    id: "twa-2026-012",
    number: "TWG-2026-012",
    status: "active",
    activityId: HEMA.activityId ?? "act-2026-012",
    activityRef: HEMA.activityRef ?? "BRHMC-CB-2026-012",
    activityTitle: HEMA.title,
    committeeId: "twg-medeq",
    scope: ["Technical specifications review", "Eligibility and completeness check", "Technical evaluation", "Post-qualification"],
    members: [
      { key: "twg-reyes", userId: "u-reyes", name: "Mark Anthony Reyes", position: "Biomedical Engineer II", role: "twg_head", declaration: signed("2026-08-12T10:05:00+08:00", "Mark Anthony Reyes", true) },
      { key: "twg-oliveros", name: "Dr. Katrina Oliveros", position: "Medical Specialist II, Internal Medicine", role: "twg_member", declaration: signed("2026-08-12T15:20:00+08:00", DEGUZMAN, false) },
      { key: "prov-villanueva", userId: "u-villanueva", name: "Dr. Andrea Villanueva", position: "Pathologist II (end-user representative)", role: "provisional_member", declaration: signed("2026-08-13T08:40:00+08:00", "Dr. Andrea Villanueva", true) },
    ],
    assignedById: "u-deguzman",
    assignedByName: DEGUZMAN,
    assignedAt: "2026-08-11T14:10:00+08:00",
    remarks: "End-user representative from Pathology joins as provisional member for the technical evaluation of analyzer performance.",
    officeId: "off-bac",
    history: [
      historyEntry("his-twa12-1", "2026-08-11T14:10:00+08:00", "u-deguzman", "TWG assigned to the activity", { code: "assign", to: "pending_coi" }),
      historyEntry("his-twa12-2", "2026-08-12T10:05:00+08:00", "u-reyes", "Declaration signed — Mark Anthony Reyes", { code: "declare" }),
      historyEntry("his-twa12-3", "2026-08-12T15:20:00+08:00", "u-deguzman", "Signed declaration recorded — Dr. Katrina Oliveros", { code: "record_declaration" }),
      historyEntry("his-twa12-4", "2026-08-13T08:40:00+08:00", "u-villanueva", "Declaration signed — Dr. Andrea Villanueva", { code: "declare" }),
      historyEntry("his-twa12-5", "2026-08-14T09:00:00+08:00", "u-deguzman", "Confirm assignment", { code: "confirm", from: "pending_coi", to: "active" }),
    ],
    createdAt: "2026-08-11T14:10:00+08:00",
    updatedAt: "2026-08-14T09:00:00+08:00",
  },
  {
    id: "twa-2026-015",
    number: "TWG-2026-015",
    status: "pending_coi",
    activityId: DR.activityId ?? "act-2026-015",
    activityRef: DR.activityRef ?? "BRHMC-CB-2026-015",
    activityTitle: DR.title,
    committeeId: "twg-medeq",
    scope: ["Technical specifications review", "Eligibility and completeness check", "Technical evaluation", "Financial evaluation", "Post-qualification"],
    members: [
      { key: "twg-reyes", userId: "u-reyes", name: "Mark Anthony Reyes", position: "Biomedical Engineer II", role: "twg_head", declaration: PENDING },
      { key: "twg-salcedo", name: "Dr. Arvin Salcedo", position: "Medical Specialist II, Radiology", role: "twg_member", declaration: signed("2026-09-01T11:30:00+08:00", DEGUZMAN, false) },
      { key: "prov-morales", userId: "u-morales", name: "Dr. Joel Morales", position: "Radiologist III (end-user representative)", role: "provisional_member", declaration: signed("2026-09-01T16:05:00+08:00", "Dr. Joel Morales", true) },
    ],
    assignedById: "u-deguzman",
    assignedByName: DEGUZMAN,
    assignedAt: "2026-08-31T15:30:00+08:00",
    remarks: "Assigned early to answer technical clarifications before the 22 Sep 2026 bid deadline (Bid Bulletin No. 1).",
    officeId: "off-bac",
    history: [
      historyEntry("his-twa15-1", "2026-08-31T15:30:00+08:00", "u-deguzman", "TWG assigned to the activity", { code: "assign", to: "pending_coi" }),
      historyEntry("his-twa15-2", "2026-09-01T11:30:00+08:00", "u-deguzman", "Signed declaration recorded — Dr. Arvin Salcedo", { code: "record_declaration" }),
      historyEntry("his-twa15-3", "2026-09-01T16:05:00+08:00", "u-morales", "Declaration signed — Dr. Joel Morales", { code: "declare" }),
    ],
    createdAt: "2026-08-31T15:30:00+08:00",
    updatedAt: "2026-09-01T16:05:00+08:00",
  },
  {
    id: "twa-2026-008",
    number: "TWG-2026-008",
    status: "active",
    activityId: LINEN.activityId ?? "act-2026-008",
    activityRef: LINEN.activityRef ?? "BRHMC-CB-2026-008",
    activityTitle: LINEN.title,
    committeeId: "twg-supplies",
    scope: ["Eligibility and completeness check", "Technical evaluation", "Financial evaluation", "Post-qualification"],
    members: [
      { key: "twg-rosales", name: "Evangeline Rosales", position: "Supply Officer IV", role: "twg_head", declaration: signed("2026-06-04T09:10:00+08:00", DEGUZMAN, false) },
      { key: "twg-paderna", name: "Jocelyn Paderna, RN", position: "Nurse IV, Central Sterile Supply", role: "twg_member", declaration: signed("2026-06-04T09:15:00+08:00", DEGUZMAN, false) },
      { key: "prov-umali", userId: "u-umali", name: "Grace Umali, RN", position: "Nurse Supervisor IV (end-user representative)", role: "provisional_member", declaration: signed("2026-06-04T13:45:00+08:00", "Grace Umali, RN", true) },
    ],
    assignedById: "u-deguzman",
    assignedByName: DEGUZMAN,
    assignedAt: "2026-06-03T10:00:00+08:00",
    officeId: "off-bac",
    history: [
      historyEntry("his-twa08-1", "2026-06-03T10:00:00+08:00", "u-deguzman", "TWG assigned to the activity", { code: "assign", to: "pending_coi" }),
      historyEntry("his-twa08-2", "2026-06-04T09:15:00+08:00", "u-deguzman", "Signed declarations recorded — Evangeline Rosales, Jocelyn Paderna, RN", { code: "record_declaration" }),
      historyEntry("his-twa08-3", "2026-06-04T13:45:00+08:00", "u-umali", "Declaration signed — Grace Umali, RN", { code: "declare" }),
      historyEntry("his-twa08-4", "2026-06-05T08:30:00+08:00", "u-deguzman", "Confirm assignment", { code: "confirm", from: "pending_coi", to: "active" }),
    ],
    createdAt: "2026-06-03T10:00:00+08:00",
    updatedAt: "2026-06-05T08:30:00+08:00",
  },
  {
    id: "twa-2026-017",
    number: "TWG-2026-017",
    status: "pending_coi",
    activityId: AIRCON.activityId ?? "act-2026-017",
    activityRef: AIRCON.activityRef ?? "BRHMC-CB-2026-017",
    activityTitle: AIRCON.title,
    committeeId: "twg-facilities",
    scope: ["Technical specifications review", "Market scoping and ABC validation", "Technical evaluation", "Post-qualification"],
    members: [
      { key: "twg-robles", name: "Engr. Dante Robles", position: "Engineer IV, Head of EFMS", role: "twg_head", declaration: signed("2026-09-08T10:20:00+08:00", DEGUZMAN, false) },
      {
        key: "twg-dimaano",
        name: "Engr. Lorna Dimaano",
        position: "Engineer II, EFMS",
        role: "twg_member",
        declaration: {
          status: "conflict",
          at: "2026-09-09T14:00:00+08:00",
          recordedByName: DEGUZMAN,
          selfDeclared: false,
          note: "My brother-in-law is a sales engineer of an air-conditioning distributor in Legazpi City that is expected to take part in this bidding.",
        },
      },
      { key: "twg-buenaflor", name: "Arch. Jericho Buenaflor", position: "Architect II, EFMS", role: "twg_member", declaration: signed("2026-09-08T10:25:00+08:00", DEGUZMAN, false) },
    ],
    assignedById: "u-deguzman",
    assignedByName: DEGUZMAN,
    assignedAt: "2026-09-07T16:00:00+08:00",
    remarks: "Posting targeted for 16 Sep 2026. A replacement for the member who declared a conflict must be designated before confirmation.",
    officeId: "off-bac",
    history: [
      historyEntry("his-twa17-1", "2026-09-07T16:00:00+08:00", "u-deguzman", "TWG assigned to the activity", { code: "assign", to: "pending_coi" }),
      historyEntry("his-twa17-2", "2026-09-08T10:25:00+08:00", "u-deguzman", "Signed declarations recorded — Engr. Dante Robles, Arch. Jericho Buenaflor", { code: "record_declaration" }),
      historyEntry("his-twa17-3", "2026-09-09T14:00:00+08:00", "u-deguzman", "Conflict of interest declared — Engr. Lorna Dimaano", {
        code: "record_declaration",
        note: "Member inhibits from the procurement. Replacement to be designated.",
      }),
    ],
    createdAt: "2026-09-07T16:00:00+08:00",
    updatedAt: "2026-09-09T14:00:00+08:00",
  },
  {
    id: "twa-2026-007",
    number: "TWG-2026-007",
    status: "released",
    activityId: CTMAINT.activityId ?? "act-2026-007",
    activityRef: CTMAINT.activityRef ?? "BRHMC-CB-2026-007",
    activityTitle: CTMAINT.title,
    committeeId: "twg-medeq",
    scope: ["Technical specifications review", "Technical evaluation", "Post-qualification"],
    members: [
      { key: "twg-reyes", userId: "u-reyes", name: "Mark Anthony Reyes", position: "Biomedical Engineer II", role: "twg_head", declaration: signed("2026-05-28T09:30:00+08:00", "Mark Anthony Reyes", true) },
      { key: "twg-salcedo", name: "Dr. Arvin Salcedo", position: "Medical Specialist II, Radiology", role: "twg_member", declaration: signed("2026-05-28T11:00:00+08:00", DEGUZMAN, false) },
    ],
    assignedById: "u-deguzman",
    assignedByName: DEGUZMAN,
    assignedAt: "2026-05-27T15:00:00+08:00",
    releasedAt: "2026-08-11T10:00:00+08:00",
    officeId: "off-bac",
    history: [
      historyEntry("his-twa07-1", "2026-05-27T15:00:00+08:00", "u-deguzman", "TWG assigned to the activity", { code: "assign", to: "pending_coi" }),
      historyEntry("his-twa07-2", "2026-05-28T11:00:00+08:00", "u-deguzman", "Declarations complete", { code: "record_declaration" }),
      historyEntry("his-twa07-3", "2026-05-29T08:15:00+08:00", "u-deguzman", "Confirm assignment", { code: "confirm", from: "pending_coi", to: "active" }),
      historyEntry("his-twa07-4", "2026-08-11T10:00:00+08:00", "u-deguzman", "Release TWG", { code: "release", from: "active", to: "released", note: "Notice of Award NOA-2026-011 issued on 10 Aug 2026." }),
    ],
    createdAt: "2026-05-27T15:00:00+08:00",
    updatedAt: "2026-08-11T10:00:00+08:00",
  },
];
