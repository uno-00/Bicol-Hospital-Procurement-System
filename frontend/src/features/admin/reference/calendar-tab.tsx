"use client";

import { addHoliday, PLATFORM_FROM_API, withdrawHoliday } from "@/lib/api/admin-platform-sync";
import { useMemo, useState } from "react";
import { CalendarPlus, ChevronLeft, ChevronRight, Undo2 } from "lucide-react";
import { MockBadge, StatusBadge } from "@/components/ui/badge";
import { Button, IconButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { Alert } from "@/components/ui/feedback";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { DEMO_TODAY } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import { SAMPLE_CALENDAR_LABEL } from "@/mock/modules/admin/constants";
import type { Holiday, HolidayType } from "@/mock/modules/admin/types";
import { actorOf, useSession } from "@/mock/session";
import { daysInMonth, isIsoDate, isoDate, MONTH_NAMES, WEEKDAY_SHORT, weekdayOf } from "../lib";
import { addAdminRecord, updateAdminRecord } from "../store";

/** Holiday types are categories: the grid only separates days off from special working days. */
const DAY_OFF_CHIP = "bg-slate-200 text-slate-800 ring-slate-300";
const WORKING_CHIP = "bg-white text-slate-600 ring-slate-300";

const TYPE_META: Record<HolidayType, { label: string; chip: string }> = {
  regular: { label: "Regular holiday", chip: DAY_OFF_CHIP },
  special_non_working: { label: "Special non-working day", chip: DAY_OFF_CHIP },
  special_working: { label: "Special working day", chip: WORKING_CHIP },
  local: { label: "Local non-working day", chip: DAY_OFF_CHIP },
};

const NON_WORKING: HolidayType[] = ["regular", "special_non_working", "local"];
const WEEKDAY_FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const LOADED_YEARS = [2026];
const FIRST_YEAR = 2026;
const LAST_YEAR = 2027;

function weekdayName(date: string): string {
  const [year, month, day] = date.split("-").map(Number);

  return WEEKDAY_FULL[weekdayOf(year, month - 1, day)];
}

function AddDayModal({ open, onClose, existing }: { open: boolean; onClose: () => void; existing: Holiday[] }) {
  if (!open) {
    return null;
  }

  return <AddDayBody onClose={onClose} existing={existing} />;
}

function AddDayBody({ onClose, existing }: { onClose: () => void; existing: Holiday[] }) {
  const toast = useToast();
  const { user } = useSession();
  const [date, setDate] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState<HolidayType>("special_non_working");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (!user) {
    return null;
  }

  const actor = actorOf(user);

  function save() {
    if (!user) return;

    const found: Record<string, string> = {};

    if (!isIsoDate(date)) {
      found.date = "Enter a valid date.";
    } else if (Number(date.slice(0, 4)) < FIRST_YEAR || Number(date.slice(0, 4)) > LAST_YEAR) {
      found.date = `The calendar covers ${FIRST_YEAR}–${LAST_YEAR}.`;
    } else if (existing.some((holiday) => holiday.date === date && holiday.status === "active")) {
      found.date = "There is already an active entry on this date. Withdraw it first if it is wrong.";
    }

    if (name.trim().length < 3) found.name = "Enter the name of the day, as proclaimed.";

    setErrors(found);

    if (Object.keys(found).length > 0) {
      return;
    }

    if (PLATFORM_FROM_API) {
      void addHoliday(date, name.trim()).then((outcome) => {
        if (!outcome.ok) {
          toast.error("Holiday not added", outcome.error);
          return;
        }

        toast.success("Calendar entry added", `${name.trim()} — ${formatDate(date)}. Deadline checks now treat it as a non-working day.`);
        onClose();
      });
      return;
    }

    const at = nowIso();
    const record: Holiday = {
      id: newId("hol"),
      status: "active",
      officeId: null,
      date,
      name: name.trim(),
      type,
      source: `Entered by ${user.name} — source pending BRHMC (DR-13)`,
      note: note.trim() || undefined,
      history: [{ id: newId("his"), at, actorId: user.id, actorName: user.name, actorRole: user.primaryRole.name, action: "Calendar entry added", note: note.trim() || undefined }],
      createdAt: at,
      updatedAt: at,
    };

    addAdminRecord("holidays", record, actor, `Added ${record.name} (${formatDate(date)}) to the working calendar as a ${TYPE_META[type].label.toLowerCase()}`);
    toast.success("Calendar entry added", `${record.name} — ${formatDate(date)}. Working-day deadlines from now on take it into account.`);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Add a calendar entry"
      description="Only proclaimed days should be entered. Deadlines already set on records are not recalculated."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={CalendarPlus} onClick={save}>
            Add entry
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Date" htmlFor="holiday-date" required error={errors.date}>
          <Input id="holiday-date" type="date" min={`${FIRST_YEAR}-01-01`} max={`${LAST_YEAR}-12-31`} value={date} invalid={Boolean(errors.date)} onChange={(event) => setDate(event.target.value)} />
        </Field>
        <Field label="Type" htmlFor="holiday-type" required>
          <Select id="holiday-type" value={type} onChange={(event) => setType(event.target.value as HolidayType)} options={(Object.keys(TYPE_META) as HolidayType[]).map((value) => ({ value, label: TYPE_META[value].label }))} />
        </Field>
        <Field label="Name" htmlFor="holiday-name" required error={errors.name} className="sm:col-span-2">
          <Input id="holiday-name" value={name} invalid={Boolean(errors.name)} onChange={(event) => setName(event.target.value)} placeholder="e.g. Special non-working day in Albay" />
        </Field>
        <Field label="Proclamation or note" htmlFor="holiday-note" className="sm:col-span-2">
          <Textarea id="holiday-note" rows={2} value={note} onChange={(event) => setNote(event.target.value)} placeholder="e.g. Proclamation No. …" />
        </Field>
      </div>
    </Modal>
  );
}

/** Month shown first: the requested YYYY-MM when it is inside the calendar's range, otherwise the current month. */
function cursorFrom(month: string | null): { year: number; month: number } {
  if (month && /^\d{4}-\d{2}$/.test(month)) {
    const year = Number(month.slice(0, 4));
    const index = Number(month.slice(5, 7)) - 1;

    if (year >= FIRST_YEAR && year <= LAST_YEAR && index >= 0 && index <= 11) {
      return { year, month: index };
    }
  }

  return { year: Number(DEMO_TODAY.slice(0, 4)), month: Number(DEMO_TODAY.slice(5, 7)) - 1 };
}

export function CalendarTab({ initialMonth = null }: { initialMonth?: string | null }) {
  const toast = useToast();
  const { user, can } = useSession();
  const holidays = useCollection<Holiday>("holidays");
  const [cursor, setCursor] = useState(() => cursorFrom(initialMonth));
  const [addOpen, setAddOpen] = useState(false);
  const [withdrawing, setWithdrawing] = useState<Holiday | null>(null);

  const byDate = useMemo(() => {
    const map = new Map<string, Holiday[]>();

    for (const holiday of holidays) {
      map.set(holiday.date, [...(map.get(holiday.date) ?? []), holiday]);
    }

    return map;
  }, [holidays]);

  if (!user) {
    return null;
  }

  const actor = actorOf(user);
  const canManage = can("policy.calendar.manage");
  const totalDays = daysInMonth(cursor.year, cursor.month);
  const firstWeekday = weekdayOf(cursor.year, cursor.month, 1);
  const cells: Array<number | null> = [...Array.from({ length: firstWeekday }, () => null), ...Array.from({ length: totalDays }, (_, index) => index + 1)];

  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  let working = 0;
  let nonWorking = 0;

  for (let day = 1; day <= totalDays; day += 1) {
    const entries = (byDate.get(isoDate(cursor.year, cursor.month, day)) ?? []).filter((holiday) => holiday.status === "active");
    const weekday = weekdayOf(cursor.year, cursor.month, day);
    const specialWorking = entries.some((holiday) => holiday.type === "special_working");
    const off = entries.some((holiday) => NON_WORKING.includes(holiday.type));

    if (((weekday === 0 || weekday === 6) && !specialWorking) || off) {
      nonWorking += 1;
    } else {
      working += 1;
    }
  }

  const loaded = LOADED_YEARS.includes(cursor.year);
  const atStart = cursor.year === FIRST_YEAR && cursor.month === 0;
  const atEnd = cursor.year === LAST_YEAR && cursor.month === 11;

  function move(delta: number) {
    setCursor((current) => {
      const index = current.year * 12 + current.month + delta;

      return { year: Math.floor(index / 12), month: index % 12 };
    });
  }

  async function withdraw(reason: string): Promise<string | void> {
    if (!withdrawing) return;

    if (PLATFORM_FROM_API) {
      const outcome = await withdrawHoliday(withdrawing.id, reason);

      if (!outcome.ok) return outcome.error;

      toast.success("Calendar entry withdrawn", `${formatDate(withdrawing.date)} counts as a normal day again.`);
      return;
    }

    updateAdminRecord<Holiday>(
      "holidays",
      withdrawing.id,
      { status: "withdrawn", withdrawnReason: reason },
      actor,
      `Withdrew the calendar entry “${withdrawing.name}” — ${formatDate(withdrawing.date)}`,
      { historyAction: "Calendar entry withdrawn", reason, auditAction: "policy.calendar.withdrawn" },
    );
    toast.success("Calendar entry withdrawn", `${formatDate(withdrawing.date)} counts as a normal day again.`);
  }

  const columns: Column<Holiday>[] = [
    {
      key: "date",
      header: "Date",
      sortValue: (holiday) => holiday.date,
      cell: (holiday) => (
        <div className="whitespace-nowrap">
          <p className="font-medium text-slate-900">{formatDate(holiday.date)}</p>
          <p className="text-xs text-slate-500">{weekdayName(holiday.date)}</p>
        </div>
      ),
    },
    {
      key: "name",
      header: "Name",
      sortValue: (holiday) => holiday.name,
      cell: (holiday) => (
        <div className="min-w-48">
          <p className={cn("text-slate-900", holiday.status === "withdrawn" && "text-slate-500 line-through decoration-slate-300")}>{holiday.name}</p>
          {holiday.note ? <p className="text-xs text-slate-500">{holiday.note}</p> : null}
          {holiday.withdrawnReason ? <p className="text-xs text-slate-500">Withdrawn: “{holiday.withdrawnReason}”</p> : null}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      sortValue: (holiday) => holiday.status,
      cell: (holiday) => <StatusBadge label={holiday.status === "active" ? "Active" : "Withdrawn"} tone={holiday.status === "active" ? "success" : "neutral"} />,
    },
    { key: "type", header: "Type", sortValue: (holiday) => TYPE_META[holiday.type].label, hideBelow: "md", cell: (holiday) => <span className="whitespace-nowrap text-slate-600">{TYPE_META[holiday.type].label}</span> },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      cell: (holiday) =>
        canManage && holiday.status === "active" ? (
          <Button size="xs" variant="ghost" icon={Undo2} onClick={() => setWithdrawing(holiday)}>
            Withdraw
          </Button>
        ) : null,
    },
  ];

  const filters: TableFilter<Holiday>[] = [
    { key: "type", label: "Type", options: (Object.keys(TYPE_META) as HolidayType[]).map((value) => ({ value, label: TYPE_META[value].label })), predicate: (holiday, value) => holiday.type === value },
    {
      key: "status",
      label: "Status",
      options: [
        { value: "active", label: "Active" },
        { value: "withdrawn", label: "Withdrawn" },
      ],
      predicate: (holiday, value) => holiday.status === value,
    },
    { key: "month", label: "Month", options: MONTH_NAMES.map((label, index) => ({ value: String(index + 1).padStart(2, "0"), label })), predicate: (holiday, value) => holiday.date.slice(5, 7) === value },
  ];

  return (
    <div className="space-y-6">
      <Alert variant="provisional" title={SAMPLE_CALENDAR_LABEL}>
        Dates follow the usual Philippine regular holidays and special days for 2026, but the official source and BRHMC’s day-count convention are still to be confirmed. Movable dates such as
        Eid’l Fitr and Eid’l Adha follow yearly proclamations. The 2027 calendar has not been loaded yet.
      </Alert>

      <Card
        title={`${MONTH_NAMES[cursor.month]} ${cursor.year}`}
        description={loaded ? `${working} working days · ${nonWorking} non-working days (weekends and active entries)` : "Not loaded yet — only weekends count as non-working days."}
        actions={
          <div className="flex items-center gap-1">
            <IconButton icon={ChevronLeft} label="Previous month" size="sm" disabled={atStart} onClick={() => move(-1)} />
            <Button size="xs" variant="ghost" onClick={() => setCursor(cursorFrom(null))}>
              Today
            </Button>
            <IconButton icon={ChevronRight} label="Next month" size="sm" disabled={atEnd} onClick={() => move(1)} />
            {canManage ? (
              <Button size="sm" icon={CalendarPlus} className="ml-2" onClick={() => setAddOpen(true)}>
                Add entry
              </Button>
            ) : null}
          </div>
        }
      >
        {!loaded ? (
          <div className="mb-4 flex items-center gap-2 text-sm text-slate-600">
            <MockBadge>Not loaded</MockBadge> Load the {cursor.year} calendar once the source is confirmed (DR-13).
          </div>
        ) : null}
        <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 text-xs">
          {WEEKDAY_SHORT.map((day) => (
            <div key={day} className="bg-slate-50 px-2 py-1.5 text-center font-medium text-slate-500">
              {day}
            </div>
          ))}
          {cells.map((day, index) => {
            if (day === null) {
              return <div key={`blank-${index}`} className="min-h-20 bg-slate-50/60" aria-hidden />;
            }

            const date = isoDate(cursor.year, cursor.month, day);
            const entries = byDate.get(date) ?? [];
            const weekend = index % 7 === 0 || index % 7 === 6;
            const today = date === DEMO_TODAY;

            return (
              <div key={date} className={cn("min-h-20 p-1.5", weekend ? "bg-slate-50" : "bg-white")}>
                <span className={cn("inline-flex size-6 items-center justify-center rounded-full text-xs font-medium tabular-nums", today ? "bg-brand-600 text-white" : weekend ? "text-slate-500" : "text-slate-700")}>{day}</span>
                <div className="mt-1 space-y-1">
                  {entries.map((holiday) => (
                    <p
                      key={holiday.id}
                      title={`${holiday.name} — ${TYPE_META[holiday.type].label}${holiday.status === "withdrawn" ? " (withdrawn)" : ""}`}
                      className={cn(
                        "truncate rounded px-1 py-0.5 text-xs font-medium ring-1 ring-inset",
                        holiday.status === "withdrawn" ? "bg-slate-50 text-slate-500 line-through ring-slate-200" : TYPE_META[holiday.type].chip,
                      )}
                    >
                      {holiday.name}
                    </p>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className={cn("inline-block size-3 rounded ring-1 ring-inset", DAY_OFF_CHIP)} aria-hidden />
            Holiday or non-working day
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className={cn("inline-block size-3 rounded ring-1 ring-inset", WORKING_CHIP)} aria-hidden />
            Special working day
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block size-3 rounded bg-slate-50 ring-1 ring-inset ring-slate-200" aria-hidden />
            Weekend
          </span>
        </div>
      </Card>

      <DataTable
        rows={holidays}
        columns={columns}
        rowKey={(holiday) => holiday.id}
        searchText={(holiday) => `${holiday.name} ${holiday.date} ${holiday.note ?? ""}`}
        searchPlaceholder="Search the calendar…"
        filters={filters}
        initialSort={{ key: "date", direction: "asc" }}
        pageSize={12}
        emptyTitle="No calendar entries"
        emptyDescription="Add proclaimed holidays and special days so working-day deadlines are counted correctly."
        caption="Calendar entries"
      />

      <AddDayModal open={addOpen} onClose={() => setAddOpen(false)} existing={holidays} />
      <ConfirmDialog
        open={withdrawing !== null}
        onClose={() => setWithdrawing(null)}
        title={withdrawing ? `Withdraw “${withdrawing.name}”?` : ""}
        confirmLabel="Withdraw entry"
        requireReason
        message="The day will count as a normal day for new deadline calculations. The entry stays on record as withdrawn."
        onConfirm={({ reason }) => withdraw(reason)}
      />
    </div>
  );
}
