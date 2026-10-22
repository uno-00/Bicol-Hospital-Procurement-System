import { Mail, MapPin, Phone } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Money, RefCode } from "@/components/ui/data-display";
import { Alert } from "@/components/ui/feedback";
import { MetaItem } from "@/components/ui/page-header";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { formatDateTime } from "@/lib/format";
import { BAC_SECRETARIAT_CONTACT, FINANCIAL_PROPOSAL_DOCS, type BidDocumentSlot } from "@/mock/modules/suppliers/opportunities";
import type { Tone } from "@/mock/types";
import { SampleValuesFootnote } from "./disclosure";
import { BidSecurityTable, EligibilityRequirementList, OpportunityFacts } from "./opportunity-parts";
import type { Opportunity, OpportunityPhase } from "./opportunities";

/**
 * Sections of an opportunity shown to suppliers in the portal and to the
 * public. They carry only what the Invitation to Bid publishes.
 */

const RESULT_TONE: Record<OpportunityPhase, Tone> = { open: "info", on_hold: "danger", closed: "info", awarded: "success", failed: "danger" };

/** Header meta row: reference, attributes, ABC, deadline and any bid bulletins. */
export function OpportunityMeta({ opportunity }: { opportunity: Opportunity }) {
  const bulletins = opportunity.detail.bulletins.length;

  return (
    <>
      <MetaItem>
        <RefCode>{opportunity.reference}</RefCode>
      </MetaItem>
      <MetaItem>{opportunity.category}</MetaItem>
      <MetaItem>{opportunity.modeLabel}</MetaItem>
      <MetaItem>
        ABC <Money value={opportunity.abc} className="font-medium text-slate-800" />
      </MetaItem>
      <MetaItem>{opportunity.deadline ? `Deadline ${formatDateTime(opportunity.deadline)}` : "Deadline not published"}</MetaItem>
      {bulletins > 0 ? (
        <MetaItem>
          {opportunity.phase === "open" ? <span className="mr-0.5 size-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden /> : null}
          {bulletins} bid bulletin{bulletins === 1 ? "" : "s"}
        </MetaItem>
      ) : null}
    </>
  );
}

export function OpportunityOverview({ opportunity }: { opportunity: Opportunity }) {
  return (
    <div className="space-y-6">
      {opportunity.resultSummary ? <Alert tone={RESULT_TONE[opportunity.phase]}>{opportunity.resultSummary}</Alert> : null}
      <Card title={opportunity.negotiated ? "Request for Quotation" : "Invitation to Bid"}>
        <h3 className="text-[13px] text-slate-500">Scope of the procurement</h3>
        <p className="mt-1 text-sm leading-relaxed text-slate-800">{opportunity.detail.scope}</p>
        <div className="mt-5 border-t border-slate-100 pt-5">
          <OpportunityFacts opportunity={opportunity} />
        </div>
        {PROCUREMENT_FROM_API ? null : <SampleValuesFootnote className="mt-5 text-xs text-slate-500" />}
      </Card>
    </div>
  );
}

function SlotList({ title, slots }: { title: string; slots: BidDocumentSlot[] }) {
  return (
    <div>
      <p className="text-sm font-medium text-slate-900">{title}</p>
      <ul className="mt-2 space-y-2 text-sm">
        {slots.map((slot) => (
          <li key={slot.code} className="text-slate-700">
            <span className="flex flex-wrap items-start gap-1.5">
              <span className="min-w-0 flex-1">{slot.label}</span>
              {slot.required ? null : <Badge tone="neutral">Optional</Badge>}
            </span>
            {slot.hint ? <span className="mt-0.5 block text-xs text-slate-500">{slot.hint}</span> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function OpportunityRequirements({ opportunity }: { opportunity: Opportunity }) {
  const detail = opportunity.detail;

  if (PROCUREMENT_FROM_API) {
    // Eligibility requirements, bid documents and bid security forms are not configured in BPMS yet.
    return (
      <Card title="Requirements" description="Registration with BRHMC is not automatic eligibility for every procurement.">
        <p className="text-sm text-slate-700">The eligibility requirements, the documents to submit with the bid and the acceptable forms of bid security are stated in the bidding documents for {opportunity.reference}.</p>
        <p className="mt-3 text-sm text-slate-700">Your registration documents must be current and validated by the BAC Secretariat before you can join or bid.</p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card title="Eligibility requirements" description="Registration with BRHMC is not automatic eligibility — every bidder is checked against these requirements.">
        <EligibilityRequirementList items={detail.eligibility} />
      </Card>
      <Card title={opportunity.negotiated ? "Documents submitted with the quotation" : "Documents submitted with the bid"} description="Current documents from your supplier registration are referenced automatically.">
        <div className="grid gap-6 md:grid-cols-3">
          <SlotList title="Eligibility documents" slots={detail.eligibilityDocs} />
          <SlotList title="Technical proposal" slots={detail.technicalDocs} />
          <SlotList title="Financial proposal" slots={FINANCIAL_PROPOSAL_DOCS} />
        </div>
      </Card>
      {opportunity.negotiated ? null : (
        <Card title="Bid security" description="One of these forms. The amount is computed from the ABC.">
          <BidSecurityTable abc={opportunity.abc} />
        </Card>
      )}
    </div>
  );
}

export function BacContactCard() {
  const contact = BAC_SECRETARIAT_CONTACT;

  if (PROCUREMENT_FROM_API) {
    return (
      <Card title="BAC Secretariat">
        <p className="flex items-start gap-2 text-sm text-slate-700">
          <MapPin className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden />
          Bids and Awards Committee Secretariat, Bicol Regional Hospital and Medical Center
        </p>
        <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">Questions on the scope or requirements are answered only through clarification requests, so every bidder receives the same answer.</p>
      </Card>
    );
  }

  return (
    <Card title="BAC Secretariat">
      <ul className="space-y-2.5 text-sm text-slate-700">
        <li>
          <span className="font-medium text-slate-900">{contact.name}</span>
          <span className="block text-xs text-slate-500">{contact.position}</span>
        </li>
        <li className="flex items-center gap-2">
          <Mail className="size-4 shrink-0 text-slate-400" aria-hidden />
          <span className="truncate">{contact.email}</span>
        </li>
        <li className="flex items-center gap-2">
          <Phone className="size-4 shrink-0 text-slate-400" aria-hidden />
          {contact.phone}
        </li>
        <li className="flex items-start gap-2">
          <MapPin className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden />
          {contact.office}
        </li>
      </ul>
      <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">Questions on the scope or requirements are answered only through clarification requests, so every bidder receives the same answer.</p>
    </Card>
  );
}
