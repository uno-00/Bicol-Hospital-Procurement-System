"use client";

import { useState } from "react";
import { BookOpenCheck, FilePen, FilePlus2, Lock, Stamp } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Money } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { routes } from "@/config/routes";
import { APP_VIEW } from "@/features/planning/permissions";
import { NewAppVersionModal } from "@/features/planning/plan-dialogs";
import { formatDate } from "@/lib/format";
import { useCollection } from "@/mock/hooks";
import { appLabel } from "@/mock/modules/planning/logic";
import type { BudgetCall, IndicativeApp } from "@/mock/modules/planning/types";
import { appWorkflow } from "@/mock/modules/planning/workflows";
import { useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

const STATUS_ORDER = ["generated", "approved", "draft", "locked"];

function keyDate(app: IndicativeApp): { label: string; at?: string } {
  if (app.lockedAt) return { label: "Locked", at: app.lockedAt };
  if (app.approvedAt) return { label: "Approved", at: app.approvedAt };
  if (app.generatedAt) return { label: "Generated", at: app.generatedAt };

  return { label: "Created", at: app.createdAt };
}

function AppsContent() {
  const { user, can } = useSession();
  const apps = useCollection<IndicativeApp>("indicativeApps");
  const calls = useCollection<BudgetCall>("budgetCalls");
  const [creating, setCreating] = useState(false);

  if (!user) {
    return null;
  }

  const count = (status: string) => apps.filter((app) => app.status === status).length;
  const years = Array.from(new Set(apps.map((app) => app.fiscalYear))).sort((a, b) => b - a);
  const latestCallYear = Math.max(0, ...calls.map((call) => call.fiscalYear));

  const columns: Column<IndicativeApp>[] = [
    {
      key: "app",
      header: "Indicative APP",
      sortValue: (app) => `${app.fiscalYear}-${app.version}`,
      cell: (app) => (
        <div className="min-w-56">
          <p className="font-mono text-xs text-slate-500">{appLabel(app)}</p>
          <p className="font-medium text-slate-900">{app.title}</p>
          {app.revisionReason ? <p className="line-clamp-1 max-w-md text-xs text-slate-500">{app.revisionReason}</p> : null}
        </div>
      ),
    },
    { key: "fy", header: "FY", sortValue: (app) => app.fiscalYear, cell: (app) => <span className="tabular-nums">{app.fiscalYear}</span> },
    { key: "items", header: "Items", align: "right", sortValue: (app) => app.items.length, cell: (app) => <span className="tabular-nums">{app.items.length}</span> },
    { key: "abc", header: "Total ABC", align: "right", sortValue: (app) => Number(app.totalAbc), cell: (app) => <Money value={app.totalAbc} className="whitespace-nowrap font-medium text-slate-900" /> },
    {
      key: "status",
      header: "Status",
      sortValue: (app) => STATUS_ORDER.indexOf(app.status),
      cell: (app) => {
        const meta = stateMeta(appWorkflow, app.status);
        const date = keyDate(app);

        return (
          <div className="space-y-1">
            <StatusBadge label={meta.label} tone={meta.tone} />
            <p className="whitespace-nowrap text-xs text-slate-500">
              {date.label} {formatDate(date.at)}
            </p>
          </div>
        );
      },
    },
    { key: "version", header: "Version", align: "center", sortValue: (app) => app.version, cell: (app) => <Badge tone="neutral">v{app.version}</Badge>, hideBelow: "md" },
  ];

  const filters: TableFilter<IndicativeApp>[] = [
    { key: "status", label: "Status", options: Object.entries(appWorkflow.states).map(([value, meta]) => ({ value, label: meta.label })), predicate: (app, value) => app.status === value },
    { key: "fy", label: "Fiscal year", options: years.map((year) => ({ value: String(year), label: `FY ${year}` })), predicate: (app, value) => String(app.fiscalYear) === value },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Indicative APP"
        description="Indicative Annual Procurement Plans generated only from the approved proposals the HoPE selected. Approved versions are locked; changes need a new version."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Planning" }, { label: "Indicative APP" }]}
        actions={
          can("planning.app.generate") ? (
            <Button icon={FilePlus2} onClick={() => setCreating(true)}>
              New version
            </Button>
          ) : undefined
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Locked versions" value={count("locked")} icon={Lock} tone="violet" hint="Read-only and in force" />
        <StatCard label="Awaiting HoPE approval" value={count("generated")} icon={Stamp} tone="warning" hint="Generated from the selection" />
        <StatCard label="Approved — to be locked" value={count("approved")} icon={BookOpenCheck} tone="success" hint="By the BAC Secretariat" />
        <StatCard label="Drafts" value={count("draft")} icon={FilePen} tone="neutral" hint="Waiting to be generated" />
      </div>

      <DataTable
        rows={apps}
        columns={columns}
        rowKey={(app) => app.id}
        rowHref={(app) => routes.indicativeAppDetail(app.id)}
        searchText={(app) => `${appLabel(app)} ${app.title} ${app.items.map((item) => `${item.proposalNo} ${item.title}`).join(" ")}`}
        searchPlaceholder="Search versions or items…"
        filters={filters}
        initialSort={{ key: "app", direction: "desc" }}
        emptyTitle="No Indicative APP yet"
        emptyDescription="The BAC Secretariat creates the Indicative APP after the HoPE records the selection."
        caption="Indicative APP versions"
      />

      <NewAppVersionModal open={creating} onClose={() => setCreating(false)} defaultFiscalYear={latestCallYear} />
    </div>
  );
}

export default function IndicativeAppPage() {
  return (
    <RequirePermission anyOf={APP_VIEW}>
      <AppsContent />
    </RequirePermission>
  );
}
