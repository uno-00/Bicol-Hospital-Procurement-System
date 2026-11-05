"use client";

import type { ReactNode } from "react";

/**
 * The bidder's forms of the Philippine Bidding Documents (GPPB, First Edition, May 2025; prescribed by
 * GPPB Resolution No. 03-2025): Goods, Section VIII, and Infrastructure Projects, Section IX. The
 * wording is the GPPB text; where the PBD says "select one, delete the others", the option that fits
 * the project and the supplier's registration is kept, and the rest are dropped as the PBD directs.
 * Prices are never filled in by BPMS: the bidder writes them on the printed form (sealed bids).
 */

const ENTITY = "Bicol Regional Hospital and Medical Center";

export type FormKind = "goods" | "infrastructure";

/** Infrastructure when the procurement category says so; Goods otherwise (Consulting has no PBD on file). */
export function formKindOf(category: string): FormKind {
  return /infra/i.test(category) ? "infrastructure" : "goods";
}

function Blank({ width = "w-48" }: { width?: string }) {
  return <span className={`inline-block border-b border-slate-500 align-bottom ${width}`}>&nbsp;</span>;
}

function Sheet({ children }: { children: ReactNode }) {
  return <article className="mx-auto max-w-3xl space-y-3 font-serif text-[13px] leading-relaxed text-slate-900">{children}</article>;
}

function Signatory({ bidder, affiant = false }: { bidder: string; affiant?: boolean }) {
  return (
    <div className="mt-6 space-y-1">
      <p>Duly authorized to sign the Bid for and behalf of:</p>
      <p className="font-semibold">{bidder}</p>
      <div className="mt-6 w-72 border-b border-slate-500">&nbsp;</div>
      <p className="text-xs">{affiant ? "Affiant's Signature over Printed Name" : "Signature over Printed Name"}</p>
      <p>
        Position/Designation: <Blank />
      </p>
      <p>
        Date: <Blank width="w-32" />
      </p>
    </div>
  );
}

function Venue() {
  return (
    <p>
      REPUBLIC OF THE PHILIPPINES )<br />
      CITY/MUNICIPALITY OF <Blank /> ) S.S.
    </p>
  );
}

function Jurat() {
  return (
    <>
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
        <p>Notarial Commission No. ___________</p>
        <p>Notary Public for ______ until _______</p>
        <p>Roll of Attorneys No. _____</p>
        <p>PTR No. __, [date issued], [place issued]</p>
        <p>IBP No. __, [date issued], [place issued]</p>
      </div>
      <p className="pt-2">
        Doc. No. ________
        <br />
        Page No. _______
        <br />
        Book No. _______
        <br />
        Series of _______.
      </p>
    </>
  );
}

/** Bid Form (Goods, PBD Section VIII; Infrastructure Projects, Section IX), with the project and the bidder filled in. */
export function BidForm({ reference, title, bidder, kind = "goods" }: { reference: string; title: string; bidder: string; kind?: FormKind }) {
  return (
    <Sheet>
      <h2 className="text-center text-base font-bold uppercase">Bid Form</h2>
      <p className="text-center">Project Identification No.: {reference}</p>
      <p>To: {ENTITY}</p>
      <p>
        Having examined the Philippine Bidding Documents (PBD) including the Supplemental Bid Bulletin Numbers <Blank width="w-32" />, the receipt of which is hereby duly acknowledged, we, the
        undersigned, declare that:
      </p>
      <ol className="list-[lower-alpha] space-y-2 pl-6">
        <li>
          I/We have no reservation to the PBD, including the Supplemental Bid Bulletins, for the Procurement Project <span className="font-semibold">{title}</span>;
        </li>
        <li>{kind === "goods" ? "I/We undertake to deliver the Goods in accordance with the delivery schedule in the Schedule of Requirements;" : "I/We offer to execute the Works for this Contract in accordance with the PBD;"}</li>
        <li>
          The total price of our Bid in words and figures, excluding any discount offered below, is <Blank width="w-80" />
        </li>
        <li>
          The discounts offered and the methodology for their application, if any, are: <Blank width="w-64" />
        </li>
        <li>
          The total bid price in words and figures, after applying the applicable discount, includes the cost of all taxes, such as, but not limited to <Blank width="w-64" />, which are itemized in
          the {kind === "goods" ? "Price Schedules" : "Detailed Estimates"}.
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
      <p>
        The undersigned is authorized to submit the bid on behalf of {bidder} as evidenced by the attached <Blank width="w-64" />.
      </p>
      <p>I/We acknowledge that failure to sign each and every page of this Bid Form, including the attached Schedule of Prices, shall be a ground for the rejection of our bid.</p>
      <Signatory bidder={bidder} />
    </Sheet>
  );
}

