"use client";

import { CheckCircle2, CircleAlert } from "lucide-react";
import { MockBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { DescriptionList, Money, RefCode } from "@/components/ui/data-display";
import { Alert } from "@/components/ui/feedback";
import { TextLink } from "@/components/ui/text-link";
import { TraceabilityChain } from "@/components/workflow/lifecycle";
import { routes } from "@/config/routes";
import { formatDate } from "@/lib/format";
import { daysFromToday } from "@/mock/clock";
import { EVENT_TYPES } from "@/mock/modules/procurement/timeline";
import type { ProcurementActivity, PurchaseRequest } from "@/mock/modules/procurement/types";
import { missingPostingEvents } from "@/mock/modules/procurement/workflows";
import { SPINE_BY_KEY } from "@/mock/spine";
import { nextMilestone, type DownstreamLink } from "./activity-logic";
import type { CafLite } from "./pr-logic";
import { Prose, RelatedLink, formatPlanned } from "./ui";

function liveEvent(activity: ProcurementActivity, type: keyof typeof EVENT_TYPES) {
  return activity.calendar.find((event) => event.type === type && event.status !== "cancelled");
}

/** What the current stage means for the work in this tab. The mode decision is explained in the Next step card. */
function StageGuidance({ activity }: { activity: ProcurementActivity }) {
  switch (activity.status) {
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
        <Card title="Before the opportunity is published">
          <ul className="space-y-2 text-sm">
            {checks.map((check) => (
              <li key={check.label} className="flex items-start gap-2">
                {check.done ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden /> : <CircleAlert className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden />}
                <span className={check.done ? "text-slate-600" : "text-slate-800"}>{check.label}</span>
              </li>
            ))}
          </ul>
        </Card>
      );
    }
    case "posted":
      return (
        <Alert tone="info" title="Opportunity posted">
          Prospective bidders can obtain the bidding documents. Open bid intake when the pre-bid conference is done; sealed bids are accepted until {formatPlanned(activity.bidDeadline)}.
        </Alert>
      );
    case "receiving":
      return (
        <Alert tone="info" title="Receiving sealed bids">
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
  const decided = Boolean(activity.modeLabel && activity.mode.decidedCode);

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
              {
                label: "Procurement mode",
                value: decided ? activity.modeLabel : "Pending decision",
                hint: decided ? (activity.mode.decidedByName ? `Decided by ${activity.mode.decidedByName}` : undefined) : `Recommendation only: ${activity.mode.recommendation.label}`,
              },
              { label: "Fund source", value: fundSource ?? "—" },
              { label: "Delivery period", value: activity.deliveryPeriod || "—" },
              {
                label: activity.prNos.length > 1 ? "Purchase requests" : "Purchase request",
                value: (
                  <span className="flex flex-wrap gap-x-3 gap-y-1">
                    {activity.prIds.map((id, index) =>
                      prs.some((pr) => pr.id === id) ? (
                        <TextLink key={id} href={routes.purchaseRequest(id)} className="tabular-nums">
                          {activity.prNos[index] ?? id}
                        </TextLink>
                      ) : (
                        <RefCode key={id}>{activity.prNos[index] ?? id}</RefCode>
                      ),
                    )}
                  </span>
                ),
              },
              { label: "Fiscal year", value: `FY ${activity.fiscalYear}` },
              ...(activity.mycaId ? [{ label: "Multi-Year Contractual Authority", value: <RefCode>{activity.mycaId.toUpperCase()}</RefCode> }] : []),
              {
                label: "PhilGEPS reference",
                value: activity.philgepsRef ? (
                  <span className="flex flex-wrap items-center gap-1.5">
                    <RefCode>{activity.philgepsRef}</RefCode>
                    <MockBadge>Recorded by staff</MockBadge>
                  </span>
                ) : (
                  "Not yet recorded"
                ),
              },
              { label: "Bid bulletins", value: activity.bulletins.length === 0 ? "None issued" : `${activity.bulletins.length} issued` },
            ]}
          />
        </div>
      </Card>

      <Card title="Key dates">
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

/** The single "Linked records" card of an activity: the traceability spine, plus the Bidding records of later stages. */
export function ActivityLinkedRecords({ activity, links, cafs }: { activity: ProcurementActivity; links: DownstreamLink[]; cafs: CafLite[] }) {
  const caf = cafs.find((record) => record.id === activity.cafId) ?? cafs.find((record) => record.status === "issued" && activity.prIds.includes(String(record.prId)));
  const projectKey = activity.projectKey && SPINE_BY_KEY.has(activity.projectKey) ? activity.projectKey : undefined;

  if (projectKey) {
    const bidding = links.filter((link) => link.key === "opening" || link.key === "evaluation");

    return (
      <Card title="Linked records">
        <TraceabilityChain projectKey={projectKey} variant="list" />
        {bidding.length > 0 ? (
          <ul className="mt-2 divide-y divide-slate-100 border-t border-slate-100 pt-2">
            {bidding.map((link) => (
              <RelatedLink key={link.key} label={link.label} reference={link.reference} href={link.href} />
            ))}
          </ul>
        ) : null}
      </Card>
    );
  }

  return (
    <Card title="Linked records">
      <ul className="divide-y divide-slate-100">
        {activity.prIds.map((id, index) => (
          <RelatedLink key={id} label="Purchase request" reference={activity.prNos[index] ?? id} href={routes.purchaseRequest(id)} />
        ))}
        {activity.cafNo ? <RelatedLink label="CAF" reference={activity.cafNo} href={caf ? routes.caf(caf.id) : undefined} /> : null}
        {links.map((link) => (
          <RelatedLink key={link.key} label={link.label} reference={link.reference} href={link.href} />
        ))}
      </ul>
      {links.length === 0 ? <p className="mt-3 text-xs text-slate-500">Bid opening, evaluation, award and contract records appear here as the procurement reaches them.</p> : null}
    </Card>
  );
}
