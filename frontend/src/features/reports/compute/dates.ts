import { daysFromToday, toDate } from "@/mock/clock";

const DAY_MS = 86_400_000;
const MANILA_DATE = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" });

/** YYYY-MM-DD shifted by whole days (Manila calendar). Pure: derived only from the input date. */
export function shiftDate(value: string, days: number): string {
  return MANILA_DATE.format(new Date(toDate(value.slice(0, 10)).getTime() + days * DAY_MS));
}

/** YYYY-MM-DD shifted by whole months, keeping the day of month. */
export function addMonths(value: string, months: number): string {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  const index = year * 12 + (month - 1) + months;
  const targetYear = Math.floor(index / 12);
  const targetMonth = (index % 12) + 1;

  return `${targetYear}-${String(targetMonth).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export function daysBetween(from: string, to: string): number {
  return daysFromToday(to) - daysFromToday(from);
}
