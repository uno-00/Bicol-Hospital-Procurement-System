"use client";

import Link from "next/link";
import { CalendarClock, ShieldCheck, Stamp } from "lucide-react";
import { Badge, MockBadge, StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { useActivityDirectory } from "@/features/bac/use-activity-directory";
import type { DashboardWidget } from "@/features/dashboard/types";
import { CardSummary, DateBlock, ROW_LINK } from "@/features/dashboard/ui";
import { cn } from "@/lib/cn";
import { sumAmounts } from "@/lib/decimal";
import { formatDate, formatDateTime, formatMoneyCompact, formatTime } from "@/lib/format";
import { daysFromToday, toDate } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import { MEETING_TYPE_META, RESOLUTION_TYPE_META } from "@/mock/modules/bac/labels";
import { meetingHref } from "@/mock/modules/bac/links";
import { mycaValidity } from "@/mock/modules/bac/rules";
import { coverageLabel, sumYearAmounts } from "@/mock/modules/bac/selectors";
import type { BacMeeting, BacResolution, MycaRequest } from "@/mock/modules/bac/types";
import { canSeeOffice } from "@/mock/people";
import { useSession } from "@/mock/session";

/** Dashboard cards contributed by the BAC & MYCA module (owned by that module). */

const UPCOMING_LIMIT = 5;

function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return count === 1 ? singular : pluralForm;
}

function whenLabel(value: string): string {
  const days = daysFromToday(value);

  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";

  return `In ${days} days`;
}

