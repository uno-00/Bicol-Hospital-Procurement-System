"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, type ReactNode } from "react";
import { Briefcase, CalendarClock, CheckCircle2 } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { StatCard } from "@/components/ui/stat-card";
import { TextLink } from "@/components/ui/text-link";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { visibleNav } from "@/config/nav";
import { routes } from "@/config/routes";
import { DateBlock, ROW_LINK } from "@/features/dashboard/ui";
import { DASHBOARD_WIDGETS } from "@/features/dashboard/widgets";
import { cn } from "@/lib/cn";
import { sumAmounts } from "@/lib/decimal";
import { formatMoneyCompact, formatTime } from "@/lib/format";
import { DEMO_NOW, daysFromToday, toDate } from "@/mock/clock";
import { useCollection, useMockState } from "@/mock/hooks";
import { canSeeOffice, officeName } from "@/mock/people";
import { workQueueFor } from "@/mock/registry";
import { actorOf, useSession } from "@/mock/session";
import { LIFECYCLE_PHASES, phaseIndexOf, SPINE, type ActivityStage, type SpineProject } from "@/mock/spine";

interface LiveActivity {
  id: string;
  title: string;
  officeId: string;
  status: string;
  abc: string;
  calendar?: Array<{ id: string; type: string; label: string; plannedAt: string; status: string }>;
}

/** What the dashboard needs from a procurement, from the sample storyline or the backend. */
type DashboardProject = Pick<SpineProject, "key" | "title" | "officeId" | "abc"> & { stage: ActivityStage | string; activityId?: string; calendar?: LiveActivity["calendar"] };

/** Module cards shown to one user, lowest `order` first. */
const MAX_WIDGETS = 4;

/** Module cards that already chart the pipeline; the built-in pipeline card stands down when one is shown. */
const PIPELINE_WIDGET_IDS = new Set(["reports.pipeline-value", "procurement-activities-by-stage"]);

