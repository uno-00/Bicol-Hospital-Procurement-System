"use client";

import { useState } from "react";
import { Gavel, ListOrdered, ListPlus, Scale, Trophy } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Money } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { routes } from "@/config/routes";
import { RANKING_VIEW } from "@/features/planning/permissions";
import { NewRankingRoundModal } from "@/features/planning/plan-dialogs";
import { formatDate } from "@/lib/format";
import { useCollection } from "@/mock/hooks";
import { isFullyScored, roundAmount } from "@/mock/modules/planning/logic";
import type { RankingRound } from "@/mock/modules/planning/types";
import { rankingWorkflow } from "@/mock/modules/planning/workflows";
import { useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

const STATUS_ORDER = ["completed", "scoring", "draft", "selection_recorded"];

function RankingContent() {
  const { user, can } = useSession();
  const rounds = useCollection<RankingRound>("rankingRounds");
  const [creating, setCreating] = useState(false);

  if (!user) {
    return null;
  }

  const count = (status: string) => rounds.filter((round) => round.status === status).length;
  const latest = [...rounds].filter((round) => round.selection).sort((a, b) => (b.selection?.decidedAt ?? "").localeCompare(a.selection?.decidedAt ?? ""))[0];
  const years = Array.from(new Set(rounds.map((round) => round.fiscalYear))).sort((a, b) => b - a);

  const columns: Column<RankingRound>[] = [
    {
      key: "round",
      header: "Ranking round",
      sortValue: (round) => round.number,
      cell: (round) => (
        <div className="min-w-60 max-w-md">
          <p className="font-mono text-xs text-slate-500">{round.number}</p>
          <p className="font-medium text-slate-900">{round.title}</p>
          <p className="line-clamp-1 text-xs text-slate-500">{round.purpose}</p>
        </div>
      ),
    },
    { key: "fy", header: "FY", sortValue: (round) => round.fiscalYear, cell: (round) => <span className="tabular-nums">{round.fiscalYear}</span> },
    {
      key: "projects",
      header: "Projects",
      align: "right",
      sortValue: (round) => round.entries.length,
      cell: (round) => (
        <div className="whitespace-nowrap text-right">
          <p className="font-semibold tabular-nums text-slate-900">{round.entries.length}</p>
          {round.status === "scoring" ? <p className="text-xs text-slate-500">{round.entries.filter((entry) => isFullyScored(entry, round.criteria)).length} scored</p> : null}
        </div>
      ),
    },
    { key: "envelope", header: "Envelope", align: "right", sortValue: (round) => Number(round.ceiling), cell: (round) => <Money value={round.ceiling} className="whitespace-nowrap" />, hideBelow: "md" },
    {
      key: "outcome",
      header: "Outcome",
      cell: (round) =>
        round.selection ? (
          <div className="space-y-1">
            <p className="whitespace-nowrap text-sm text-slate-800">
              {round.selection.selectedCount} selected · <Money value={round.selection.selectedAmount} />
            </p>
            {round.selection.deviates ? <Badge tone="warning">Departs from rank order</Badge> : <Badge tone="brand">Follows rank order</Badge>}
          </div>
        ) : round.status === "completed" ? (
          <span className="whitespace-nowrap text-xs text-slate-600">
            {round.entries.filter((entry) => entry.recommended).length} recommended · <Money value={roundAmount(round.entries, (entry) => entry.recommended === true)} />
          </span>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
      hideBelow: "lg",
    },
    {
      key: "status",
      header: "Status",
      sortValue: (round) => STATUS_ORDER.indexOf(round.status),
      cell: (round) => {
        const meta = stateMeta(rankingWorkflow, round.status);

        return (
          <div className="space-y-1">
            <StatusBadge label={meta.label} tone={meta.tone} />
            <p className="text-xs text-slate-500">{formatDate(round.updatedAt)}</p>
          </div>
        );
      },
    },
  ];

  const filters: TableFilter<RankingRound>[] = [
    { key: "status", label: "Status", options: Object.entries(rankingWorkflow.states).map(([value, meta]) => ({ value, label: meta.label })), predicate: (round, value) => round.status === value },
    { key: "fy", label: "Fiscal year", options: years.map((year) => ({ value: String(year), label: `FY ${year}` })), predicate: (round, value) => String(round.fiscalYear) === value },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ranking & Selection"
        description="Approved projects are scored against weighted criteria and ranked. The system recommends; the HoPE decides and records the selection with a reason when it differs from the rank order."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Planning" }, { label: "Ranking & Selection" }]}
        actions={
          can("planning.ranking.create") ? (
            <Button icon={ListPlus} onClick={() => setCreating(true)}>
              New ranking round
            </Button>
          ) : undefined
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="In scoring" value={count("scoring")} icon={Scale} tone="info" hint="Ranking users recording scores" />
        <StatCard label="Awaiting HoPE selection" value={count("completed")} icon={Gavel} tone="warning" hint="Ranked lists ready for decision" />
        <StatCard label="Selections recorded" value={count("selection_recorded")} icon={Trophy} tone="success" hint="Kept with both selected and non-selected projects" />
        <StatCard
          label="Latest selection"
          value={latest ? latest.number : "—"}
          icon={ListOrdered}
          tone="brand"
          hint={latest?.selection ? `${latest.selection.selectedCount} projects · ${formatDate(latest.selection.decidedAt)}` : "No selection recorded yet"}
          href={latest ? routes.rankingRound(latest.id) : undefined}
        />
      </div>

      <DataTable
        rows={rounds}
        columns={columns}
        rowKey={(round) => round.id}
        rowHref={(round) => routes.rankingRound(round.id)}
        searchText={(round) => `${round.number} ${round.title} ${round.purpose} ${round.entries.map((entry) => `${entry.proposalNo} ${entry.title}`).join(" ")}`}
        searchPlaceholder="Search rounds or projects…"
        filters={filters}
        initialSort={{ key: "status", direction: "asc" }}
        emptyTitle="No ranking rounds yet"
        emptyDescription="A ranking round lists the approved projects of a fiscal year for scoring."
        caption="Ranking rounds"
      />

      <NewRankingRoundModal open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

export default function RankingPage() {
  return (
    <RequirePermission anyOf={RANKING_VIEW}>
      <RankingContent />
    </RequirePermission>
  );
}
