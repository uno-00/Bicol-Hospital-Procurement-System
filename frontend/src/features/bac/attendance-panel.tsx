"use client";

import { useState } from "react";
import { CheckCheck, Save, UserPlus } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { Segmented } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { newId } from "@/mock/actions";
import { updateRecord } from "@/mock/modules/bac/mutations";
import { ATTENDEE_KIND_LABELS } from "@/mock/modules/bac/labels";
import { QUORUM_RULE_TEXT } from "@/mock/modules/bac/rules";
import { quorumOf } from "@/mock/modules/bac/selectors";
import type { AttendanceEntry, AttendeeKind, BacMeeting } from "@/mock/modules/bac/types";
import { actorOf, useSession } from "@/mock/session";
import { SampleNote } from "./sample-note";

const KIND_ORDER: AttendeeKind[] = ["member", "secretariat", "twg", "observer", "resource"];

/** Attendance and quorum. Editable on the meeting day until the meeting is recorded as held. */
export function AttendancePanel({ meeting, editable, lockedNote }: { meeting: BacMeeting; editable: boolean; lockedNote?: string }) {
  const { user } = useSession();
  const toast = useToast();
  const [rows, setRows] = useState<AttendanceEntry[]>(meeting.attendance);
  const [guestName, setGuestName] = useState("");
  const [guestOrg, setGuestOrg] = useState("");
  const [guestKind, setGuestKind] = useState<AttendeeKind>("observer");
  const [guestError, setGuestError] = useState<string | null>(null);
  const quorum = quorumOf({ attendance: rows });
  const dirty = JSON.stringify(rows) !== JSON.stringify(meeting.attendance);

  function mark(key: string, present: boolean) {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, present } : row)));
  }

  function addGuest() {
    if (guestName.trim().length < 3 || guestOrg.trim().length < 3) {
      setGuestError("Enter the attendee's name and organisation.");
      return;
    }

    setRows((current) => [
      ...current,
      { key: newId("att"), name: guestName.trim(), position: guestOrg.trim(), roleLabel: guestKind === "observer" ? "Observer" : "Resource person", kind: guestKind, voting: false, present: true },
    ]);
    setGuestName("");
    setGuestOrg("");
    setGuestError(null);
  }

  function save() {
    if (!user) {
      return;
    }

    const state = quorumOf({ attendance: rows });

    updateRecord<BacMeeting>("bacMeetings", meeting.id, { attendance: rows }, actorOf(user), `Attendance recorded — ${meeting.number}`, {
      historyAction: `Attendance recorded — ${state.present} of ${state.voting} voting members present${state.recorded ? (state.met ? ", quorum met" : ", quorum not met") : ""}`,
      auditAction: "bac.meeting.attendance",
    });
    toast.success("Attendance saved", state.met ? "Quorum is met. You can now record the meeting as held." : "Quorum is not yet met or not every voting member is marked.");
  }

  const quorumTone = !quorum.recorded ? "neutral" : quorum.met ? "success" : "danger";
  const quorumLabel = !quorum.recorded ? "Attendance not complete" : quorum.met ? "Quorum met" : "Quorum not met";

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-slate-700">
            <span className="text-lg font-semibold tabular-nums text-slate-900">{quorum.present}</span> of {quorum.voting} voting members present ·{" "}
            <span className="font-medium">{quorum.required} needed</span>
          </p>
          <StatusBadge label={quorumLabel} tone={quorumTone} />
        </div>
        <SampleNote className="mt-2">Quorum rule: {QUORUM_RULE_TEXT.toLowerCase()}.</SampleNote>
      </div>

      {KIND_ORDER.map((kind) => {
        const group = rows.filter((row) => row.kind === kind);

        if (group.length === 0) {
          return null;
        }

        return (
          <section key={kind}>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{ATTENDEE_KIND_LABELS[kind]}</h4>
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {group.map((row) => (
                <li key={row.key} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900">{row.name}</p>
                    <p className="text-xs text-slate-500">
                      {row.roleLabel} · {row.position}
                    </p>
                  </div>
                  {editable ? (
                    <Segmented
                      value={row.present === null ? "" : row.present ? "present" : "absent"}
                      onChange={(value) => mark(row.key, value === "present")}
                      options={[
                        { id: "present", label: "Present" },
                        { id: "absent", label: "Absent" },
                      ]}
                    />
                  ) : row.present === null ? (
                    <StatusBadge label="Not recorded" tone="neutral" />
                  ) : row.present ? (
                    <StatusBadge label="Present" tone="success" />
                  ) : (
                    <StatusBadge label="Absent" tone="warning" />
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {editable ? (
        <>
          <div className="rounded-xl border border-dashed border-slate-300 p-4">
            <p className="mb-3 text-sm font-medium text-slate-700">Add observer or resource person</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Name">
                <Input value={guestName} onChange={(event) => setGuestName(event.target.value)} placeholder="Full name" />
              </Field>
              <Field label="Organisation / position">
                <Input value={guestOrg} onChange={(event) => setGuestOrg(event.target.value)} placeholder="e.g. COA Audit Team" />
              </Field>
              <Field label="Attending as">
                <Select
                  value={guestKind}
                  onChange={(event) => setGuestKind(event.target.value as AttendeeKind)}
                  options={[
                    { value: "observer", label: "Observer" },
                    { value: "resource", label: "Resource person" },
                  ]}
                />
              </Field>
            </div>
            {guestError ? <p className="mt-2 text-xs font-medium text-rose-600">{guestError}</p> : null}
            <Button className="mt-3" size="sm" variant="secondary" icon={UserPlus} onClick={addGuest}>
              Add attendee
            </Button>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" icon={CheckCheck} onClick={() => setRows((current) => current.map((row) => (row.present === null ? { ...row, present: true } : row)))}>
              Mark the rest present
            </Button>
            <Button icon={Save} disabled={!dirty} onClick={save}>
              Save attendance
            </Button>
          </div>
        </>
      ) : lockedNote ? (
        <p className="text-xs text-slate-500">{lockedNote}</p>
      ) : null}
    </div>
  );
}
