import { CalendarClock, Gavel, Megaphone, MessageSquareText, Users } from "lucide-react";
import { DescriptionList, Money, RefCode, Timeline, type TimelineItem } from "@/components/ui/data-display";
import { EmptyState } from "@/components/ui/feedback";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import type { BidBulletin, PublishedClarification } from "@/mock/modules/suppliers/opportunities";
import { BID_SECURITY_FORMS, CLARIFICATION_CUTOFF_DAYS, percentOfAmount } from "@/mock/modules/suppliers/rules";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { SampleValue } from "./disclosure";
import { clarificationCutoff, isPastDemoNow, type Opportunity } from "./opportunities";

/** Key facts from the Invitation to Bid. */
export function OpportunityFacts({ opportunity }: { opportunity: Opportunity }) {
  return (
    <DescriptionList
      columns={2}
      items={[
        { label: "Procuring entity", value: "Bicol Regional Hospital and Medical Center" },
        { label: "Reference no.", value: <RefCode>{opportunity.reference}</RefCode> },
        { label: "Approved budget for the contract (ABC)", value: <Money value={opportunity.abc} className="font-semibold" /> },
        { label: "Mode of procurement", value: opportunity.modeLabel },
        { label: "Category", value: opportunity.category },
        ...(PROCUREMENT_FROM_API ? [] : [{ label: "Source of funds", value: "General Appropriations Act (GAA) 2026" }]),
        { label: "Delivery period", value: opportunity.detail.deliveryPeriod },
        { label: "Place of delivery", value: opportunity.detail.deliveryPlace },
        { label: "Lots", value: opportunity.detail.lot },
        // The fee schedule is not configured in BPMS; the bidding documents state it.
        PROCUREMENT_FROM_API
          ? { label: "Bidding documents fee", value: "As stated in the bidding documents" }
          : {
              label: "Bidding documents fee",
              value: opportunity.negotiated ? "None for a Request for Quotation" : <SampleValue>{formatMoney(opportunity.docsFee)}</SampleValue>,
              hint: opportunity.negotiated ? undefined : "Paid at the BRHMC Cashier and recorded by the BAC Secretariat — not processed online.",
            },
      ]}
    />
  );
}

/** Posting, pre-bid, clarification cut-off, bulletins, deadline and opening in date order. */
export function OpportunitySchedule({ opportunity }: { opportunity: Opportunity }) {
  // The clarification cut-off is a sample period; with the backend it is not shown until it is configured.
  const cutoff = opportunity.negotiated || PROCUREMENT_FROM_API ? undefined : clarificationCutoff(opportunity.deadline, CLARIFICATION_CUTOFF_DAYS);
  const events: Array<TimelineItem & { sortAt: string }> = [];

  if (opportunity.postedAt) {
    // A posting date alone is shown at the start of the office day; a recorded timestamp as it is.
    const postedAt = opportunity.postedAt.length > 10 ? opportunity.postedAt : `${opportunity.postedAt}T08:00:00+08:00`;
    events.push({ id: "posted", sortAt: opportunity.postedAt, at: postedAt, title: opportunity.negotiated ? "Request for Quotation posted" : "Invitation to Bid posted", icon: Megaphone });
  }

  if (opportunity.preBidAt) {
    events.push({ id: "prebid", sortAt: opportunity.preBidAt, at: opportunity.preBidAt, title: "Pre-bid conference", description: "BAC Conference Room, Office of the Medical Center Chief. Attendance is optional.", icon: Users });
  }

  if (cutoff) {
    events.push({
      id: "cutoff",
      sortAt: cutoff,
      at: cutoff,
      title: "Last day for clarification requests",
      description: <SampleValue>{`${CLARIFICATION_CUTOFF_DAYS} calendar days before the deadline`}</SampleValue>,
      icon: MessageSquareText,
    });
  }

  for (const bulletin of opportunity.detail.bulletins) {
    events.push({ id: bulletin.id, sortAt: bulletin.issuedAt, at: bulletin.issuedAt, title: `${bulletin.number} issued`, description: bulletin.title, icon: Megaphone });
  }

  if (opportunity.deadline) {
    const moved = opportunity.detail.bulletins.find((bulletin) => bulletin.deadlineChange);

    events.push({
      id: "deadline",
      sortAt: opportunity.deadline,
      at: opportunity.deadline,
      title: opportunity.negotiated ? "Deadline for quotations" : "Deadline for the submission of bids",
      description: moved?.deadlineChange ? `Moved from ${formatDateTime(moved.deadlineChange.from)} by ${moved.number}.` : "Late submissions are rejected and the attempt is recorded.",
      icon: CalendarClock,
    });
  }

  if (opportunity.openingAt && opportunity.openingAt !== opportunity.deadline) {
    events.push({ id: "opening", sortAt: opportunity.openingAt, at: opportunity.openingAt, title: "Opening of bids", description: "Public opening by the BAC, with observers.", icon: Gavel });
  }

  const items = events
    .sort((a, b) => a.sortAt.localeCompare(b.sortAt))
    .map((event) => ({ ...event, tone: isPastDemoNow(event.sortAt) ? ("success" as const) : ("neutral" as const), meta: isPastDemoNow(event.sortAt) ? "Done" : "Upcoming" }));

  return <Timeline items={items} emptyText="No schedule published yet." />;
}

