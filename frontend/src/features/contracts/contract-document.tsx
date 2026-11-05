"use client";

import { formatMoney } from "@/lib/format";
import { supplierById } from "@/mock/directory";
import { SIGNATURE_HONESTY } from "@/mock/modules/contracts/config";
import type { Contract } from "@/mock/modules/contracts/types";
import { amountInWords, formatLongDate } from "./format";

/** Item 2(a) of the GPPB Contract Form: the bidding documents that form part of the contract, by type of procurement. */
const CONTRACT_PBD_PARTS: Record<"goods" | "infrastructure" | "consulting", string[]> = {
  goods: [
    "Invitation to Bid;",
    "Instruction to Bidders;",
    "Bid Form, including all the documents/statements contained in the Bidder's bidding envelopes, as annexes, and all other documents submitted (e.g., Bidder's response to request for clarifications on the bid), including corrections to the bid, if any, resulting from the Procuring Entity's bid evaluation;",
    "Bid Data Sheet;",
    "Schedule of Requirements;",
    "Technical Specifications;",
    "General and Special Conditions of Contract;",
    "Supplemental Bid Bulletins, if any; and",
    "Other contract documents that may be required by existing laws and/or the Entity.",
  ],
  infrastructure: [
    "Drawings/Plans;",
    "Scope of Work;",
    "Invitation to Bid;",
    "Instructions to Bidders;",
    "Bid Data Sheet;",
    "Bid Form, including all the documents/statements contained in the Bidder's bidding envelopes, as annexes, and all other documents submitted (e.g., Bidder's response to request for clarifications on the bid), including corrections to the bid, if any, resulting from the Procuring Entity's bid evaluation;",
    "Bill of Quantities;",
    "General and Special Conditions of Contract;",
    "Supplemental Bid Bulletins, if any; and",
    "Other contract documents that may be required by existing laws and/or the Entity.",
  ],
  consulting: [
    "General and Special Conditions of Contract;",
    "Terms of Reference;",
    "Request for Expression of Interest;",
    "Instructions to Bidders;",
    "Bid Data Sheet;",
    "Addenda and/or Supplemental Bid Bulletins, if any;",
    "Bid form, including all the documents/statements contained in the Bidder's bidding envelopes, as annexes, and all other documents/ statements submitted (e.g., bidder's response to request for clarifications on the bid), including corrections to the bid, if any, resulting from the Procuring Entity's bid evaluation;",
    "Eligibility requirements, documents and/or statements; and",
    "Other contract documents that may be required by existing laws and/or the Entity.",
  ],
};

const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"];

function ordinalDay(day: number): string {
  const suffix = day % 100 >= 11 && day % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][day % 10] ?? "th");

  return `${day}${suffix}`;
}

/**
 * The contract in the GPPB standard Contract Form (GPPB Resolution No. 03-2025), filled from
 * the contract record. What the record does not hold (witnesses, the notarial
 * acknowledgment) stays blank for completion on paper.
 */
