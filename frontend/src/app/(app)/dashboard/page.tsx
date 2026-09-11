"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight, Bell, Briefcase, CalendarClock, CheckCircle2, ClipboardCheck, ListTodo } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { StatCard } from "@/components/ui/stat-card";
import { TONE_DOT } from "@/components/ui/tone";
import { routes, safeInternalPath } from "@/config/routes";
import { DASHBOARD_WIDGETS } from "@/features/dashboard/widgets";
import { cn } from "@/lib/cn";
import { formatDate, formatDateTime, formatMoneyCompact, formatRelative } from "@/lib/format";
import { sumAmounts } from "@/lib/decimal";
import { DEMO_NOW, daysFromToday } from "@/mock/clock";
import { useMockState, useNotificationsFor } from "@/mock/hooks";
import { canSeeOffice, officeName } from "@/mock/people";
import { workQueueFor } from "@/mock/registry";
import { actorOf, useSession } from "@/mock/session";
import { LIFECYCLE_PHASES, phaseIndexOf, SPINE, STAGES } from "@/mock/spine";

const WIDGET_SPAN = { full: "lg:col-span-6", "two-thirds": "lg:col-span-4", half: "lg:col-span-3", third: "lg:col-span-2" };

function greeting(): string {
  const hour = Number(new Intl.DateTimeFormat("en-PH", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Manila" }).format(DEMO_NOW));

  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";

  return "Good evening";
}

function DashboardContent() {
  const { user, canAny } = useSession();
  const state = useMockState();
  const notifications = useNotificationsFor(user?.id, user?.roleCodes ?? []);

  const workItems = useMemo(() => (user ? workQueueFor(state, actorOf(user)) : []), [state, user]);

  const seesProcurement = canAny(["procurement.activity.view", "procurement.pr.view"]);

  const projects = useMemo(() => (user && seesProcurement ? SPINE.filter((project) => canSeeOffice(user, project.officeId)) : []), [user, seesProcurement]);

  const deadlines = useMemo(() => {
    const events: Array<{ id: string; label: string; project: string; at: string; href: string }> = [];

    for (const project of projects) {
      const href = project.activityId ? routes.activity(project.activityId) : routes.purchaseRequest(project.prId);

      if (project.keyDates.bidDeadline && daysFromToday(project.keyDates.bidDeadline) >= 0) {
        events.push({ id: `${project.key}-deadline`, label: "Bid submission deadline", project: project.title, at: project.keyDates.bidDeadline, href });
      }

      if (project.keyDates.opening && daysFromToday(project.keyDates.opening) >= 0 && project.keyDates.opening !== project.keyDates.bidDeadline) {
        events.push({ id: `${project.key}-opening`, label: "Bid opening", project: project.title, at: project.keyDates.opening, href });
      }
    }

    events.push(
      ...projects
        .filter((project) => project.key === "ambulance")
        .map((project) => ({ id: "ambulance-prebid", label: "Pre-bid conference", project: project.title, at: "2026-09-17T09:00:00+08:00", href: project.activityId ? routes.activity(project.activityId) : routes.activities })),
    );

    return events.sort((a, b) => a.at.localeCompare(b.at)).slice(0, 5);
  }, [projects]);

  if (!user) {
    return null;
  }

  const unread = notifications.filter((item) => !item.readBy.includes(user.id));
  const active = projects.filter((project) => !["draft_pr", "submitted", "returned", "closed", "failed", "cancelled"].includes(project.stage));
  const activeValue = sumAmounts(active.map((project) => project.abc));
  const firstName = user.name.replace(/^(Dr\.|Atty\.|Engr\.)\s+/, "").split(" ")[0];
  const widgets = DASHBOARD_WIDGETS.filter((widget) => canAny(widget.anyPermission));

  const phaseCounts = LIFECYCLE_PHASES.map((phase, index) => ({
    ...phase,
    count: projects.filter((project) => project.stage !== "closed" && phaseIndexOf(project.stage === "failed" ? "receiving" : project.stage) === index).length,
  }));
  const maxCount = Math.max(1, ...phaseCounts.map((phase) => phase.count));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500">
            {new Intl.DateTimeFormat("en-PH", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Manila" }).format(DEMO_NOW)}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            {greeting()}, {firstName}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-600">
            {user.roles.map((role) => (
              <Badge key={role.code} tone={role.tone}>
                {role.name}
              </Badge>
            ))}
            <span>{user.office.name}</span>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Awaiting your action" value={workItems.filter((item) => item.actions.some((action) => action.permitted)).length} icon={ListTodo} tone="brand" hint={`${workItems.length} item${workItems.length === 1 ? "" : "s"} in your queue`} href={routes.workQueue} />
        <StatCard label="Unread notifications" value={unread.length} icon={Bell} tone="info" hint="Across all modules" href={routes.notifications} />
        {seesProcurement ? (
          <>
            <StatCard label="Active procurements" value={active.length} icon={Briefcase} tone="violet" hint={`${formatMoneyCompact(activeValue)} approved budget`} href={routes.activities} />
            <StatCard label="Upcoming milestones" value={deadlines.length} icon={CalendarClock} tone="warning" hint="Deadlines and openings ahead" href={routes.procurementCalendar} />
          </>
        ) : (
          <>
            <StatCard label="Your office" value={<span className="text-lg">{user.office.shortName}</span>} icon={ClipboardCheck} tone="neutral" hint={user.title} />
            <StatCard label="Account status" value={<span className="text-lg">Active</span>} icon={CheckCircle2} tone="success" hint={`Last sign-in ${formatRelative(user.lastSignInAt)}`} />
          </>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-6">
        <Card
          className="lg:col-span-4"
          title="My work queue"
          description="Records waiting on an action you are allowed to take."
          icon={ListTodo}
          actions={
            <Link href={routes.workQueue} className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
              View all <ArrowRight className="size-4" />
            </Link>
          }
          padded={false}
        >
          {workItems.length === 0 ? (
            <EmptyState icon={CheckCircle2} title="Nothing needs your action" description="When a record reaches a step you are responsible for, it will appear here." compact />
          ) : (
            <ul className="divide-y divide-slate-100">
              {workItems.slice(0, 6).map((item) => (
                <li key={item.key}>
                  <Link href={item.href} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3.5 hover:bg-slate-50">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">{item.title}</p>
                      <p className="text-xs text-slate-500">
                        {item.entityLabel}
                        {item.reference ? ` · ${item.reference}` : ""} · {officeName(item.officeId, true)}
                      </p>
                    </div>
                    <StatusBadge label={item.statusLabel} tone={item.statusTone} />
                    <span className="hidden text-xs font-medium text-brand-700 sm:block">{item.actions.map((action) => action.label).join(" · ")}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="lg:col-span-2" title="Coming up" description="Deadlines and scheduled events." icon={CalendarClock} padded={false}>
          {deadlines.length === 0 ? (
            <EmptyState icon={CalendarClock} title="No upcoming milestones" compact />
          ) : (
            <ul className="divide-y divide-slate-100">
              {deadlines.map((event) => {
                const days = daysFromToday(event.at);

                return (
                  <li key={event.id}>
                    <Link href={event.href} className="flex gap-3 px-5 py-3 hover:bg-slate-50">
                      <span className="flex w-12 shrink-0 flex-col items-center rounded-lg bg-slate-100 py-1.5 text-center">
                        <span className="text-[10px] font-semibold uppercase text-slate-500">{new Intl.DateTimeFormat("en-PH", { month: "short", timeZone: "Asia/Manila" }).format(new Date(event.at))}</span>
                        <span className="text-lg font-semibold leading-none text-slate-900">{new Intl.DateTimeFormat("en-PH", { day: "numeric", timeZone: "Asia/Manila" }).format(new Date(event.at))}</span>
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-slate-900">{event.label}</span>
                        <span className="block truncate text-xs text-slate-500">{event.project}</span>
                        <span className={cn("mt-0.5 block text-xs font-medium", days <= 7 ? "text-amber-700" : "text-slate-500")}>
                          {days === 0 ? "Today" : `In ${days} day${days === 1 ? "" : "s"}`} · {formatDateTime(event.at)}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      {seesProcurement ? (
        <Card title="Procurement pipeline" description="FY 2026 procurements in your scope, by lifecycle phase." icon={Briefcase}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {phaseCounts.map((phase) => (
              <div key={phase.id} className="rounded-lg border border-slate-200 p-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-medium text-slate-600">{phase.label}</span>
                  <span className="text-lg font-semibold tabular-nums text-slate-900">{phase.count}</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-brand-500" style={{ width: `${(phase.count / maxCount) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {projects
              .filter((project) => ["failed", "suspended", "cancelled"].includes(project.stage))
              .map((project) => (
                <Badge key={project.key} tone="danger" dot className="max-w-full whitespace-normal">
                  {STAGES[project.stage].label}: {project.title}
                </Badge>
              ))}
          </div>
        </Card>
      ) : null}

      {widgets.length > 0 ? (
        <div className="grid gap-6 lg:grid-cols-6">
          {widgets.map((widget) => {
            const Widget = widget.Component;

            return (
              <div key={widget.id} className={cn("min-w-0", WIDGET_SPAN[widget.size])}>
                <Widget />
              </div>
            );
          })}
        </div>
      ) : null}

      <Card
        title="Recent notifications"
        icon={Bell}
        padded={false}
        actions={
          <Link href={routes.notifications} className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
            View all <ArrowRight className="size-4" />
          </Link>
        }
      >
        {notifications.length === 0 ? (
          <EmptyState icon={Bell} title="No notifications" compact />
        ) : (
          <ul className="divide-y divide-slate-100">
            {notifications.slice(0, 5).map((item) => (
              <li key={item.id}>
                <Link href={safeInternalPath(item.href, routes.notifications)} className="flex gap-3 px-5 py-3 hover:bg-slate-50">
                  <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", TONE_DOT[item.tone])} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-slate-900">{item.title}</span>
                    <span className="block truncate text-xs text-slate-500">{item.body}</span>
                  </span>
                  <span className="shrink-0 text-xs text-slate-400">{formatDate(item.at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <RequirePermission anyOf={["dashboard.own.view"]}>
      <DashboardContent />
    </RequirePermission>
  );
}