/**
 * Bid Securing Declaration (Goods, PBD Section VIII; Infrastructure Projects, Section IX, with its
 * table of applicable fines), for bids other than an Unsolicited Offer with Bid Matching. The award
 * criterion is left for the bidder to copy from the Bidding Documents.
 */
export function BidSecuringDeclaration({ reference, bidder, kind = "goods" }: { reference: string; bidder: string; kind?: FormKind }) {
  return (
    <Sheet>
      <Venue />
      <h2 className="text-center text-base font-bold uppercase">Bid Securing Declaration</h2>
      <p className="text-center">Project Identification No.: {reference}</p>
      <p>To: {ENTITY}</p>
      <p>I/We, the undersigned, declare that:</p>
      <ol className="list-decimal space-y-2 pl-6">
        <li>I/We understand that, according to your conditions, bids must be supported by a Bid Security, which may be in the form of a Bid Securing Declaration;</li>
        {kind === "goods" ? (
          <li>
            I/We accept that: (a) I/we will be automatically disqualified from bidding for any procurement contract with any Procuring Entity upon receipt of your Blacklisting Order; and, (b) I/we will
            pay the applicable fine provided under the Guidelines on the Use of Bid Securing Declaration, within fifteen (15) days from receipt of the written demand by the Procuring Entity for the
            commission of acts resulting to the enforcement of the Bid Securing Declaration under Sections 52.2 (a), 63.2, 69.1 and 100, except 100.3 (c), of the IRR of Republic Act No. 12009; without
            prejudice to other legal action the government may undertake; and
          </li>
        ) : (
          <li>
            I/We accept that:
            <ol className="mt-1 list-[lower-alpha] space-y-1 pl-6">
              <li>
                I/We shall enter into contract with the Procuring Entity and furnish the required performance security within ten (10) calendar days as indicated in the Bidding Documents, from receipt of
                the Notice of Award;
              </li>
              <li>I/we will be automatically disqualified from bidding for any procurement contract with any Procuring Entity upon receipt of your Blacklisting Order; and</li>
              <li>
                I/We will pay the applicable fine within fifteen (15) days from receipt of the written demand by the Procuring Entity for the commission of acts resulting to the enforcement of the Bid
                Securing Declaration under Sections 52.2 (a), 63.2, 69.1 and 100, except 100.3 (c), of the IRR of RA No. 12009; without prejudice to other legal action the government may undertake;
              </li>
            </ol>
            <table className="mt-2 w-full border-collapse text-[12px]">
              <thead>
                <tr>
                  <th className="border border-slate-500 p-1" />
                  <th className="border border-slate-500 p-1 font-semibold">Applicable Fine</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-slate-500 p-1 align-top">a) in the case of a single bidder</td>
                  <td className="border border-slate-500 p-1">
                    i) two percent (2%) of the Approved Budget for the Contract (ABC); or ii) the difference between the evaluated bid price and the ABC whichever is higher
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-500 p-1 align-top">b) in the case of multiple bidders</td>
                  <td className="border border-slate-500 p-1">
                    i) two percent (2%) of the ABC; or ii) the difference between the evaluated bid prices with the bidder with Lowest Calculated/Highest Rated Bid and the bidder with the next Lowest
                    Calculated/Highest Rated Bid, and so on whichever is higher
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-500 p-1 align-top">c) in case of violations committed prior to the opening of the financial envelope</td>
                  <td className="border border-slate-500 p-1">i) a fixed amount of two percent of the ABC,</td>
                </tr>
              </tbody>
            </table>
          </li>
        )}
        <li>
          I/We understand that this Bid Securing Declaration shall cease to be valid on the following circumstances:
          <ol className="mt-1 list-[lower-alpha] space-y-1 pl-6">
            <li>Upon expiration of the bid validity period, or any extension thereof pursuant to your request;</li>
            <li>
              I am/we are declared ineligible or post-disqualified upon receipt of your notice to such effect, and (i) I/we failed to timely file a request for reconsideration or (ii) I/we filed a waiver
              to avail of said right;
            </li>
            <li>
              I am/we are declared the bidder with the <Blank width="w-56" /> <span className="text-[11px] text-slate-500 print:hidden">(award criterion in the Bidding Documents)</span> and I/we have
              furnished the performance security and signed the Contract.
            </li>
          </ol>
        </li>
      </ol>
      <p>
        IN WITNESS WHEREOF, I/We have hereunto set my/our hand/s this <Blank width="w-16" /> day of <Blank width="w-32" /> at <Blank width="w-40" />.
      </p>
      <Signatory bidder={bidder} />
      <Jurat />
    </Sheet>
  );
}

