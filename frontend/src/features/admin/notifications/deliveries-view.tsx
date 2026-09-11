"use client";

import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { AlertTriangle, Ban, Bell, CheckCircle2, Clock, Mail, MailX, MessageSquare, type LucideIcon } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { DescriptionList, Timeline } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Drawer } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { formatDateTime, formatRelative } from "@/lib/format";
import { useCollection } from "@/mock/hooks";
import type { DeliveryAttempt, DeliveryChannel, DeliveryStatus, NotificationDelivery } from "@/mock/modules/admin/types";
import type { Tone } from "@/mock/types";
import { adminCrumbs } from "../lib";
import { RowButton } from "../ui";

const STATUS_META: Record<DeliveryStatus, { label: string; tone: Tone }> = {
  delivered: { label: "Delivered", tone: "success" },
  queued: { label: "Queued", tone: "info" },
  retrying: { label: "Retrying", tone: "warning" },
  failed: { label: "Failed", tone: "danger" },
  suppressed: { label: "Not sent", tone: "neutral" },
};

const CHANNEL_META: Record<DeliveryChannel, { label: string; icon: LucideIcon }> = {
  in_app: { label: "In-app", icon: Bell },
  email: { label: "Email", icon: Mail },
  sms: { label: "SMS", icon: MessageSquare },
};

const ATTEMPT_META: Record<DeliveryAttempt["outcome"], { label: string; tone: Tone }> = {
  sent: { label: "Sent", tone: "brand" },
  delivered: { label: "Delivered", tone: "success" },
  deferred: { label: "Deferred — will retry", tone: "warning" },
  failed: { label: "Failed", tone: "danger" },
  suppressed: { label: "Not sent", tone: "neutral" },
};

function DeliveryDetail({ delivery }: { delivery: NotificationDelivery }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <StatusBadge label={STATUS_META[delivery.status].label} tone={STATUS_META[delivery.status].tone} size="md" />
        <Badge tone="neutral" icon={CHANNEL_META[delivery.channel].icon}>
          {CHANNEL_META[delivery.channel].label}
        </Badge>
        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700">{delivery.eventType}</code>
      </div>
      {delivery.error ? (
        <Alert tone={delivery.status === "failed" ? "danger" : delivery.status === "suppressed" ? "neutral" : "warning"} title={delivery.status === "suppressed" ? "Why it was not sent" : "Failure reason"}>
          {delivery.error}
        </Alert>
      ) : null}
      <DescriptionList
        columns={2}
        items={[
          { label: "Recipient", value: delivery.recipientName },
          { label: "Address", value: delivery.address },
          { label: "Queued", value: formatDateTime(delivery.queuedAt), hint: formatRelative(delivery.queuedAt) },
          { label: "Last attempt", value: delivery.lastAttemptAt ? formatDateTime(delivery.lastAttemptAt) : "Not attempted yet" },
          { label: "Module", value: delivery.moduleLabel },
          { label: "Record", value: delivery.recordReference ?? "—" },
          { label: "Provider reference", value: delivery.providerReference ? <code className="text-xs">{delivery.providerReference}</code> : "—", span: 2 },
        ]}
      />
      <section>
        <h3 className="mb-3 text-sm font-semibold text-slate-900">Attempts</h3>
        <Timeline
          items={[...delivery.attempts].reverse().map((attempt, index) => ({
            id: `${delivery.id}-${index}`,
            title: ATTEMPT_META[attempt.outcome].label,
            at: attempt.at,
            tone: ATTEMPT_META[attempt.outcome].tone,
            description: attempt.detail,
          }))}
          emptyText="Waiting in the queue — no attempt yet."
        />
      </section>
      <p className="text-xs text-slate-500">Notifications point people to the record. They never carry sealed bid contents or restricted documents.</p>
    </div>
  );
}

