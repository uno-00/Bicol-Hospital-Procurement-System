"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Building2, ClipboardList, FilePen, Layers } from "lucide-react";
import { FullPageLoader, RequirePermission } from "@/components/access/guards";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { routes } from "@/config/routes";
import { PPMP_VIEW } from "@/features/planning/permissions";
import { PreparePpmpModal } from "@/features/planning/plan-dialogs";
import { FySwitcher } from "@/features/planning/ui";
import { formatDate, formatMoneyCompact } from "@/lib/format";
import { useCollection } from "@/mock/hooks";
import { DIVISION_IDS, latestVersion, ppmpLabel } from "@/mock/modules/planning/logic";
import type { BudgetCall, IndicativePpmp } from "@/mock/modules/planning/types";
import { ppmpWorkflow } from "@/mock/modules/planning/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

function scopeLabel(ppmp: IndicativePpmp): string {
  return ppmp.scope === "agency" ? "Agency-wide" : officeName(ppmp.divisionId);
}

function PlanCard({ ppmp }: { ppmp: IndicativePpmp }) {
  const meta = stateMeta(ppmpWorkflow, ppmp.status);

  return (
    <Link href={routes.indicativePpmpDetail(ppmp.id)} className="block rounded-xl border border-slate-200 bg-white p-4 shadow-card transition hover:border-brand-300 hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-xs text-slate-500">{ppmpLabel(ppmp)}</p>
          <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">{scopeLabel(ppmp)}</p>
        </div>
        <StatusBadge label={meta.label} tone={meta.tone} />
      </div>
      <p className="mt-3 text-lg font-semibold tabular-nums text-slate-900">
        <Money value={ppmp.totalAmount} />
      </p>
      <p className="text-xs text-slate-500">
        {ppmp.lines.length} line{ppmp.lines.length === 1 ? "" : "s"} · updated {formatDate(ppmp.updatedAt)}
      </p>
    </Link>
  );
}