export type BidderOrganization = "Sole proprietorship" | "Partnership" | "Corporation" | "Cooperative" | "Joint venture";

/** The bidder kind's option of the Omnibus Sworn Statement's "select one" clauses. */
function relatedClause(organization: BidderOrganization, bidder: string): string {
  const tail =
    "are not related by consanguinity or affinity up to the third civil degree to the Head of the Procuring Entity, Procurement Agent (if engaged), End-User or Implementing Unit, project consultants, head of the Project Management Office, or the members of the Bids and Awards Committee (BAC), the Technical Working Group, and the BAC Secretariat;";

  switch (organization) {
    case "Sole proprietorship":
      return `The ${bidder} and its spouse ${tail}`;
    case "Partnership":
      return `The partnership itself and the partners of ${bidder} ${tail}`;
    case "Cooperative":
      return `The cooperative itself and members of the board of directors, general manager, or chief executive officer of ${bidder} ${tail}`;
    default:
      return `The corporation or joint venture itself, and officers, directors, and controlling stockholders of ${bidder} ${tail}`;
  }
}

/**
 * Omnibus Sworn Statement (Goods, PBD Section VIII; Infrastructure Projects, Section IX), with the
 * clauses for the bidder's registered kind of organization. Failure to submit it with the bid rejects
 * the bid (ITB Clause 4). It is notarized (the jurat).
 */
