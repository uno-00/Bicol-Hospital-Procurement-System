import { routes } from "@/config/routes";
import { DEMO_TODAY, manilaDate } from "@/mock/clock";
import type { CalendarEvent, ProcurementActivity } from "@/mock/modules/procurement/types";
import { LIFECYCLE_PHASES, SPINE_BY_KEY, type ActivityStage } from "@/mock/spine";
import type { Tone } from "@/mock/types";

/**
 * Pure helpers for procurement activities: stage groups, milestones, links to
 * the records other modules keep for later stages, and month-grid date math.
 */

export const STAGE_GROUPS: Array<{ id: string; label: string; stages: ActivityStage[]; tone: Tone }> = [
  { id: "mode", label: "Mode decision", stages: ["method_pending", "method_approved"], tone: "info" },
  { id: "posting", label: "Preparation & posting", stages: ["preparation", "posted", "receiving"], tone: "info" },
  { id: "evaluation", label: "Opening & evaluation", stages: ["opened", "evaluating", "post_qualifying"], tone: "info" },
  { id: "award", label: "Award", stages: ["recommended", "hope_approved", "noa_issued"], tone: "info" },
  { id: "contract", label: "Contract & implementation", stages: ["contracted", "ntp_issued"], tone: "success" },
  { id: "closed", label: "Closed", stages: ["closed"], tone: "success" },
  { id: "exception", label: "Suspended, failed or cancelled", stages: ["suspended", "failed", "cancelled"], tone: "danger" },
];

const STAGE_ORDER: ActivityStage[] = LIFECYCLE_PHASES.flatMap((phase) => phase.stages);

export function stageGroupOf(stage: string): (typeof STAGE_GROUPS)[number] | undefined {
  return STAGE_GROUPS.find((group) => group.stages.includes(stage as ActivityStage));
}

/** The stage an interrupted activity had reached (for steppers and later-stage links). */
export function effectiveStage(activity: ProcurementActivity): ActivityStage {
  if (activity.status === "suspended") return activity.suspendedFrom ?? "receiving";
  if (activity.status === "cancelled") return activity.cancelledFrom ?? "preparation";
  if (activity.status === "failed") return activity.failedFrom ?? "receiving";

  return activity.status;
}

export function stageReached(activity: ProcurementActivity, stage: ActivityStage): boolean {
  const current = effectiveStage(activity);

  if (current === "closed") {
    return true;
  }

  return STAGE_ORDER.indexOf(current) >= STAGE_ORDER.indexOf(stage);
}

export function isExceptional(status: string): boolean {
  return status === "suspended" || status === "failed" || status === "cancelled";
}

/** The next scheduled calendar event on or after today. */
export function nextMilestone(activity: ProcurementActivity): CalendarEvent | undefined {
  if (activity.status === "closed" || activity.status === "cancelled" || activity.status === "failed") {
    return undefined;
  }

  return [...activity.calendar]
    .filter((event) => event.status === "scheduled" && manilaDate(event.plannedAt) >= DEMO_TODAY)
    .sort((a, b) => a.plannedAt.localeCompare(b.plannedAt))[0];
}

/** Scheduled events whose planned date has passed without being recorded as held. */
export function overdueEvents(activity: ProcurementActivity): CalendarEvent[] {
  if (activity.status === "closed" || activity.status === "cancelled" || activity.status === "failed") {
    return [];
  }

  return activity.calendar.filter((event) => event.status === "scheduled" && manilaDate(event.plannedAt) < DEMO_TODAY);
}

export function sortedCalendar(activity: ProcurementActivity): CalendarEvent[] {
  return [...activity.calendar].sort((a, b) => a.plannedAt.localeCompare(b.plannedAt));
}

/** Minimal views of other modules' records, read defensively. */
export interface LinkedRecordLite {
  id: string;
  activityId?: unknown;
  number?: unknown;
  noaNo?: unknown;
}

