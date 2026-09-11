"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Gavel, LockKeyholeOpen, Timer, Users } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { StatusBadge } from "@/components/ui/badge";
import { Button, IconButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Segmented } from "@/components/ui/tabs";
import { TONE_BADGE, TONE_DOT } from "@/components/ui/tone";
import { routes } from "@/config/routes";
import { monthGrid, monthLabel, shiftMonth } from "@/features/procurement/activity-logic";
import { CALENDAR_VIEW_PERMISSIONS } from "@/features/procurement/permissions";
import { DateTile, EVENT_STATUS, EventTypeBadge } from "@/features/procurement/ui";
import { cn } from "@/lib/cn";
import { formatDate, formatTime } from "@/lib/format";
import { DEMO_TODAY } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import { EVENT_TYPE_ORDER, EVENT_TYPES, isTimed } from "@/mock/modules/procurement/timeline";
import type { CalendarEvent, CalendarEventType, ProcurementActivity } from "@/mock/modules/procurement/types";
import { canSeeOffice, officeName } from "@/mock/people";
import { useSession } from "@/mock/session";

interface AgendaRow {
  key: string;
  activity: ProcurementActivity;
  event: CalendarEvent;
  date: string;
}

const KEY_TYPES: CalendarEventType[] = ["pre_procurement", "posting", "prebid", "deadline", "opening"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MAX_CHIPS = 3;

function eventHref(row: AgendaRow): string {
  return `${routes.activity(row.activity.id)}?tab=calendar`;
}

function shortRef(reference: string): string {
  return reference.replace(/^BRHMC-/, "");
}

function timeOf(event: CalendarEvent): string {
  return isTimed(event.plannedAt) ? formatTime(event.plannedAt) : "All day";
}

function MonthGrid({ month, rows }: { month: string; rows: AgendaRow[] }) {
  const byDate = new Map<string, AgendaRow[]>();

  for (const row of rows) {
    byDate.set(row.date, [...(byDate.get(row.date) ?? []), row]);
  }

  return (
    <div className="overflow-x-auto scroll-thin">
      <div className="min-w-[720px]">
        <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50/80 text-center text-xs font-semibold uppercase tracking-wide text-slate-500">
          {WEEKDAYS.map((day) => (
            <div key={day} className="py-2">
              {day}
            </div>
          ))}
        </div>
        {monthGrid(month).map((week, index) => (
          <div key={`${month}-week-${index}`} className="grid grid-cols-7 border-b border-slate-100 last:border-b-0">
            {week.map((date, position) => {
              if (!date) {
                return <div key={`${month}-${index}-${position}`} className="min-h-28 border-r border-slate-100 bg-slate-50/40 last:border-r-0" />;
              }

              const events = (byDate.get(date) ?? []).sort((a, b) => a.event.plannedAt.localeCompare(b.event.plannedAt));
              const today = date === DEMO_TODAY;

              return (
                <div key={date} className={cn("min-h-28 border-r border-slate-100 p-1.5 last:border-r-0", today && "bg-brand-50/40")}>
                  <div className="mb-1 flex items-center justify-between px-0.5">
                    <span className={cn("flex size-6 items-center justify-center rounded-full text-xs font-semibold", today ? "bg-brand-600 text-white" : "text-slate-600")}>{Number(date.slice(8))}</span>
                    {today ? <span className="text-[10px] font-semibold uppercase text-brand-700">Today</span> : null}
                  </div>
                  <ul className="space-y-1">
                    {events.slice(0, MAX_CHIPS).map((row) => (
                      <li key={row.key}>
                        <Link
                          href={eventHref(row)}
                          title={`${row.event.label} — ${row.activity.referenceNo} ${row.activity.title} (${timeOf(row.event)})`}
                          className={cn("block truncate rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset hover:opacity-80", TONE_BADGE[EVENT_TYPES[row.event.type].tone], row.event.status === "done" && "opacity-70")}
                        >
                          {EVENT_TYPES[row.event.type].short} · {shortRef(row.activity.referenceNo)}
                        </Link>
                      </li>
                    ))}
                    {events.length > MAX_CHIPS ? <li className="px-1.5 text-[11px] text-slate-500">+{events.length - MAX_CHIPS} more</li> : null}
                  </ul>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function CalendarContent() {
  const { user } = useSession();
  const activities = useCollection<ProcurementActivity>("procurementActivities");
  const [month, setMonth] = useState(DEMO_TODAY.slice(0, 7));
  const [gridScope, setGridScope] = useState("key");
  const [agendaScope, setAgendaScope] = useState("upcoming");

  if (!user) {
    return null;
  }

  const rows: AgendaRow[] = activities
    .filter((activity) => canSeeOffice(user, activity.officeId))
    .flatMap((activity) => activity.calendar.map((event) => ({ key: `${activity.id}:${event.id}`, activity, event, date: event.plannedAt.slice(0, 10) })));
  const live = rows.filter((row) => row.event.status !== "cancelled" && row.activity.status !== "cancelled");
  const months = Array.from(new Set(live.map((row) => row.date.slice(0, 7)))).sort();
  const firstMonth = [months[0] ?? "2026-09", "2026-09"].sort()[0];
  const lastMonth = [months[months.length - 1] ?? "2026-10", "2026-10"].sort()[1];
  const gridRows = live.filter((row) => row.date.startsWith(month) && (gridScope === "all" || KEY_TYPES.includes(row.event.type)));
  const inMonth = live.filter((row) => row.date.startsWith(month));
  const count = (type: CalendarEventType) => inMonth.filter((row) => row.event.type === type).length;
  const agendaRows = agendaScope === "upcoming" ? rows.filter((row) => row.date >= DEMO_TODAY && row.event.status === "scheduled" && row.activity.status !== "cancelled") : rows;

  const columns: Column<AgendaRow>[] = [
    {
      key: "date",
      header: "Date",
      sortValue: (row) => row.event.plannedAt,
      cell: (row) => (
        <div className="flex items-center gap-3">
          <DateTile value={row.date} muted={row.event.status !== "scheduled"} />
          <span className="whitespace-nowrap text-xs text-slate-600">{timeOf(row.event)}</span>
        </div>
      ),
    },
    {
      key: "event",
      header: "Event",
      sortValue: (row) => row.event.label,
      cell: (row) => (
        <div className="min-w-56">
          <div className="flex flex-wrap items-center gap-2">
            <EventTypeBadge type={row.event.type} />
            <span className="font-medium text-slate-900">{row.event.label}</span>
          </div>
          {row.event.venue ? <p className="mt-0.5 text-xs text-slate-500">{row.event.venue}</p> : null}
          {row.event.changes.length > 0 ? <p className="mt-0.5 text-xs text-amber-700">Rescheduled — {row.event.changes[row.event.changes.length - 1].reason}</p> : null}
        </div>
      ),
    },
    {
      key: "activity",
      header: "Procurement",
      sortValue: (row) => row.activity.referenceNo,
      cell: (row) => (
        <div className="min-w-56 max-w-sm">
          <p className="font-mono text-xs text-slate-500">{row.activity.referenceNo}</p>
          <p className="truncate text-sm text-slate-800">{row.activity.title}</p>
        </div>
      ),
      hideBelow: "md",
    },
    { key: "office", header: "Office", sortValue: (row) => officeName(row.activity.officeId, true), cell: (row) => officeName(row.activity.officeId, true), hideBelow: "lg" },
    {
      key: "status",
      header: "Status",
      sortValue: (row) => row.event.status,
      cell: (row) => {
        const late = row.event.status === "scheduled" && row.date < DEMO_TODAY;

        return <StatusBadge label={late ? "Past due" : EVENT_STATUS[row.event.status].label} tone={late ? "warning" : EVENT_STATUS[row.event.status].tone} />;
      },
    },
  ];

  const agendaMonths = Array.from(new Set(agendaRows.map((row) => row.date.slice(0, 7)))).sort();
  const filters: TableFilter<AgendaRow>[] = [
    { key: "type", label: "Event", options: EVENT_TYPE_ORDER.map((value) => ({ value, label: EVENT_TYPES[value].short })), predicate: (row, value) => row.event.type === value },
    { key: "month", label: "Month", options: agendaMonths.map((value) => ({ value, label: monthLabel(value) })), predicate: (row, value) => row.date.startsWith(value) },
    { key: "status", label: "Status", options: Object.entries(EVENT_STATUS).map(([value, meta]) => ({ value, label: meta.label })), predicate: (row, value) => row.event.status === value },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Calendar of Activities"
        description="Pre-procurement and pre-bid conferences, postings, bid deadlines and openings of every procurement activity in your scope."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Procurement" }, { label: "Calendar of Activities" }]}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Pre-bid conferences" value={count("prebid")} icon={Users} tone="info" hint={monthLabel(month)} />
        <StatCard label="Bid deadlines" value={count("deadline")} icon={Timer} tone="warning" hint={monthLabel(month)} />
        <StatCard label="Bid openings" value={count("opening")} icon={LockKeyholeOpen} tone="violet" hint={monthLabel(month)} />
        <StatCard label="Awards and contracts" value={count("award") + count("contract") + count("ntp")} icon={Gavel} tone="success" hint={monthLabel(month)} />
      </div>

      <Card
        title={monthLabel(month)}
        icon={CalendarDays}
        description={month === DEMO_TODAY.slice(0, 7) ? `Today is ${formatDate(DEMO_TODAY)}.` : "Select an event to open its procurement activity."}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              options={[
                { id: "key", label: "Conferences, deadlines, openings" },
                { id: "all", label: "All events" },
              ]}
              value={gridScope}
              onChange={setGridScope}
            />
            <IconButton icon={ChevronLeft} label="Previous month" size="sm" disabled={month <= firstMonth} onClick={() => setMonth(shiftMonth(month, -1))} className="disabled:opacity-40" />
            <Button size="sm" variant="secondary" onClick={() => setMonth(DEMO_TODAY.slice(0, 7))}>
              Today
            </Button>
            <IconButton icon={ChevronRight} label="Next month" size="sm" disabled={month >= lastMonth} onClick={() => setMonth(shiftMonth(month, 1))} className="disabled:opacity-40" />
          </div>
        }
        padded={false}
        footer={
          <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-600">
            {EVENT_TYPE_ORDER.filter((type) => gridScope === "all" || KEY_TYPES.includes(type)).map((type) => (
              <li key={type} className="inline-flex items-center gap-1.5">
                <span className={cn("size-2 rounded-full", TONE_DOT[EVENT_TYPES[type].tone])} aria-hidden />
                {EVENT_TYPES[type].short}
              </li>
            ))}
          </ul>
        }
      >
        <MonthGrid month={month} rows={gridRows} />
      </Card>

      <div className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Agenda</h2>
            <p className="text-sm text-slate-500">Every calendar event, with its status and any rescheduling.</p>
          </div>
          <Segmented
            options={[
              { id: "upcoming", label: "Upcoming" },
              { id: "all", label: "All events" },
            ]}
            value={agendaScope}
            onChange={setAgendaScope}
          />
        </div>
        <DataTable
          rows={agendaRows}
          columns={columns}
          rowKey={(row) => row.key}
          rowHref={eventHref}
          searchText={(row) => `${row.event.label} ${row.activity.referenceNo} ${row.activity.title} ${row.event.venue ?? ""} ${officeName(row.activity.officeId)}`}
          searchPlaceholder="Search event, reference or title…"
          filters={filters}
          initialSort={{ key: "date", direction: agendaScope === "upcoming" ? "asc" : "desc" }}
          pageSize={12}
          emptyTitle={agendaScope === "upcoming" ? "No upcoming events" : "No calendar events yet"}
          emptyDescription="Events appear here once a Calendar of Activities is set for a procurement activity."
          caption="Calendar agenda"
        />
      </div>
    </div>
  );
}

export default function ProcurementCalendarPage() {
  return (
    <RequirePermission anyOf={CALENDAR_VIEW_PERMISSIONS}>
      <CalendarContent />
    </RequirePermission>
  );
}
