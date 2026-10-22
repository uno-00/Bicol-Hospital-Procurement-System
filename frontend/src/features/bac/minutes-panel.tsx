"use client";

import { useState } from "react";
import { CircleCheck, NotebookPen, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Field, Input, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { recordMinutes } from "@/lib/api/procurement-commands";
import { formatDateTime } from "@/lib/format";
import { nowIso } from "@/mock/actions";
import { updateRecord } from "@/mock/modules/bac/mutations";
import { quorumOf } from "@/mock/modules/bac/selectors";
import type { BacMeeting } from "@/mock/modules/bac/types";
import { actorOf, useSession } from "@/mock/session";

function template(meeting: BacMeeting): string {
  const quorum = quorumOf(meeting);
  const opening = `The meeting was called to order at ___ by the Chairperson. ${quorum.present} of ${quorum.voting} voting members were present and a quorum was declared.`;
  const items = meeting.agenda.map((item, index) => `${index + 1}. ${item}\n   Discussion and action taken: `);

  return [opening, ...items, "The meeting was adjourned at ___."].join("\n\n");
}

/** Minutes of the proceeding. The Secretariat edits them while the meeting is "held". */
export function MinutesPanel({ meeting, editable }: { meeting: BacMeeting; editable: boolean }) {
  const { user } = useSession();
  const toast = useToast();
  const [text, setText] = useState(meeting.minutes?.text ?? template(meeting));
  // Connected mode: the reason for a new version of recorded minutes.
  const [correction, setCorrection] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (meeting.status === "scheduled" || meeting.status === "cancelled") {
    return (
      <EmptyState
        icon={NotebookPen}
        title={meeting.status === "cancelled" ? "The meeting did not take place" : "Minutes are prepared after the meeting"}
        description={meeting.status === "cancelled" ? "No minutes are kept for a cancelled meeting." : "Once attendance is recorded and the meeting is marked as held, the Secretariat writes the minutes here."}
        compact
      />
    );
  }

  async function save() {
    if (!user) {
      return;
    }

    if (text.trim().length < 80) {
      setError("The minutes are too short — summarise the discussion and action on each agenda item.");
      return;
    }

    if (PROCUREMENT_FROM_API) {
      if (meeting.minutes && correction.trim().length < 10) {
        setError("Say why the recorded minutes are corrected (at least 10 characters).");
        return;
      }

      const outcome = await recordMinutes(meeting.id, text.trim(), meeting.minutes ? correction.trim() : undefined);

      if (!outcome.ok) {
        setError(outcome.error);
        return;
      }

      setCorrection("");
      toast.success("Minutes recorded", meeting.minutes ? "A new version was recorded; the earlier one is kept." : undefined);
      return;
    }

    updateRecord<BacMeeting>(
      "bacMeetings",
      meeting.id,
      { minutes: { text: text.trim(), preparedById: user.id, preparedByName: user.name, preparedAt: nowIso() } },
      actorOf(user),
      `Minutes saved — ${meeting.number}`,
      { historyAction: meeting.minutes ? "Minutes revised" : "Minutes drafted", auditAction: "bac.meeting.minutes" },
    );
    toast.success("Minutes saved", "Submit them for approval when they are complete.");
  }

  if (editable) {
    return (
      <div className="space-y-3">
        {meeting.minutes ? (
          <p className="text-xs text-slate-500">
            Last saved {meeting.minutes.preparedByName ? `by ${meeting.minutes.preparedByName}, ` : ""}
            {formatDateTime(meeting.minutes.preparedAt)}
          </p>
        ) : (
          <Alert tone="info">A draft based on the agenda has been prepared for you. Complete each item, then save.</Alert>
        )}
        <Field label="Minutes" htmlFor={`minutes-${meeting.id}`} error={error}>
          <Textarea
            id={`minutes-${meeting.id}`}
            rows={16}
            value={text}
            invalid={error !== null}
            className="leading-relaxed"
            onChange={(event) => {
              setText(event.target.value);
              setError(null);
            }}
          />
        </Field>
        {PROCUREMENT_FROM_API && meeting.minutes ? (
          <Field label="Reason for the corrected version" htmlFor={`minutes-reason-${meeting.id}`} required hint="The recorded minutes are kept; this saves a new version.">
            <Input id={`minutes-reason-${meeting.id}`} value={correction} onChange={(event) => setCorrection(event.target.value)} />
          </Field>
        ) : null}
        <div className="flex justify-end">
          <Button icon={Save} disabled={text.trim() === (meeting.minutes?.text ?? "")} onClick={() => void save()}>
            Save minutes
          </Button>
        </div>
      </div>
    );
  }

  if (!meeting.minutes) {
    return <EmptyState icon={NotebookPen} title="Minutes not yet written" description="The BAC Secretariat is preparing the minutes of this meeting." compact />;
  }

  return (
    <div className="space-y-3">
      {meeting.status === "minutes_approved" ? (
        <Alert tone="success" icon={CircleCheck} title="Approved minutes">
          Approved by {meeting.minutesApprovedByName ?? "the BAC Chairperson"}
          {meeting.minutesApprovedAt ? ` on ${formatDateTime(meeting.minutesApprovedAt)}` : ""}. The signed copy is kept under Documents.
        </Alert>
      ) : meeting.status === "minutes_draft" ? (
        <Alert tone="info" title="Draft circulated for approval">
          The BAC Chairperson approves the minutes or returns them for revision.
        </Alert>
      ) : null}
      <article className="whitespace-pre-line rounded-lg border border-slate-200 bg-white px-5 py-4 font-serif text-[15px] leading-relaxed text-slate-800">{meeting.minutes.text}</article>
      <p className="text-xs text-slate-500">
        Prepared by {meeting.minutes.preparedByName}, {formatDateTime(meeting.minutes.preparedAt)}
      </p>
    </div>
  );
}