export function OmnibusSwornStatement({ title, bidder, address, organization, kind = "goods" }: { title: string; bidder: string; address: string; organization: BidderOrganization; kind?: FormKind }) {
  const sole = organization === "Sole proprietorship";

  return (
    <Sheet>
      <Venue />
      <h2 className="text-center text-base font-bold uppercase">Omnibus Sworn Statement</h2>
      <p>
        I, <Blank width="w-56" />, of legal age, <Blank width="w-24" />, <Blank width="w-24" />, and with residence at <Blank width="w-72" />, after having been duly sworn in accordance with law, do
        hereby depose and state that:
      </p>
      <ol className="list-decimal space-y-2 pl-6">
        <li>
          {sole
            ? `I am the sole proprietor or authorized representative of ${bidder} with office address at ${address};`
            : `I am the duly authorized and designated representative of ${bidder} with office address at ${address};`}
        </li>
        <li>
          {sole ? (
            <>
              As the owner and sole proprietor or authorized representative of {bidder}, I have full power and authority to do, execute and perform any and all acts necessary to participate, submit the
              bid, and to sign and execute the ensuing contract for {title} of the {ENTITY} <Blank width="w-40" />{" "}
              <span className="text-[11px] text-slate-500 print:hidden">(an authorized representative writes “as supported by the attached duly notarized Special Power of Attorney”)</span>;
            </>
          ) : (
            `I am granted full power and authority to do, execute and perform any and all acts necessary to participate, submit the bid, and to sign and execute the ensuing contract for ${title} of the ${ENTITY}, as supported by the attached duly notarized Special Power of Attorney, Board/Partnership Resolution, or Secretary's Certificate, whichever is applicable;`
          )}
        </li>
        <li>
          {bidder} is not “blacklisted” or barred from bidding by the Government of the Philippines or any of its agencies, offices, corporations, or Local Government Units, foreign government/foreign
          or international financing institution whose blacklisting rules have been recognized by the Government Procurement Policy Board; by itself or by relation, membership, association,
          affiliation, or controlling interest with another blacklisted person or entity;
        </li>
        <li>Each of the documents submitted in satisfaction of the bidding requirements is an authentic copy of the original, complete, and all statements and information provided therein are true and correct;</li>
        <li>{bidder} is authorizing the Head of the Procuring Entity or its duly authorized representative(s) to verify all the documents submitted;</li>
        <li>{relatedClause(organization, bidder)}</li>
        <li>
          {kind === "goods"
            ? "It is understood that failure to faithfully disclose its relationship with the Head of the Procuring Entity, members of the BAC, the TWG, and the BAC Secretariat, the head of the PMO or the end-user unit or implementing unit, and the project consultants of the Procuring Entity, or of the procurement agent by consanguinity or affinity up to the third civil degree, as well as its submission of beneficial ownership information containing false entries shall be subject to blacklisting under Section 100 of the Implementing Rules and Regulations (IRR) of Republic Act (RA) No. 12009, without prejudice to criminal and civil liabilities under applicable laws, including their accessory penalties, if any."
            : "It is understood that failure to faithfully disclose its relationship with the HoPE, members of the BAC, the TWG, and the BAC Secretariat, the head of the PMO or the end-user unit or implementing unit, and the project consultants of the Procuring Entity, or of the procurement agent by consanguinity or affinity up to the third civil degree, as well as its submission of beneficial ownership information containing false entries shall be subject to blacklisting under Section 100 of the IRR of RA No. 12009, without prejudice to criminal and civil liabilities under applicable laws, including their accessory penalties, if any."}
          <p className="mt-2">Select one, delete the rest:</p>
          <ul className="mt-1 space-y-1 pl-4">
            <li>
              ☐ In case of corporations: {bidder} declares its beneficial ownership information consistent with its updated General Information Sheet or Beneficial Ownership Declaration Form or any
              other document duly submitted to the SEC and has maintained a valid and updated file therein in compliance with Sections 20.2.9.1, 81, and 82 of the IRR of {kind === "goods" ? "RA No." : "Republic Act (RA) No."} 12009.
            </li>
            <li>☐ In case of Foreign Bidders: {bidder} submitted an appropriate equivalent document in English issued by the country of the bidder concerned in accordance with Section 20.2.9.2 of the IRR of RA No. 12009.</li>
          </ul>
        </li>
        <li>{bidder} complies with existing labor laws and standards; and</li>
        <li>
          {bidder} is aware of and has undertaken the following responsibilities as a Bidder:
          <ol className="mt-1 list-[lower-alpha] space-y-1 pl-6">
            <li>Carefully examine all of the Bidding Documents;</li>
            <li>Acknowledge all conditions, local or otherwise, affecting the implementation of the Contract;</li>
            <li>Made an estimate of the facilities available and needed for the contract to be bid, if any; and</li>
            <li>Inquire or secure Supplemental Bid Bulletin(s) issued for the {title}.</li>
          </ol>
        </li>
        <li>
          {bidder} did not give or pay directly or indirectly, any commission, amount, fee, or any form of consideration, pecuniary or otherwise, to any person or official, personnel or representative of
          the government in relation to any procurement project or activity.
        </li>
        <li>In case advance payment was made or given to {bidder}, failure to perform or deliver any of the obligations and undertakings in the contract shall be sufficient grounds to constitute criminal liability under existing laws.</li>
      </ol>
      <p>
        IN WITNESS WHEREOF, I have hereunto set my hand this <Blank width="w-12" /> day of <Blank width="w-24" />, 20<Blank width="w-10" /> at <Blank width="w-40" />, Philippines.
      </p>
      <Signatory bidder={bidder} affiant />
      <Jurat />
    </Sheet>
  );
}

