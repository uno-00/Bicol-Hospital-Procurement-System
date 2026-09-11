import { compareAmounts } from "@/lib/decimal";
import { formatMoney } from "@/lib/format";

/**
 * Sample rules behind the procurement-mode RECOMMENDATION (FR-PRC-010).
 * Thresholds and conditions are placeholders until BRHMC confirms them
 * (QUESTIONS-FOR-BRHMC A4). The recommendation is advisory only: the
 * authorised decision maker selects the mode and records a justification.
 */
export const MODE_RULE_SET = "Procurement mode rules v0.3";

/** Sample value — pending BRHMC confirmation (A4). */
export const SMALL_VALUE_CEILING = "2000000.00";

export interface ModeOption {
  code: string;
  label: string;
  /** Reference-number prefix, e.g. BRHMC-CB-2026-015. */
  prefix: string;
  condition: string;
}

export const MODE_OPTIONS: ModeOption[] = [
  {
    code: "competitive_bidding",
    label: "Competitive Bidding",
    prefix: "CB",
    condition: "The default mode. Applies unless a condition for an alternative mode is met and justified.",
  },
  {
    code: "small_value",
    label: "Negotiated — Small Value Procurement",
    prefix: "SVP",
    condition: `The ABC does not exceed the small value ceiling (${formatMoney(SMALL_VALUE_CEILING)} for goods) and at least three price quotations are obtained.`,
  },
  {
    code: "limited_source",
    label: "Limited Source Bidding",
    prefix: "LSB",
    condition: "Highly specialised goods known to be obtainable only from a limited list of suppliers.",
  },
  {
    code: "direct_contracting",
    label: "Direct Contracting",
    prefix: "DC",
    condition: "Proprietary goods sold by an exclusive dealer or manufacturer, with no suitable substitute on better terms.",
  },
  {
    code: "repeat_order",
    label: "Repeat Order",
    prefix: "RO",
    condition: "The same goods from the supplier of a recent competitively bid contract, at the same or a lower price.",
  },
  {
    code: "emergency",
    label: "Negotiated — Emergency Cases",
    prefix: "NEG",
    condition: "Imminent danger to life or property during a state of calamity, or when time is of the essence for public health.",
  },
  {
    code: "agency_to_agency",
    label: "Negotiated — Agency-to-Agency",
    prefix: "NEG",
    condition: "Procurement from another government agency, such as the Procurement Service of the DBM.",
  },
];

export function modeOption(code: string | undefined): ModeOption | undefined {
  return MODE_OPTIONS.find((option) => option.code === code);
}

export interface ModeRecommendationResult {
  code: string;
  label: string;
  basis: string[];
}

/** The system's suggestion for a request of this value. Never the decision. */
export function recommendMode(abc: string, quotationCount: number): ModeRecommendationResult {
  if (compareAmounts(abc, SMALL_VALUE_CEILING) <= 0) {
    return {
      code: "small_value",
      label: "Negotiated — Small Value Procurement",
      basis: [
        `The ABC of ${formatMoney(abc)} does not exceed the small value ceiling of ${formatMoney(SMALL_VALUE_CEILING)}.`,
        quotationCount >= 3
          ? `The market study has ${quotationCount} price quotations, meeting the three-quotation minimum.`
          : `The market study has only ${quotationCount} price quotation${quotationCount === 1 ? "" : "s"}; Small Value Procurement needs at least three.`,
        "No emergency, exclusive-dealer or repeat-order condition is recorded on the request.",
      ],
    };
  }

  return {
    code: "competitive_bidding",
    label: "Competitive Bidding",
    basis: [
      `The ABC of ${formatMoney(abc)} exceeds the small value ceiling of ${formatMoney(SMALL_VALUE_CEILING)}.`,
      `The market study found ${quotationCount} suppliers quoting, so the goods are generally available.`,
      "No condition for an alternative mode is recorded; competitive bidding is the default mode under RA 12009.",
    ],
  };
}
