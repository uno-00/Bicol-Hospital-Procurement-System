"use client";

import Link from "next/link";
import { ArrowRight, CalendarClock, MapPin, ShieldCheck, Stamp } from "lucide-react";
import { Badge, MockBadge, StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { routes } from "@/config/routes";
import { useActivityDirectory } from "@/features/bac/use-activity-directory";
import type { DashboardWidget } from "@/features/dashboard/types";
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

const MONTH = new Intl.DateTimeFormat("en-PH", { month: "short", timeZone: "Asia/Manila" });
const DAY = new Intl.DateTimeFormat("en-PH", { day: "numeric", timeZone: "Asia/Manila" });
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

function ViewAll({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
      {label} <ArrowRight className="size-4" aria-hidden />
    </Link>
  );
}

function FooterLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline">
      {children} <ArrowRight className="size-3.5" aria-hidden />
    </Link>
  );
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
      description="Submitted to the BAC Chairperson. The person who drafted or submitted a resolution cannot approve it."
      icon={Stamp}
      padded={false}
      actions={<ViewAll href={routes.bacResolutions} label="All resolutions" />}
      footer={
        minutes.length > 0 ? (
          <FooterLink href={minutes.length === 1 ? meetingHref(minutes[0].id) : routes.bacMeetings}>
            {`${minutes.length} set${minutes.length === 1 ? "" : "s"} of minutes also awaiting your approval`}
          </FooterLink>
        ) : undefined
      }
    >
      {items.length === 0 ? (
        <EmptyState icon={Stamp} title="Nothing awaiting your approval" description="Resolutions submitted by the BAC Secretariat or members appear here." compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((resolution) => {
            const activity = resolution.activityId ? activities.get(resolution.activityId) : undefined;
            const type = RESOLUTION_TYPE_META[resolution.type];

            return (
              <li key={resolution.id}>
                <Link href={routes.bacResolution(resolution.id)} className="flex flex-wrap items-start gap-x-4 gap-y-1.5 px-5 py-3.5 hover:bg-slate-50">
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-medium text-slate-500">
                      BAC Resolution No. {resolution.seq}
                      {activity ? ` · ${activity.ref}` : ""}
                    </span>
                    <span className="line-clamp-2 block text-sm font-medium text-slate-900">{resolution.title}</span>
                    <span className="block text-xs text-slate-500">
                      Drafted by {resolution.draftedByName}
                      {resolution.submittedAt ? ` · submitted ${formatDateTime(resolution.submittedAt)}` : ""}
                    </span>
                  </span>
                  <Badge tone={type.tone}>{type.label}</Badge>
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
      description="Scheduled proceedings from today onwards. Attendance is recorded on the day."
      icon={CalendarClock}
      padded={false}
      actions={<ViewAll href={routes.bacMeetings} label="All meetings" />}
      footer={
        toPrepare.length > 0 || upcoming.length > shown.length ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            {toPrepare.length > 0 ? (
              <FooterLink href={toPrepare.length === 1 ? meetingHref(toPrepare[0].id) : routes.bacMeetings}>
                {`${toPrepare.length} ${plural(toPrepare.length, "meeting")} held — minutes still to prepare`}
              </FooterLink>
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
            const date = toDate(meeting.scheduledAt);
            const refs = meeting.activityIds.map((id) => activities.get(id)?.ref ?? id).join(", ");
            const type = MEETING_TYPE_META[meeting.type];

            return (
              <li key={meeting.id}>
                <Link href={meetingHref(meeting.id)} className="flex gap-3 px-5 py-3 hover:bg-slate-50">
                  <span className={cn("flex w-12 shrink-0 flex-col items-center rounded-lg py-1.5 text-center", days <= 1 ? "bg-brand-50" : "bg-slate-100")}>
                    <span className="text-[10px] font-semibold uppercase text-slate-500">{MONTH.format(date)}</span>
                    <span className="text-lg font-semibold leading-none text-slate-900">{DAY.format(date)}</span>
                  </span>
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="block truncate text-sm font-medium text-slate-900">{meeting.title}</span>
                    <span className={cn("block text-xs font-medium", days <= 1 ? "text-brand-700" : "text-slate-500")}>
                      {whenLabel(meeting.scheduledAt)} · {formatTime(meeting.scheduledAt)}
                      {refs ? ` · ${refs}` : ""}
                    </span>
                    <span className="flex items-center gap-1 text-xs text-slate-500">
                      <MapPin className="size-3 shrink-0" aria-hidden />
                      <span className="truncate">{meeting.venue}</span>
                    </span>
                  </span>
                  <span className="hidden shrink-0 self-start sm:block">
                    <Badge tone={type.tone}>{type.label}</Badge>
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
      description="Authorities issued by DBM outside BPMS, as recorded by the Budget Section from the certified copy."
      icon={ShieldCheck}
      padded={false}
      actions={<ViewAll href={routes.myca} label="MYCA register" />}
    >
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 border-b border-slate-100 px-5 py-4">
        <span className="text-3xl font-semibold tabular-nums text-slate-900">{recorded.length}</span>
        <span className="text-sm text-slate-500">
          recorded {plural(recorded.length, "authority", "authorities")} · {formatMoneyCompact(authorised)} authorised
        </span>
        <span className="ml-auto">
          <MockBadge>Recorded by staff</MockBadge>
        </span>
      </div>
      {awaiting.length === 0 && recorded.length === 0 ? (
        <EmptyState icon={ShieldCheck} title="No MYCA records yet" description="Endorsed requests and recorded authorities appear here." compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {awaiting.map((request) => (
            <li key={request.id}>
              <Link href={routes.mycaRequest(request.id)} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3 hover:bg-slate-50">
                <span className="min-w-0 flex-1">
                  <span className="block font-mono text-xs text-slate-500">
                    {request.number} · {coverageLabel(request.startFiscalYear, request.endFiscalYear)}
                  </span>
                  <span className="block truncate text-sm font-medium text-slate-900">{request.title}</span>
                  <span className="block text-xs text-slate-500">
                    Endorsed {formatDate(request.endorsedAt)} · {formatMoneyCompact(request.totalCost)}
                  </span>
                </span>
                <StatusBadge label={request.issuance ? "Details entered — record issuance" : "Awaiting DBM issuance"} tone="warning" />
              </Link>
            </li>
          ))}
          {recorded.map((request) => {
            const validity = mycaValidity(request);

            return (
              <li key={request.id}>
                <Link href={routes.mycaRequest(request.id)} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3 hover:bg-slate-50">
                  <span className="min-w-0 flex-1">
                    <span className="block font-mono text-xs text-slate-500">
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
  { id: "bac-resolutions-awaiting-approval", title: "Resolutions awaiting approval", anyPermission: ["bac.resolution.approve"], size: "half", order: 70, Component: ResolutionsAwaitingApproval },
  { id: "bac-upcoming-meetings", title: "Upcoming BAC meetings", anyPermission: ["bac.activity.record"], size: "half", order: 71, Component: UpcomingBacMeetings },
  { id: "myca-records", title: "MYCA records", anyPermission: ["myca.record.manage"], size: "half", order: 72, Component: MycaRecords },
];
