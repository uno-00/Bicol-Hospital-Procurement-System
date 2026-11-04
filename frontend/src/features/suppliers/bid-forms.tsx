"use client";

const ENTITY = "Bicol Regional Hospital and Medical Center";

function Blank({ width = "w-48" }: { width?: string }) {
  return <span className={`inline-block border-b border-slate-500 align-bottom ${width}`}>&nbsp;</span>;
}

function Signatory({ bidder }: { bidder: string }) {
  return (
    <div className="mt-6 space-y-1">
      <p>Duly authorized to sign the Bid for and behalf of:</p>
      <p className="font-semibold">{bidder}</p>
      <div className="mt-6 w-72 border-b border-slate-500">&nbsp;</div>
      <p className="text-xs">Signature over printed name</p>
      <p>
        Position/Designation: <Blank />
      </p>
      <p>
        Date: <Blank width="w-32" />
      </p>
    </div>
  );
}

/**
 * The Bid Form for the Procurement of Goods, in the wording of the Philippine Bidding Documents,
 * Section VIII (GPPB Resolution No. 03-2025), with the project and the bidder filled in. The bidder
 * completes the prices and the options and signs it; it is submitted with the bid.
 */
export function BidForm({ reference, title, bidder }: { reference: string; title: string; bidder: string }) {
  return (
    <article className="mx-auto max-w-3xl space-y-3 font-serif text-[13px] leading-relaxed text-slate-900">
      <h2 className="text-center text-base font-bold uppercase">Bid Form</h2>
      <p className="text-center">Project Identification No.: {reference}</p>
      <p>To: {ENTITY}</p>
      <p>Having examined the Philippine Bidding Documents (PBD) including the Supplemental Bid Bulletin Numbers <Blank width="w-32" />, the receipt of which is hereby duly acknowledged, we, the undersigned, declare that:</p>
      <ol className="list-[lower-alpha] space-y-2 pl-6">
        <li>
          I/We have no reservation to the PBD, including the Supplemental Bid Bulletins, for the Procurement Project <span className="font-semibold">{title}</span>;
        </li>
        <li>I/We undertake to deliver the Goods in accordance with the delivery schedule in the Schedule of Requirements;</li>
        <li>
          The total price of our Bid in words and figures, excluding any discount offered below, is <Blank width="w-80" />;
        </li>
        <li>
          The discounts offered and the methodology for their application, if any, are: <Blank width="w-64" />;
        </li>
        <li>
          The total bid price in words and figures, after applying the applicable discount, includes the cost of all taxes, such as, but not limited to <Blank width="w-64" />, which are itemized in the
          Price Schedules.
        </li>
        <li>This Bid shall remain valid within a period stated in the PBD, and it shall be binding upon me/us at any time before the expiration of that period;</li>
        <li>
          If our bid is accepted, I/we commit to enter to a contract and provide a performance security in the form, amounts, and within the times prescribed in the PBD, and hereby acknowledge the
          consequences under the IRR of RA No. 12009 on forfeiture of Bid Security or enforcement of Bid Securing Declaration and on Blacklisting.
        </li>
      </ol>
      <p>Until a formal Contract is prepared and executed, this Bid, together with your written acceptance thereof and your Notice of Award, shall be binding upon the Bidder.</p>
      <p>I/We understand that you are not bound to accept the Lowest Calculated Bid or any Bid you may receive.</p>
      <p>I/We certify/confirm that we comply with the eligibility requirements pursuant to the PBD.</p>
      <Signatory bidder={bidder} />
    </article>
  );
}

/**
 * The Bid Securing Declaration in the wording of the Philippine Bidding Documents, Section VIII
 * (GPPB Resolution No. 03-2025), for bids other than an Unsolicited Offer with Bid Matching. It is
 * notarized (the jurat) before it is submitted with the bid.
 */
export function BidSecuringDeclaration({ reference, bidder }: { reference: string; bidder: string }) {
  return (
    <article className="mx-auto max-w-3xl space-y-3 font-serif text-[13px] leading-relaxed text-slate-900">
      <p>
        REPUBLIC OF THE PHILIPPINES )<br />
        CITY/MUNICIPALITY OF <Blank /> ) S.S.
      </p>
      <h2 className="text-center text-base font-bold uppercase">Bid Securing Declaration</h2>
      <p className="text-center">Project Identification No.: {reference}</p>
      <p>To: {ENTITY}</p>
      <p>I/We, the undersigned, declare that:</p>
      <ol className="list-decimal space-y-2 pl-6">
        <li>I/We understand that, according to your conditions, bids must be supported by a Bid Security, which may be in the form of a Bid Securing Declaration;</li>
        <li>
          I/We accept that: (a) I/we will be automatically disqualified from bidding for any procurement contract with any Procuring Entity upon receipt of your Blacklisting Order; and, (b) I/we will pay the
          applicable fine provided under the Guidelines on the Use of Bid Securing Declaration, within fifteen (15) days from receipt of the written demand by the Procuring Entity for the commission of
          acts resulting to the enforcement of the Bid Securing Declaration under Sections 52.2 (a), 63.2, 69.1 and 100, except 100.3 (c), of the IRR of Republic Act No. 12009; without prejudice to other
          legal action the government may undertake; and
        </li>
        <li>
          I/We understand that this Bid Securing Declaration shall cease to be valid on the following circumstances:
          <ol className="mt-1 list-[lower-alpha] space-y-1 pl-6">
            <li>Upon expiration of the bid validity period, or any extension thereof pursuant to your request;</li>
            <li>
              I am/we are declared ineligible or post-disqualified upon receipt of your notice to such effect, and (i) I/we failed to timely file a request for reconsideration or (ii) I/we filed a waiver
              to avail of said right;
            </li>
            <li>I am/we are declared the bidder with the Lowest Calculated Responsive Bid, and I/we have furnished the performance security and signed the Contract.</li>
          </ol>
        </li>
      </ol>
      <p>
        IN WITNESS WHEREOF, I/We have hereunto set my/our hand/s this <Blank width="w-16" /> day of <Blank width="w-32" /> at <Blank width="w-40" />.
      </p>
      <Signatory bidder={bidder} />
      <h3 className="pt-4 text-center font-bold">JURAT</h3>
      <p>
        SUBSCRIBED AND SWORN to before me this <Blank width="w-16" /> day of <Blank width="w-32" /> at <Blank width="w-40" />, Philippines. Affiant/s is/are personally known to me and was/were identified
        by me through competent evidence of identity as defined in the 2004 Rules on Notarial Practice (A.M. No. 02-8-13-SC). Affiant/s exhibited to me his/her <Blank width="w-48" />, with his/her
        photograph and signature appearing thereon, with no. <Blank width="w-32" />.
      </p>
      <p>
        WITNESS MY HAND AND SEAL this <Blank width="w-16" /> day of <Blank width="w-40" />.
      </p>
      <div className="ml-auto w-72 space-y-0.5 pt-4 text-xs">
        <p className="font-semibold">NAME OF NOTARY PUBLIC</p>
        <p>Notarial Commission No. ________</p>
        <p>Notary Public for ______ until ______</p>
        <p>Roll of Attorneys No. ______</p>
        <p>PTR No. ______ · IBP No. ______</p>
      </div>
      <p className="pt-2">Doc. No. ____ · Page No. ____ · Book No. ____ · Series of ____</p>
    </article>
  );
}
