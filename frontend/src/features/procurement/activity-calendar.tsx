"use client";

import { PROCUREMENT_FROM_API } from "@/config/env";
import { addCalendarEvent, completeCalendarEvent, moveCalendarEvent } from "@/lib/api/procurement-commands";
import { useState } from "react";
import { CalendarCheck2, CalendarClock, CalendarPlus, CalendarX2, MoreHorizontal, Wand2 } from "lucide-react";
import { MockBadge, StatusBadge } from "@/components/ui/badge";
import { Button, IconButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { THEAD_CLASS, TH_CLASS } from "@/components/ui/data-table";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Menu, type MenuItem } from "@/components/ui/menu";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { newId, nowIso } from "@/mock/actions";
import { formatDate, formatMoney } from "@/lib/format";
import { DEMO_TODAY, manilaDate, manilaTime } from "@/mock/clock";
import { EVENT_TYPE_ORDER, EVENT_TYPES, addDays, buildStandardCalendar, isTimed, keyDatesFrom, manilaTimestamp } from "@/mock/modules/procurement/timeline";
import type { CalendarEvent, CalendarEventType, ProcurementActivity } from "@/mock/modules/procurement/types";
import { actorOf, useSession } from "@/mock/session";
import { overdueEvents, sortedCalendar } from "./activity-logic";
import { patchActivity } from "./store-ops";
import { EVENT_STATUS, formatPlanned } from "./ui";

/** Stages in which the bid deadline and opening can only be moved by a bid bulletin. */
const BULLETIN_ONLY_STAGES = ["posted", "receiving", "suspended"];
const CLOSED_STAGES = ["closed", "cancelled", "failed"];

function isBulletinOnly(activity: ProcurementActivity, type: CalendarEventType): boolean {
  return BULLETIN_ONLY_STAGES.includes(activity.status) && (type === "deadline" || type === "opening");
}

type Save = (calendar: CalendarEvent[], summary: string, historyAction: string, reason?: string) => void;

// ---------------------------------------------------------------------------
// Dialogs (each mounts fresh when opened)
// ---------------------------------------------------------------------------

