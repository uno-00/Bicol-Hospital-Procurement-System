"use client";

import { useState } from "react";
import { CalendarPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { scheduleMeeting } from "@/lib/api/procurement-commands";
import { formatDateTime } from "@/lib/format";
import { addNotification, newId, nowIso } from "@/mock/actions";
import { addRecord } from "@/mock/modules/bac/mutations";
import { DEMO_TODAY, daysFromToday } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import { BAC_COMMITTEE_ID, MEETING_TYPE_META, MEETING_VENUES, MEMBER_ROLE_META } from "@/mock/modules/bac/labels";
import { meetingHref } from "@/mock/modules/bac/links";
import { addDays, nextSequence, versionOn } from "@/mock/modules/bac/selectors";
import type { AttendanceEntry, BacCommittee, BacMeeting, MeetingType, TwgAssignment } from "@/mock/modules/bac/types";
import { actorOf, useSession } from "@/mock/session";
import { useActivityDirectory, type ActivityInfo } from "./use-activity-directory";

interface FormErrors {
  title?: string;
  date?: string;
  time?: string;
  venue?: string;
  agenda?: string;
}

function suggestTitle(type: MeetingType, activity: ActivityInfo | undefined): string {
  return activity ? `${MEETING_TYPE_META[type].label} — ${activity.title}` : MEETING_TYPE_META[type].label;
}

function Body({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const { user } = useSession();
  const toast = useToast();
  const meetings = useCollection<BacMeeting>("bacMeetings");
  const committees = useCollection<BacCommittee>("bacCommittees");
  const assignments = useCollection<TwgAssignment>("twgAssignments");
  const { list } = useActivityDirectory();
  const [type, setType] = useState<MeetingType>("regular");
  const [activityId, setActivityId] = useState("");
  const [title, setTitle] = useState(suggestTitle("regular", undefined));
  const [titleTouched, setTitleTouched] = useState(false);
  const [date, setDate] = useState(addDays(DEMO_TODAY, 3));
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("10:30");
  const [venue, setVenue] = useState(MEETING_VENUES[0]);
  const [agenda, setAgenda] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});

  const openActivities = list.filter((activity) => !["closed", "cancelled"].includes(activity.stage));

  function changeType(next: MeetingType) {
    setType(next);

    if (!titleTouched) {
      setTitle(suggestTitle(next, list.find((activity) => activity.id === activityId)));
    }
  }

  function changeActivity(id: string) {
    setActivityId(id);

    if (!titleTouched) {
      setTitle(suggestTitle(type, list.find((activity) => activity.id === id)));
    }
  }

  async function submit() {
    if (!user) {
      return;
    }

    const next: FormErrors = {};
    const items = agenda
      .split("\n")
      .map((line) => line.replace(/^\s*(\d+[.)]|[-•])\s*/, "").trim())
      .filter(Boolean);

    if (title.trim().length < 10) next.title = "Give the meeting a descriptive title.";
    if (!date) next.date = "Choose the meeting date.";
    else if (daysFromToday(date) < 0) next.date = "Choose today or a later date.";
    if (!start || !end || end <= start) next.time = "The end time must be after the start time.";
    if (venue.trim().length < 5) next.venue = "Enter the venue.";
    if (!PROCUREMENT_FROM_API && items.length === 0) next.agenda = "List at least one agenda item, one per line.";

    setErrors(next);

    const bac = PROCUREMENT_FROM_API ? committees.find((committee) => committee.kind === "bac" && committee.status === "active") : committees.find((committee) => committee.id === BAC_COMMITTEE_ID);

    if (Object.keys(next).length > 0 || !bac) {
      return;
    }

    if (PROCUREMENT_FROM_API) {
      const outcome = await scheduleMeeting({ committeeId: bac.id, type, title: title.trim(), scheduledAt: `${date}T${start}:00+08:00`, venue: venue.trim(), activityId: activityId || undefined });

      if (!outcome.ok) {
        setErrors({ title: outcome.error });
        return;
      }

      toast.success("Meeting scheduled");
      onClose();
      return;
    }

    const at = nowIso();
    const id = newId("mtg");
    const number = nextSequence(
      meetings.map((meeting) => meeting.number),
      `BAC-MTG-${date.slice(0, 4)}-`,
    );
    const roster: AttendanceEntry[] = versionOn(bac, date).members.map((member) => ({
      key: member.key,
      userId: member.userId,
      name: member.name,
      position: member.position,
      roleLabel: MEMBER_ROLE_META[member.role].label,
      kind: member.voting ? "member" : "secretariat",
      voting: member.voting,
      present: null,
    }));
    const twg = assignments.find((assignment) => assignment.activityId === activityId && assignment.status !== "released");
    const head = twg?.members.find((member) => member.role === "twg_head" && !member.replaced);

    if (head) {
      roster.push({ key: head.key, userId: head.userId, name: head.name, position: head.position, roleLabel: "TWG Head", kind: "twg", voting: false, present: null });
    }

    const scheduledAt = `${date}T${start}:00+08:00`;
    const record: BacMeeting = {
      id,
      number,
      status: "scheduled",
      title: title.trim(),
      type,
      committeeId: bac.id,
      activityIds: activityId ? [activityId] : [],
      scheduledAt,
      endsAt: `${date}T${end}:00+08:00`,
      venue: venue.trim(),
      agenda: items,
      attendance: roster,
      documents: [],
      officeId: "off-bac",
      history: [{ id: newId("his"), at, actorId: user.id, actorName: user.name, actorRole: user.primaryRole.name, action: "Meeting scheduled", actionCode: "schedule", toStatus: "scheduled" }],
      createdAt: at,
      updatedAt: at,
    };

    addRecord("bacMeetings", record, actorOf(user), `Scheduled ${number}: ${record.title}`);
    addNotification({
      title: `BAC meeting scheduled — ${formatDateTime(scheduledAt)}`,
      body: `${record.title}. ${record.venue}.`,
      href: meetingHref(id),
      module: "bac",
      tone: "info",
      recipientRoleCodes: head ? ["bac_chair", "bac_member", "twg_evaluator"] : ["bac_chair", "bac_member"],
    });
    toast.success("Meeting scheduled", `${number} on ${formatDateTime(scheduledAt)}. BAC members were notified.`);
    onCreated(id);
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Schedule a BAC meeting"
      description="The attendance roster follows the BAC composition in force on the meeting date."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={CalendarPlus} onClick={submit}>
            Schedule meeting
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Type of proceeding" htmlFor="mtg-type" required>
            <Select id="mtg-type" value={type} options={Object.entries(MEETING_TYPE_META).map(([value, meta]) => ({ value, label: meta.label }))} onChange={(event) => changeType(event.target.value as MeetingType)} />
          </Field>
          <Field label="Procurement activity" htmlFor="mtg-activity" hint="Optional for regular meetings.">
            <Select id="mtg-activity" value={activityId} placeholder="None" options={openActivities.map((activity) => ({ value: activity.id, label: `${activity.ref} — ${activity.title}` }))} onChange={(event) => changeActivity(event.target.value)} />
          </Field>
        </div>
        <Field label="Title" htmlFor="mtg-title" required error={errors.title}>
          <Input
            id="mtg-title"
            value={title}
            invalid={Boolean(errors.title)}
            onChange={(event) => {
              setTitle(event.target.value);
              setTitleTouched(true);
            }}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Date" htmlFor="mtg-date" required error={errors.date}>
            <Input id="mtg-date" type="date" value={date} invalid={Boolean(errors.date)} onChange={(event) => setDate(event.target.value)} />
          </Field>
          <Field label="Starts" htmlFor="mtg-start" required error={errors.time}>
            <Input id="mtg-start" type="time" value={start} invalid={Boolean(errors.time)} onChange={(event) => setStart(event.target.value)} />
          </Field>
          <Field label="Ends" htmlFor="mtg-end" required>
            <Input id="mtg-end" type="time" value={end} invalid={Boolean(errors.time)} onChange={(event) => setEnd(event.target.value)} />
          </Field>
        </div>
        <Field label="Venue" htmlFor="mtg-venue" required error={errors.venue}>
          <Select id="mtg-venue" value={venue} options={MEETING_VENUES.map((value) => ({ value, label: value }))} onChange={(event) => setVenue(event.target.value)} />
        </Field>
        <Field label="Agenda" htmlFor="mtg-agenda" required error={errors.agenda} hint="One item per line.">
          <Textarea id="mtg-agenda" rows={5} value={agenda} invalid={Boolean(errors.agenda)} placeholder={"Report of the BAC Secretariat\nTWG evaluation report\nOther matters"} onChange={(event) => setAgenda(event.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

/** Schedules a BAC proceeding (bac.activity.record). */
export function ScheduleMeetingModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  return open ? <Body onClose={onClose} onCreated={onCreated} /> : null;
}
