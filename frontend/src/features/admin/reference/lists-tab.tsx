"use client";

import { addReferenceItem, endReferenceItem, PLATFORM_FROM_API } from "@/lib/api/admin-platform-sync";
import { useState } from "react";
import { CalendarX2, ListPlus } from "lucide-react";
import { MockBadge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { formatDate, formatDateTime } from "@/lib/format";
import { nowIso } from "@/mock/actions";
import { DEMO_TODAY } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import type { ReferenceItem, ReferenceList } from "@/mock/modules/admin/types";
import { actorOf, useSession } from "@/mock/session";
import { isIsoDate, ITEM_STATE_META, referenceItemState, type ItemState } from "../lib";
import { updateAdminRecord } from "../store";
import { DecisionTag } from "../ui";

const CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.-]{1,31}$/;

function AddItemModal({ list, open, onClose }: { list: ReferenceList; open: boolean; onClose: () => void }) {
  if (!open) {
    return null;
  }

  return <AddItemBody list={list} onClose={onClose} />;
}

function AddItemBody({ list, onClose }: { list: ReferenceList; onClose: () => void }) {
  const toast = useToast();
  const { user } = useSession();
  const [code, setCode] = useState("");
  const [label, setLabel] = useState("");
  const [description, setDescription] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState(DEMO_TODAY);
  const [meta, setMeta] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (!user) {
    return null;
  }

  const actor = actorOf(user);

  function save() {
    const found: Record<string, string> = {};

    if (!CODE_PATTERN.test(code.trim())) {
      found.code = "Use 2–32 letters, digits, dots, dashes or underscores, e.g. small_value.";
    } else if (list.items.some((item) => item.code.toLowerCase() === code.trim().toLowerCase() && referenceItemState(item) !== "ended")) {
      found.code = "An active or scheduled item already uses this code.";
    }

    if (label.trim().length < 2) found.label = "Enter the label people will see.";

    if (!isIsoDate(effectiveFrom)) {
      found.effectiveFrom = "Enter a valid date.";
    } else if (effectiveFrom < DEMO_TODAY) {
      found.effectiveFrom = "Items cannot start in the past — use today or a later date.";
    }

    setErrors(found);

    if (Object.keys(found).length > 0) {
      return;
    }

    if (PLATFORM_FROM_API) {
      void addReferenceItem(list.code, { code: code.trim(), label: label.trim(), effectiveFrom }).then((outcome) => {
        if (!outcome.ok) {
          toast.error("Item not added", outcome.error);
          return;
        }

        toast.success("Item added", `${label.trim()} is available from ${formatDate(effectiveFrom)}.`);
        onClose();
      });
      return;
    }

    const cleanMeta = Object.fromEntries(Object.entries(meta).filter(([, value]) => value.trim() !== "").map(([key, value]) => [key, value.trim()]));
    const item: ReferenceItem = {
      code: code.trim(),
      label: label.trim(),
      description: description.trim() || undefined,
      effectiveFrom,
      effectiveTo: null,
      meta: Object.keys(cleanMeta).length > 0 ? cleanMeta : undefined,
    };

    updateAdminRecord<ReferenceList>("referenceLists", list.id, (current) => ({ items: [...current.items, item] }), actor, `Added the ${list.itemNoun} “${item.label}” (${item.code}) to ${list.name}, effective ${formatDate(effectiveFrom)}`, {
      historyAction: `Item added: ${item.code}`,
      auditAction: "policy.reference.item_added",
    });
    toast.success(`${list.itemNoun.charAt(0).toUpperCase()}${list.itemNoun.slice(1)} added`, `${item.label} is available from ${formatDate(effectiveFrom)}.`);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Add a ${list.itemNoun}`}
      description={`New entries in “${list.name}” are effective-dated. Existing records are not changed.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={ListPlus} onClick={save}>
            Add {list.itemNoun}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Code" htmlFor="item-code" required error={errors.code} hint="Stored on records; cannot be changed later.">
          <Input id="item-code" value={code} invalid={Boolean(errors.code)} onChange={(event) => setCode(event.target.value)} placeholder="e.g. limited_source_bidding" />
        </Field>
        <Field label="Effective from" htmlFor="item-from" required error={errors.effectiveFrom}>
          <Input id="item-from" type="date" min={DEMO_TODAY} value={effectiveFrom} invalid={Boolean(errors.effectiveFrom)} onChange={(event) => setEffectiveFrom(event.target.value)} />
        </Field>
        <Field label="Label" htmlFor="item-label" required error={errors.label} className="sm:col-span-2">
          <Input id="item-label" value={label} invalid={Boolean(errors.label)} onChange={(event) => setLabel(event.target.value)} />
        </Field>
        {list.metaColumns.map((column) => (
          <Field key={column.key} label={column.label} htmlFor={`item-meta-${column.key}`}>
            <Input id={`item-meta-${column.key}`} value={meta[column.key] ?? ""} onChange={(event) => setMeta((current) => ({ ...current, [column.key]: event.target.value }))} />
          </Field>
        ))}
        <Field label="Note" htmlFor="item-description" className="sm:col-span-2">
          <Textarea id="item-description" rows={2} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Optional — why the item exists or what it replaces." />
        </Field>
      </div>
    </Modal>
  );
}

