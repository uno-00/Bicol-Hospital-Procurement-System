"use client";

import { AlertOctagon, CalendarClock, LockKeyhole, LockKeyholeOpen } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Money } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { routes } from "@/config/routes";
import { OPENING_VIEW_PERMISSIONS } from "@/features/bidding/permissions";
import { CountdownChip, QuorumChip } from "@/features/bidding/ui";
import { formatDateTime } from "@/lib/format";
import { DEMO_TODAY, toDate } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import { effectiveNowMs } from "@/mock/modules/bidding/rules";
import type { BidOpening, BidSubmission } from "@/mock/modules/bidding/types";
import { openingWorkflow } from "@/mock/modules/bidding/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

interface OpeningRow {
  opening: BidOpening;
  active: number;
  sealed: number;
  month: string;
}

const MONTH = new Intl.DateTimeFormat("en-PH", { month: "long", year: "numeric", timeZone: "Asia/Manila" });

function OpeningsContent() {
  const { user } = useSession();
  const openings = useCollection<BidOpening>("bidOpenings");
  const submissions = useCollection<BidSubmission>("bidSubmissions");

  if (!user) {
    return null;
  }

  const rows: OpeningRow[] = openings
    .filter((opening) => canSeeOffice(user, opening.officeId))
    .map((opening) => {
      const active = submissions.filter((item) => item.activityId === opening.activityId && item.status !== "withdrawn");

      return { opening, active: active.length, sealed: active.filter((item) => item.sealed).length, month: MONTH.format(toDate(opening.openingAt)) };
    });

  const currentMonth = DEMO_TODAY.slice(0, 7);
  const upcoming = rows.filter((row) => row.opening.status === "scheduled" || row.opening.status === "intake_closed");
  const sealedHeld = rows.reduce((total, row) => total + row.sealed, 0);
  const openedThisMonth = rows.filter((row) => row.opening.status === "opened" && row.opening.openingAt.startsWith(currentMonth)).length;
  const failed = rows.filter((row) => row.opening.status === "failed").length;

  const columns: Column<OpeningRow>[] = [
    {
      key: "activity",
      header: "Procurement",
      sortValue: (row) => row.opening.activityRef,
      cell: (row) => (
        <div className="min-w-64 max-w-md">
          <p className="font-mono text-xs text-slate-500">{row.opening.activityRef}</p>
          <p className="font-medium text-slate-900">{row.opening.title}</p>
          <p className="text-xs text-slate-500">
            {officeName(row.opening.officeId, true)} · {row.opening.modeLabel}
          </p>
        </div>
      ),
    },
    { key: "abc", header: "ABC", align: "right", sortValue: (row) => Number(row.opening.abc), cell: (row) => <Money value={row.opening.abc} className="whitespace-nowrap" />, hideBelow: "lg" },
    {
      key: "deadline",
      header: "Bid deadline",
      sortValue: (row) => row.opening.bidDeadline,
      cell: (row) => (
        <div className="space-y-1">
          <p className="whitespace-nowrap text-xs text-slate-600">{formatDateTime(row.opening.bidDeadline)}</p>
          {row.opening.status === "scheduled" || row.opening.status === "intake_closed" ? <CountdownChip target={row.opening.bidDeadline} nowMs={effectiveNowMs(row.opening)} /> : null}
        </div>
      ),
    },
    { key: "opening", header: "Opening", sortValue: (row) => row.opening.openingAt, cell: (row) => <span className="whitespace-nowrap text-xs text-slate-600">{formatDateTime(row.opening.openedAt ?? row.opening.openingAt)}</span>, hideBelow: "md" },
    {
      key: "submissions",
      header: "Submissions",
      align: "center",
      sortValue: (row) => row.active,
      cell: (row) =>
        row.active === 0 ? (
          <span className="text-xs text-slate-400">None</span>
        ) : row.sealed > 0 ? (
          <Badge tone="brand" icon={LockKeyhole} title="Sealed — unreadable until the authorised opening">
            {row.sealed} sealed
          </Badge>
        ) : (
          <Badge tone="violet" icon={LockKeyholeOpen}>
            {row.active} opened
          </Badge>
        ),
    },
    { key: "quorum", header: "Quorum", cell: (row) => <QuorumChip opening={row.opening} />, hideBelow: "lg" },
    {
      key: "status",
      header: "Status",
      sortValue: (row) => row.opening.status,
      cell: (row) => {
        const meta = stateMeta(openingWorkflow, row.opening.status);

        return <StatusBadge label={meta.label} tone={meta.tone} />;
      },
    },
  ];

  const modes = Array.from(new Set(rows.map((row) => row.opening.modeLabel)));
  const months = Array.from(new Set(rows.map((row) => row.month)));

  const filters: TableFilter<OpeningRow>[] = [
    {
      key: "status",
      label: "Status",
      options: Object.entries(openingWorkflow.states).map(([value, meta]) => ({ value, label: meta.label })),
      predicate: (row, value) => row.opening.status === value,
    },
    { key: "mode", label: "Mode", options: modes.map((value) => ({ value, label: value })), predicate: (row, value) => row.opening.modeLabel === value },
    { key: "month", label: "Opening month", options: months.map((value) => ({ value, label: value })), predicate: (row, value) => row.month === value },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bid openings"
        description="Sealed bid intake and authorised openings. Before an opening, only submission metadata is visible — amounts stay sealed for everyone, administrators included."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Bidding & Evaluation" }, { label: "Bid openings" }]}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Upcoming openings" value={upcoming.length} icon={CalendarClock} tone="brand" hint="Intake open or awaiting opening" />
        <StatCard label="Sealed bids held" value={sealedHeld} icon={LockKeyhole} tone="violet" hint="Metadata only — amounts sealed" />
        <StatCard label="Opened this month" value={openedThisMonth} icon={LockKeyholeOpen} tone="success" hint={MONTH.format(toDate(DEMO_TODAY))} />
        <StatCard label="Failed at opening" value={failed} icon={AlertOctagon} tone="danger" hint="No bids received" />
      </div>

      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(row) => row.opening.id}
        rowHref={(row) => routes.bidOpening(row.opening.activityId)}
        searchText={(row) => `${row.opening.activityRef} ${row.opening.title} ${officeName(row.opening.officeId)} ${row.opening.modeLabel}`}
        searchPlaceholder="Search reference, title or office…"
        filters={filters}
        initialSort={{ key: "deadline", direction: "desc" }}
        emptyTitle="No bid openings yet"
        emptyDescription="An opening is scheduled when a procurement opportunity is posted with a bid deadline."
        caption="Bid openings"
      />
    </div>
  );
}

export default function BidOpeningsPage() {
  return (
    <RequirePermission anyOf={OPENING_VIEW_PERMISSIONS}>
      <OpeningsContent />
    </RequirePermission>
  );
}