export function BulletinList({ bulletins }: { bulletins: BidBulletin[] }) {
  if (bulletins.length === 0) {
    return <EmptyState icon={Megaphone} title="No bid bulletins issued" description="Amendments and answers to clarifications are published here as bid bulletins." compact />;
  }

  return (
    <ul className="divide-y divide-slate-100">
      {bulletins.map((bulletin) => (
        <li key={bulletin.id} className="py-5 first:pt-0 last:pb-0">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p className="text-sm font-semibold text-slate-900">
              {bulletin.number} — {bulletin.title}
            </p>
            <span className="text-xs text-slate-500">
              {bulletin.reference ? (
                <>
                  <RefCode>{bulletin.reference}</RefCode> ·{" "}
                </>
              ) : null}
              Issued {formatDateTime(bulletin.issuedAt)}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600">{bulletin.summary}</p>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-slate-700 marker:text-slate-400">
            {bulletin.changes.map((change) => (
              <li key={change}>{change}</li>
            ))}
          </ul>
          {bulletin.deadlineChange ? (
            <p className="mt-3 text-xs text-slate-600">
              <span className="font-medium text-slate-900">Deadline moved</span> from {formatDateTime(bulletin.deadlineChange.from)} to{" "}
              <span className="font-semibold text-slate-900">{formatDateTime(bulletin.deadlineChange.to)}</span>
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function PublishedClarificationList({ items }: { items: PublishedClarification[] }) {
  if (items.length === 0) {
    return <p className="text-sm text-slate-500">No clarifications have been answered yet.</p>;
  }

  return (
    <ul className="divide-y divide-slate-100">
      {items.map((item) => (
        <li key={item.id} className="py-4 text-sm first:pt-0 last:pb-0">
          <p className="font-medium text-slate-900">Q: {item.question}</p>
          <p className="mt-1 text-slate-700">A: {item.answer}</p>
          <p className="mt-1.5 text-xs text-slate-500">
            {item.bulletinRef ? `Answered in ${item.bulletinRef}` : "Answered by the BAC Secretariat"}
            {item.answeredAt ? ` · ${formatDate(item.answeredAt)}` : ""}
          </p>
        </li>
      ))}
    </ul>
  );
}

export function EligibilityRequirementList({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2 text-sm text-slate-700">
      {items.map((item) => (
        <li key={item} className="flex gap-2.5">
          <span className="mt-2 size-1 shrink-0 rounded-full bg-slate-400" aria-hidden />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** Acceptable bid security forms with the amount for this ABC (percentages pending validation). */
export function BidSecurityTable({ abc }: { abc: string }) {
  return (
    <ul className="divide-y divide-slate-100 text-sm">
      {BID_SECURITY_FORMS.map((form) => (
        <li key={form.code} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
          <span className="min-w-0">
            <span className="block font-medium text-slate-800">{form.label}</span>
            <span className="block text-xs text-slate-500">{form.description}</span>
          </span>
          <span className="shrink-0 text-right">
            {form.percent === 0 ? (
              <span className="text-slate-600">No amount</span>
            ) : (
              <SampleValue>
                <span className="tabular-nums">
                  {form.percent}% · {formatMoney(percentOfAmount(abc, form.percent))}
                </span>
              </SampleValue>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function deadlineCountdown(deadline: string | undefined, passed: boolean): string {
  if (!deadline) return "No deadline published";
  if (passed) return `Closed ${formatDate(deadline)}`;

  return `Closes ${formatDateTime(deadline)}`;
}
