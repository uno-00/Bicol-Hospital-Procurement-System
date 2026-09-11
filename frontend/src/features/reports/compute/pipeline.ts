import { formatDate } from "@/lib/format";
import { sumAmounts } from "@/lib/decimal";
import { daysFromToday } from "@/mock/clock";
import { STAGE_SLA_DAYS } from "@/mock/modules/reports/facts";
import { officeName } from "@/mock/people";
import { LIFECYCLE_PHASES, phaseIndexOf, STAGES, type ActivityStage } from "@/mock/spine";
import type { Tone } from "@/mock/types";
import { divisionOf } from "../scope";
import { chartValue, inDateFilter, scopedProjects, type ReportContext } from "./context";

export type CalendarStatus = "on_track" | "due_soon" | "behind" | "open_for_bids" | "implementation" | "completed" | "not_started" | "exception";

export const CALENDAR_STATUS: Record<CalendarStatus, { label: string; tone: Tone }> = {
  on_track: { label: "On track", tone: "success" },
  due_soon: { label: "Due soon", tone: "warning" },
  behind: { label: "Behind calendar", tone: "danger" },
  open_for_bids: { label: "Open for bids", tone: "brand" },
  implementation: { label: "Implementation", tone: "info" },
  completed: { label: "Completed", tone: "neutral" },
  not_started: { label: "Not yet submitted", tone: "neutral" },
  exception: { label: "Exception", tone: "danger" },
};

export const AWARDED_STAGES: ActivityStage[] = ["hope_approved", "noa_issued", "contracted", "ntp_issued", "closed"];
const EXCEPTION_STAGES: ActivityStage[] = ["failed", "cancelled", "suspended"];
const INACTIVE_STAGES: ActivityStage[] = ["draft_pr", "closed", "failed", "cancelled"];

export interface PipelineRow {
  key: string;
  reference: string;
  title: string;
  officeId: string;
  officeLabel: string;
  divisionLabel: string;
  modeLabel: string;
  abc: string;
  contractAmount: string | null;
  stage: ActivityStage;
  phaseLabel: string;
  stageEnteredAt: string | null;
  daysInStage: number | null;
  slaDays: number | null;
  calendar: CalendarStatus;
  calendarNote: string;
  nextActor: string;
  href: string;
  live: boolean;
}

export interface PipelineResult {
  rows: PipelineRow[];
  totals: { count: number; abc: string; active: number; activeAbc: string; behind: number; dueSoon: number; exceptions: number; awarded: number; awardedValue: string };
  byPhase: Array<{ phase: string; value: number; count: number }>;
  byDivision: Array<{ division: string; value: number }>;
}

function phaseLabel(stage: ActivityStage): string {
  if (EXCEPTION_STAGES.includes(stage)) {
    return "Failed / suspended";
  }

  return LIFECYCLE_PHASES[phaseIndexOf(stage)]?.label ?? STAGES[stage].label;
}

function calendarFor(stage: ActivityStage, days: number | null, sla: number | null, deadline?: string, completion?: string): { status: CalendarStatus; note: string } {
  if (stage === "draft_pr") return { status: "not_started", note: "Purchase request still in draft." };
  if (stage === "closed") return { status: "completed", note: "Contract completed and closed out." };
  if (EXCEPTION_STAGES.includes(stage)) return { status: "exception", note: STAGES[stage].description };

  if (stage === "posted" || stage === "receiving") {
    if (!deadline) return { status: "open_for_bids", note: "Bid deadline not yet set." };

    const left = daysFromToday(deadline);

    return left < 0
      ? { status: "behind", note: `Bid deadline passed on ${formatDate(deadline)}; intake not yet closed.` }
      : { status: "open_for_bids", note: `Bid deadline ${formatDate(deadline)} — ${left === 0 ? "today" : `in ${left} day${left === 1 ? "" : "s"}`}.` };
  }

  if (stage === "ntp_issued") {
    return { status: "implementation", note: completion ? `Implementation until ${formatDate(completion)}.` : "Implementation under way." };
  }

  if (days === null || sla === null) {
    return { status: "on_track", note: "No calendar target set for this stage." };
  }

  const ratio = days / sla;

  if (ratio > 1) return { status: "behind", note: `${days} days in stage against a ${sla}-day target — ${days - sla} day${days - sla === 1 ? "" : "s"} over.` };
  if (ratio >= 0.75) return { status: "due_soon", note: `${days} of ${sla} target days used.` };

  return { status: "on_track", note: `${days} of ${sla} target days used.` };
}

export function computePipeline(context: ReportContext): PipelineResult {
  const rows: PipelineRow[] = scopedProjects(context)
    .filter((project) => inDateFilter(context, project.stageEnteredAt))
    .map((project) => {
      const days = project.stageEnteredAt ? Math.max(0, -daysFromToday(project.stageEnteredAt)) : null;
      const sla = STAGE_SLA_DAYS[project.stage] ?? null;
      const calendar = calendarFor(project.stage, days, sla, project.spine?.keyDates.bidDeadline, project.spine?.keyDates.completion);
      const division = divisionOf(project.officeId);

      return {
        key: project.key,
        reference: project.reference,
        title: project.title,
        officeId: project.officeId,
        officeLabel: officeName(project.officeId, true),
        divisionLabel: officeName(division, true),
        modeLabel: project.modeLabel ?? "To be decided",
        abc: project.abc,
        contractAmount: AWARDED_STAGES.includes(project.stage) ? (project.spine?.contractAmount ?? null) : null,
        stage: project.stage,
        phaseLabel: phaseLabel(project.stage),
        stageEnteredAt: project.stageEnteredAt,
        daysInStage: project.stage === "draft_pr" || project.stage === "closed" ? null : days,
        slaDays: sla,
        calendar: calendar.status,
        calendarNote: calendar.note,
        nextActor: STAGES[project.stage].nextActor,
        href: project.href,
        live: project.live,
      };
    });

  const active = rows.filter((row) => !INACTIVE_STAGES.includes(row.stage));
  const awarded = rows.filter((row) => AWARDED_STAGES.includes(row.stage));

  const phaseNames = [...LIFECYCLE_PHASES.map((phase) => phase.label), "Failed / suspended"];
  const byPhase = phaseNames.map((phase) => {
    const inPhase = rows.filter((row) => row.phaseLabel === phase);

    return { phase, value: chartValue(sumAmounts(inPhase.map((row) => row.abc))), count: inPhase.length };
  });

  const divisions = Array.from(new Set(rows.map((row) => row.divisionLabel)));
  const byDivision = divisions
    .map((division) => ({ division, value: chartValue(sumAmounts(rows.filter((row) => row.divisionLabel === division).map((row) => row.abc))) }))
    .sort((a, b) => b.value - a.value);

  return {
    rows,
    totals: {
      count: rows.length,
      abc: sumAmounts(rows.map((row) => row.abc)),
      active: active.length,
      activeAbc: sumAmounts(active.map((row) => row.abc)),
      behind: rows.filter((row) => row.calendar === "behind").length,
      dueSoon: rows.filter((row) => row.calendar === "due_soon").length,
      exceptions: rows.filter((row) => row.calendar === "exception").length,
      awarded: awarded.length,
      awardedValue: sumAmounts(awarded.map((row) => row.contractAmount ?? row.abc)),
    },
    byPhase,
    byDivision,
  };
}
