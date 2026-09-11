import { formatMoney } from "@/lib/format";
import { RESOLUTION_TYPE_META } from "@/mock/modules/bac/labels";
import type { ResolutionType } from "@/mock/modules/bac/types";
import type { ActivityInfo } from "./use-activity-directory";

/**
 * Starting clauses for a new resolution. Sample wording for BRHMC review —
 * the drafter edits them before submitting.
 */
export function resolutionTemplate(
  type: ResolutionType,
  activity: ActivityInfo | undefined,
  options: { supplierName?: string; amount?: string; modeLabel?: string } = {},
): { title: string; whereas: string[]; resolved: string[] } {
  const subject = activity ? `the ${activity.title}` : "the procurement";
  const reference = activity ? ` under ${activity.ref}` : "";
  const abc = activity ? ` with an Approved Budget for the Contract (ABC) of ${formatMoney(activity.abc)}` : "";
  const supplier = options.supplierName ?? "[name of bidder]";
  const amount = options.amount ? formatMoney(options.amount) : "[amount]";
  const mode = options.modeLabel ?? "[mode of procurement]";
  const opening = `the Bicol Regional Hospital and Medical Center (BRHMC), through its Bids and Awards Committee (BAC), is procuring ${subject}${reference}${abc};`;

  switch (type) {
    case "recommend_award":
      return {
        title: `Recommending the Award of ${activity?.title ?? "the Contract"} to ${supplier}`,
        whereas: [opening, "the bids were opened and evaluated, and the bid of the said bidder was determined to be the Lowest Calculated Bid;", "the Technical Working Group post-qualified the bidder and found it compliant with the legal, technical and financial requirements;"],
        resolved: [`declare the bid of ${supplier} as the Lowest Calculated and Responsive Bid;`, `recommend to the Head of the Procuring Entity the award of the contract to ${supplier} in the amount of ${amount};`],
      };
    case "declare_failure":
      return {
        title: `Declaring a Failure of Bidding for ${activity?.title ?? "the Procurement"}`,
        whereas: [opening, "[state the ground: no bids received / all bidders ineligible / all bids non-responsive / no bid passed post-qualification];"],
        resolved: [`declare a failure of bidding${reference};`, "direct the BAC Secretariat to inform the end-user office and to prepare the next procedure."],
      };
    case "postqual_result":
      return {
        title: `Post-Qualification Result of ${supplier} for ${activity?.title ?? "the Procurement"}`,
        whereas: [opening, `the Technical Working Group verified the documents and capability of ${supplier}, the bidder with the Lowest Calculated Bid;`, "[state the findings of the post-qualification];"],
        resolved: [`declare ${supplier} [post-qualified / post-disqualified]${reference};`, "direct the BAC Secretariat to notify the bidder of this resolution in writing."],
      };
    case "recommend_mode":
      return {
        title: `Recommending ${mode} as the Mode of Procurement for ${activity?.title ?? "the Project"}`,
        whereas: [opening, "the market scoping of the Technical Working Group and the nature of the goods were considered;", `the recommended mode, ${mode}, is consistent with the conditions under Republic Act No. 12009 and its Implementing Rules and Regulations;`],
        resolved: [`recommend ${mode} as the mode of procurement${reference};`, "submit this recommendation to the BAC Chairperson for the mode decision to be recorded."],
      };
    case "bidding_documents":
      return {
        title: `Approving the Bidding Documents and Calendar of Activities for ${activity?.title ?? "the Procurement"}`,
        whereas: [opening, "the Technical Working Group reviewed the technical specifications and found them generic and performance-based;"],
        resolved: [`approve the Bidding Documents${reference};`, "adopt the Calendar of Activities prepared by the BAC Secretariat;"],
      };
    default:
      return { title: RESOLUTION_TYPE_META.other.label, whereas: [opening], resolved: ["[state the action resolved by the BAC];"] };
  }
}
