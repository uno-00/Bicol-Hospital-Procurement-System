"use client";

import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarCheck, CalendarClock, CalendarPlus, CircleCheck, MapPin, NotebookPen } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { EmptyState, PageSkeleton } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { MeetingDrawer } from "@/features/bac/meeting-drawer";
import { ScheduleMeetingModal } from "@/features/bac/schedule-meeting-modal";
import { useActivityDirectory } from "@/features/bac/use-activity-directory";
import { cn } from "@/lib/cn";
import { formatDate, formatTime } from "@/lib/format";
import { daysFromToday, toDate } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import { MEETING_TYPE_META } from "@/mock/modules/bac/labels";
import { meetingHref } from "@/mock/modules/bac/links";
import { quorumOf } from "@/mock/modules/bac/selectors";
import type { BacMeeting } from "@/mock/modules/bac/types";
import { meetingWorkflow } from "@/mock/modules/bac/workflows";
import { canSeeOffice } from "@/mock/people";
import { useSession } from "@/mock/session";

const MONTH = new Intl.DateTimeFormat("en-PH", { month: "short", timeZone: "Asia/Manila" });
const DAY = new Intl.DateTimeFormat("en-PH", { day: "numeric", timeZone: "Asia/Manila" });

function whenLabel(value: string): string {
  const days = daysFromToday(value);

  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";

  return `In ${days} days`;
}

function UpcomingCard({ meeting, onOpen }: { meeting: BacMeeting; onOpen: () => void }) {
  const days = daysFromToday(meeting.scheduledAt);
  const date = toDate(meeting.scheduledAt);

  return (
    <button type="button" onClick={onOpen} className="flex w-full min-w-0 gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-card transition hover:border-brand-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50">
      <span className={cn("flex w-12 shrink-0 flex-col items-center rounded-lg py-1.5 text-center", days <= 1 ? "bg-brand-50" : "bg-slate-100")}>
        <span className="text-[10px] font-semibold uppercase text-slate-500">{MONTH.format(date)}</span>
        <span className="text-lg font-semibold leading-none text-slate-900">{DAY.format(date)}</span>
      </span>
      <span className="min-w-0 space-y-1">
        <Badge tone={MEETING_TYPE_META[meeting.type].tone}>{MEETING_TYPE_META[meeting.type].label}</Badge>
        <span className="line-clamp-2 block text-sm font-medium text-slate-900">{meeting.title}</span>
        <span className={cn("block text-xs font-medium", days <= 1 ? "text-brand-700" : "text-slate-500")}>
          {whenLabel(meeting.scheduledAt)} · {formatTime(meeting.scheduledAt)}
        </span>
        <span className="flex items-center gap-1 text-xs text-slate-500">
          <MapPin className="size-3 shrink-0" aria-hidden />
          <span className="truncate">{meeting.venue}</span>
        </span>
      </span>
    </button>
  );
}

