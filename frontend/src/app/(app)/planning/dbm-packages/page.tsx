"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, CircleDashed, FilePlus2, PackageCheck, Send, ShieldCheck } from "lucide-react";
import { FullPageLoader, RequirePermission } from "@/components/access/guards";
import { Badge, MockBadge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DescriptionList } from "@/components/ui/data-display";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { DocumentList } from "@/components/workflow/documents";
import { routes } from "@/config/routes";
import { DbmSubmissionModal } from "@/features/planning/dbm-submission-modal";
import { BP202_VIEW, DBM_VIEW } from "@/features/planning/permissions";
import { NewDbmPackageModal } from "@/features/planning/plan-dialogs";
import { patchPlanningRecord } from "@/features/planning/store-ops";
import { FyBadge, PlanningStatusCard, RecordedByStaff, RecordLink } from "@/features/planning/ui";
import { cn } from "@/lib/cn";
import { formatDate, formatDateTime } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { useCollection } from "@/mock/hooks";
import { dbmReadiness } from "@/mock/modules/planning/logic";
import type { Bp202Package, DbmPackage, IndicativeApp, IndicativePpmp } from "@/mock/modules/planning/types";
import { dbmWorkflow } from "@/mock/modules/planning/workflows";
import { documentRef } from "@/mock/seed-helpers";
import { actorOf, useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

const STATUS_ORDER = ["ready", "preparing", "submission_recorded"];

function DbmContent() {
  const { user, can, canAny } = useSession();
  const searchParams = useSearchParams();
  const packages = useCollection<DbmPackage>("dbmPackages");
  const ppmps = useCollection<IndicativePpmp>("indicativePpmps");
  const bp202s = useCollection<Bp202Package>("bp202Packages");
  const apps = useCollection<IndicativeApp>("indicativeApps");
  const [recording, setRecording] = useState(false);
  const [creating, setCreating] = useState(false);

  if (!user) {
    return null;
  }

  const sessionUser = user;
  const sorted = [...packages].sort((a, b) => b.fiscalYear - a.fiscalYear);
  const requestedId = searchParams.get("id");
  const requestedFy = searchParams.get("fy");
  const active =
    sorted.find((pkg) => pkg.id === requestedId) ??
    sorted.find((pkg) => String(pkg.fiscalYear) === requestedFy) ??
    sorted.find((pkg) => pkg.status !== "submission_recorded") ??
    sorted[0];
  const readiness = active ? dbmReadiness(active.fiscalYear, ppmps, bp202s, apps) : null;
  const latestRecorded = sorted.find((pkg) => pkg.submission);
  const count = (status: string) => packages.filter((pkg) => pkg.status === status).length;

  const columns: Column<DbmPackage>[] = [
    {
      key: "package",
      header: "Package",
      sortValue: (pkg) => pkg.number,
      cell: (pkg) => (
        <div className="min-w-52">
          <p className="flex items-center gap-2 font-mono text-xs text-slate-500">
            {pkg.number}
            {pkg.id === active?.id ? <Badge tone="brand">Viewing</Badge> : null}
          </p>
          <p className="font-medium text-slate-900">{pkg.title}</p>
        </div>
      ),
    },
    { key: "fy", header: "FY", sortValue: (pkg) => pkg.fiscalYear, cell: (pkg) => <span className="tabular-nums">{pkg.fiscalYear}</span> },
    {
      key: "components",
      header: "Components",
      cell: (pkg) => {
        if (pkg.components) {
          return <span className="text-xs text-slate-600">{[pkg.components.ppmpLabel, pkg.components.bp202Label, pkg.components.appLabel].join(" · ")}</span>;
        }

        const ready = dbmReadiness(pkg.fiscalYear, ppmps, bp202s, apps).items.filter((item) => item.ok).length;

        return <span className="text-xs text-slate-600">{ready} of 3 ready</span>;
      },
      hideBelow: "md",
    },
    {
      key: "submission",
      header: "External submission",
      sortValue: (pkg) => pkg.submission?.submittedOn ?? "",
      cell: (pkg) =>
        pkg.submission ? (
          <div className="space-y-1">
            <p className="font-mono text-xs text-slate-700">{pkg.submission.externalRef}</p>
            <p className="flex items-center gap-1.5 text-xs text-slate-500">
              {formatDate(pkg.submission.submittedOn)} <MockBadge>Recorded by staff</MockBadge>
            </p>
          </div>
        ) : (
          <span className="text-xs text-slate-400">Not yet submitted</span>
        ),
      hideBelow: "lg",
    },
    {
      key: "status",
      header: "Status",
      sortValue: (pkg) => STATUS_ORDER.indexOf(pkg.status),
      cell: (pkg) => {
        const meta = stateMeta(dbmWorkflow, pkg.status);

        return <StatusBadge label={meta.label} tone={meta.tone} />;
      },
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="DBM Submission"
        description="The package of the agency-wide Indicative PPMP, the BP202 and WFP, and the locked Indicative APP. Staff submit it to DBM through the official channel; BPMS records the reference only."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Planning" }, { label: "DBM Submission" }]}
        actions={
          can("planning.dbm_package.prepare") ? (
            <Button icon={FilePlus2} onClick={() => setCreating(true)}>
              New package
            </Button>
          ) : undefined
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Preparing" value={count("preparing")} icon={CircleDashed} tone="neutral" hint="Components still being completed" />
        <StatCard label="Ready for submission" value={count("ready")} icon={PackageCheck} tone="info" hint="Staff submit outside BPMS" />
        <StatCard label="Submissions recorded" value={count("submission_recorded")} icon={Send} tone="success" hint="References entered by staff" />
        <StatCard
          label="Latest submission"
          value={latestRecorded ? `FY ${latestRecorded.fiscalYear}` : "—"}
          icon={ShieldCheck}
          tone="brand"
          hint={latestRecorded?.submission ? `${latestRecorded.submission.externalRef} · ${formatDate(latestRecorded.submission.submittedOn)}` : "None recorded yet"}
        />
      </div>

      <DataTable
        rows={sorted}
        columns={columns}
        rowKey={(pkg) => pkg.id}
        rowHref={(pkg) => `${routes.dbmPackages}?id=${pkg.id}`}
        searchText={(pkg) => `${pkg.number} ${pkg.title} ${pkg.submission?.externalRef ?? ""}`}
        searchPlaceholder="Search packages or references…"
        initialSort={{ key: "fy", direction: "desc" }}
        emptyTitle="No submission packages yet"
        emptyDescription="Create a package for the fiscal year once the Budget Call is under way."
        caption="DBM submission packages"
      />

      {active && readiness ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="min-w-0 space-y-6 lg:col-span-2">
            <Card
              title={`${active.number} — package contents`}
              description={active.components ? `Frozen on ${formatDateTime(active.readyAt)} by ${active.readyByName}.` : "Live readiness of the components for this fiscal year."}
              actions={<FyBadge fy={active.fiscalYear} />}
            >
              {active.components ? (
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
                  <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <span className="text-slate-600">Indicative PPMP (agency-wide)</span>
                    <RecordLink href={routes.indicativePpmpDetail(active.components.ppmpId)}>{active.components.ppmpLabel}</RecordLink>
                  </li>
                  <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <span className="text-slate-600">BP202 and Work and Financial Plan</span>
                    {canAny(BP202_VIEW) ? <RecordLink href={`${routes.bp202}?fy=${active.fiscalYear}`}>{active.components.bp202Label}</RecordLink> : <span className="font-medium text-slate-800">{active.components.bp202Label}</span>}
                  </li>
                  <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <span className="text-slate-600">Indicative APP (locked)</span>
                    <RecordLink href={routes.indicativeAppDetail(active.components.appId)}>{active.components.appLabel}</RecordLink>
                  </li>
                </ul>
              ) : (
                <ul className="space-y-2">
                  {readiness.items.map((item) => (
                    <li key={item.key} className="flex items-start gap-3 rounded-lg border border-slate-200 px-4 py-3">
                      {item.ok ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" aria-hidden /> : <CircleDashed className="mt-0.5 size-5 shrink-0 text-amber-500" aria-hidden />}
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-slate-900">{item.label}</span>
                        <span className={cn("block text-xs", item.ok ? "text-slate-500" : "text-amber-800")}>{item.detail}</span>
                      </span>
                      {item.href ? <RecordLink href={item.href}>Open</RecordLink> : null}
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card title="External submission" actions={<RecordedByStaff />}>
              {active.submission ? (
                <DescriptionList
                  columns={2}
                  items={[
                    { label: "External reference", value: <span className="font-mono">{active.submission.externalRef}</span> },
                    { label: "Date submitted", value: formatDate(active.submission.submittedOn) },
                    { label: "Channel", value: active.submission.channel, span: 2 },
                    { label: "Received or acknowledged by", value: active.submission.receivedBy, span: 2 },
                    { label: "Remarks", value: active.submission.remarks || "—", span: 2 },
                    { label: "Recorded", value: `${formatDateTime(active.submission.recordedAt)} · ${active.submission.recordedByName}`, span: 2 },
                  ]}
                />
              ) : active.status === "ready" ? (
                <div className="space-y-4">
                  <Alert tone="info" title="Ready for submission">
                    Staff submit the frozen package to DBM through the official channel, then record the reference and date here from the acknowledgement.
                  </Alert>
                  {can("planning.dbm_package.record_submission") ? (
                    <Button icon={Send} onClick={() => setRecording(true)}>
                      Record external submission
                    </Button>
                  ) : null}
                </div>
              ) : (
                <EmptyState icon={Send} title="Not ready for submission" description="Mark the package ready once every component is complete." compact />
              )}
              <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">BPMS does not transmit anything to DBM. The status only reflects what staff recorded from the acknowledgement.</p>
            </Card>

            <Card title="Documents" description="Transmittal letter, forms and the acknowledgement.">
              <DocumentList
                documents={active.documents}
                canUpload={can("planning.dbm_package.prepare") && can("document.version.upload")}
                kinds={["Transmittal letter", "BP Form 202", "Indicative APP", "Submission acknowledgement", "Supporting document"]}
                onUpload={(file, kind) =>
                  patchPlanningRecord<DbmPackage>(
                    "dbmPackages",
                    active.id,
                    (record) => ({ documents: [...record.documents, documentRef(newId("doc"), file.name, kind, nowIso(), sessionUser.name, { fileType: file.fileType, sizeKb: file.sizeKb, status: "pending_review" })] }),
                    actorOf(sessionUser),
                    `Uploaded ${file.name} to ${active.number}`,
                    { historyAction: `Uploaded document: ${file.name}` },
                  )
                }
              />
            </Card>

            <Card title="History">
              <HistoryTimeline history={active.history} workflow={dbmWorkflow} />
            </Card>
            {can("audit.trail.view") ? (
              <Card title="Audit events (this session)">
                <AuditTrailPanel entityType="dbmPackages" entityId={active.id} />
              </Card>
            ) : null}
          </div>

          <div className="space-y-6">
            <PlanningStatusCard workflow={dbmWorkflow} record={active} />
            <Card title="About this package">
              <p className="text-sm text-slate-600">{active.purpose}</p>
              <DescriptionList
                className="mt-4"
                columns={1}
                items={[
                  { label: "Prepared by", value: active.createdByName },
                  { label: "Created", value: formatDate(active.createdAt) },
                  { label: "Marked ready", value: formatDateTime(active.readyAt), hint: active.readyByName },
                ]}
              />
            </Card>
          </div>
        </div>
      ) : null}

      {active ? <DbmSubmissionModal key={active.id} pkg={active} open={recording} onClose={() => setRecording(false)} /> : null}
      <NewDbmPackageModal open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

export default function DbmPackagesPage() {
  return (
    <RequirePermission anyOf={DBM_VIEW}>
      <Suspense fallback={<FullPageLoader />}>
        <DbmContent />
      </Suspense>
    </RequirePermission>
  );
}