const DOMESTIC_COLUMNS = [
  "Item",
  "Description",
  "Source of Domestic Product, as certified by the Relevant Agency",
  "Quantity",
  "Unit price EXW per item",
  "Transportation and all other costs incidental to delivery, per item",
  "Sales and other taxes payable if Contract is awarded, per item",
  "Cost of Incidental Services, if applicable, per item",
  "Total Price, per unit (col 5+6+7+8)",
  "Total Price delivered Final Destination (col 9) x (col 4)",
];

const ABROAD_COLUMNS = [
  "Item",
  "Description",
  "Country of origin",
  "Quantity",
  "Unit price CIF port of entry (specify port) or CIP named place (specify border point or place of destination)",
  "Total CIF or CIP price per item (col. 4 x 5)",
  "Unit Price Delivered Duty Unpaid (DDU)",
  "Unit price Delivered Duty Paid (DDP)",
  "Total Price delivered DDP (col 4 x 8)",
];

/**
 * Price Schedule for Goods (PBD Section VIII): offered from within the Philippines, or from abroad.
 * Blank rows for the bidder to fill in by hand; BPMS never records a bid price outside the sealed bid.
 */
export function PriceSchedule({ reference, bidder, origin }: { reference: string; bidder: string; origin: "domestic" | "abroad" }) {
  const columns = origin === "domestic" ? DOMESTIC_COLUMNS : ABROAD_COLUMNS;
  const cell = "border border-slate-500 p-1 align-top";

  return (
    <article className="mx-auto space-y-3 font-serif text-[11px] leading-snug text-slate-900">
      <h2 className="text-center text-base font-bold">Price Schedule for Goods</h2>
      <p>
        Name of Bidder: <span className="font-semibold">{bidder}</span> · Project ID No.: {reference} · Page <Blank width="w-8" /> of <Blank width="w-8" />
      </p>
      <p className="font-semibold">{origin === "domestic" ? "Pricing Details for Goods Offered from Within the Philippines" : "Pricing Details for Goods Offered from Abroad"}</p>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            {columns.map((_, index) => (
              <th key={index} className={`${cell} text-center font-semibold`}>
                {index + 1}
              </th>
            ))}
          </tr>
          <tr>
            {columns.map((label) => (
              <th key={label} className={`${cell} font-medium`}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: 8 }, (_, row) => (
            <tr key={row}>
              {columns.map((label) => (
                <td key={label} className={`${cell} h-7`} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="font-semibold">Summary of Bid Prices</p>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            {["Item No.", "Item", "Particulars / Description", "Total Amount"].map((label, index) => (
              <th key={label} className={`${cell} font-medium`}>
                {index + 1}
                <br />
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: 5 }, (_, row) => (
            <tr key={row}>
              {[0, 1, 2, 3].map((col) => (
                <td key={col} className={`${cell} h-7`} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Name: <Blank width="w-80" />
      </p>
      <p>
        Signature: <Blank width="w-80" />
      </p>
      <p>
        Duly authorized to sign the Bid for and behalf of: <Blank width="w-64" />
      </p>
    </article>
  );
}
