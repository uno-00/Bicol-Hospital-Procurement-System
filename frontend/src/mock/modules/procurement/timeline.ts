import type { Tone } from "@/mock/types";
import type { CalendarEvent, CalendarEventType } from "./types";

/**
 * Calendar of Activities vocabulary and the standard timeline used to draft a
 * calendar. Day counts are sample values pending BRHMC confirmation (A6).
 */

export interface EventTypeMeta {
  label: string;
  short: string;
  tone: Tone;
  /** Events with a time of day (conferences, deadline, opening). */
  timed: boolean;
  responsible: string;
  venue?: string;
}

export const BAC_ROOM = "BAC Conference Room, 3/F Administrative Building";

export const EVENT_TYPES: Record<CalendarEventType, EventTypeMeta> = {
  pre_procurement: { label: "Pre-procurement conference", short: "Pre-procurement", tone: "neutral", timed: true, responsible: "BAC", venue: BAC_ROOM },
  posting: { label: "Posting of the Invitation to Bid", short: "Posting", tone: "neutral", timed: false, responsible: "BAC Secretariat" },
  prebid: { label: "Pre-bid conference", short: "Pre-bid", tone: "neutral", timed: true, responsible: "BAC", venue: BAC_ROOM },
  deadline: { label: "Deadline for submission of bids", short: "Bid deadline", tone: "neutral", timed: true, responsible: "BAC Secretariat" },
  opening: { label: "Opening of bids", short: "Bid opening", tone: "neutral", timed: true, responsible: "BAC", venue: BAC_ROOM },
  evaluation: { label: "Bid evaluation", short: "Evaluation", tone: "neutral", timed: false, responsible: "BAC / TWG" },
  postqual: { label: "Post-qualification", short: "Post-qualification", tone: "neutral", timed: false, responsible: "TWG" },
  resolution: { label: "BAC resolution recommending award", short: "BAC resolution", tone: "neutral", timed: false, responsible: "BAC" },
  award: { label: "Notice of Award", short: "Notice of Award", tone: "neutral", timed: false, responsible: "HoPE" },
  contract: { label: "Contract signing", short: "Contract", tone: "neutral", timed: false, responsible: "HoPE / Procurement Unit" },
  ntp: { label: "Notice to Proceed", short: "NTP", tone: "neutral", timed: false, responsible: "HoPE" },
  other: { label: "Other activity", short: "Other", tone: "neutral", timed: false, responsible: "BAC Secretariat" },
};

export const EVENT_TYPE_ORDER = Object.keys(EVENT_TYPES) as CalendarEventType[];

interface TimelineStep {
  type: CalendarEventType;
  /** Calendar days from the posting date. Sample value — pending BRHMC confirmation (A6). */
  offset: number;
  time?: string;
  label?: string;
}

export const STANDARD_TIMELINES: Record<"competitive" | "small_value", TimelineStep[]> = {
  competitive: [
    { type: "pre_procurement", offset: -5, time: "09:00" },
    { type: "posting", offset: 0 },
    { type: "prebid", offset: 8, time: "09:00" },
    { type: "deadline", offset: 21, time: "10:00" },
    { type: "opening", offset: 21, time: "10:30" },
    { type: "evaluation", offset: 28 },
    { type: "postqual", offset: 35 },
    { type: "resolution", offset: 40 },
    { type: "award", offset: 45 },
    { type: "contract", offset: 55 },
    { type: "ntp", offset: 60 },
  ],
  small_value: [
    { type: "posting", offset: 0, label: "Posting of the Request for Quotation" },
    { type: "deadline", offset: 4, time: "13:30", label: "Deadline for submission of quotations" },
    { type: "opening", offset: 4, time: "14:00", label: "Opening of quotations" },
    { type: "evaluation", offset: 5, label: "Abstract of quotations" },
    { type: "postqual", offset: 7 },
    { type: "resolution", offset: 9 },
    { type: "award", offset: 12 },
    { type: "contract", offset: 14, label: "Purchase order signing" },
    { type: "ntp", offset: 16 },
  ],
};

/** "YYYY-MM-DD" shifted by whole days (pure, timezone-free). */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.slice(0, 10).split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));

  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}-${String(shifted.getUTCDate()).padStart(2, "0")}`;
}

/** Manila timestamp for a date and "HH:MM" time. */
export function manilaTimestamp(date: string, time: string): string {
  return `${date}T${time}:00+08:00`;
}

export function isTimed(value: string): boolean {
  return value.length > 10;
}

export function buildStandardCalendar(postingDate: string, modeCode: string | undefined, idPrefix: string): CalendarEvent[] {
  const steps = modeCode === "small_value" ? STANDARD_TIMELINES.small_value : STANDARD_TIMELINES.competitive;

  return steps.map((step, index) => {
    const date = addDays(postingDate, step.offset);
    const meta = EVENT_TYPES[step.type];

    return {
      id: `${idPrefix}-${index + 1}`,
      type: step.type,
      label: step.label ?? meta.label,
      plannedAt: step.time ? manilaTimestamp(date, step.time) : date,
      venue: meta.venue,
      responsible: meta.responsible,
      status: "scheduled",
      changes: [],
    };
  });
}

/** Deadline and opening mirrored at the top of the activity record for other modules. */
export function keyDatesFrom(calendar: CalendarEvent[]): { bidDeadline?: string; openingAt?: string } {
  const live = (type: CalendarEventType) => calendar.find((event) => event.type === type && event.status !== "cancelled");

  return { bidDeadline: live("deadline")?.plannedAt, openingAt: live("opening")?.plannedAt };
}
