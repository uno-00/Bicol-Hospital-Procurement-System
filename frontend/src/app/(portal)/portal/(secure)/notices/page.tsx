"use client";

import { useMemo, useState } from "react";
import { Bell, CheckCheck, ExternalLink, Eye, MailOpen } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { RefCode } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { Drawer } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Segmented } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { TONE_DOT } from "@/components/ui/tone";
import { routes } from "@/config/routes";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { markNoticesRead } from "@/features/suppliers/actions";
import { markPortalNoticesRead } from "@/lib/api/portal-sync";
import { NOTICE_META } from "@/features/suppliers/labels";
import { useOpportunities } from "@/features/suppliers/opportunities";
import { RequirePortalPermission, usePortal, type PortalContext } from "@/features/suppliers/portal";
import { noticesForSupplier } from "@/features/suppliers/receipts";
import { cn } from "@/lib/cn";
import { formatDate, formatDateTime } from "@/lib/format";
import { useCollection } from "@/mock/hooks";
import type { NoticeKind, SupplierNotice, SupplierParticipation } from "@/mock/modules/suppliers/types";

type View = "all" | "unread";

interface NoticeRow {
  notice: SupplierNotice;
  unread: boolean;
}

const VIEWS: Array<{ id: View; label: string }> = [
  { id: "all", label: "All notices" },
  { id: "unread", label: "Unread" },
];

const BULLETIN_KINDS: NoticeKind[] = ["bid_bulletin", "clarification", "opportunity"];
const RESULT_KINDS: NoticeKind[] = ["noa", "award_result", "post_qualification", "opening"];

function linkFor(notice: SupplierNotice, published: Set<string>): { href: string; label: string } | null {
  if (notice.kind === "receipt") {
    return { href: notice.reference ? `${routes.portalSubmissions}?receipt=${encodeURIComponent(notice.reference)}` : routes.portalSubmissions, label: "View receipt" };
  }

  if (notice.activityId && published.has(notice.activityId)) {
    return { href: routes.portalOpportunity(notice.activityId), label: "Open the opportunity" };
  }

  if (notice.kind === "document" || notice.kind === "registration" || notice.kind === "eligibility") {
    return { href: routes.portalDocuments, label: "Open documents" };
  }

  return null;
}

function NoticeDrawer({ notice, link, onClose }: { notice: SupplierNotice | null; link: { href: string; label: string } | null; onClose: () => void }) {
  if (!notice) {
    return null;
  }

  const meta = NOTICE_META[notice.kind];

  return (
    <Drawer
      open
      onClose={onClose}
      title={notice.title}
      description={`${meta.label} · ${formatDateTime(notice.sentAt)}`}
      footer={
        link ? (
          <LinkButton href={link.href} variant="secondary" icon={ExternalLink}>
            {link.label}
          </LinkButton>
        ) : undefined
      }
    >
      <div className="space-y-4">
        {notice.reference ? (
          <p className="text-xs text-slate-500">
            Reference <RefCode className="text-slate-700">{notice.reference}</RefCode>
          </p>
        ) : null}
        <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{notice.body}</p>
        <p className="border-t border-slate-100 pt-3 text-xs text-slate-500">Delivered {formatDateTime(notice.sentAt)} through the supplier portal.</p>
      </div>
    </Drawer>
  );
}