export function DeliveriesView() {
  const searchParams = useSearchParams();
  const paramId = searchParams.get("delivery");
  const deliveries = useCollection<NotificationDelivery>("notificationDeliveries");
  const [localId, setLocalId] = useState<string | null>(null);
  const [dismissedParam, setDismissedParam] = useState<string | null>(null);

  const openId = localId ?? (paramId && paramId !== dismissedParam ? paramId : null);
  const open = deliveries.find((delivery) => delivery.id === openId) ?? null;
  const count = (status: DeliveryStatus) => deliveries.filter((delivery) => delivery.status === status).length;
  const modules = useMemo(() => Array.from(new Set(deliveries.map((delivery) => delivery.moduleLabel))).sort(), [deliveries]);

  const columns: Column<NotificationDelivery>[] = [
    {
      key: "queued",
      header: "Queued",
      sortValue: (delivery) => delivery.queuedAt,
      cell: (delivery) => <span className="whitespace-nowrap text-xs text-slate-600">{formatDateTime(delivery.queuedAt)}</span>,
    },
    {
      key: "subject",
      header: "Notification",
      sortValue: (delivery) => delivery.subject,
      cell: (delivery) => (
        <RowButton onClick={() => setLocalId(delivery.id)} className="min-w-64 max-w-md">
          <span className="block text-slate-900 group-hover:text-brand-700 group-hover:underline">{delivery.subject}</span>
          <span className="block text-xs text-slate-500">
            {delivery.moduleLabel} · <code>{delivery.eventType}</code>
          </span>
        </RowButton>
      ),
    },
    {
      key: "recipient",
      header: "Recipient",
      sortValue: (delivery) => delivery.recipientName,
      hideBelow: "md",
      cell: (delivery) => (
        <div className="max-w-56">
          <p className="truncate text-slate-800">{delivery.recipientName}</p>
          <p className="truncate text-xs text-slate-500">{delivery.address}</p>
        </div>
      ),
    },
    {
      key: "channel",
      header: "Channel",
      sortValue: (delivery) => delivery.channel,
      cell: (delivery) => (
        <Badge tone="neutral" icon={CHANNEL_META[delivery.channel].icon}>
          {CHANNEL_META[delivery.channel].label}
        </Badge>
      ),
    },
    { key: "status", header: "Status", sortValue: (delivery) => delivery.status, cell: (delivery) => <StatusBadge label={STATUS_META[delivery.status].label} tone={STATUS_META[delivery.status].tone} /> },
    { key: "attempts", header: "Attempts", align: "right", sortValue: (delivery) => delivery.attempts.length, hideBelow: "lg", cell: (delivery) => <span className="tabular-nums">{delivery.attempts.length}</span> },
    {
      key: "problem",
      header: "Failure reason",
      hideBelow: "lg",
      cell: (delivery) => (delivery.error ? <p className="line-clamp-2 max-w-72 text-xs text-rose-700">{delivery.error}</p> : <span className="text-xs text-slate-400">—</span>),
    },
  ];

  const filters: TableFilter<NotificationDelivery>[] = [
    { key: "channel", label: "Channel", options: (Object.keys(CHANNEL_META) as DeliveryChannel[]).map((value) => ({ value, label: CHANNEL_META[value].label })), predicate: (delivery, value) => delivery.channel === value },
    { key: "status", label: "Status", options: (Object.keys(STATUS_META) as DeliveryStatus[]).map((value) => ({ value, label: STATUS_META[value].label })), predicate: (delivery, value) => delivery.status === value },
    {
      key: "problem",
      label: "Problems",
      options: [
        { value: "attention", label: "Failed or retrying" },
        { value: "clean", label: "No problem" },
      ],
      predicate: (delivery, value) => (value === "attention" ? delivery.status === "failed" || delivery.status === "retrying" : !delivery.error),
    },
    { key: "module", label: "Module", options: modules.map((value) => ({ value, label: value })), predicate: (delivery, value) => delivery.moduleLabel === value },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notification log"
        description="Every in-app, email and SMS delivery with its status, attempts and failure reason. Use it to find out why someone did not receive a notice."
        breadcrumbs={adminCrumbs({ label: "Notification log" })}
      />

      <Alert tone="info" title="Delivery channels">
        In-app notifications go straight to the person’s notification centre. Email goes through the hospital mail relay, and a failed attempt is retried automatically up to 3 times. SMS is not an
        approved channel yet (open decision DR-21), so SMS deliveries are recorded as “Not sent”.
      </Alert>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Delivered"
          value={count("delivered")}
          icon={CheckCircle2}
          tone="success"
          hint={`${deliveries.filter((delivery) => delivery.channel === "in_app").length} in-app · ${deliveries.filter((delivery) => delivery.channel === "email").length} email`}
        />
        <StatCard label="Queued or retrying" value={count("queued") + count("retrying")} icon={Clock} tone="warning" hint="Waiting for the next attempt" />
        <StatCard label="Failed" value={count("failed")} icon={AlertTriangle} tone="danger" hint="After the final attempt" />
        <StatCard label="Not sent" value={count("suppressed")} icon={Ban} tone="neutral" hint="Channel not approved or account disabled" />
      </div>

      <DataTable
        rows={deliveries}
        columns={columns}
        rowKey={(delivery) => delivery.id}
        searchText={(delivery) => `${delivery.subject} ${delivery.recipientName} ${delivery.address} ${delivery.recordReference ?? ""} ${delivery.error ?? ""}`}
        searchPlaceholder="Search subject, recipient or reference…"
        filters={filters}
        initialSort={{ key: "queued", direction: "desc" }}
        pageSize={12}
        emptyTitle="No deliveries yet"
        emptyDescription="Deliveries appear here as notifications are produced by the workflows."
        caption="Notification deliveries"
      />

      <Drawer
        open={openId !== null}
        onClose={() => {
          setLocalId(null);
          setDismissedParam(paramId);
        }}
        width="lg"
        title={open?.subject ?? "Notification delivery"}
        description={open ? `${open.moduleLabel} · ${CHANNEL_META[open.channel].label} · ${open.recipientName}` : undefined}
      >
        {open ? <DeliveryDetail delivery={open} /> : <EmptyState icon={MailX} title="Delivery not found" description="The link may be out of date. Close this panel and choose a delivery from the log." />}
      </Drawer>
    </div>
  );
}
