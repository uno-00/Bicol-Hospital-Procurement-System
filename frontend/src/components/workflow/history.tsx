"use client";

import { ArrowRight, CheckCircle2, CornerUpLeft, FilePlus2, Send, XCircle } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Timeline, type TimelineItem } from "@/components/ui/data-display";
import { useAuditTrail } from "@/mock/hooks";
import { useSession } from "@/mock/session";
import type { HistoryEntry, MockRecord, Tone } from "@/mock/types";
import { stateMeta, type WorkflowDef } from "@/mock/workflow";
import { formatDateTime } from "@/lib/format";

function toneFor(entry: HistoryEntry): Tone {
  const code = `${entry.actionCode ?? ""} ${entry.action}`.toLowerCase();

  if (/(reject|cancel|decline|fail|suspend|disqualif)/.test(code)) return "danger";
  if (/(return|revis|correct)/.test(code)) return "warning";
  if (/(approv|issu|award|accept|lock|confirm|pass|sign|endorse|complete)/.test(code)) return "success";
  if (/(creat|draft)/.test(code)) return "neutral";

  return "brand";
}

function iconFor(entry: HistoryEntry) {
  const tone = toneFor(entry);

  if (tone === "danger") return XCircle;
  if (tone === "warning") return CornerUpLeft;
  if (tone === "success") return CheckCircle2;
  if (tone === "neutral") return FilePlus2;

  return Send;
}

/** Newest-first workflow history with actors, status moves and recorded reasons. */
export function HistoryTimeline<R extends MockRecord>({ history, workflow }: { history: HistoryEntry[]; workflow?: WorkflowDef<R> }) {
  const items: TimelineItem[] = [...history].reverse().map((entry) => ({
    id: entry.id,
    title: entry.action,
    at: entry.at,
    tone: toneFor(entry),
    icon: iconFor(entry),
    meta: (
      <>
        {entry.actorName}
        {entry.actorRole ? <span className="text-slate-400"> · {entry.actorRole}</span> : null}
      </>
    ),
    description:
      entry.fromStatus || entry.reason || entry.note ? (
        <div className="space-y-2">
          {entry.fromStatus && entry.toStatus && workflow ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge label={stateMeta(workflow, entry.fromStatus).label} tone={stateMeta(workflow, entry.fromStatus).tone} />
              <ArrowRight className="size-3.5 text-slate-400" aria-hidden />
              <StatusBadge label={stateMeta(workflow, entry.toStatus).label} tone={stateMeta(workflow, entry.toStatus).tone} />
            </div>
          ) : null}
          {entry.reason ? <blockquote className="rounded-lg border-l-2 border-slate-300 bg-slate-50 px-3 py-2 text-slate-700">“{entry.reason}”</blockquote> : null}
          {entry.note ? <p>{entry.note}</p> : null}
        </div>
      ) : undefined,
  }));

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
        <li key={event.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
          <span>
            <span className="font-medium text-slate-800">{event.summary}</span>
            <span className="block text-xs text-slate-500">
              {event.actorName} · <code>{event.action}</code>
              {event.reason ? ` · “${event.reason}”` : ""}
            </span>
          </span>
          <time className="text-xs text-slate-500">{formatDateTime(event.at)}</time>
        </li>
      ))}
    </ul>
  );
}
