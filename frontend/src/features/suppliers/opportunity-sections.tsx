import { CalendarDays, ClipboardList, FileText, ListChecks, Mail, MapPin, Phone, ShieldCheck, UserRound, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { DescriptionList } from "@/components/ui/data-display";
import { Alert } from "@/components/ui/feedback";
import { formatDate, formatDateTime } from "@/lib/format";
import { BAC_SECRETARIAT_CONTACT, FINANCIAL_PROPOSAL_DOCS, type BidDocumentSlot } from "@/mock/modules/suppliers/opportunities";
import type { Tone } from "@/mock/types";
import { SampleValuesFootnote } from "./disclosure";
import { BidSecurityTable, EligibilityRequirementList, OpportunityFacts } from "./opportunity-parts";
import type { Opportunity, OpportunityPhase } from "./opportunities";

/**
 * Sections of an opportunity shown to suppliers in the portal and to the
 * public. They carry only what the Invitation to Bid publishes.
 */

const RESULT_TONE: Record<OpportunityPhase, Tone> = { open: "info", on_hold: "warning", closed: "violet", awarded: "success", failed: "danger" };

export function OpportunityOverview({ opportunity }: { opportunity: Opportunity }) {
  return (
    <div className="space-y-6">
      {opportunity.resultSummary ? (
        <Alert tone={RESULT_TONE[opportunity.phase]} title={opportunity.statusLabel}>
          {opportunity.resultSummary}
        </Alert>
      ) : null}
      <Card title="Scope of the procurement" icon={FileText}>
        <p className="text-sm leading-relaxed text-slate-700">{opportunity.detail.scope}</p>
      </Card>
      <Card title={opportunity.negotiated ? "Request for Quotation — key facts" : "Invitation to Bid — key facts"} icon={ClipboardList}>
        <OpportunityFacts opportunity={opportunity} />
        <SampleValuesFootnote className="mt-5 text-xs text-slate-500" />
      </Card>
    </div>
  );
}

function SlotList({ title, slots }: { title: string; slots: BidDocumentSlot[] }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</p>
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

  return (
    <div className="space-y-6">
      <Card title="Eligibility requirements" icon={ShieldCheck} description="Registration with BRHMC is not automatic eligibility — every bidder is checked against these requirements.">
        <EligibilityRequirementList items={detail.eligibility} />
      </Card>
      <Card title={opportunity.negotiated ? "Documents submitted with the quotation" : "Documents submitted with the bid"} icon={ListChecks} description="Current documents from your supplier registration are referenced automatically.">
        <div className="grid gap-6 md:grid-cols-3">
          <SlotList title="Eligibility documents" slots={detail.eligibilityDocs} />
          <SlotList title="Technical proposal" slots={detail.technicalDocs} />
          <SlotList title="Financial proposal" slots={FINANCIAL_PROPOSAL_DOCS} />
        </div>
      </Card>
      {opportunity.negotiated ? null : (
        <Card title="Bid security" icon={Wallet} description="One of these forms. The amount is computed from the ABC.">
          <BidSecurityTable abc={opportunity.abc} />
        </Card>
      )}
    </div>
  );
}

export function KeyDatesCard({ opportunity }: { opportunity: Opportunity }) {
  return (
    <Card title="Key dates" icon={CalendarDays}>
      <DescriptionList
        columns={1}
        items={[
          { label: opportunity.negotiated ? "Request for Quotation posted" : "Invitation to Bid posted", value: formatDate(opportunity.postedAt) },
          ...(opportunity.preBidAt ? [{ label: "Pre-bid conference", value: formatDateTime(opportunity.preBidAt) }] : []),
          { label: opportunity.negotiated ? "Deadline for quotations" : "Deadline for bids", value: formatDateTime(opportunity.deadline) },
          { label: "Opening", value: formatDateTime(opportunity.openingAt) },
        ]}
      />
      <p className="mt-4 text-xs text-slate-500">All times are Philippine Standard Time.</p>
    </Card>
  );
}

export function BacContactCard() {
  const contact = BAC_SECRETARIAT_CONTACT;

  return (
    <Card title="BAC Secretariat" icon={UserRound}>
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