function NoticesBody({ portal, supplierId }: { portal: PortalContext; supplierId: string }) {
  const toast = useToast();
  const notices = useCollection<SupplierNotice>("supplierNotices");
  const participations = useCollection<SupplierParticipation>("supplierParticipations");
  const opportunities = useOpportunities();
  const [view, setView] = useState<View>("all");
  const [openId, setOpenId] = useState<string | null>(null);

  const all = useMemo<NoticeRow[]>(
    () => noticesForSupplier(notices, participations, supplierId).map((notice) => ({ notice, unread: !notice.readBy.includes(supplierId) })),
    [notices, participations, supplierId],
  );
  const published = useMemo(() => new Set(opportunities.map((opportunity) => opportunity.activityId)), [opportunities]);
  const unread = all.filter((row) => row.unread);
  const rows = view === "unread" ? unread : all;
  const opened = all.find((row) => row.notice.id === openId)?.notice ?? null;
  const kinds = Array.from(new Set(all.map((row) => row.notice.kind)));
  const bulletins = all.filter((row) => BULLETIN_KINDS.includes(row.notice.kind)).length;
  const results = all.filter((row) => RESULT_KINDS.includes(row.notice.kind)).length;

  function markRead(ids: string[]) {
    if (!portal.actor || ids.length === 0) {
      return;
    }

    if (PROCUREMENT_FROM_API) {
      void markPortalNoticesRead(ids);
      return;
    }

    markNoticesRead(ids, supplierId, portal.actor);
  }

  function open(row: NoticeRow) {
    setOpenId(row.notice.id);

    if (row.unread) {
      markRead([row.notice.id]);
    }
  }

  function markAllRead() {
    if (unread.length === 0) {
      return;
    }

    markRead(unread.map((row) => row.notice.id));
    toast.success(`${unread.length} notice${unread.length === 1 ? "" : "s"} marked as read`);
  }

  const columns: Column<NoticeRow>[] = [
    {
      key: "notice",
      header: "Notice",
      sortValue: (row) => row.notice.title,
      cell: (row) => {
        const Icon = NOTICE_META[row.notice.kind].icon;

        return (
          <div className="flex min-w-72 max-w-xl gap-3">
            <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", row.unread ? TONE_DOT[row.notice.tone] : "bg-transparent")} aria-hidden />
            <Icon className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden />
            <div className="min-w-0">
              <p className={cn("text-sm", row.unread ? "font-semibold text-slate-900" : "font-medium text-slate-700")}>{row.notice.title}</p>
              <p className="line-clamp-2 text-xs text-slate-500">{row.notice.body}</p>
            </div>
          </div>
        );
      },
    },
    { key: "status", header: "Status", sortValue: (row) => (row.unread ? 0 : 1), cell: (row) => <StatusBadge label={row.unread ? "Unread" : "Read"} tone={row.unread ? "info" : "neutral"} /> },
    { key: "kind", header: "Type", sortValue: (row) => NOTICE_META[row.notice.kind].label, cell: (row) => <Badge tone="neutral">{NOTICE_META[row.notice.kind].label}</Badge>, hideBelow: "md" },
    {
      key: "reference",
      header: "Reference",
      cell: (row) => (row.notice.reference ? <RefCode className="text-xs text-slate-600">{row.notice.reference}</RefCode> : <span className="text-xs text-slate-500">—</span>),
      hideBelow: "xl",
    },
    { key: "sent", header: "Received", sortValue: (row) => row.notice.sentAt, cell: (row) => <span className="whitespace-nowrap text-xs text-slate-600">{formatDate(row.notice.sentAt)}</span> },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (row) => (
        <div className="flex justify-end gap-1">
          <Button size="xs" variant="secondary" icon={Eye} onClick={() => open(row)}>
            View
          </Button>
          {row.unread ? (
            <Button
              size="xs"
              variant="ghost"
              icon={MailOpen}
              onClick={() => {
                markRead([row.notice.id]);
                toast.success("Marked as read");
              }}
            >
              Mark as read
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  const filters: TableFilter<NoticeRow>[] = [
    { key: "kind", label: "Type", options: kinds.map((kind) => ({ value: kind, label: NOTICE_META[kind].label })), predicate: (row, value) => row.notice.kind === value },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notices"
        description="Invitations, bid bulletins, answers to your clarifications, receipts, results and document reminders."
        breadcrumbs={[{ label: "Dashboard", href: routes.portal }, { label: "Notices" }]}
        actions={
          <Button variant="secondary" icon={CheckCheck} disabled={unread.length === 0} onClick={markAllRead}>
            Mark all as read
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Unread" value={unread.length} tone="neutral" hint="Needs your attention" />
        <StatCard label="Bulletins and clarifications" value={bulletins} tone="neutral" hint="Invitations, bulletins, answers" />
        <StatCard label="Results" value={results} tone="neutral" hint="Openings, post-qualification, awards" />
        <StatCard label="All notices" value={all.length} tone="neutral" hint="Kept for your records" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented options={VIEWS} value={view} onChange={(value) => setView(value as View)} />
        <p className="text-xs text-slate-500">
          {rows.length} notice{rows.length === 1 ? "" : "s"}
        </p>
      </div>

      {all.length === 0 ? (
        <EmptyState icon={Bell} title="No notices yet" description="Notices about opportunities you join, your bids and your documents appear here." />
      ) : (
        <DataTable
          key={view}
          rows={rows}
          columns={columns}
          rowKey={(row) => row.notice.id}
          searchText={(row) => `${row.notice.title} ${row.notice.body} ${row.notice.reference ?? ""}`}
          searchPlaceholder="Search notices…"
          filters={filters}
          initialSort={{ key: "sent", direction: "desc" }}
          emptyTitle={view === "unread" ? "You're all caught up" : "No notices yet"}
          emptyDescription={view === "unread" ? "Every notice has been read." : "Notices about opportunities you join, your bids and your documents appear here."}
          caption="Supplier notices"
        />
      )}

      <NoticeDrawer notice={opened} link={opened ? linkFor(opened, published) : null} onClose={() => setOpenId(null)} />
    </div>
  );
}

function NoticesContent() {
  const portal = usePortal();

  if (!portal.profile) {
    return <EmptyState icon={Bell} title="Your supplier record could not be found" description="Sign out and sign in again. If the problem continues, contact the BAC Secretariat." />;
  }

  return <NoticesBody portal={portal} supplierId={portal.profile.id} />;
}

export default function PortalNoticesPage() {
  return (
    <RequirePortalPermission anyOf={["portal.notice.view"]}>
      <NoticesContent />
    </RequirePortalPermission>
  );
}
