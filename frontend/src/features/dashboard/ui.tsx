import type { ReactNode } from "react";

/** A whole-row link inside a dashboard card list. */
export const ROW_LINK = "row-link flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3";

const MONTH = new Intl.DateTimeFormat("en-PH", { month: "short", timeZone: "Asia/Manila" });
const DAY = new Intl.DateTimeFormat("en-PH", { day: "numeric", timeZone: "Asia/Manila" });

/** Short month over the day number, leading a row of an upcoming event. */
export function DateBlock({ date }: { date: Date }) {
  return (
    <span className="flex w-9 shrink-0 flex-col items-center text-center">
      <span className="text-xs text-slate-500">{MONTH.format(date)}</span>
      <span className="text-lg/6 font-semibold tabular-nums text-slate-900">{DAY.format(date)}</span>
    </span>
  );
}

/** The card's one key figure, on a line under its header. */
export function CardSummary({ value, children, aside }: { value: ReactNode; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 border-b border-slate-100 px-5 py-3.5">
      <span className="text-2xl font-semibold tracking-tight tabular-nums text-slate-900">{value}</span>
      <span className="text-sm text-slate-500">{children}</span>
      {aside ? <span className="ml-auto self-center">{aside}</span> : null}
    </div>
  );
}