export interface DownstreamLink {
  key: "opening" | "evaluation" | "award" | "contract";
  label: string;
  reference: string;
  href: string;
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

/** Links to the Bidding, Award and Contract records of this activity's later stages. */
export function downstreamLinks(
  activity: ProcurementActivity,
  records: { openings: LinkedRecordLite[]; evaluations: LinkedRecordLite[]; awards: LinkedRecordLite[]; contracts: LinkedRecordLite[] },
): DownstreamLink[] {
  const links: DownstreamLink[] = [];
  const project = activity.projectKey ? SPINE_BY_KEY.get(activity.projectKey) : undefined;
  const opening = records.openings.find((record) => record.activityId === activity.id);
  const evaluation = records.evaluations.find((record) => record.activityId === activity.id);
  const award = records.awards.find((record) => record.activityId === activity.id) ?? records.awards.find((record) => record.id === project?.awardId);
  const contract = records.contracts.find((record) => record.activityId === activity.id) ?? records.contracts.find((record) => record.id === project?.contractId);

  if (opening || stageReached(activity, "opened")) {
    links.push({ key: "opening", label: "Bid opening", reference: activity.referenceNo, href: routes.bidOpening(activity.id) });
  }

  if (evaluation || stageReached(activity, "evaluating")) {
    links.push({ key: "evaluation", label: "Evaluation and ranking", reference: activity.referenceNo, href: routes.evaluation(activity.id) });
  }

  const awardId = award?.id ?? project?.awardId;

  if (awardId) {
    links.push({ key: "award", label: "Award decision", reference: text(award?.noaNo) ?? text(award?.number) ?? project?.noaNo ?? awardId.toUpperCase(), href: routes.award(awardId) });
  }

  const contractId = contract?.id ?? project?.contractId;

  if (contractId) {
    links.push({ key: "contract", label: "Contract", reference: text(contract?.number) ?? project?.contractNo ?? contractId.toUpperCase(), href: routes.contract(contractId) });
  }

  return links;
}

/** Next activity id and reference number, avoiding ids already used by any module. */
export function nextActivityNumber(activities: ProcurementActivity[], otherActivityIds: string[], fiscalYear: number, prefix: string): { id: string; referenceNo: string } {
  const pattern = new RegExp(`^act-${fiscalYear}-(\\d+)$`);
  const refPattern = new RegExp(`-${fiscalYear}-(\\d+)$`);
  let highest = 0;

  for (const id of [...activities.map((activity) => activity.id), ...otherActivityIds]) {
    const match = pattern.exec(id);

    if (match) {
      highest = Math.max(highest, Number(match[1]));
    }
  }

  for (const activity of activities) {
    const match = refPattern.exec(activity.referenceNo ?? "");

    if (match) {
      highest = Math.max(highest, Number(match[1]));
    }
  }

  const serial = String(highest + 1).padStart(3, "0");

  return { id: `act-${fiscalYear}-${serial}`, referenceNo: `BRHMC-${prefix}-${fiscalYear}-${serial}` };
}

// ---------------------------------------------------------------------------
// Month grid (pure, timezone-free date math on "YYYY-MM-DD" strings)
// ---------------------------------------------------------------------------

const MONTH_LABEL = new Intl.DateTimeFormat("en-PH", { month: "long", year: "numeric", timeZone: "UTC" });

function parseMonth(key: string): { year: number; month: number } {
  const [year, month] = key.split("-").map(Number);

  return { year, month };
}

export function monthLabel(key: string): string {
  const { year, month } = parseMonth(key);

  return MONTH_LABEL.format(new Date(Date.UTC(year, month - 1, 1)));
}

export function shiftMonth(key: string, delta: number): string {
  const { year, month } = parseMonth(key);
  const shifted = new Date(Date.UTC(year, month - 1 + delta, 1));

  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Weeks (Sunday first) of "YYYY-MM-DD" dates, padded with null outside the month. */
export function monthGrid(key: string): Array<Array<string | null>> {
  const { year, month } = parseMonth(key);
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: Array<string | null> = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => `${key}-${String(index + 1).padStart(2, "0")}`),
  ];

  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  const weeks: Array<Array<string | null>> = [];

  for (let index = 0; index < cells.length; index += 7) {
    weeks.push(cells.slice(index, index + 7));
  }

  return weeks;
}
