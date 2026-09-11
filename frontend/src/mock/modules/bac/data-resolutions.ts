import { documentRef, historyEntry } from "@/mock/seed-helpers";
import type { BacResolution, ResolutionStatus, ResolutionType } from "./types";

/**
 * BAC resolutions (bac_resolutions). Clauses cite RA 12009 and its IRR only
 * in general terms; the wording is sample text for review by BRHMC.
 */

const DEGUZMAN = "Carmela De Guzman";
const RA = "Republic Act No. 12009 (the New Government Procurement Act) and its Implementing Rules and Regulations";

interface Seed {
  seq: string;
  status: ResolutionStatus;
  type: ResolutionType;
  title: string;
  activityId?: string;
  meetingId?: string;
  supplierId?: string;
  amount?: string;
  modeLabel?: string;
  resolvedOn: string;
  drafted: { by: string; name: string; at: string };
  submittedAt?: string;
  approvedAt?: string;
  returned?: { at: string; reason: string };
  whereas: string[];
  resolved: string[];
  signedCopy?: boolean;
}

function resolution(seed: Seed): BacResolution {
  const history = [historyEntry(`his-r${seed.seq}-1`, seed.drafted.at, seed.drafted.by, "Resolution drafted", { code: "draft", to: "draft" })];

  if (seed.submittedAt) {
    history.push(historyEntry(`his-r${seed.seq}-2`, seed.submittedAt, seed.drafted.by, "Submit for approval", { code: "submit", from: "draft", to: "for_approval" }));
  }

  if (seed.approvedAt) {
    history.push(historyEntry(`his-r${seed.seq}-3`, seed.approvedAt, "u-bautista", "Approve resolution", { code: "approve", from: "for_approval", to: "approved" }));
  }

  if (seed.returned) {
    history.push(historyEntry(`his-r${seed.seq}-3`, seed.returned.at, "u-bautista", "Return for revision", { code: "return", from: "for_approval", to: "returned", reason: seed.returned.reason }));
  }

  const documents = seed.signedCopy && seed.approvedAt
    ? [documentRef(`doc-res-${seed.seq}`, `BAC Resolution No. ${seed.seq} (signed).pdf`, "Signed resolution", seed.approvedAt, DEGUZMAN, { sizeKb: 356 })]
    : [];

  const last = history[history.length - 1].at;

  return {
    id: `res-${seed.seq}`,
    number: `BAC Res. No. ${seed.seq}`,
    seq: seed.seq,
    status: seed.status,
    type: seed.type,
    title: seed.title,
    activityId: seed.activityId,
    meetingId: seed.meetingId,
    supplierId: seed.supplierId,
    amount: seed.amount,
    modeLabel: seed.modeLabel,
    resolvedOn: seed.resolvedOn,
    whereas: seed.whereas,
    resolved: seed.resolved,
    draftedById: seed.drafted.by,
    draftedByName: seed.drafted.name,
    draftedAt: seed.drafted.at,
    submittedAt: seed.submittedAt,
    approvedAt: seed.approvedAt,
    approvedById: seed.approvedAt ? "u-bautista" : undefined,
    approvedByName: seed.approvedAt ? "Dr. Eduardo Bautista" : undefined,
    documents,
    officeId: "off-bac",
    history,
    createdAt: seed.drafted.at,
    updatedAt: last,
  };
}

const SECRETARIAT = { by: "u-deguzman", name: DEGUZMAN };
const NAVARRO = { by: "u-navarro", name: "Engr. Patricia Navarro" };

