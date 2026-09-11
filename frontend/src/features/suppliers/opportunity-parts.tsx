import { CalendarCheck, CalendarClock, Gavel, Megaphone, MessageSquareText, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DescriptionList, Money, Timeline, type TimelineItem } from "@/components/ui/data-display";
import { EmptyState } from "@/components/ui/feedback";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import type { BidBulletin, PublishedClarification } from "@/mock/modules/suppliers/opportunities";
import { BID_SECURITY_FORMS, CLARIFICATION_CUTOFF_DAYS, percentOfAmount } from "@/mock/modules/suppliers/rules";
import { SampleValue } from "./disclosure";
import { clarificationCutoff, isPastDemoNow, type Opportunity } from "./opportunities";

/** Key facts from the Invitation to Bid. */
export function OpportunityFacts({ opportunity }: { opportunity: Opportunity }) {
  return (
    <DescriptionList
      columns={2}
      items={[
        { label: "Procuring entity", value: "Bicol Regional Hospital and Medical Center" },
        { label: "Reference no.", value: opportunity.reference },
        { label: "Approved budget for the contract (ABC)", value: <Money value={opportunity.abc} className="font-semibold" /> },
        { label: "Mode of procurement", value: opportunity.modeLabel },
        { label: "Category", value: opportunity.category },
        { label: "Source of funds", value: "General Appropriations Act (GAA) 2026" },
        { label: "Delivery period", value: opportunity.detail.deliveryPeriod },
        { label: "Place of delivery", value: opportunity.detail.deliveryPlace },
        { label: "Lots", value: opportunity.detail.lot },
        {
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
  const cutoff = opportunity.negotiated ? undefined : clarificationCutoff(opportunity.deadline, CLARIFICATION_CUTOFF_DAYS);
  const events: Array<TimelineItem & { sortAt: string }> = [];

  if (opportunity.postedAt) {
    events.push({ id: "posted", sortAt: opportunity.postedAt, at: `${opportunity.postedAt.slice(0, 10)}T08:00:00+08:00`, title: opportunity.negotiated ? "Request for Quotation posted" : "Invitation to Bid posted", icon: Megaphone });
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
    .map((event) => ({ ...event, tone: isPastDemoNow(event.sortAt) ? ("success" as const) : ("brand" as const), meta: isPastDemoNow(event.sortAt) ? "Done" : "Upcoming" }));

  return <Timeline items={items} emptyText="No schedule published yet." />;
}

export function BulletinList({ bulletins }: { bulletins: BidBulletin[] }) {
  if (bulletins.length === 0) {
    return <EmptyState icon={Megaphone} title="No bid bulletins issued" description="Amendments and answers to clarifications are published here as bid bulletins." compact />;
  }

  return (
    <ul className="space-y-4">
      {bulletins.map((bulletin) => (
        <li key={bulletin.id} className="rounded-xl border border-slate-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-slate-900">
              {bulletin.number} — {bulletin.title}
            </p>
            <span className="text-xs text-slate-500">
              {bulletin.reference ? `${bulletin.reference} · ` : ""}Issued {formatDateTime(bulletin.issuedAt)}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600">{bulletin.summary}</p>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-slate-700">
            {bulletin.changes.map((change) => (
              <li key={change}>{change}</li>
            ))}
          </ul>
          {bulletin.deadlineChange ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Badge tone="warning" icon={CalendarCheck}>
                Deadline moved
              </Badge>
              <span className="text-xs text-slate-600">
                {formatDateTime(bulletin.deadlineChange.from)} → <span className="font-semibold">{formatDateTime(bulletin.deadlineChange.to)}</span>
              </span>
            </div>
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
    <ul className="space-y-3">
      {items.map((item) => (
        <li key={item.id} className="rounded-lg border border-slate-200 p-3 text-sm">
          <p className="font-medium text-slate-900">Q: {item.question}</p>
          <p className="mt-1 text-slate-700">A: {item.answer}</p>
          <p className="mt-1 text-xs text-slate-500">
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
        <li key={item} className="flex gap-2">
          <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-500" aria-hidden />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** Acceptable bid security forms with the amount for this ABC (sample percentages). */
export function BidSecurityTable({ abc }: { abc: string }) {
  return (
    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
      {BID_SECURITY_FORMS.map((form) => (
        <li key={form.code} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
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
