"use client";

import { History, Lock, Play, RotateCcw } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { StatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { RefCode } from "@/components/ui/data-display";
import { EmptyState, HelpDisclosure } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { rerunHref, scopeLabel } from "@/features/reports/scope";
import { useReportRunsBackend } from "@/lib/api/reports-sync";
import { cn } from "@/lib/cn";
import { formatDateTime, formatRelative } from "@/lib/format";
import { permissionLabel } from "@/mock/access/permission-catalog";
import { DEMO_TODAY } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import { REPORT_CATEGORIES, REPORT_DEFINITIONS, type ReportDefinition } from "@/mock/modules/reports/definitions";
import type { ReportRun } from "@/mock/modules/reports/types";
import { OUTPUT_LABELS, reportRunWorkflow } from "@/mock/modules/reports/workflows";
import { useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

/** The whole card opens the report: the "Open report" link stretches over it. */
function ReportCard({ definition, allowed, lastRun }: { definition: ReportDefinition; allowed: boolean; lastRun?: ReportRun }) {
  return (
    <div className={cn("relative flex h-full flex-col rounded-lg border border-slate-200 bg-white p-5", allowed && "lift hover:border-slate-300")}>
      <div className="flex-1">
        <h3 className="text-sm font-semibold text-slate-900">{definition.title}</h3>
        <p className="mt-1.5 text-sm text-slate-600">{definition.description}</p>
        <p className="mt-3 text-xs text-slate-500">Sources: {definition.sources.join(", ")}</p>
        <p className="mt-1 text-xs text-slate-500">
          {definition.requirement} · For {definition.audience}
        </p>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
        {allowed ? (
          <>
            <span className="text-xs text-slate-500">{lastRun ? `You last ran it ${formatRelative(lastRun.runAt)}` : "You have not run this report yet"}</span>
            <TextLink href={routes.report(definition.slug)} arrow className="after:absolute after:inset-0 after:rounded-lg">
              Open report
            </TextLink>
          </>
        ) : (
          <span className="flex items-start gap-1.5 text-xs text-slate-500">
            <Lock className="mt-0.5 size-3.5 shrink-0 text-slate-400" aria-hidden />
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
  useReportRunsBackend(can("report.run_history.view"));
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
        description="Registered reports for planning, budget, compliance and audit, scoped to your office and recorded on every run."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Reports" }]}
        meta={
          <>
            <MetaItem>
              {available.length} of {REPORT_DEFINITIONS.length} reports available to you
            </MetaItem>
            <MetaItem>Scope: {scopeLabel(user)}</MetaItem>
            <MetaItem>{exportsLabel === "View only" ? "View only — no exports" : `Exports: ${exportsLabel}`}</MetaItem>
          </>
        }
        actions={
          can("report.run_history.view") ? (
            <LinkButton href={routes.reportHistory} variant="secondary" icon={History}>
              Run history
            </LinkButton>
          ) : undefined
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-8 lg:col-span-2">
          {REPORT_CATEGORIES.map((category) => {
            const definitions = REPORT_DEFINITIONS.filter((definition) => definition.category === category.id);

            return (
              <section key={category.id} className="space-y-3">
                <SectionHeader title={category.label} description={category.description} />
                <div className="stagger grid gap-4 md:grid-cols-2">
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
          <Card
            title="Your recent runs"
            description={`${thisMonth.length} run${thisMonth.length === 1 ? "" : "s"} this month. Open a report again with the same filters.`}
            padded={false}
          >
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
                            <RefCode>{run.number}</RefCode> · {OUTPUT_LABELS[run.output]} · {formatDateTime(run.runAt)}
                          </p>
                          <p className="truncate text-xs text-slate-500">{run.filterSummary}</p>
                        </div>
                        <StatusBadge label={meta.label} tone={meta.tone} />
                      </div>
                      {canAny(REPORT_DEFINITIONS.find((definition) => definition.slug === run.reportSlug)?.runPermissions ?? []) ? (
                        <TextLink href={rerunHref(run.reportSlug, run.filters)} className="mt-1.5">
                          <RotateCcw className="size-3.5 text-slate-400" aria-hidden /> Run again with these filters
                        </TextLink>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <HelpDisclosure title="How reporting works">
            <ul className="space-y-3">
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
          </HelpDisclosure>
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
