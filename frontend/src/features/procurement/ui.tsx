import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { TextLink } from "@/components/ui/text-link";
import { cn } from "@/lib/cn";
import { formatDate, formatDateTime } from "@/lib/format";
import { toDate } from "@/mock/clock";
import { EVENT_TYPES, isTimed } from "@/mock/modules/procurement/timeline";
import type { CalendarEventStatus, CalendarEventType, PostingChannel } from "@/mock/modules/procurement/types";
import type { Tone } from "@/mock/types";

/** Small presentational pieces shared by the procurement screens. */

export const CHANNEL_LABELS: Record<PostingChannel, string> = {
  philgeps: "PhilGEPS",
  website: "BRHMC website",
  bulletin_board: "Hospital bulletin board",
  newspaper: "Newspaper of general circulation",
};

export const EVENT_STATUS: Record<CalendarEventStatus, { label: string; tone: Tone }> = {
  scheduled: { label: "Scheduled", tone: "info" },
  done: { label: "Held", tone: "success" },
  cancelled: { label: "Cancelled", tone: "danger" },
};

/** A calendar value: a date, or a Manila timestamp for timed events. */
export function formatPlanned(value: string | undefined): string {
  if (!value) {
    return "—";
  }

  return isTimed(value) ? formatDateTime(value) : formatDate(value);
}

/** The kind of calendar event, as a plain category label. */
export function EventTypeBadge({ type }: { type: CalendarEventType }) {
  const meta = EVENT_TYPES[type];

  return <Badge tone={meta.tone}>{meta.short}</Badge>;
}

const MONTH = new Intl.DateTimeFormat("en-PH", { month: "short", timeZone: "Asia/Manila" });
const DAY = new Intl.DateTimeFormat("en-PH", { day: "numeric", timeZone: "Asia/Manila" });

/** Month-and-day tile used in agenda lists. */
export function DateTile({ value, muted = false }: { value: string; muted?: boolean }) {
  const date = toDate(value.slice(0, 10));

  return (
    <span className={cn("flex w-12 shrink-0 flex-col items-center rounded-md py-1.5 text-center", muted ? "bg-slate-50" : "bg-slate-100")}>
      <span className="text-xs text-slate-500">{MONTH.format(date)}</span>
      <span className={cn("text-lg font-semibold leading-none tabular-nums", muted ? "text-slate-500" : "text-slate-900")}>{DAY.format(date)}</span>
    </span>
  );
}

/** One row of a "Linked records" list: what the record is, and its reference as a link. */
export function RelatedLink({ label, reference, href }: { label: string; reference: ReactNode; href?: string }) {
  return (
    <li className="flex items-center justify-between gap-3 py-2 text-sm first:pt-0 last:pb-0">
      <span className="text-slate-500">{label}</span>
      {href ? (
        <TextLink href={href} className="text-right tabular-nums">
          {reference}
        </TextLink>
      ) : (
        <span className="text-right font-medium tabular-nums text-slate-900">{reference}</span>
      )}
    </li>
  );
}

/** Multi-line text (bullets written with "•" and line breaks) shown as written. */
export function Prose({ text, className }: { text: string; className?: string }) {
  if (!text.trim()) {
    return <p className={cn("text-sm italic text-slate-500", className)}>Not provided yet.</p>;
  }

  return <p className={cn("whitespace-pre-line text-sm leading-relaxed text-slate-700", className)}>{text}</p>;
}
