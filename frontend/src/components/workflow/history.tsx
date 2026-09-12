"use client";

import { ArrowRight, Check, CornerUpLeft, FilePlus2, LockKeyhole, Send, X, type LucideIcon } from "lucide-react";
import { Timeline, type TimelineItem } from "@/components/ui/data-display";
import { useAuditTrail } from "@/mock/hooks";
import { useSession } from "@/mock/session";
import type { HistoryEntry, MockRecord, Tone } from "@/mock/types";
import { stateMeta, type WorkflowDef } from "@/mock/workflow";
import { formatDateTime } from "@/lib/format";

/** Action code plus the action's wording before any colon, so a file or record name ("Uploaded document: Revised TOR.pdf") never sets the tone. */
function codeOf(entry: HistoryEntry): string {
  return `${entry.actionCode ?? ""} ${entry.action.split(":")[0]}`.toLowerCase();
}

/**
 * Same meaning as status tones: red for rejections, cancellations and
 * suspensions, amber when something was sent back or an account was locked,
 * teal for a completed decision, slate for every step in between.
 */
function toneFor(entry: HistoryEntry): Tone {
  const code = codeOf(entry);

  if (/(lift_blacklist|lift blacklist|reinstat|reactivat|unlock)/.test(code)) return "success";
  if (/(reject|cancel|declin|fail|suspend|disqualif|blacklist|disabl)/.test(code)) return "danger";
  if (/(return|revis|correct|\block(ed)? account)/.test(code)) return "warning";
  if (/(approv|issu|award|accept|\block|confirm|\bpass(ed)?\b|\bsign|endorse|complete)/.test(code)) return "success";
  if (/(creat|draft)/.test(code)) return "neutral";

  return "info";
}

function iconFor(entry: HistoryEntry, tone: Tone): LucideIcon | undefined {
  const code = codeOf(entry);

  if (tone === "danger") return X;
  if (tone === "warning") return /\block/.test(code) ? LockKeyhole : CornerUpLeft;
  if (tone === "success") return Check;
  if (tone === "neutral") return FilePlus2;

  return /(submit|forward|send)/.test(code) ? Send : undefined;
}

/** Newest-first workflow history with actors, status moves and recorded reasons. */
export function HistoryTimeline<R extends MockRecord>({ history, workflow }: { history: HistoryEntry[]; workflow?: WorkflowDef<R> }) {
  const items: TimelineItem[] = [...history].reverse().map((entry) => {
    const tone = toneFor(entry);
    const statusMove = entry.fromStatus && entry.toStatus && workflow ? { from: stateMeta(workflow, entry.fromStatus).label, to: stateMeta(workflow, entry.toStatus).label } : null;

    return {
      id: entry.id,
      title: entry.action,
      at: entry.at,
      tone,
      icon: iconFor(entry, tone),
      meta: (
        <>
          {entry.actorName}
          {entry.actorRole ? ` · ${entry.actorRole}` : null}
        </>
      ),
      description:
        statusMove || entry.reason || entry.note ? (
          <div className="space-y-1.5">
            {statusMove ? (
              <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                <span>{statusMove.from}</span>
                <ArrowRight className="size-3 text-slate-400" aria-hidden />
                <span className="sr-only">to</span>
                <span className="font-medium text-slate-700">{statusMove.to}</span>
              </p>
            ) : null}
            {entry.reason ? <blockquote className="border-l-2 border-slate-200 pl-3 text-slate-700">“{entry.reason}”</blockquote> : null}
            {entry.note ? <p>{entry.note}</p> : null}
          </div>
        ) : undefined,
    };
  });

  return <Timeline items={items} emptyText="No history recorded yet." />;
}

/** Audit events for one record (visible to holders of audit.trail.view). */
export function AuditTrailPanel({ entityType, entityId }: { entityType: string; entityId: string }) {
  const { can } = useSession();
  const events = useAuditTrail(entityType, entityId);

  if (!can("audit.trail.view")) {
    return null;
  }

  if (events.length === 0) {
    return <p className="text-sm text-slate-500">No additional audit events for this record. Workflow steps are shown in the history timeline.</p>;
  }

  return (
    <ul className="divide-y divide-slate-100 text-sm">
      {events.map((event) => (
        <li key={event.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
          <span className="min-w-0">
            <span className="font-medium text-slate-800">{event.summary}</span>
            <span className="block text-xs text-slate-500">
              {event.actorName} · <code>{event.action}</code>
              {event.reason ? ` · “${event.reason}”` : ""}
            </span>
          </span>
          <time dateTime={event.at} className="whitespace-nowrap text-xs text-slate-500 tabular-nums">
            {formatDateTime(event.at)}
          </time>
        </li>
      ))}
    </ul>
  );
}