function PpmpListContent() {
  const { user, can } = useSession();
  const searchParams = useSearchParams();
  const ppmps = useCollection<IndicativePpmp>("indicativePpmps");
  const calls = useCollection<BudgetCall>("budgetCalls");
  const [fy, setFy] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);

  if (!user) {
    return null;
  }

  const visible = ppmps.filter((item) => canSeeOffice(user, item.officeId));
  const years = Array.from(new Set([...calls.map((call) => call.fiscalYear), ...visible.map((item) => item.fiscalYear)])).sort((a, b) => b - a);
  const requested = searchParams.get("fy");
  const activeFy = fy ?? (requested && years.includes(Number(requested)) ? requested : "all");
  const rows = activeFy === "all" ? visible : visible.filter((item) => item.fiscalYear === Number(activeFy));
  const withPlans = years.filter((year) => visible.some((item) => item.fiscalYear === year));
  const summaryFy = activeFy === "all" ? (withPlans[0] ?? years[0] ?? 0) : Number(activeFy);
  const agency = latestVersion(visible.filter((item) => item.fiscalYear === summaryFy && item.scope === "agency"));
  const divisions = DIVISION_IDS.map((divisionId) => latestVersion(visible.filter((item) => item.fiscalYear === summaryFy && item.divisionId === divisionId))).filter((item): item is IndicativePpmp => item !== undefined);
  const consolidated = divisions.filter((item) => item.status === "consolidated").length;
  const drafts = visible.filter((item) => item.status === "draft");

  const columns: Column<IndicativePpmp>[] = [
    {
      key: "plan",
      header: "Indicative PPMP",
      sortValue: (item) => `${item.fiscalYear}-${item.number}-${item.version}`,
      cell: (item) => (
        <div className="min-w-52">
          <p className="font-mono text-xs text-slate-500">{ppmpLabel(item)}</p>
          <p className="font-medium text-slate-900">{scopeLabel(item)}</p>
        </div>
      ),
    },
    { key: "fy", header: "FY", sortValue: (item) => item.fiscalYear, cell: (item) => <span className="tabular-nums">{item.fiscalYear}</span> },
    { key: "lines", header: "Lines", align: "right", sortValue: (item) => item.lines.length, cell: (item) => <span className="tabular-nums">{item.lines.length}</span>, hideBelow: "md" },
    { key: "total", header: "Total", align: "right", sortValue: (item) => Number(item.totalAmount), cell: (item) => <Money value={item.totalAmount} className="font-medium text-slate-900" /> },
    {
      key: "status",
      header: "Status",
      sortValue: (item) => ["draft", "consolidated", "superseded"].indexOf(item.status),
      cell: (item) => {
        const meta = stateMeta(ppmpWorkflow, item.status);

        return (
          <div className="flex flex-col items-start gap-1">
            <StatusBadge label={meta.label} tone={meta.tone} />
            {item.revisionReason ? <Badge tone="neutral">Revision</Badge> : null}
          </div>
        );
      },
    },
    { key: "updated", header: "Updated", sortValue: (item) => item.updatedAt, cell: (item) => <span className="whitespace-nowrap text-xs text-slate-500">{formatDate(item.updatedAt)}</span>, hideBelow: "lg" },
  ];

  const filters: TableFilter<IndicativePpmp>[] = [
    { key: "scope", label: "Scope", options: [{ value: "agency", label: "Agency-wide" }, ...DIVISION_IDS.map((id) => ({ value: id, label: officeName(id, true) }))], predicate: (item, value) => (value === "agency" ? item.scope === "agency" : item.divisionId === value) },
    { key: "status", label: "Status", options: Object.entries(ppmpWorkflow.states).map(([value, meta]) => ({ value, label: meta.label })), predicate: (item, value) => item.status === value },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Indicative PPMP"
        description="Division Indicative PPMPs assembled from approved proposals, consolidated into the agency-wide plan. Consolidated versions are read-only; changes go through a controlled revision."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Planning" }, { label: "Indicative PPMP" }]}
        actions={
          can("planning.ppmp.consolidate") ? (
            <Button icon={ClipboardList} onClick={() => setPreparing(true)}>
              Prepare drafts
            </Button>
          ) : undefined
        }
      />

      <FySwitcher years={years} value={activeFy} onChange={setFy} includeAll />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={`Agency-wide FY ${summaryFy}`} value={agency ? formatMoneyCompact(agency.totalAmount) : "Not yet"} icon={Layers} tone="brand" hint={agency ? `${ppmpLabel(agency)} · ${stateMeta(ppmpWorkflow, agency.status).label}` : "Consolidated after the divisions"} href={agency ? routes.indicativePpmpDetail(agency.id) : undefined} />
        <StatCard label="Divisions consolidated" value={`${consolidated} of ${divisions.length}`} icon={Building2} tone="success" hint={`FY ${summaryFy} division plans`} />
        <StatCard label="Drafts in progress" value={drafts.length} icon={FilePen} tone="warning" hint={drafts.length > 0 ? drafts.map((item) => ppmpLabel(item)).join(", ") : "Nothing awaiting consolidation"} />
        <StatCard label="Agency lines" value={agency?.lines.length ?? 0} icon={ClipboardList} tone="info" hint="One line per approved proposal" />
      </div>

      <Card title={`Current versions — FY ${summaryFy}`} description="The latest version of the agency-wide plan and of each division plan.">
        {agency || divisions.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {agency ? <PlanCard ppmp={agency} /> : null}
            {divisions.map((item) => (
              <PlanCard key={item.id} ppmp={item} />
            ))}
          </div>
        ) : (
          <EmptyState icon={ClipboardList} title={`No Indicative PPMP for FY ${summaryFy} yet`} description="Drafts are prepared from the approved proposals of each division." compact />
        )}
      </Card>

      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(item) => item.id}
        rowHref={(item) => routes.indicativePpmpDetail(item.id)}
        searchText={(item) => `${ppmpLabel(item)} ${scopeLabel(item)} ${item.lines.map((line) => `${line.proposalNo} ${line.description}`).join(" ")}`}
        searchPlaceholder="Search plan, division or proposal…"
        filters={filters}
        initialSort={{ key: "plan", direction: "desc" }}
        emptyTitle="No Indicative PPMP versions"
        emptyDescription="Versions appear here once the Planning Unit prepares the division drafts."
        caption="Indicative PPMP versions"
      />

      <PreparePpmpModal open={preparing} onClose={() => setPreparing(false)} defaultFiscalYear={activeFy === "all" ? (years[0] ?? summaryFy) : Number(activeFy)} />
    </div>
  );
}

export default function IndicativePpmpPage() {
  return (
    <RequirePermission anyOf={PPMP_VIEW}>
      <Suspense fallback={<FullPageLoader />}>
        <PpmpListContent />
      </Suspense>
    </RequirePermission>
  );
}