function MeetingsContent() {
  const { user, can } = useSession();
  const router = useRouter();
  const params = useSearchParams();
  const meetings = useCollection<BacMeeting>("bacMeetings");
  const { byId: activities } = useActivityDirectory();
  const [scheduling, setScheduling] = useState(false);
  const meetingId = params.get("meeting");

  const visible = useMemo(() => meetings.filter((meeting) => user && canSeeOffice(user, meeting.officeId)), [meetings, user]);

  if (!user) {
    return null;
  }

  const upcoming = visible
    .filter((meeting) => meeting.status === "scheduled" && daysFromToday(meeting.scheduledAt) >= 0)
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  const open = (id: string) => router.push(meetingHref(id), { scroll: false });

  const columns: Column<BacMeeting>[] = [
    {
      key: "date",
      header: "Date",
      sortValue: (row) => row.scheduledAt,
      cell: (row) => (
        <div className="whitespace-nowrap">
          <p className="font-medium text-slate-900">{formatDate(row.scheduledAt)}</p>
          <p className="text-xs text-slate-500">{formatTime(row.scheduledAt)}</p>
        </div>
      ),
    },
    {
      key: "meeting",
      header: "Meeting",
      sortValue: (row) => row.title,
      cell: (row) => (
        <div className="min-w-64">
          <p className="font-medium text-slate-900">{row.title}</p>
          <p className="text-xs text-slate-500">{row.number}</p>
        </div>
      ),
    },
    { key: "type", header: "Type", sortValue: (row) => MEETING_TYPE_META[row.type].label, cell: (row) => <Badge tone={MEETING_TYPE_META[row.type].tone}>{MEETING_TYPE_META[row.type].label}</Badge>, hideBelow: "md" },
    {
      key: "activity",
      header: "Activity",
      hideBelow: "lg",
      sortValue: (row) => (row.activityIds[0] ? (activities.get(row.activityIds[0])?.ref ?? "") : ""),
      cell: (row) => <span className="whitespace-nowrap text-xs text-slate-600">{row.activityIds.map((id) => activities.get(id)?.ref ?? id).join(", ") || "—"}</span>,
    },
    {
      key: "quorum",
      header: "Quorum",
      hideBelow: "lg",
      cell: (row) => {
        const quorum = quorumOf(row);

        if (!quorum.recorded) return <span className="text-xs text-slate-400">—</span>;

        return <StatusBadge label={`${quorum.present}/${quorum.voting} ${quorum.met ? "met" : "not met"}`} tone={quorum.met ? "success" : "danger"} />;
      },
    },
    { key: "status", header: "Status", sortValue: (row) => row.status, cell: (row) => <WorkflowStatusBadge workflow={meetingWorkflow} status={row.status} /> },
  ];

  const filters: TableFilter<BacMeeting>[] = [
    { key: "status", label: "Status", options: Object.entries(meetingWorkflow.states).map(([value, state]) => ({ value, label: state.label })), predicate: (row, value) => row.status === value },
    { key: "type", label: "Type", options: Object.entries(MEETING_TYPE_META).map(([value, meta]) => ({ value, label: meta.label })), predicate: (row, value) => row.type === value },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Meetings & Minutes"
        description="BAC proceedings — conferences, bid openings, evaluations and deliberations — with attendance, quorum, minutes and the resolutions they produced."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "BAC & MYCA" }, { label: "Meetings & Minutes" }]}
        actions={
          can("bac.activity.record") ? (
            <Button icon={CalendarPlus} onClick={() => setScheduling(true)}>
              Schedule meeting
            </Button>
          ) : undefined
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Upcoming meetings" value={upcoming.length} icon={CalendarClock} tone="info" hint={upcoming[0] ? `Next: ${whenLabel(upcoming[0].scheduledAt).toLowerCase()}` : "Nothing scheduled"} />
        <StatCard label="Minutes to prepare" value={visible.filter((meeting) => meeting.status === "held").length} icon={NotebookPen} tone="brand" hint="Held, minutes not yet submitted" />
        <StatCard label="Minutes for approval" value={visible.filter((meeting) => meeting.status === "minutes_draft").length} icon={CalendarCheck} tone="warning" hint="Awaiting the BAC Chairperson" />
        <StatCard label="Minutes approved" value={visible.filter((meeting) => meeting.status === "minutes_approved").length} icon={CircleCheck} tone="success" hint="Official record of the proceeding" />
      </div>

      <Card title="Coming up" description="Scheduled proceedings from today onwards." icon={CalendarClock} padded={upcoming.length > 0}>
        {upcoming.length === 0 ? (
          <EmptyState icon={CalendarClock} title="No meetings scheduled" description="Scheduled BAC meetings and conferences appear here." compact />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {upcoming.slice(0, 4).map((meeting) => (
              <UpcomingCard key={meeting.id} meeting={meeting} onOpen={() => open(meeting.id)} />
            ))}
          </div>
        )}
      </Card>

      <DataTable
        rows={visible}
        columns={columns}
        rowKey={(row) => row.id}
        rowHref={(row) => meetingHref(row.id)}
        searchText={(row) => `${row.number} ${row.title} ${row.venue} ${row.agenda.join(" ")} ${row.activityIds.map((id) => activities.get(id)?.ref ?? id).join(" ")}`}
        searchPlaceholder="Search title, reference or agenda…"
        filters={filters}
        initialSort={{ key: "date", direction: "desc" }}
        emptyTitle="No BAC meetings recorded"
        emptyDescription="Schedule a meeting to record its attendance, quorum and minutes."
        caption="BAC meetings"
      />

      <MeetingDrawer meetingId={meetingId} onClose={() => router.replace(routes.bacMeetings, { scroll: false })} />
      <ScheduleMeetingModal
        open={scheduling}
        onClose={() => setScheduling(false)}
        onCreated={(id) => {
          setScheduling(false);
          open(id);
        }}
      />
    </div>
  );
}

export default function MeetingsPage() {
  return (
    <RequirePermission anyOf={["bac.activity.view", "bac.activity.record"]}>
      <Suspense fallback={<PageSkeleton />}>
        <MeetingsContent />
      </Suspense>
    </RequirePermission>
  );
}
