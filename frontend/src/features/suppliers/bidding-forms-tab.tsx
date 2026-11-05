"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Checkbox, Field, Select } from "@/components/ui/form";
import { PrintableSheet, PrintButton } from "@/features/contracts/print";
import type { SupplierProfile } from "@/mock/modules/suppliers/types";
import { BidForm, BidSecuringDeclaration, formKindOf, OmnibusSwornStatement, PriceSchedule, type BidderOrganization } from "./bid-forms";
import type { Opportunity } from "./opportunities";

type FormCode = "bid" | "price_domestic" | "price_abroad" | "oss" | "bsd";

const LABELS: Record<FormCode, string> = {
  bid: "Bid Form",
  price_domestic: "Price Schedule — goods offered from within the Philippines",
  price_abroad: "Price Schedule — goods offered from abroad",
  oss: "Omnibus Sworn Statement",
  bsd: "Bid Securing Declaration (only if you give this form of bid security)",
};

const ORGANIZATIONS: BidderOrganization[] = ["Sole proprietorship", "Partnership", "Corporation", "Cooperative", "Joint venture"];

/**
 * Opportunity → Forms: the bidder's forms of the Philippine Bidding Documents for this project
 * (Goods, Section VIII; Infrastructure Projects, Section IX), filled with the project and the
 * company. The bidder fills in the prices by hand, signs every page and notarizes the sworn forms.
 */
export function BiddingFormsTab({ opportunity, profile }: { opportunity: Opportunity; profile: SupplierProfile }) {
  const kind = formKindOf(opportunity.category);
  const available: FormCode[] = kind === "goods" ? ["bid", "price_domestic", "price_abroad", "oss", "bsd"] : ["bid", "oss", "bsd"];
  const [chosen, setChosen] = useState<FormCode[]>(kind === "goods" ? ["bid", "price_domestic", "oss", "bsd"] : ["bid", "oss", "bsd"]);
  const [organization, setOrganization] = useState<BidderOrganization>(profile.organizationType);
  const address = [profile.address, profile.city, profile.province].filter(Boolean).join(", ");
  const shown = available.filter((code) => chosen.includes(code));

  return (
    <div className="space-y-4">
      <Card
        title="Bid forms"
        description={`The forms of the Philippine Bidding Documents for ${kind === "goods" ? "Goods (Section VIII)" : "Infrastructure Projects (Section IX)"} in the GPPB wording (First Edition, May 2025), filled with this project and your company. Write in the prices, sign every page, have the sworn forms notarized, and submit them with your bid. ${kind === "infrastructure" ? "The Bill of Quantities and Detailed Estimates come with the BAC's bidding documents." : ""}`}
        actions={<PrintButton label="Print selected forms" disabled={shown.length === 0} />}
      >
        <div className="grid gap-4 md:grid-cols-2 print:hidden">
          <div className="space-y-2">
            {available.map((code) => (
              <Checkbox key={code} label={LABELS[code]} checked={chosen.includes(code)} onChange={() => setChosen((list) => (list.includes(code) ? list.filter((item) => item !== code) : [...list, code]))} />
            ))}
          </div>
          <Field label="Your kind of organization" htmlFor="oss-org" hint="Chooses the clauses of the Omnibus Sworn Statement that apply to you.">
            <Select id="oss-org" value={organization} onChange={(event) => setOrganization(event.target.value as BidderOrganization)} options={ORGANIZATIONS.map((value) => ({ value, label: value }))} />
          </Field>
        </div>
      </Card>
      <PrintableSheet>
        {shown.map((code, index) => (
          <div key={code} className={index > 0 ? "break-before-page pt-10 print:pt-0" : undefined}>
            {code === "bid" ? <BidForm reference={opportunity.reference} title={opportunity.title} bidder={profile.name} kind={kind} /> : null}
            {code === "price_domestic" ? <PriceSchedule reference={opportunity.reference} bidder={profile.name} origin="domestic" /> : null}
            {code === "price_abroad" ? <PriceSchedule reference={opportunity.reference} bidder={profile.name} origin="abroad" /> : null}
            {code === "oss" ? <OmnibusSwornStatement title={opportunity.title} bidder={profile.name} address={address} organization={organization} kind={kind} /> : null}
            {code === "bsd" ? <BidSecuringDeclaration reference={opportunity.reference} bidder={profile.name} kind={kind} /> : null}
          </div>
        ))}
      </PrintableSheet>
    </div>
  );
}
