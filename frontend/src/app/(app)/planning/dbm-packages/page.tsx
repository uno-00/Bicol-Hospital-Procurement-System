"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, CircleDashed, FilePlus2, Send } from "lucide-react";
import { FullPageLoader, RequirePermission } from "@/components/access/guards";
import { Badge, MockBadge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DescriptionList, RefCode } from "@/components/ui/data-display";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { TextLink } from "@/components/ui/text-link";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { DocumentList } from "@/components/workflow/documents";
import { RecordLayout } from "@/components/workflow/record-layout";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { PLANNING_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { uploadDbmDocument } from "@/lib/api/planning-commands";
import { DbmSubmissionModal } from "@/features/planning/dbm-submission-modal";
import { BP202_VIEW, DBM_VIEW } from "@/features/planning/permissions";
import { NewDbmPackageModal } from "@/features/planning/plan-dialogs";
import { patchPlanningRecord } from "@/features/planning/store-ops";
import { LinkedRecordList, LinkedRef, PlanningStatusCard, RecordedByStaff } from "@/features/planning/ui";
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
          <p className="flex items-center gap-2 text-xs tabular-nums text-slate-500">
            {pkg.number}
            {pkg.id === active?.id ? <Badge tone="brand">Viewing</Badge> : null}
          </p>
          <p className="font-medium text-slate-900">{pkg.title}</p>
        </div>
      ),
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
    { key: "fy", header: "FY", sortValue: (pkg) => pkg.fiscalYear, cell: (pkg) => <span className="tabular-nums">{pkg.fiscalYear}</span> },
    {
      key: "components",
      header: "Components",
      cell: (pkg) => {
        if (pkg.components) {
          return <span className="text-xs tabular-nums text-slate-600">{[pkg.components.ppmpLabel, pkg.components.bp202Label, pkg.components.appLabel].join(" · ")}</span>;
        }

        const ready = dbmReadiness(pkg.fiscalYear, ppmps, bp202s, apps).items.filter((item) => item.ok).length;

        return <span className="text-xs text-slate-600">{ready} of 3 ready</span>;
      },
      hideBelow: "xl",
    },
    {
      key: "submission",
      header: "External submission",
      sortValue: (pkg) => pkg.submission?.submittedOn ?? "",
      cell: (pkg) =>
        pkg.submission ? (
          <div className="space-y-1">
            <p className="text-xs tabular-nums text-slate-700">{pkg.submission.externalRef}</p>
            <p className="flex items-center gap-1.5 text-xs text-slate-500">
              {formatDate(pkg.submission.submittedOn)} <MockBadge>Recorded by staff</MockBadge>
            </p>
          </div>
        ) : (
          <span className="text-xs text-slate-500">Not yet submitted</span>
        ),
      hideBelow: "lg",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="DBM Submission"
        description="Staff submit each package to DBM through the official channel; BPMS records the reference only."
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
        <StatCard label="Preparing" value={count("preparing")} tone="neutral" hint="Components still being completed" />
        <StatCard label="Ready for submission" value={count("ready")} tone="neutral" hint="Staff submit outside BPMS" />
        <StatCard label="Submissions recorded" value={count("submission_recorded")} tone="neutral" hint="References entered by staff" />
        <StatCard
          label="Latest submission"
          value={latestRecorded ? `FY ${latestRecorded.fiscalYear}` : "—"}
          tone="neutral"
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
        <section className="space-y-5 border-t border-slate-200 pt-6" aria-label={active.title}>
          <div>
            <h2 className="text-lg/7 font-semibold tracking-tight text-slate-900">{active.title}</h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-slate-600">
              <WorkflowStatusBadge workflow={dbmWorkflow} status={active.status} />
              <RefCode>{active.number}</RefCode>
              <span>FY {active.fiscalYear}</span>
              <span>Prepared by {active.createdByName}</span>
            </div>
            <p className="mt-2 max-w-[68ch] text-sm text-slate-600">{active.purpose}</p>
          </div>

          <RecordLayout
            actions={
              <PlanningStatusCard
                workflow={dbmWorkflow}
                record={active}
                skip={["record_submission"]}
                extraActions={
                  active.status === "ready" && can("planning.dbm_package.record_submission") ? (
                    <Button icon={Send} onClick={() => setRecording(true)}>
                      Record external submission
                    </Button>
                  ) : undefined
                }
              />
            }
          >
            <Card title="Package contents" description={active.components ? `Frozen on ${formatDateTime(active.readyAt)} by ${active.readyByName}.` : "Live readiness of the components for this fiscal year."}>
              {active.components ? (
                <LinkedRecordList
                  items={[
                    { label: "Indicative PPMP (agency-wide)", value: <LinkedRef href={routes.indicativePpmpDetail(active.components.ppmpId)}>{active.components.ppmpLabel}</LinkedRef> },
                    { label: "BP202 and Work and Financial Plan", value: <LinkedRef href={canAny(BP202_VIEW) ? `${routes.bp202}?fy=${active.fiscalYear}` : undefined}>{active.components.bp202Label}</LinkedRef> },
                    { label: "Indicative APP (locked)", value: <LinkedRef href={routes.indicativeAppDetail(active.components.appId)}>{active.components.appLabel}</LinkedRef> },
                  ]}
                />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {readiness.items.map((item) => (
                    <li key={item.key} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                      {item.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden /> : <CircleDashed className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />}
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-slate-900">{item.label}</span>
                        <span className="block text-xs text-slate-500">{item.detail}</span>
                      </span>
                      {item.href ? <TextLink href={item.href}>Open</TextLink> : null}
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card
              title="External submission"
              actions={<RecordedByStaff />}
              footer={<p className="text-xs text-slate-500">BPMS does not transmit anything to DBM. The status only reflects what staff recorded from the acknowledgement.</p>}
            >
              {active.submission ? (
                <DescriptionList
                  columns={2}
                  items={[
                    { label: "External reference", value: <RefCode>{active.submission.externalRef}</RefCode> },
                    { label: "Date submitted", value: formatDate(active.submission.submittedOn) },
                    { label: "Channel", value: active.submission.channel, span: 2 },
                    { label: "Received or acknowledged by", value: active.submission.receivedBy, span: 2 },
                    { label: "Remarks", value: active.submission.remarks || "—", span: 2 },
                    { label: "Recorded", value: `${formatDateTime(active.submission.recordedAt)} · ${active.submission.recordedByName}`, span: 2 },
                  ]}
                />
              ) : active.status === "ready" ? (
                <p className="text-sm text-slate-600">Staff submit the frozen package to DBM through the official channel, then record the reference and date here from the acknowledgement.</p>
              ) : (
                <EmptyState icon={Send} title="Not ready for submission" description="Mark the package ready once every component is complete." compact />
              )}
            </Card>

            <Card title="Documents" description="Transmittal letter, forms and the acknowledgement.">
              <DocumentList
                documents={active.documents}
                canUpload={can("planning.dbm_package.prepare") && can("document.version.upload")}
                kinds={["Transmittal letter", "BP Form 202", "Indicative APP", "Submission acknowledgement", "Supporting document"]}
                onUpload={async (file, kind) => {
                  if (PLANNING_FROM_API) {
                    if (!file.file) return "Choose the file again.";

                    const outcome = await uploadDbmDocument(active, kind, file.file);

                    return outcome.ok ? undefined : outcome.error;
                  }

                  patchPlanningRecord<DbmPackage>(
                    "dbmPackages",
                    active.id,
                    (record) => ({ documents: [...record.documents, documentRef(newId("doc"), file.name, kind, nowIso(), sessionUser.name, { fileType: file.fileType, sizeKb: file.sizeKb, status: "pending_review" })] }),
                    actorOf(sessionUser),
                    `Uploaded ${file.name} to ${active.number}`,
                    { historyAction: `Uploaded document: ${file.name}` },
                  );
                }}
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
          </RecordLayout>
        </section>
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