function AddEventDialog({ activity, onSave, onClose }: { activity: ProcurementActivity; onSave: Save; onClose: () => void }) {
  const types = EVENT_TYPE_ORDER.filter((type) => !isBulletinOnly(activity, type));
  const [type, setType] = useState<CalendarEventType>(types[0]);
  const [label, setLabel] = useState(EVENT_TYPES[types[0]].label);
  const [labelEdited, setLabelEdited] = useState(false);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("09:00");
  const [venue, setVenue] = useState(EVENT_TYPES[types[0]].venue ?? "");
  const [responsible, setResponsible] = useState(EVENT_TYPES[types[0]].responsible);
  const [note, setNote] = useState("");
  const [attempted, setAttempted] = useState(false);
  const meta = EVENT_TYPES[type];
  const errors = { label: label.trim().length < 3 ? "Enter the event name." : null, date: date ? null : "Choose the date." };

  function changeType(next: CalendarEventType) {
    setType(next);
    setVenue(EVENT_TYPES[next].venue ?? "");
    setResponsible(EVENT_TYPES[next].responsible);

    if (!labelEdited) {
      setLabel(EVENT_TYPES[next].label);
    }
  }

  function save() {
    setAttempted(true);

    if (errors.label || errors.date) {
      return;
    }

    const plannedAt = meta.timed ? manilaTimestamp(date, time || "09:00") : date;
    const event: CalendarEvent = {
      id: newId("cal"),
      type,
      label: label.trim(),
      plannedAt,
      venue: venue.trim() || undefined,
      responsible: responsible.trim() || meta.responsible,
      status: "scheduled",
      note: note.trim() || undefined,
      changes: [],
    };

    onSave([...activity.calendar, event], `Added ${event.label} to the calendar of ${activity.referenceNo}`, `Added calendar event: ${event.label} (${formatPlanned(plannedAt)})`);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Add calendar event"
      description={activity.referenceNo}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>Add event</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Event type" htmlFor="event-type" required>
          <Select id="event-type" value={type} onChange={(event) => changeType(event.target.value as CalendarEventType)} options={types.map((value) => ({ value, label: EVENT_TYPES[value].label }))} />
        </Field>
        {BULLETIN_ONLY_STAGES.includes(activity.status) ? <p className="text-xs text-slate-500">The bid deadline and opening can only be changed by a bid bulletin once the opportunity is posted.</p> : null}
        <Field label="Name" htmlFor="event-label" required error={attempted ? errors.label : null}>
          <Input
            id="event-label"
            value={label}
            invalid={attempted && Boolean(errors.label)}
            onChange={(event) => {
              setLabel(event.target.value);
              setLabelEdited(true);
            }}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date" htmlFor="event-date" required error={attempted ? errors.date : null}>
            <Input id="event-date" type="date" value={date} invalid={attempted && Boolean(errors.date)} onChange={(event) => setDate(event.target.value)} />
          </Field>
          {meta.timed ? (
            <Field label="Time" htmlFor="event-time">
              <Input id="event-time" type="time" value={time} onChange={(event) => setTime(event.target.value)} />
            </Field>
          ) : null}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Venue" htmlFor="event-venue">
            <Input id="event-venue" value={venue} onChange={(event) => setVenue(event.target.value)} />
          </Field>
          <Field label="Responsible" htmlFor="event-responsible">
            <Input id="event-responsible" value={responsible} onChange={(event) => setResponsible(event.target.value)} />
          </Field>
        </div>
        <Field label="Note" htmlFor="event-note">
          <Textarea id="event-note" rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function RescheduleDialog({ activity, event, onSave, onClose }: { activity: ProcurementActivity; event: CalendarEvent; onSave: Save; onClose: () => void }) {
  const { user } = useSession();
  const timed = isTimed(event.plannedAt);
  const [date, setDate] = useState(manilaDate(event.plannedAt));
  const [time, setTime] = useState(timed ? manilaTime(event.plannedAt) : "09:00");
  const [reason, setReason] = useState("");
  const [attempted, setAttempted] = useState(false);
  const next = timed ? manilaTimestamp(date, time || "09:00") : date;
  const errors = {
    date: !date ? "Choose the new date." : next === event.plannedAt ? "Choose a different date or time." : null,
    reason: reason.trim().length < 5 ? "Explain why the event is moved." : null,
  };

  function save() {
    setAttempted(true);

    if (!user || errors.date || errors.reason) {
      return;
    }

    const calendar = activity.calendar.map((entry) =>
      entry.id === event.id ? { ...entry, plannedAt: next, changes: [...entry.changes, { id: newId("chg"), at: nowIso(), byName: user.name, from: event.plannedAt, to: next, reason: reason.trim() }] } : entry,
    );

    onSave(calendar, `Rescheduled ${event.label} of ${activity.referenceNo}`, `Rescheduled ${event.label}: ${formatPlanned(event.plannedAt)} → ${formatPlanned(next)}`, reason.trim());
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Reschedule: ${event.label}`}
      description={`Currently ${formatPlanned(event.plannedAt)}. The change and its reason are kept in the event's history.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>Save new date</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="New date" htmlFor="resched-date" required error={attempted ? errors.date : null}>
            <Input id="resched-date" type="date" value={date} invalid={attempted && Boolean(errors.date)} onChange={(entry) => setDate(entry.target.value)} />
          </Field>
          {timed ? (
            <Field label="New time" htmlFor="resched-time">
              <Input id="resched-time" type="time" value={time} onChange={(entry) => setTime(entry.target.value)} />
            </Field>
          ) : null}
        </div>
        <Field label="Reason" htmlFor="resched-reason" required error={attempted ? errors.reason : null}>
          <Textarea id="resched-reason" rows={3} value={reason} invalid={attempted && Boolean(errors.reason)} onChange={(entry) => setReason(entry.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function HeldDialog({ activity, event, onSave, onClose }: { activity: ProcurementActivity; event: CalendarEvent; onSave: Save; onClose: () => void }) {
  const planned = manilaDate(event.plannedAt);
  const [date, setDate] = useState(planned <= DEMO_TODAY ? planned : DEMO_TODAY);
  const [note, setNote] = useState(event.note ?? "");
  const [attempted, setAttempted] = useState(false);
  const error = !date ? "Enter the date the event was held." : date > DEMO_TODAY ? "An event cannot be recorded as held on a future date." : null;

  function save() {
    setAttempted(true);

    if (error) {
      return;
    }

    const actualAt = isTimed(event.plannedAt) ? `${date}${event.plannedAt.slice(10)}` : date;
    const calendar = activity.calendar.map((entry) => (entry.id === event.id ? { ...entry, status: "done" as const, actualAt, note: note.trim() || undefined } : entry));

    onSave(calendar, `Recorded ${event.label} of ${activity.referenceNo} as held`, `Recorded ${event.label} as held on ${formatPlanned(actualAt)}`);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Record as held: ${event.label}`}
      description={`Planned ${formatPlanned(event.plannedAt)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>Record as held</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Held on" htmlFor="held-date" required error={attempted ? error : null}>
          <Input id="held-date" type="date" value={date} invalid={attempted && Boolean(error)} onChange={(entry) => setDate(entry.target.value)} />
        </Field>
        <Field label="Note" htmlFor="held-note" hint="For example attendance, or where the minutes are filed.">
          <Textarea id="held-note" rows={3} value={note} onChange={(entry) => setNote(entry.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Tab
// ---------------------------------------------------------------------------

export function CalendarTab({ activity, canManage }: { activity: ProcurementActivity; canManage: boolean }) {
  const { user } = useSession();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [rescheduling, setRescheduling] = useState<CalendarEvent | null>(null);
  const [holding, setHolding] = useState<CalendarEvent | null>(null);
  const [cancelling, setCancelling] = useState<CalendarEvent | null>(null);

  if (!user) {
    return null;
  }

  const actor = actorOf(user);
  const events = sortedCalendar(activity);
  const overdue = overdueEvents(activity);
  const editable = canManage && !CLOSED_STAGES.includes(activity.status);
  // The standard timeline uses day counts not yet validated, so it is offered on sample data only.
  const canDraft = !PROCUREMENT_FROM_API && editable && events.length === 0 && (activity.status === "method_approved" || activity.status === "preparation");

  const save: Save = (calendar, summary, historyAction, reason) => {
    if (PROCUREMENT_FROM_API) {
      void saveToBackend(calendar, historyAction, reason);
      return;
    }

    patchActivity(activity.id, { calendar, ...keyDatesFrom(calendar) }, actor, summary, { historyAction, reason, auditAction: "procurement.calendar.manage" });
    toast.success("Calendar of Activities updated", historyAction);
  };

  /** Sends the change the dialog made: a new event, a moved date, or an event marked done or cancelled. */
  async function saveToBackend(calendar: CalendarEvent[], historyAction: string, reason?: string) {
    const before = new Map(activity.calendar.map((event) => [event.id, event]));

    for (const event of calendar) {
      const old = before.get(event.id);
      const outcome = !old
        ? await addCalendarEvent(activity.id, { type: event.type, label: event.label, plannedAt: event.plannedAt, venue: event.venue, responsible: event.responsible, note: event.note })
        : old.plannedAt !== event.plannedAt
          ? await moveCalendarEvent(event.id, event.plannedAt, reason || historyAction)
          : old.status !== event.status && (event.status === "done" || event.status === "cancelled")
            ? await completeCalendarEvent(event.id, event.status, event.note)
            : null;

      if (outcome && !outcome.ok) {
        toast.error("Calendar not updated", outcome.error);
        return;
      }
    }

    toast.success("Calendar of Activities updated", historyAction);
  }

  function draftStandard() {
    const stamp = nowIso().replace(/\D/g, "").slice(0, 14);
    const calendar = buildStandardCalendar(addDays(DEMO_TODAY, 7), activity.modeCode, `cal-${activity.id}-${stamp}`);

    save(calendar, `Drafted the Calendar of Activities of ${activity.referenceNo}`, "Drafted Calendar of Activities from the standard timeline");
  }

  function menuFor(event: CalendarEvent): MenuItem[] {
    if (event.status !== "scheduled") {
      return [];
    }

    const items: MenuItem[] = [];

    if (!isBulletinOnly(activity, event.type)) {
      items.push({ label: "Reschedule", icon: CalendarClock, onSelect: () => setRescheduling(event) });
    }

    items.push({ label: "Record as held", icon: CalendarCheck2, onSelect: () => setHolding(event) });

    if (!isBulletinOnly(activity, event.type)) {
      items.push({ label: "Cancel event", icon: CalendarX2, danger: true, onSelect: () => setCancelling(event) });
    }

    return items;
  }

  return (
    <Card
      title="Calendar of Activities"
      description={
        <span className="inline-flex flex-wrap items-center gap-1.5">
          Schedule of this procurement from posting to Notice to Proceed. Standard timeline day counts <MockBadge />
        </span>
      }
      actions={
        editable ? (
          <Button size="sm" variant="secondary" icon={CalendarPlus} onClick={() => setAdding(true)}>
            Add event
          </Button>
        ) : undefined
      }
      padded={false}
    >
      {PROCUREMENT_FROM_API && (activity.irrCalendarChecks?.length ?? 0) > 0 ? (
        <div className="border-b border-slate-100 p-4">
          <Alert tone={activity.irrDeadlinesEnforced ? "danger" : "warning"} title={activity.irrDeadlinesEnforced ? "The calendar does not meet the IRR yet — posting is blocked" : "The calendar does not meet the IRR (shown only on this test computer)"}>
            <ul className="list-disc space-y-1 pl-4">
              {activity.irrCalendarChecks!.map((check) => (
                <li key={check}>{check}</li>
              ))}
            </ul>
          </Alert>
        </div>
      ) : null}

      {PROCUREMENT_FROM_API && (activity.irrDueDates?.length ?? 0) > 0 ? (
        <div className="border-b border-slate-100 px-4 py-3">
          <p className="text-xs font-medium text-slate-700">IRR periods for this procurement</p>
          <ul className="mt-1.5 space-y-1 text-xs text-slate-600">
            {activity.irrDueDates!.map((item) => {
              const overdue = !item.doneOn && item.dueOn < DEMO_TODAY;

              return (
                <li key={item.section + item.label} className={overdue ? "font-medium text-red-700" : undefined}>
                  {item.label}: by {formatDate(item.dueOn)} ({item.section}){item.doneOn ? ` — done ${formatDate(item.doneOn)}` : overdue ? " — overdue" : ""}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {PROCUREMENT_FROM_API && activity.bidSecurityMinimums ? (
        <div className="border-b border-slate-100 px-4 py-3 text-xs text-slate-600">
          Minimum bid security (IRR Sec. 56.2), from the ABC: cash or manager&apos;s check {formatMoney(activity.bidSecurityMinimums.cash?.required ?? "0")} (
          {activity.bidSecurityMinimums.cash?.rate}%); bank draft, guarantee or letter of credit {formatMoney(activity.bidSecurityMinimums.bank?.required ?? "0")} (
          {activity.bidSecurityMinimums.bank?.rate}%); surety bond {formatMoney(activity.bidSecurityMinimums.surety?.required ?? "0")} ({activity.bidSecurityMinimums.surety?.rate}%). A Bid
          Securing Declaration is also accepted.
        </div>
      ) : null}

      {overdue.length > 0 && editable ? (
        <div className="border-b border-slate-100 p-4">
          <Alert tone="warning" title={`${overdue.length} scheduled event${overdue.length === 1 ? " is" : "s are"} past the planned date`}>
            Record {overdue.length === 1 ? "it" : "them"} as held, or reschedule with a reason.
          </Alert>
        </div>
      ) : null}

      {events.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="No Calendar of Activities yet"
          description={
            activity.status === "method_pending"
              ? "The calendar is set after the procurement mode is approved."
              : "A draft calendar is created from the standard timeline when preparation starts; adjust the dates before publishing."
          }
          action={
            canDraft ? (
              <Button variant="secondary" icon={Wand2} onClick={draftStandard}>
                Draft from the standard timeline
              </Button>
            ) : undefined
          }
          compact
        />
      ) : (
        <div className="overflow-x-auto scroll-thin">
          <table className="min-w-full divide-y divide-slate-100 text-sm">
            <thead className={THEAD_CLASS}>
              <tr>
                <th scope="col" className={`${TH_CLASS} text-left`}>
                  Event
                </th>
                <th scope="col" className={`${TH_CLASS} text-left`}>
                  Status
                </th>
                <th scope="col" className={`${TH_CLASS} text-left`}>
                  Planned
                </th>
                <th scope="col" className={`${TH_CLASS} text-left`}>
                  Responsible
                </th>
                {editable ? (
                  <th scope="col" className="h-9 px-2">
                    <span className="sr-only">Actions</span>
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {events.map((event) => {
                const latest = event.changes[event.changes.length - 1];
                const items = menuFor(event);
                const late = event.status === "scheduled" && manilaDate(event.plannedAt) < DEMO_TODAY && !CLOSED_STAGES.includes(activity.status);

                return (
                  <tr key={event.id} className={event.status === "cancelled" ? "opacity-60" : undefined}>
                    <td className="min-w-64 px-4 py-3 align-top">
                      <p className="font-medium text-slate-900">{event.label}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{[EVENT_TYPES[event.type].short, event.venue].filter(Boolean).join(" · ")}</p>
                      {event.note ? <p className="mt-1 text-xs text-slate-600">{event.note}</p> : null}
                      {latest ? (
                        <p className="mt-1 text-xs text-slate-500">
                          Moved from {formatPlanned(latest.from)} — {latest.reason}
                          {event.changes.length > 1 ? ` (${event.changes.length} changes)` : ""}
                        </p>
                      ) : null}
                      {editable && isBulletinOnly(activity, event.type) && event.status === "scheduled" ? <p className="mt-1 text-xs text-slate-500">Moved only through a bid bulletin.</p> : null}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 align-top">
                      <StatusBadge label={late ? "Past due" : EVENT_STATUS[event.status].label} tone={late ? "warning" : EVENT_STATUS[event.status].tone} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 align-top tabular-nums text-slate-700">
                      {formatPlanned(event.plannedAt)}
                      {event.actualAt && manilaDate(event.actualAt) !== manilaDate(event.plannedAt) ? <p className="text-xs text-slate-500">Held {formatPlanned(event.actualAt)}</p> : null}
                    </td>
                    <td className="px-4 py-3 align-top text-slate-600">{event.responsible}</td>
                    {editable ? (
                      <td className="px-2 py-2 text-right align-top">
                        {items.length > 0 ? <Menu items={items} trigger={({ toggle }) => <IconButton icon={MoreHorizontal} label={`Actions for ${event.label}`} size="sm" onClick={toggle} />} /> : null}
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {adding ? <AddEventDialog activity={activity} onSave={save} onClose={() => setAdding(false)} /> : null}
      {rescheduling ? <RescheduleDialog activity={activity} event={rescheduling} onSave={save} onClose={() => setRescheduling(null)} /> : null}
      {holding ? <HeldDialog activity={activity} event={holding} onSave={save} onClose={() => setHolding(null)} /> : null}
      <ConfirmDialog
        open={cancelling !== null}
        onClose={() => setCancelling(null)}
        title={`Cancel ${cancelling?.label ?? "event"}?`}
        message="The event stays on the calendar as cancelled, with your reason."
        confirmLabel="Cancel event"
        tone="danger"
        requireReason
        reasonLabel="Reason for cancelling the event"
        onConfirm={({ reason }) => {
          if (!cancelling) {
            return;
          }

          const calendar = activity.calendar.map((entry) => (entry.id === cancelling.id ? { ...entry, status: "cancelled" as const, note: reason } : entry));

          save(calendar, `Cancelled ${cancelling.label} of ${activity.referenceNo}`, `Cancelled calendar event: ${cancelling.label}`, reason);
        }}
      />
    </Card>
  );
}
