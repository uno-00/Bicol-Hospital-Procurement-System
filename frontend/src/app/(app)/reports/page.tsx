"use client";

import Link from "next/link";
import { ArrowRight, Download, FileBarChart2, History, Lock, Play, RotateCcw, ShieldCheck } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { routes } from "@/config/routes";
import { CATEGORY_ICONS, REPORT_ICONS } from "@/features/reports/icons";
import { rerunHref, scopeLabel } from "@/features/reports/scope";
import { formatDateTime, formatRelative } from "@/lib/format";
import { permissionLabel } from "@/mock/access/permission-catalog";
import { DEMO_TODAY } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import { REPORT_CATEGORIES, REPORT_DEFINITIONS, type ReportDefinition } from "@/mock/modules/reports/definitions";
import type { ReportRun } from "@/mock/modules/reports/types";
import { OUTPUT_LABELS, reportRunWorkflow } from "@/mock/modules/reports/workflows";
import { useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

function ReportCard({ definition, allowed, lastRun }: { definition: ReportDefinition; allowed: boolean; lastRun?: ReportRun }) {
  const Icon = REPORT_ICONS[definition.slug];

  return (
    <div className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-card">
      <div className="flex items-start gap-3">
        <span className={allowed ? "flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600" : "flex size-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400"}>
          <Icon className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-900">{definition.title}</h3>
          <p className="mt-0.5 text-sm text-slate-500">{definition.summary}</p>
        </div>
      </div>
      <p className="mt-3 text-sm text-slate-600">{definition.description}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {definition.sources.map((source) => (
          <Badge key={source} tone="neutral">
            {source}
          </Badge>
        ))}
      </div>
      <p className="mt-3 text-xs text-slate-500">
        {definition.requirement} · For {definition.audience}
      </p>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
        {allowed ? (
          <>
            <span className="text-xs text-slate-500">{lastRun ? `You last ran it ${formatRelative(lastRun.runAt)}` : "You have not run this report yet"}</span>
            <LinkButton href={routes.report(definition.slug)} size="sm" iconRight={ArrowRight}>
              Open report
            </LinkButton>
          </>
        ) : (
          <span className="flex items-start gap-1.5 text-xs text-slate-500">
            <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Not available to your role — requires “{permissionLabel(definition.runPermissions[0])}”
            {definition.runPermissions.length > 1 ? ` or “${permissionLabel(definition.runPermissions[1])}”` : ""}.
          </span>
        )}
      </div>
    </div>
  );
}

function CatalogueContent() {
  const { user, can, canAny } = useSession();
  const runs = useCollection<ReportRun>("reportRuns");

  if (!user) {
    return null;
  }

  const available = REPORT_DEFINITIONS.filter((definition) => canAny(definition.runPermissions));
  const myRuns = runs.filter((run) => run.runById === user.id).sort((a, b) => b.runAt.localeCompare(a.runAt));
  const thisMonth = myRuns.filter((run) => run.runAt.slice(0, 7) === DEMO_TODAY.slice(0, 7) || run.runAt.slice(0, 10) > DEMO_TODAY);
  const exportsLabel = can("report.export.data") && can("report.export.pdf") ? "CSV and PDF" : can("report.export.data") ? "CSV only" : can("report.export.pdf") ? "PDF only" : "View only";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & analytics"
        description="Registered reports for planning, budget, procurement, compliance and audit. Each report applies your office scope, and every run is recorded."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Reports" }]}
        actions={
          can("report.run_history.view") ? (
            <LinkButton href={routes.reportHistory} variant="secondary" icon={History}>
              Run history
            </LinkButton>
          ) : undefined
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Reports available to you" value={`${available.length} of ${REPORT_DEFINITIONS.length}`} icon={FileBarChart2} tone="brand" hint="Based on your role's permissions" />
        <StatCard label="Your runs this month" value={thisMonth.length} icon={Play} tone="violet" hint={myRuns[0] ? `Last run ${formatRelative(myRuns[0].runAt)}` : "No runs yet"} />
        <StatCard label="Exports" value={<span className="text-lg">{exportsLabel}</span>} icon={Download} tone="info" hint="Every export is recorded" />
        <StatCard label="Your scope" value={<span className="text-lg">{scopeLabel(user)}</span>} icon={ShieldCheck} tone="neutral" hint="Applied before any filter" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-8 lg:col-span-2">
          {REPORT_CATEGORIES.map((category) => {
            const CategoryIcon = CATEGORY_ICONS[category.id];
            const definitions = REPORT_DEFINITIONS.filter((definition) => definition.category === category.id);

            return (
              <section key={category.id} className="space-y-3">
                <SectionHeader
                  title={
                    <span className="flex items-center gap-2">
                      <CategoryIcon className="size-4 text-brand-600" aria-hidden />
                      {category.label}
                    </span>
                  }
                  description={category.description}
                />
                <div className="grid gap-4 md:grid-cols-2">
                  {definitions.map((definition) => (
                    <ReportCard
                      key={definition.slug}
                      definition={definition}
                      allowed={canAny(definition.runPermissions)}
                      lastRun={myRuns.find((run) => run.reportSlug === definition.slug)}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>

        <div className="space-y-6">
          <Card title="Your recent runs" description="Open a report again with the same filters." icon={History} padded={false}>
            {myRuns.length === 0 ? (
              <EmptyState icon={Play} title="No runs yet" description="Reports you run or export appear here." compact />
            ) : (
              <ul className="divide-y divide-slate-100">
                {myRuns.slice(0, 6).map((run) => {
                  const meta = stateMeta(reportRunWorkflow, run.status);

                  return (
                    <li key={run.id} className="px-5 py-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900">{run.reportTitle}</p>
                          <p className="text-xs text-slate-500">
                            {run.number} · {OUTPUT_LABELS[run.output]} · {formatDateTime(run.runAt)}
                          </p>
                          <p className="truncate text-xs text-slate-500">{run.filterSummary}</p>
                        </div>
                        <StatusBadge label={meta.label} tone={meta.tone} />
                      </div>
                      {canAny(REPORT_DEFINITIONS.find((definition) => definition.slug === run.reportSlug)?.runPermissions ?? []) ? (
                        <Link href={rerunHref(run.reportSlug, run.filters)} className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline">
                          <RotateCcw className="size-3.5" aria-hidden /> Run again with these filters
                        </Link>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card title="How reporting works" icon={ShieldCheck}>
            <ul className="space-y-3 text-sm text-slate-600">
              <li>
                <span className="font-medium text-slate-800">Named reports only.</span> Each report is a registered definition with its own permission — not an ad-hoc query.
              </li>
              <li>
                <span className="font-medium text-slate-800">Scope first.</span> A division head running the same report as the HoPE gets a smaller result, because scope is applied before filters.
              </li>
              <li>
                <span className="font-medium text-slate-800">Every run is recorded.</span> Who ran which report, when, with which filters and how many rows — especially exports.
              </li>
              <li>
                <span className="font-medium text-slate-800">Read-only.</span> Reports never change a procurement record and never claim a disbursement or an external submission.
              </li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function ReportsPage() {
  return (
    <RequirePermission anyOf={["report.catalog.view"]}>
      <CatalogueContent />
    </RequirePermission>
  );
}
