"use client";

import Link from "next/link";
import { CalendarClock, CheckCircle2, CircleAlert, ClipboardList, Link2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { DescriptionList, Money } from "@/components/ui/data-display";
import { Alert } from "@/components/ui/feedback";
import { routes } from "@/config/routes";
import { formatDate } from "@/lib/format";
import { daysFromToday } from "@/mock/clock";
import { EVENT_TYPES } from "@/mock/modules/procurement/timeline";
import type { ProcurementActivity, PurchaseRequest } from "@/mock/modules/procurement/types";
import { missingPostingEvents } from "@/mock/modules/procurement/workflows";
import { STAGES } from "@/mock/spine";
import { nextMilestone, type DownstreamLink } from "./activity-logic";
import type { CafLite } from "./pr-logic";
import { Prose, RelatedLink, formatPlanned } from "./ui";

function liveEvent(activity: ProcurementActivity, type: keyof typeof EVENT_TYPES) {
  return activity.calendar.find((event) => event.type === type && event.status !== "cancelled");
}

function StageGuidance({ activity }: { activity: ProcurementActivity }) {
  switch (activity.status) {
    case "method_pending":
      return (
        <Alert tone="warning" title="Awaiting the procurement mode decision">
          The system has recommended {activity.mode.recommendation.label}. The BAC Chairperson decides the mode and records a written justification.
        </Alert>
      );
    case "method_approved":
      return (
        <Alert tone="success" title={`${activity.modeLabel ?? "Mode"} approved`}>
          Start preparation to draft the Calendar of Activities, then finalise the bidding documents.
        </Alert>
      );
    case "preparation": {
      const missing = missingPostingEvents(activity);
      const documents = activity.documents.find((document) => document.kind === "Bidding documents" || document.kind === "Request for Quotation");
      const checks = [
        { label: missing.length === 0 ? "Calendar of Activities set" : `Set in the calendar: ${missing.map((type) => EVENT_TYPES[type].short.toLowerCase()).join(", ")}`, done: missing.length === 0 },
        { label: documents?.status === "approved" ? "Bidding documents approved" : "Bidding documents awaiting approval", done: documents?.status === "approved" },
        { label: "PhilGEPS posting reference recorded by staff", done: activity.postings.some((posting) => posting.channel === "philgeps" && Boolean(posting.reference)) },
      ];

      return (
        <Card title="Before the opportunity is published" icon={ClipboardList}>
          <ul className="space-y-2 text-sm">
            {checks.map((check) => (
              <li key={check.label} className="flex items-start gap-2">
                {check.done ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden /> : <CircleAlert className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden />}
                <span className="text-slate-700">{check.label}</span>
              </li>
            ))}
          </ul>
        </Card>
      );
    }
    case "posted":
      return (
        <Alert tone="brand" title="Opportunity posted">
          Prospective bidders can obtain the bidding documents. Open bid intake when the pre-bid conference is done; sealed bids are accepted until {formatPlanned(activity.bidDeadline)}.
        </Alert>
      );
    case "receiving":
      return (
        <Alert tone="brand" title="Receiving sealed bids">
          Bids stay sealed until the authorised opening on {formatPlanned(activity.openingAt)}. Only submission metadata is visible before then.
        </Alert>
      );
    case "failed":
      return (
        <Alert tone="danger" title="Declared a failed procurement">
          {activity.history.find((entry) => entry.toStatus === "failed")?.reason ?? "No award was made."} The BAC Secretariat prepares the next procedure.
        </Alert>
      );
    default:
      return null;
  }
}

export function OverviewTab({ activity, prs, fundSource }: { activity: ProcurementActivity; prs: PurchaseRequest[]; fundSource?: string }) {
  const next = nextMilestone(activity);
  const prebid = liveEvent(activity, "prebid");
  const days = next ? daysFromToday(next.plannedAt) : null;

  return (
    <div className="space-y-6">
      <StageGuidance activity={activity} />

      <Card title="About this procurement">
        <div className="space-y-5">
          <Prose text={activity.description} />
          <DescriptionList
            columns={3}
            items={[
              { label: "End user", value: activity.endUserName },
              { label: "Category", value: activity.category },
              { label: "Approved budget (ABC)", value: <Money value={activity.abc} className="font-semibold" /> },
              { label: "Procurement mode", value: activity.modeLabel && activity.mode.decidedCode ? activity.modeLabel : "Pending decision", hint: activity.mode.decidedCode ? undefined : `Recommendation only: ${activity.mode.recommendation.label}` },
              { label: "Fund source", value: fundSource ?? "—" },
              { label: "Delivery period", value: activity.deliveryPeriod || "—" },
              {
                label: activity.prNos.length > 1 ? "Purchase requests" : "Purchase request",
                value: (
                  <span className="flex flex-wrap gap-x-3 gap-y-1">
                    {activity.prIds.map((id, index) =>
                      prs.some((pr) => pr.id === id) ? (
                        <Link key={id} href={routes.purchaseRequest(id)} className="font-medium text-brand-700 hover:underline">
                          {activity.prNos[index] ?? id}
                        </Link>
                      ) : (
                        <span key={id}>{activity.prNos[index] ?? id}</span>
                      ),
                    )}
                  </span>
                ),
              },
              { label: "Fiscal year", value: `FY ${activity.fiscalYear}` },
              ...(activity.mycaId ? [{ label: "Multi-Year Contractual Authority", value: activity.mycaId.toUpperCase() }] : []),
            ]}
          />
        </div>
      </Card>

      <Card title="Key dates" icon={CalendarClock}>
        <DescriptionList
          columns={4}
          items={[
            { label: "Posted", value: activity.postedAt ? formatDate(activity.postedAt) : "Not yet posted" },
            { label: "Pre-bid conference", value: prebid ? formatPlanned(prebid.plannedAt) : "—" },
            { label: "Bid deadline", value: formatPlanned(activity.bidDeadline) },
            { label: "Opening of bids", value: formatPlanned(activity.openingAt) },
            {
              label: "Next milestone",
              value: next ? `${next.label} — ${formatPlanned(next.plannedAt)}` : "None scheduled",
              hint: days === null ? undefined : days === 0 ? "Today" : `In ${days} day${days === 1 ? "" : "s"}`,
              span: 4,
            },
          ]}
        />
      </Card>
    </div>
  );
}

/** Upstream and downstream records of an activity, for the side column. */
export function ActivityRelatedCard({ activity, links, cafs }: { activity: ProcurementActivity; links: DownstreamLink[]; cafs: CafLite[] }) {
  const caf = cafs.find((record) => record.id === activity.cafId) ?? cafs.find((record) => record.status === "issued" && activity.prIds.includes(String(record.prId)));

  return (
    <Card title="Related records" icon={Link2}>
      <ul className="divide-y divide-slate-100">
        {activity.prIds.map((id, index) => (
          <RelatedLink key={id} label="Purchase request" reference={activity.prNos[index] ?? id} href={routes.purchaseRequest(id)} />
        ))}
        {activity.cafNo ? <RelatedLink label="CAF" reference={activity.cafNo} href={caf ? routes.caf(caf.id) : undefined} /> : null}
        {links.map((link) => (
          <RelatedLink key={link.key} label={link.label} reference={link.reference} href={link.href} />
        ))}
        {links.length === 0 ? <li className="py-2 text-xs text-slate-500">Bid opening, evaluation, award and contract records appear here as the procurement reaches them ({STAGES[activity.status].label} now).</li> : null}
      </ul>
    </Card>
  );
}
