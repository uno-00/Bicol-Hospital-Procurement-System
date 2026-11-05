import { BACKEND_ON } from "@/config/env";

/**
 * On sample data the screens run on a fixed "today" so the sample storyline
 * (deadlines, overdue items, expiring documents) stays coherent whenever it is
 * viewed. When any phase runs on the backend, "today" is the real Manila date:
 * real deadlines and postings are checked against the real clock.
 */
export const DEMO_TODAY = BACKEND_ON ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date()) : "2026-09-11";

export const DEMO_NOW = BACKEND_ON ? new Date() : new Date("2026-09-11T09:30:00+08:00");

const DAY_MS = 86_400_000;

export function toDate(value: string): Date {
  return new Date(value.length === 10 ? `${value}T00:00:00+08:00` : value);
}

/** Whole days from the demo "today" to the given date (negative = in the past). */
const MANILA_DATE = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" });

/**
 * The Manila calendar date (YYYY-MM-DD) of a date or timestamp. Server times are in UTC,
 * so cutting the text at 10 characters gives the previous day between midnight and 8 AM.
 */
export function manilaDate(value: string | null | undefined): string {
  if (!value) return "";
  if (value.length <= 10) return value;

  const instant = new Date(value);

  return Number.isNaN(instant.getTime()) ? value.slice(0, 10) : MANILA_DATE.format(instant);
}

/** The Manila time of day (HH:MM) of a timestamp; "" for a plain date. */
export function manilaTime(value: string | null | undefined): string {
  if (!value || value.length <= 10) return "";

  const instant = new Date(value);

  return Number.isNaN(instant.getTime()) ? value.slice(11, 16) : new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit", hour12: false }).format(instant);
}

export function daysFromToday(value: string): number {
  const today = toDate(DEMO_TODAY).getTime();
  // A timestamp counts on its Manila date (backend times are in UTC, so the text date can be a day early).
  const instant = value.length > 10 ? new Date(value) : null;
  const target = toDate(instant && !Number.isNaN(instant.getTime()) ? MANILA_DATE.format(instant) : value.slice(0, 10)).getTime();

  return Math.round((target - today) / DAY_MS);
}

/** ISO date (YYYY-MM-DD) offset from the demo "today". Used by seed data. */
export function dateFromToday(days: number): string {
  const target = new Date(toDate(DEMO_TODAY).getTime() + days * DAY_MS);

  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(target);
}

/** ISO timestamp offset from the demo "today" at a given Manila time. Used by seed data. */
export function timestampFromToday(days: number, time = "09:00"): string {
  return `${dateFromToday(days)}T${time}:00+08:00`;
}