export function ListsTab({ initialListId }: { initialListId: string | null }) {
  const toast = useToast();
  const { user, can } = useSession();
  const lists = useCollection<ReferenceList>("referenceLists");
  const [selectedId, setSelectedId] = useState<string | null>(initialListId);
  const [addOpen, setAddOpen] = useState(false);
  const [ending, setEnding] = useState<ReferenceItem | null>(null);

  const list = lists.find((item) => item.id === selectedId) ?? lists[0];

  if (!user) {
    return null;
  }

  if (!list) {
    return <EmptyState title="No controlled lists" description="Lists are loaded with the platform." />;
  }

  const actor = actorOf(user);
  const canManage = can("policy.reference.manage");

  async function endItem(reason: string): Promise<string | void> {
    if (!user || !ending || !list) return;

    const target = ending;
    const scheduled = referenceItemState(target) === "scheduled";

    if (PLATFORM_FROM_API) {
      const outcome = await endReferenceItem(list.code, target.code, reason);

      if (!outcome.ok) return outcome.error;

      toast.success("Item end-dated", `${target.label} is no longer offered for new records. Existing records keep it.`);
      return;
    }

    updateAdminRecord<ReferenceList>(
      "referenceLists",
      list.id,
      (current) => ({
        items: current.items.map((item) =>
          item.code === target.code && item.effectiveFrom === target.effectiveFrom
            ? { ...item, endedAt: nowIso(), endedByName: user.name, endedReason: reason, effectiveTo: scheduled ? item.effectiveTo : DEMO_TODAY }
            : item,
        ),
      }),
      actor,
      `${scheduled ? "Cancelled" : "End-dated"} the ${list.itemNoun} “${target.label}” (${target.code}) in ${list.name}`,
      { historyAction: `Item ${scheduled ? "cancelled" : "end-dated"}: ${target.code}`, reason, auditAction: "policy.reference.item_ended" },
    );
    toast.success(scheduled ? "Scheduled item cancelled" : "Item end-dated", `${target.label} is no longer offered for new records. Existing records keep it.`);
  }

  const columns: Column<ReferenceItem>[] = [
    { key: "code", header: "Code", sortValue: (item) => item.code, cell: (item) => <code className="whitespace-nowrap text-xs text-slate-700">{item.code}</code> },
    {
      key: "label",
      header: "Label",
      sortValue: (item) => item.label,
      cell: (item) => (
        <div className="min-w-48">
          <p className={cn("text-slate-900", referenceItemState(item) === "ended" && "text-slate-500 line-through decoration-slate-300")}>{item.label}</p>
          {item.description ? <p className="text-xs text-slate-500">{item.description}</p> : null}
          {item.endedReason ? <p className="text-xs text-slate-500">Ended by {item.endedByName}: “{item.endedReason}”</p> : null}
        </div>
      ),
    },
    {
      key: "state",
      header: "Status",
      sortValue: (item) => referenceItemState(item),
      cell: (item) => {
        const meta = ITEM_STATE_META[referenceItemState(item)];

        return <StatusBadge label={meta.label} tone={meta.tone} />;
      },
    },
    ...list.metaColumns.map(
      (column): Column<ReferenceItem> => ({
        key: `meta-${column.key}`,
        header: column.label,
        sortValue: (item) => item.meta?.[column.key] ?? "",
        hideBelow: "md",
        cell: (item) => <span className="whitespace-nowrap text-slate-600">{item.meta?.[column.key] ?? "—"}</span>,
      }),
    ),
    {
      key: "effective",
      header: "Effective",
      sortValue: (item) => item.effectiveFrom,
      hideBelow: "xl",
      cell: (item) => (
        <span className="whitespace-nowrap text-xs text-slate-600">
          {formatDate(item.effectiveFrom)} – {item.effectiveTo ? formatDate(item.effectiveTo) : "open"}
        </span>
      ),
    },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      cell: (item) =>
        canManage && referenceItemState(item) !== "ended" && !(PLATFORM_FROM_API && String(item.meta?.legalSource ?? "").startsWith("IRR")) ? (
          <Button size="xs" variant="ghost" icon={CalendarX2} onClick={() => setEnding(item)}>
            {referenceItemState(item) === "scheduled" ? "Cancel" : "End-date"}
          </Button>
        ) : null,
    },
  ];

  const filters: TableFilter<ReferenceItem>[] = [
    {
      key: "state",
      label: "Status",
      options: (Object.keys(ITEM_STATE_META) as ItemState[]).map((value) => ({ value, label: ITEM_STATE_META[value].label })),
      predicate: (item, value) => referenceItemState(item) === value,
    },
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-4">
      <nav aria-label="Controlled lists" className="space-y-0.5 lg:col-span-1">
        {lists.map((item) => {
          const active = item.items.filter((entry) => referenceItemState(entry) === "active").length;
          const current = item.id === list.id;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedId(item.id)}
              aria-current={current ? "true" : undefined}
              className={cn(
                "flex w-full items-center justify-between gap-2 rounded-md px-3 py-2.5 text-left text-sm transition-colors",
                current ? "bg-slate-100 font-semibold text-slate-900" : "text-slate-700 hover:bg-slate-100/70 hover:text-slate-900",
              )}
            >
              <span className="min-w-0">
                <span className="block truncate">{item.name}</span>
                <code className="block truncate text-xs font-normal text-slate-500">{item.code}</code>
              </span>
              <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-xs font-medium tabular-nums text-slate-600 ring-1 ring-slate-200">{active}</span>
            </button>
          );
        })}
      </nav>

      <div className="min-w-0 space-y-4 lg:col-span-3">
        <Card
          title={list.name}
          description={list.description}
          actions={
            canManage ? (
              <Button size="sm" icon={ListPlus} onClick={() => setAddOpen(true)}>
                Add {list.itemNoun}
              </Button>
            ) : undefined
          }
        >
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <code className="rounded bg-slate-100 px-1.5 py-0.5">{list.code}</code>
            <span>{list.sourceNote}</span>
            {list.openDecision ? (
              <>
                <MockBadge />
                <DecisionTag code={list.openDecision} />
              </>
            ) : null}
            <span className="text-slate-500">· Last change {formatDateTime(list.updatedAt)}</span>
          </div>
        </Card>

        <DataTable
          key={list.id}
          rows={list.items}
          columns={columns}
          rowKey={(item) => `${item.code}-${item.effectiveFrom}`}
          searchText={(item) => `${item.code} ${item.label} ${Object.values(item.meta ?? {}).join(" ")}`}
          searchPlaceholder={`Search ${list.itemNoun}s…`}
          filters={filters}
          initialSort={{ key: "state", direction: "asc" }}
          pageSize={12}
          emptyTitle={`No ${list.itemNoun}s yet`}
          emptyDescription={`Add the first ${list.itemNoun} for this list.`}
          caption={list.name}
        />

        <p className="text-xs text-slate-500">To change a label, end-date the item and add a new one. Records that already use the old item keep it, so their meaning never changes.</p>
      </div>

      <AddItemModal list={list} open={addOpen} onClose={() => setAddOpen(false)} />
      <ConfirmDialog
        open={ending !== null}
        onClose={() => setEnding(null)}
        title={ending ? `End-date “${ending.label}”?` : ""}
        confirmLabel="End-date item"
        requireReason
        message={`It will no longer be offered for new records from today. Records that already use it are unchanged, and the item stays in the list as ended.`}
        onConfirm={({ reason }) => endItem(reason)}
      />
    </div>
  );
}