const TODAY = new Intl.DateTimeFormat("en-PH", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Manila" });

function DashboardContent() {
  const { user, can, canAny } = useSession();
  const state = useMockState();

  const workItems = useMemo(() => (user ? workQueueFor(state, actorOf(user)) : []), [state, user]);

  const seesProcurement = canAny(["procurement.activity.view", "procurement.pr.view"]);

  const liveActivities = useCollection<LiveActivity>("procurementActivities");
  // With the backend, the dashboard reads the loaded procurement activities instead of the sample storyline.
  const projects = useMemo<DashboardProject[]>(() => {
    if (!user || !seesProcurement) {
      return [];
    }

    if (PROCUREMENT_FROM_API) {
      return liveActivities
        .filter((activity) => canSeeOffice(user, activity.officeId))
        .map((activity) => ({ key: activity.id, title: activity.title, officeId: activity.officeId, stage: activity.status as ActivityStage, abc: activity.abc, activityId: activity.id, calendar: activity.calendar ?? [] }));
    }

    return SPINE.filter((project) => canSeeOffice(user, project.officeId));
  }, [user, seesProcurement, liveActivities]);

  const deadlines = useMemo(() => {
    if (PROCUREMENT_FROM_API) {
      return projects
        .flatMap((project) =>
          (project.calendar ?? [])
            .filter((event) => event.status === "scheduled" && toDate(event.plannedAt).getTime() >= DEMO_NOW.getTime())
            .map((event) => ({ id: event.id, label: event.label, project: project.title, at: event.plannedAt, href: routes.activity(project.key) })),
        )
        .sort((a, b) => a.at.localeCompare(b.at))
        .slice(0, 5);
    }

    const events: Array<{ id: string; label: string; project: string; at: string; href: string }> = [];

    for (const project of projects as SpineProject[]) {
      const href = project.activityId ? routes.activity(project.activityId) : routes.purchaseRequest(project.prId);

      if (project.keyDates.bidDeadline && daysFromToday(project.keyDates.bidDeadline) >= 0) {
        events.push({ id: `${project.key}-deadline`, label: "Bid submission deadline", project: project.title, at: project.keyDates.bidDeadline, href });
      }

      if (project.keyDates.opening && daysFromToday(project.keyDates.opening) >= 0 && project.keyDates.opening !== project.keyDates.bidDeadline) {
        events.push({ id: `${project.key}-opening`, label: "Bid opening", project: project.title, at: project.keyDates.opening, href });
      }
    }

    events.push(
      ...(projects as SpineProject[])
        .filter((project) => project.key === "ambulance")
        .map((project) => ({ id: "ambulance-prebid", label: "Pre-bid conference", project: project.title, at: "2026-09-17T09:00:00+08:00", href: project.activityId ? routes.activity(project.activityId) : routes.activities })),
    );

    return events.sort((a, b) => a.at.localeCompare(b.at)).slice(0, 5);
  }, [projects]);

  if (!user) {
    return null;
  }

  const awaiting = workItems.filter((item) => item.actions.some((action) => action.permitted)).length;
  const active = projects.filter((project) => !["draft_pr", "submitted", "returned", "closed", "failed", "cancelled"].includes(String(project.stage)));
  const activeValue = sumAmounts(active.map((project) => project.abc));
  const widgets = DASHBOARD_WIDGETS.filter((widget) => canAny(widget.anyPermission)).slice(0, MAX_WIDGETS);
  const showPipeline = seesProcurement && !widgets.some((widget) => PIPELINE_WIDGET_IDS.has(widget.id));

  const phases = LIFECYCLE_PHASES.map((phase, index) => ({
    ...phase,
    count: projects.filter((project) => project.stage !== "closed" && phaseIndexOf(project.stage === "failed" ? "receiving" : (project.stage as ActivityStage)) === index).length,
  })).filter((phase) => phase.count > 0);
  const maxCount = Math.max(1, ...phases.map((phase) => phase.count));

  const main: ReactNode[] = [
    <Card
      key="work-queue"
      title={
        seesProcurement ? (
          "My work queue"
        ) : (
          <span className="inline-flex items-center gap-2">
            My work queue
            <span className="rounded-md bg-slate-100 px-1.5 text-xs font-medium tabular-nums text-slate-600" title={`${awaiting} awaiting your action`}>
              {awaiting}
              <span className="sr-only"> awaiting your action</span>
            </span>
          </span>
        )
      }
      actions={
        <TextLink href={routes.workQueue} arrow>
          View all
        </TextLink>
      }
      padded={false}
    >
      {workItems.length === 0 ? (
        <EmptyState icon={CheckCircle2} title="Nothing needs your action" description="When a record reaches a step you are responsible for, it will appear here." compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {workItems.slice(0, 6).map((item) => (
            <li key={item.key}>
              <Link href={item.href} className={ROW_LINK}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900">{item.title}</span>
                  <span className="block text-xs tabular-nums text-slate-500">
                    {item.entityLabel}
                    {item.reference ? ` · ${item.reference}` : ""} · {officeName(item.officeId, true)}
                  </span>
                </span>
                <StatusBadge label={item.statusLabel} tone={item.statusTone} />
                <span className="hidden text-xs text-slate-500 sm:block">{item.actions.map((action) => action.label).join(" · ")}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>,
    ...widgets.filter((widget) => widget.column === "main").map((widget) => <widget.Component key={widget.id} />),
  ];

  const side: ReactNode[] = [];

  if (seesProcurement) {
    side.push(
      <Card
        key="coming-up"
        title="Coming up"
        padded={false}
        actions={
          can("procurement.calendar.view") ? (
            <TextLink href={routes.procurementCalendar} arrow>
              Calendar
            </TextLink>
          ) : undefined
        }
      >
        {deadlines.length === 0 ? (
          <EmptyState icon={CalendarClock} title="No upcoming milestones" compact />
        ) : (
          <ul className="divide-y divide-slate-100">
            {deadlines.map((event) => {
              const days = daysFromToday(event.at);

              return (
                <li key={event.id}>
                  <Link href={event.href} className="row-link flex gap-4 px-5 py-3">
                    <DateBlock date={toDate(event.at)} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-slate-900">{event.label}</span>
                      <span className="block truncate text-xs text-slate-500">{event.project}</span>
                      <span className={cn("mt-0.5 block text-xs", days <= 7 ? "font-medium text-slate-700" : "text-slate-500")}>
                        {days === 0 ? "Today" : `In ${days} day${days === 1 ? "" : "s"}`} · {formatTime(event.at)}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>,
    );
  }

  if (showPipeline) {
    side.push(
      <Card key="pipeline" title="Procurement pipeline" description={PROCUREMENT_FROM_API ? "Procurements in your scope." : "FY 2026 procurements in your scope."}>
        {phases.length === 0 ? (
          <EmptyState icon={Briefcase} title="No procurements in your scope" compact />
        ) : (
          <ul className="space-y-3">
            {phases.map((phase) => (
              <li key={phase.id}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="text-slate-700">{phase.label}</span>
                  <span className="font-semibold tabular-nums text-slate-900">{phase.count}</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                  <div className="h-full origin-left animate-grow-x rounded-full bg-slate-400" style={{ width: `${(phase.count / maxCount) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>,
    );
  }

  side.push(...widgets.filter((widget) => widget.column === "side").map((widget) => <widget.Component key={widget.id} />));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl/7 font-semibold tracking-tight text-slate-900 sm:text-2xl/8">Dashboard</h1>
        <p className="mt-1 text-sm text-slate-500">
          {user.primaryRole.name} · {user.office.name} · {TODAY.format(DEMO_NOW)}
        </p>
      </div>

      {seesProcurement ? (
        <div className="stagger grid sm:grid-cols-2">
          <StatCard label="Awaiting your action" value={awaiting} tone="neutral" hint={`${workItems.length} item${workItems.length === 1 ? "" : "s"} in your queue`} href={routes.workQueue} />
          <StatCard label="Active procurements" value={active.length} tone="neutral" hint={`${formatMoneyCompact(activeValue)} approved budget`} href={routes.activities} />
        </div>
      ) : null}

      {side.length > 0 ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="stagger min-w-0 space-y-6 lg:col-span-2">{main}</div>
          <div className="stagger min-w-0 space-y-6">{side}</div>
        </div>
      ) : (
        <div className="stagger space-y-6">{main}</div>
      )}
    </div>
  );
}

/**
 * Roles without a dashboard (administrators, observers, TWG) land on their first working screen
 * instead of an access-denied page after signing in.
 */
function useLandingForRolesWithoutDashboard() {
  const { status, canAny } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status !== "signed_in" || canAny(["dashboard.own.view"])) return;

    const sections = visibleNav(canAny);
    const work = sections.filter((section) => section.id !== "overview").flatMap((section) => section.items);
    const first = work[0] ?? sections.flatMap((section) => section.items)[0];

    if (first) router.replace(first.href);
  }, [status, canAny, router]);
}

export default function DashboardPage() {
  useLandingForRolesWithoutDashboard();

  return (
    <RequirePermission anyOf={["dashboard.own.view"]}>
      <DashboardContent />
    </RequirePermission>
  );
}