export const BAC_RESOLUTIONS: BacResolution[] = [
  resolution({
    seq: "2026-097",
    status: "approved",
    type: "bidding_documents",
    title: "Approving the Bidding Documents and Calendar of Activities for the Automated Hematology Analyzer (5-Part Differential) with Reagent Starter Kit",
    activityId: "act-2026-012",
    resolvedOn: "2026-07-23",
    drafted: { ...SECRETARIAT, at: "2026-07-22T15:00:00+08:00" },
    submittedAt: "2026-07-23T10:00:00+08:00",
    approvedAt: "2026-07-24T09:20:00+08:00",
    signedCopy: true,
    whereas: [
      "the Automated Hematology Analyzer (5-Part Differential) with Reagent Starter Kit is included in the Final Annual Procurement Plan 2026 of the Bicol Regional Hospital and Medical Center (BRHMC) with an Approved Budget for the Contract (ABC) of ₱4,850,000.00;",
      "Certificate of Availability of Funds No. CAF-2026-0033 was issued on 6 July 2026 and Competitive Bidding was approved as the mode of procurement on 15 July 2026;",
      "the Technical Working Group — Medical Equipment reviewed the technical specifications and found them generic and performance-based;",
    ],
    resolved: [
      "approve the Bidding Documents for BRHMC-CB-2026-012, including the technical specifications reviewed by the Technical Working Group;",
      "adopt the Calendar of Activities with posting of the invitation to bid on 10 August 2026 and the deadline for the submission of bids on 3 September 2026 at 10:00 AM;",
      "direct the BAC Secretariat to cause the posting of the invitation to bid as required.",
    ],
  }),
  resolution({
    seq: "2026-104",
    status: "approved",
    type: "recommend_award",
    title: "Recommending the Award of the CT Scanner Preventive Maintenance and Repair Services (12 Months) to Tabaco Medical Equipment Center",
    activityId: "act-2026-007",
    supplierId: "sup-tabaco",
    amount: "1398000.00",
    resolvedOn: "2026-07-30",
    drafted: { ...SECRETARIAT, at: "2026-07-29T14:00:00+08:00" },
    submittedAt: "2026-07-30T09:00:00+08:00",
    approvedAt: "2026-07-31T10:30:00+08:00",
    signedCopy: true,
    whereas: [
      "the BRHMC, through its BAC, conducted the Competitive Bidding for the CT Scanner Preventive Maintenance and Repair Services (12 Months) under BRHMC-CB-2026-007 with an ABC of ₱1,450,000.00;",
      "two bids were opened on 16 June 2026 and the bid of Tabaco Medical Equipment Center was determined to be the Lowest Calculated Bid;",
      "the Technical Working Group post-qualified the said bidder and found it compliant with the legal, technical and financial requirements;",
    ],
    resolved: [
      "declare the bid of Tabaco Medical Equipment Center as the Lowest Calculated and Responsive Bid;",
      "recommend to the Head of the Procuring Entity the award of the contract to Tabaco Medical Equipment Center in the amount of ₱1,398,000.00;",
    ],
  }),
  resolution({
    seq: "2026-108",
    status: "approved",
    type: "recommend_award",
    title: "Recommending the Award of the Replenishment of Major Surgical Instrument Sets to Pacific Healthcare Distributors Co.",
    activityId: "act-2026-009",
    supplierId: "sup-pacific",
    amount: "2087400.00",
    resolvedOn: "2026-08-18",
    drafted: { ...SECRETARIAT, at: "2026-08-17T16:00:00+08:00" },
    submittedAt: "2026-08-18T11:00:00+08:00",
    approvedAt: "2026-08-19T08:45:00+08:00",
    signedCopy: true,
    whereas: [
      "the BRHMC, through its BAC, conducted the Competitive Bidding for the Replenishment of Major Surgical Instrument Sets under BRHMC-CB-2026-009 with an ABC of ₱2,150,000.00;",
      "three bids were opened on 7 July 2026 and the bid of Pacific Healthcare Distributors Co. was determined to be the Lowest Calculated Bid;",
      "the said bidder passed post-qualification as reported by the Technical Working Group;",
    ],
    resolved: [
      "declare the bid of Pacific Healthcare Distributors Co. as the Lowest Calculated and Responsive Bid;",
      "recommend to the Head of the Procuring Entity the award of the contract to Pacific Healthcare Distributors Co. in the amount of ₱2,087,400.00;",
    ],
  }),
  resolution({
    seq: "2026-112",
    status: "approved",
    type: "declare_failure",
    title: "Declaring a Failure of Bidding for the ICU Beds with Pressure-Relief Mattresses (10 Units)",
    activityId: "act-2026-010",
    meetingId: "mtg-2026-033",
    resolvedOn: "2026-08-20",
    drafted: { ...SECRETARIAT, at: "2026-08-20T16:00:00+08:00" },
    submittedAt: "2026-08-21T08:30:00+08:00",
    approvedAt: "2026-08-21T14:00:00+08:00",
    signedCopy: true,
    whereas: [
      "the BRHMC, through its BAC, posted the invitation to bid for the ICU Beds with Pressure-Relief Mattresses (10 Units) under BRHMC-CB-2026-010 on 27 July 2026 with an ABC of ₱5,400,000.00;",
      "the deadline for the submission of bids was set on 18 August 2026 at 10:00 AM and no bid was received at the deadline, as recorded in the bid intake log;",
      `under ${RA}, the BAC shall declare a failure of bidding when no bids are received;`,
    ],
    resolved: [
      "declare a failure of bidding for BRHMC-CB-2026-010;",
      "request the Technical Working Group to review the technical specifications of the pressure-relief mattresses before the procurement is conducted again;",
      "direct the BAC Secretariat to inform the end-user office and to prepare the re-bidding.",
    ],
  }),
  resolution({
    seq: "2026-115",
    status: "approved",
    type: "postqual_result",
    title: "Declaring the Post-Disqualification of the First-Ranked Bidder for the Hospital Linen and Patient Gowns",
    activityId: "act-2026-008",
    meetingId: "mtg-2026-034",
    supplierId: "sup-legazpilinen",
    resolvedOn: "2026-08-24",
    drafted: { ...SECRETARIAT, at: "2026-08-24T14:00:00+08:00" },
    submittedAt: "2026-08-25T09:00:00+08:00",
    approvedAt: "2026-08-26T10:15:00+08:00",
    signedCopy: true,
    whereas: [
      "the bid of Legazpi Hospital Linens and Garments Co. was ranked as the Lowest Calculated Bid for the Hospital Linen and Patient Gowns under BRHMC-CB-2026-008;",
      "the Technical Working Group verified during post-qualification that the bidder's Mayor's/Business Permit expired on 30 June 2026 and that no renewed permit was presented within the period given;",
      `under ${RA}, a bidder that fails post-qualification is post-disqualified and the bidder with the second Lowest Calculated Bid is post-qualified next;`,
    ],
    resolved: [
      "declare Legazpi Hospital Linens and Garments Co. post-disqualified for BRHMC-CB-2026-008;",
      "direct the Technical Working Group to post-qualify the second-ranked bidder, Isarog Biomedical Trading;",
      "direct the BAC Secretariat to notify the post-disqualified bidder of this resolution in writing.",
    ],
  }),
  resolution({
    seq: "2026-118",
    status: "approved",
    type: "recommend_award",
    title: "Recommending the Award of the Personal Protective Equipment (Q4 Replenishment) to Isarog Biomedical Trading",
    activityId: "act-2026-031",
    meetingId: "mtg-2026-035",
    supplierId: "sup-isarog",
    amount: "912500.00",
    resolvedOn: "2026-09-02",
    drafted: { ...SECRETARIAT, at: "2026-09-02T11:00:00+08:00" },
    submittedAt: "2026-09-02T15:30:00+08:00",
    approvedAt: "2026-09-03T08:50:00+08:00",
    signedCopy: true,
    whereas: [
      "the BRHMC, through its BAC, conducted the Negotiated Procurement — Small Value Procurement of Personal Protective Equipment (Q4 Replenishment) under BRHMC-SVP-2026-031 with an ABC of ₱980,000.00;",
      "three quotations were received and opened on 27 August 2026;",
      "the Technical Working Group found the quotation of Isarog Biomedical Trading to be the lowest calculated and responsive quotation, compliant with the specifications and the 15-day delivery schedule;",
    ],
    resolved: [
      "recommend to the Head of the Procuring Entity the award of the contract to Isarog Biomedical Trading in the amount of ₱912,500.00;",
      "direct the BAC Secretariat to forward this resolution with the Abstract of Quotations and the TWG evaluation report to the Head of the Procuring Entity.",
    ],
  }),
  resolution({
    seq: "2026-119",
    status: "returned",
    type: "bidding_documents",
    title: "Approving the Revised Bidding Documents for the Re-Bidding of the ICU Beds with Pressure-Relief Mattresses (10 Units)",
    activityId: "act-2026-010",
    resolvedOn: "2026-09-04",
    drafted: { ...NAVARRO, at: "2026-09-03T16:30:00+08:00" },
    submittedAt: "2026-09-04T09:10:00+08:00",
    returned: {
      at: "2026-09-07T10:40:00+08:00",
      reason: "Attach the TWG's review of the revised mattress specifications and state whether the ABC remains ₱5,400,000.00 under the Final APP 2026 before this is approved.",
    },
    whereas: [
      "the BAC declared a failure of bidding for BRHMC-CB-2026-010 through BAC Resolution No. 2026-112;",
      "the technical specifications of the pressure-relief mattresses were revised to allow alternating-pressure and high-specification foam types;",
    ],
    resolved: [
      "approve the revised Bidding Documents for the re-bidding of the ICU Beds with Pressure-Relief Mattresses (10 Units);",
      "adopt the revised Calendar of Activities prepared by the BAC Secretariat.",
    ],
  }),
  resolution({
    seq: "2026-121",
    status: "for_approval",
    type: "recommend_mode",
    title: "Recommending Competitive Bidding as the Mode of Procurement for the Hemodialysis Machines with Water Treatment System (3 Units)",
    activityId: "act-2026-018",
    meetingId: "mtg-2026-042",
    modeLabel: "Competitive Bidding",
    resolvedOn: "2026-09-10",
    drafted: { ...SECRETARIAT, at: "2026-09-09T15:30:00+08:00" },
    submittedAt: "2026-09-10T16:10:00+08:00",
    whereas: [
      "the Hemodialysis Machines with Water Treatment System (3 Units) is included in the Final Annual Procurement Plan 2026 with an ABC of ₱7,500,000.00 and Certificate of Availability of Funds No. CAF-2026-0041 was issued on 7 September 2026;",
      "the market scoping of the Technical Working Group identified at least four manufacturers with local distributors able to supply and maintain the equipment;",
      "the system recommendation, based on the ABC and the nature of the goods, is Competitive Bidding, and none of the conditions for an alternative mode applies;",
    ],
    resolved: [
      "recommend Competitive Bidding as the mode of procurement for BRHMC-CB-2026-018;",
      "submit this recommendation to the BAC Chairperson for the mode decision to be recorded;",
      "direct the BAC Secretariat to schedule the pre-procurement conference.",
    ],
  }),
  resolution({
    seq: "2026-122",
    status: "draft",
    type: "bidding_documents",
    title: "Approving the Bidding Documents and Calendar of Activities for the Air-Conditioning Units for the Outpatient Department Wing",
    activityId: "act-2026-017",
    resolvedOn: "2026-09-14",
    drafted: { ...NAVARRO, at: "2026-09-10T17:20:00+08:00" },
    whereas: [
      "the Air-Conditioning Units for the Outpatient Department Wing are included in the Final Annual Procurement Plan 2026 with an ABC of ₱1,850,000.00 and Competitive Bidding was approved as the mode of procurement on 1 September 2026;",
      "the Engineering and Facilities Management Section revised the technical specifications to require inverter-type units with a minimum energy-efficiency ratio;",
    ],
    resolved: [
      "approve the Bidding Documents for BRHMC-CB-2026-017;",
      "adopt the Calendar of Activities with posting of the invitation to bid on 16 September 2026.",
    ],
  }),
];