export function ContractDocument({ contract }: { contract: Contract }) {
  const supplier = supplierById(contract.supplierId);
  const hope = contract.signatures.find((step) => step.role === "hope");
  const supplierSigner = contract.signatures.find((step) => step.role === "supplier");
  const kind = /infra/i.test(contract.category) ? "infrastructure" : /consult/i.test(contract.category) ? "consulting" : "goods";
  const executed = contract.signedAt ? new Date(contract.signedAt) : null;
  const price = `${amountInWords(contract.amount)} (${formatMoney(contract.amount)})`;

  return (
    <article className="mx-auto max-w-2xl font-serif text-[13px] leading-relaxed text-slate-900">
      <h2 className="text-center text-base font-bold uppercase">Contract for {contract.title}</h2>
      <p className="mt-1 text-center text-xs text-slate-600">Contract No. {contract.number}</p>

      <p className="mt-5">
        This CONTRACT executed on the {executed ? ordinalDay(executed.getDate()) : "_____"} day of {executed ? executed.toLocaleString("en-PH", { month: "long" }) : "__________"}{" "}
        {executed ? executed.getFullYear() : "20_____"} by and between:
      </p>
      <p className="mt-3">
        <span className="font-semibold">Bicol Regional Hospital and Medical Center</span>, a government agency of the Republic of the Philippines, hereinafter called &ldquo;the Entity&rdquo;;
      </p>
      <p className="my-2 text-center">-and-</p>
      <p>
        <span className="font-semibold">{supplier?.name ?? "[Name of Supplier/Contractor/Consultant]"}</span>, a company duly organized and existing under the laws of{" "}
        {supplier ? "the Republic of the Philippines" : "[city and country]"}, with principal office at {(supplier && [supplier.address, supplier.city, supplier.province].filter(Boolean).join(", ")) || "[insert address]"},
        hereinafter called &ldquo;the Supplier/Contractor/Consultant&rdquo;.
      </p>

      <p className="mt-4 indent-8">
        WHEREAS, the Entity invited Bids for certain goods and services/works/consulting services, particularly <span className="font-semibold">{contract.title}</span>;
      </p>
      <p className="mt-2 indent-8">
        WHEREAS, the Supplier/Contractor/Consultant submitted a responsive bid and was awarded the contract for the procurement in the total amount of <span className="font-semibold">{price}</span>,
        hereinafter referred to as the &ldquo;Contract Price.&rdquo;
      </p>
      <p className="mt-2 indent-8">NOW, THEREFORE, for and in consideration of the foregoing premises, the parties hereby agree as follows:</p>

      <ol className="mt-3 list-decimal space-y-2 pl-6">
        <li>
          Unless otherwise stated, terms and expressions used in this Contract shall have the same meanings as those assigned to them in the Conditions of Contract, which form an integral part of this
          Contract.
        </li>
        <li>
          The following documents as required by the Implementing Rules and Regulations of Republic Act No. 12009 shall form part and be read and construed as integral parts of this Contract, viz.:
          <ol className="mt-1 list-[lower-alpha] space-y-1 pl-6">
            <li>
              Philippine Bidding Documents (PBD) for the Procurement of {kind === "goods" ? "Goods" : kind === "infrastructure" ? "Infrastructure Projects" : "Consulting Services"}:
              <ul className="mt-1 space-y-0.5 pl-4">
                {CONTRACT_PBD_PARTS[kind].map((part, index) => (
                  <li key={part}>
                    {ROMAN[index]}. {part}
                  </li>
                ))}
              </ul>
            </li>
            <li>Winning bidder&apos;s bid, including the Eligibility Requirements, Technical and Financial Proposals, and all other documents or statements submitted;</li>
            <li>Performance Security;</li>
            <li>
              Notice of Award of Contract
              {contract.noaNo ? ` (${contract.noaNo})` : ""}; and the Bidder&apos;s Conforme thereto; and
            </li>
            <li>
              Other contract documents that may be required by existing laws and/or the Procuring Entity concerned in the PBD, such as but not limited to the Notice to Proceed and Warranty Security.
            </li>
          </ol>
        </li>
        <li>
          In consideration of the Contract Price of {price}, or such other sums as may be determined in accordance with the terms of the Contract, the Supplier/Contractor/Consultant agrees to deliver
          and perform the items and related services for the {contract.title} described herein in accordance with the terms and conditions specified in the Contract and its annexed documents.
        </li>
        <li>
          The Bicol Regional Hospital and Medical Center agrees to pay the above-mentioned sum to the Supplier/Contractor/Consultant in accordance with the schedule and manner provided in the Bidding
          Documents and its annexes.
        </li>
        <li>
          Any dispute, difference, or claim arising out of or relating to this Contract, including its existence, validity, interpretation, breach, or termination thereof, may be submitted to
          arbitration or other form of alternative dispute resolution in accordance with the applicable law, such as Republic Act No. 9285 (Alternative Dispute Resolution Act of 2004) or Executive
          Order No 1008, series 1985 (Construction Industry Arbitration Law).
        </li>
      </ol>

      <p className="mt-4 indent-8">
        IN WITNESS WHEREOF, the parties hereto have caused this Contract to be executed in accordance with the laws of the Republic of the Philippines on the day and year first above written.
      </p>

      <div className="mt-8 grid break-inside-avoid grid-cols-2 gap-10">
        <div>
          <p className="font-semibold">For the Procuring Entity</p>
          <p className="text-xs">Head of the Procuring Entity or Duly Authorized Representative</p>
          <p className="mt-10 border-t border-slate-800 pt-1 font-semibold uppercase">{hope?.signatoryName ?? " "}</p>
          <p>{hope?.signatoryTitle ?? "[Position/Designation]"}</p>
          <p>{hope?.signedAt ? formatLongDate(hope.signedAt) : "[Date]"}</p>
        </div>
        <div>
          <p className="font-semibold">For the Bidder</p>
          <p className="text-xs">Duly authorized to sign the Contract for and behalf of {supplier?.name ?? "[Bidder's Name]"}:</p>
          <p className="mt-10 border-t border-slate-800 pt-1 font-semibold uppercase">{supplierSigner?.signatoryName ?? " "}</p>
          <p>{supplierSigner?.signatoryTitle ?? "[Position/Designation]"}</p>
          <p>{supplierSigner?.signedAt ? formatLongDate(supplierSigner.signedAt) : "[Date]"}</p>
        </div>
      </div>

      <p className="mt-8 text-center">Signed in the presence of:</p>
      <div className="mt-8 grid break-inside-avoid grid-cols-2 gap-10 text-center">
        <div>
          <p className="border-t border-slate-800 pt-1">[Name and Signature]</p>
          <p>Witness – Procuring Entity</p>
        </div>
        <div>
          <p className="border-t border-slate-800 pt-1">[Name and Signature]</p>
          <p>Witness – Supplier</p>
        </div>
      </div>

      <section className="mt-10 break-inside-avoid">
        <h3 className="text-center font-bold uppercase">Acknowledgment</h3>
        <p className="mt-3 indent-8">
          BEFORE ME, A Notary Public for and in the _______________________, City/Province of _____________________, this ______ day of _____________, 20______, personally appeared the above-named
          persons who have satisfactorily proven to me their identity, through their identifying documents written below their names and signatures, that they are the same persons who executed and
          voluntarily signed the foregoing instrument consisting of ____ pages, including this page where this Acknowledgement is written, which they acknowledged before me as their free and voluntary
          act and deed.
        </p>
        <p className="mt-3 indent-8">WITNESS MY HAND AND SEAL this ___ day of [month] [year].</p>
        <div className="mt-6 ml-auto w-72 text-sm">
          <p className="font-semibold">NAME OF NOTARY PUBLIC</p>
          <p>Notarial Commission No. ___________</p>
          <p>Notary Public for ______ until _______</p>
          <p>Roll of Attorneys No. _____</p>
          <p>PTR No. __, [date issued], [place issued]</p>
          <p>IBP No. __, [date issued], [place issued]</p>
        </div>
        <p className="mt-4">Doc. No. _______</p>
        <p>Page No. _______</p>
        <p>Book No. _______</p>
        <p>Series of _______</p>
      </section>
      <p className="mt-8 border-t border-slate-200 pt-2 text-[10px] leading-snug text-slate-500">
        GPPB standard Contract Form (GPPB Resolution No. 03-2025). Signatures in the BPMS are a {SIGNATURE_HONESTY.toLowerCase()}; the printed contract carries the wet signatures and the notarial
        acknowledgment.
      </p>
    </article>
  );
}
