"use client";

import { amountInWords } from "@/features/budget/amount-words";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { CalendarEvent, ProcurementActivity } from "@/mock/modules/procurement/types";

const ENTITY = "Bicol Regional Hospital and Medical Center";

/** A blank to fill in by hand, for what BPMS does not hold. */
function Blank({ width = "w-48" }: { width?: string }) {
  return <span className={`inline-block border-b border-slate-500 align-bottom ${width}`}>&nbsp;</span>;
}

function eventOf(activity: ProcurementActivity, type: CalendarEvent["type"]): CalendarEvent | undefined {
  return activity.calendar.find((event) => event.type === type && event.status !== "cancelled");
}

function When({ event }: { event?: CalendarEvent }) {
  return event ? (
    <span className="font-semibold">
      {formatDateTime(event.plannedAt)}
      {event.venue ? ` at ${event.venue}` : ""}
    </span>
  ) : (
    <Blank width="w-72" />
  );
}

/**
 * The Invitation to Bid in the wording of the Philippine Bidding Documents for Goods, Section I
 * (GPPB Resolution No. 03-2025), filled from the procurement activity and its Calendar of
 * Activities. What BPMS does not record — office hours, the bidding documents fee, the
 * eligibility paragraph chosen under IRR Sec. 52.4.1.2 — is left as a blank to complete.
 */
export function ItbDocument({ activity, fundSource, contactName }: { activity: ProcurementActivity; fundSource?: string; contactName?: string }) {
  const prebid = eventOf(activity, "prebid");

  return (
    <article className="mx-auto max-w-3xl space-y-3 font-serif text-[13px] leading-relaxed text-slate-900">
      <header className="text-center">
        <p className="text-[11px] uppercase tracking-[0.2em] text-slate-600">Republic of the Philippines · Department of Health</p>
        <p className="mt-1 text-lg font-bold uppercase">{ENTITY}</p>
        <h2 className="mt-4 text-base font-bold uppercase">Invitation to Bid for {activity.title}</h2>
        <p className="text-xs text-slate-600">{activity.referenceNo}</p>
      </header>

      <ol className="list-decimal space-y-2.5 pl-6">
        <li>
          The {ENTITY}, through the {fundSource ? <span className="font-semibold">{fundSource}</span> : <Blank />} {activity.fiscalYear}, intends to apply the sum of{" "}
          <span className="font-semibold">
            {amountInWords(activity.abc)} ({formatMoney(activity.abc)})
          </span>{" "}
          being the Approved Budget for the Contract (ABC) to payments under the contract for <span className="font-semibold">{activity.title}</span>. Bids received in excess of the ABC shall be
          automatically rejected at bid opening.
        </li>
        <li>
          The {ENTITY} now invites bids for <span className="font-semibold">{activity.description || activity.title}</span>. Delivery of the Goods is required{" "}
          {activity.deliveryPeriod ? <span className="font-semibold">{activity.deliveryPeriod}</span> : <Blank />}. Bidders should have completed, at least <Blank width="w-24" /> from the date of
          submission and receipt of bids, contracts similar to the Project. The description of an eligible bidder is contained in the Bidding Documents, particularly, in Section II. Instructions to
          Bidders.
        </li>
        <li>
          Bidding will be conducted through competitive bidding procedures using a non-discretionary &ldquo;pass/fail&rdquo; criterion as specified in the IRR of RA No. 12009.
          <p className="mt-1.5">
            ☐ Bidding is restricted to Filipino citizens/sole proprietorships, partnerships, or organizations with at least sixty percent (60%) interest or outstanding capital stock belonging to
            citizens of the Philippines, and to citizens or organizations of a country the laws or regulations of which grant similar rights or privileges to Filipino citizens, pursuant to RA No. 5183.
          </p>
          <p className="mt-1">☐ Bidding is open to all interested Bidders, whether local or foreign, subject to the conditions for eligibility provided in the IRR.</p>
        </li>
        <li>
          Interested Bidders may obtain further information from the {ENTITY} and inspect the Bidding Documents at the address given below from <Blank width="w-24" /> to <Blank width="w-24" />.
        </li>
        <li>
          A complete set of Bidding Documents may be acquired by interested Bidders on <Blank width="w-32" /> from the address given below upon payment of the applicable fee for the Bidding
          Documents, pursuant to the latest Guidelines issued by the GPPB, in the amount of <Blank width="w-32" />. It may also be downloaded free of charge from the website of the Philippine
          Government Electronic Procurement System (PhilGEPS) and the website of the Procuring Entity, provided that Bidders shall pay the applicable fee for the Bidding Documents not later than the
          submission of their bids.
        </li>
        {prebid ? (
          <li>
            The {ENTITY} will hold a Pre-Bid Conference on <When event={prebid} />, which shall be open to prospective Bidders.
          </li>
        ) : null}
        <li>
          Bids must be duly received by the Bids and Awards Committee (BAC) Secretariat on or before <When event={eventOf(activity, "deadline")} />. Late bids shall not be accepted.
        </li>
        <li>All Bids must be accompanied by a Bid Security in any of the acceptable forms and in the amount stated in ITB Clause 16.1.</li>
        <li>
          Bid opening shall be on <When event={eventOf(activity, "opening")} />. Bids will be opened in the presence of the Bidders&apos; representatives who choose to attend the activity.
        </li>
        <li>
          The {ENTITY} reserves the right to reject any and all bids, declare a failure of bidding, or not award the contract at any time prior to contract award in accordance with Section 70 of
          the IRR of R.A. No. 12009, without incurring any liability to the affected Bidder or Bidders.
        </li>
        <li>
          For further information, please refer to: {contactName ? <span className="font-semibold">{contactName}</span> : <Blank />}, BAC Secretariat, {ENTITY}, <Blank width="w-64" />.
        </li>
      </ol>

      <div className="flex justify-between gap-6 pt-6">
        <p>
          Date of issue: <Blank width="w-36" />
        </p>
        <div className="w-72 text-center">
          <div className="border-b border-slate-500">&nbsp;</div>
          <p className="text-xs">BAC Chairperson or Authorized Representative</p>
        </div>
      </div>
      <p className="border-t border-slate-200 pt-2 text-[10px] text-slate-500">
        Printed from the BPMS in the wording of the Philippine Bidding Documents for Goods, Section I (GPPB Resolution No. 03-2025). Blanks are completed by the BAC Secretariat.
      </p>
    </article>
  );
}