/** BAC Chairperson: resolutions submitted for approval, oldest first. */
function ResolutionsAwaitingApproval() {
  const { user } = useSession();
  const resolutions = useCollection<BacResolution>("bacResolutions");
  const meetings = useCollection<BacMeeting>("bacMeetings");
  const { byId: activities } = useActivityDirectory();

  if (!user) {
    return null;
  }

  const items = resolutions
    .filter((resolution) => resolution.status === "for_approval" && canSeeOffice(user, resolution.officeId))
    .sort((a, b) => (a.submittedAt ?? a.updatedAt).localeCompare(b.submittedAt ?? b.updatedAt));
  const minutes = meetings.filter((meeting) => meeting.status === "minutes_draft" && canSeeOffice(user, meeting.officeId));

  return (
    <Card
      title="Resolutions awaiting approval"
      description="The person who drafted or submitted a resolution cannot approve it."
      padded={false}
      actions={
        <TextLink href={routes.bacResolutions} arrow>
          All resolutions
        </TextLink>
      }
      footer={
        minutes.length > 0 ? (
          <TextLink href={minutes.length === 1 ? meetingHref(minutes[0].id) : routes.bacMeetings} arrow>
            {`${minutes.length} set${minutes.length === 1 ? "" : "s"} of minutes also awaiting your approval`}
          </TextLink>
        ) : undefined
      }
    >
      {items.length === 0 ? (
        <EmptyState icon={Stamp} title="Nothing awaiting your approval" description="Resolutions submitted by the BAC Secretariat or members appear here." compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((resolution) => {
            const activity = resolution.activityId ? activities.get(resolution.activityId) : undefined;

            return (
              <li key={resolution.id}>
                <Link href={routes.bacResolution(resolution.id)} className="row-link flex flex-wrap items-start gap-x-4 gap-y-1.5 px-5 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs tabular-nums text-slate-500">
                      BAC Resolution No. {resolution.seq}
                      {activity ? ` · ${activity.ref}` : ""}
                    </span>
                    <span className="line-clamp-2 block text-sm font-medium text-slate-900">{resolution.title}</span>
                    <span className="block text-xs text-slate-500">
                      Drafted by {resolution.draftedByName}
                      {resolution.submittedAt ? ` · submitted ${formatDateTime(resolution.submittedAt)}` : ""}
                    </span>
                  </span>
                  <Badge>{RESOLUTION_TYPE_META[resolution.type].label}</Badge>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/** BAC Secretariat: scheduled proceedings from today onwards, and minutes still to prepare. */
function UpcomingBacMeetings() {
  const { user } = useSession();
  const meetings = useCollection<BacMeeting>("bacMeetings");
  const { byId: activities } = useActivityDirectory();

  if (!user) {
    return null;
  }

  const visible = meetings.filter((meeting) => canSeeOffice(user, meeting.officeId));
  const upcoming = visible.filter((meeting) => meeting.status === "scheduled" && daysFromToday(meeting.scheduledAt) >= 0).sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  const shown = upcoming.slice(0, UPCOMING_LIMIT);
  const toPrepare = visible.filter((meeting) => meeting.status === "held");

  return (
    <Card
      title="Upcoming BAC meetings"
      description="Attendance is recorded on the day."
      padded={false}
      actions={
        <TextLink href={routes.bacMeetings} arrow>
          All meetings
        </TextLink>
      }
      footer={
        toPrepare.length > 0 || upcoming.length > shown.length ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            {toPrepare.length > 0 ? (
              <TextLink href={toPrepare.length === 1 ? meetingHref(toPrepare[0].id) : routes.bacMeetings} arrow>
                {`${toPrepare.length} ${plural(toPrepare.length, "meeting")} held — minutes still to prepare`}
              </TextLink>
            ) : (
              <span />
            )}
            {upcoming.length > shown.length ? <span className="text-xs text-slate-500">+{upcoming.length - shown.length} more scheduled</span> : null}
          </div>
        ) : undefined
      }
    >
      {shown.length === 0 ? (
        <EmptyState icon={CalendarClock} title="No meetings scheduled" description="Scheduled BAC meetings and conferences appear here." compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {shown.map((meeting) => {
            const days = daysFromToday(meeting.scheduledAt);
            const refs = meeting.activityIds.map((id) => activities.get(id)?.ref ?? id).join(", ");

            return (
              <li key={meeting.id}>
                <Link href={meetingHref(meeting.id)} className="row-link flex gap-4 px-5 py-3">
                  <DateBlock date={toDate(meeting.scheduledAt)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-900">{meeting.title}</span>
                    <span className={cn("block text-xs tabular-nums", days <= 1 ? "font-medium text-slate-700" : "text-slate-500")}>
                      {whenLabel(meeting.scheduledAt)} · {formatTime(meeting.scheduledAt)}
                      {refs ? ` · ${refs}` : ""}
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      {MEETING_TYPE_META[meeting.type].label} · {meeting.venue}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/** Budget Officer: endorsed requests awaiting the DBM-issued MYCA, and recorded authorities by validity. */
function MycaRecords() {
  const { user } = useSession();
  const requests = useCollection<MycaRequest>("mycaRequests");

  if (!user) {
    return null;
  }

  const visible = requests.filter((request) => canSeeOffice(user, request.officeId));
  const awaiting = visible.filter((request) => request.status === "endorsed").sort((a, b) => (a.endorsedAt ?? a.updatedAt).localeCompare(b.endorsedAt ?? b.updatedAt));
  const recorded = visible
    .filter((request) => request.status === "issued_recorded" && request.issuance)
    .sort((a, b) => (a.issuance?.validTo ?? "").localeCompare(b.issuance?.validTo ?? ""));
  const authorised = sumAmounts(recorded.map((request) => (request.issuance ? sumYearAmounts(request.issuance.yearlyAmounts) : "0")));

  return (
    <Card
      title="MYCA records"
      description="Issued by DBM outside BPMS; recorded by the Budget Section from the certified copy."
      padded={false}
      actions={
        <TextLink href={routes.myca} arrow>
          MYCA register
        </TextLink>
      }
    >
      <CardSummary value={recorded.length} aside={<MockBadge>Recorded by staff</MockBadge>}>
        recorded {plural(recorded.length, "authority", "authorities")} · {formatMoneyCompact(authorised)} authorised
      </CardSummary>
      {awaiting.length === 0 && recorded.length === 0 ? (
        <EmptyState icon={ShieldCheck} title="No MYCA records yet" description="Endorsed requests and recorded authorities appear here." compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {awaiting.map((request) => (
            <li key={request.id}>
              <Link href={routes.mycaRequest(request.id)} className={ROW_LINK}>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs tabular-nums text-slate-500">
                    {request.number} · {coverageLabel(request.startFiscalYear, request.endFiscalYear)}
                  </span>
                  <span className="block truncate text-sm font-medium text-slate-900">{request.title}</span>
                  <span className="block text-xs text-slate-500">
                    Endorsed {formatDate(request.endorsedAt)} · {formatMoneyCompact(request.totalCost)}
                  </span>
                </span>
                <StatusBadge label={request.issuance ? "Details entered — record issuance" : "Awaiting DBM issuance"} tone="info" />
              </Link>
            </li>
          ))}
          {recorded.map((request) => {
            const validity = mycaValidity(request);

            return (
              <li key={request.id}>
                <Link href={routes.mycaRequest(request.id)} className={ROW_LINK}>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs tabular-nums text-slate-500">
                      {request.issuance?.reference} · {coverageLabel(request.startFiscalYear, request.endFiscalYear)}
                    </span>
                    <span className="block truncate text-sm font-medium text-slate-900">{request.title}</span>
                    <span className="block text-xs text-slate-500">
                      Valid {formatDate(request.issuance?.validFrom)} – {formatDate(request.issuance?.validTo)}
                    </span>
                  </span>
                  <StatusBadge label={validity.label} tone={validity.tone} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

export const bacWidgets: DashboardWidget[] = [
  { id: "bac-resolutions-awaiting-approval", title: "Resolutions awaiting approval", anyPermission: ["bac.resolution.approve"], column: "main", order: 70, Component: ResolutionsAwaitingApproval },
  { id: "bac-upcoming-meetings", title: "Upcoming BAC meetings", anyPermission: ["bac.activity.record"], column: "side", order: 71, Component: UpcomingBacMeetings },
  { id: "myca-records", title: "MYCA records", anyPermission: ["myca.record.manage"], column: "main", order: 72, Component: MycaRecords },
];
