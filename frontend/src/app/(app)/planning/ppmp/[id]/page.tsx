"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ClipboardList, GitBranch, Hash, Layers, RefreshCw, Wallet } from "lucide-react";
import { AccessDenied, RequirePermission } from "@/components/access/guards";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Money } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { Alert } from "@/components/ui/feedback";
import { Select } from "@/components/ui/form";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { useToast } from "@/components/ui/toast";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { BP202_VIEW, PPMP_VIEW } from "@/features/planning/permissions";
import { addPlanningRecord, historyItem, patchPlanningRecord, readCollection } from "@/features/planning/store-ops";
import { FyBadge, NotFoundCard, PlanningStatusCard, RecordLink, SummaryRow } from "@/features/planning/ui";
import { sumAmounts } from "@/lib/decimal";
import { formatDate, formatDateTime, formatMoney, formatNumber } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { useCollection, useRecord } from "@/mock/hooks";
import {
  bp202Label,
  buildAgencyLines,
  buildDivisionLines,
  consolidatedDivisionPpmps,
  divisionOf,
  eligibleForDivision,
  fundLabel,
  ppmpLabel,
  ppmpTitle,
  QUARTER_LABELS,
  QUARTERS,
} from "@/mock/modules/planning/logic";
import type { Bp202Package, IndicativePpmp, PpmpLine, Proposal, Quarter } from "@/mock/modules/planning/types";
import { ppmpWorkflow } from "@/mock/modules/planning/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

const QUARTER_OPTIONS = QUARTERS.map((quarter) => ({ value: quarter, label: quarter }));

function PpmpDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { user, can, canAny } = useSession();
  const ppmp = useRecord<IndicativePpmp>("indicativePpmps", params.id);
  const all = useCollection<IndicativePpmp>("indicativePpmps");
  const proposals = useCollection<Proposal>("proposals");
  const bp202s = useCollection<Bp202Package>("bp202Packages");
  const [confirmRefresh, setConfirmRefresh] = useState(false);

  if (!user) {
    return null;
  }

  if (!ppmp) {
    return <NotFoundCard title="Indicative PPMP not found" description="There is no Indicative PPMP version with this reference." href={routes.indicativePpmp} label="Back to Indicative PPMP" icon={ClipboardList} />;
  }

  if (!canSeeOffice(user, ppmp.officeId)) {
    return <AccessDenied title="This Indicative PPMP is outside your office scope" />;
  }

  const current = ppmp;
  const sessionUser = user;
  const versions = all.filter((item) => item.fiscalYear === ppmp.fiscalYear && item.scope === ppmp.scope && item.divisionId === ppmp.divisionId).sort((a, b) => b.version - a.version);
  const newer = versions.find((item) => item.previousVersionId === ppmp.id);
  const editable = ppmp.status === "draft" && can("planning.ppmp.consolidate");
  const proposalsById = new Map(proposals.map((proposal) => [proposal.id, proposal]));
  const staleLines = ppmp.scope === "division" ? ppmp.lines.filter((line) => proposalsById.get(line.proposalId)?.status !== "approved") : [];
  const sourceDivisions = consolidatedDivisionPpmps(all, ppmp.fiscalYear);
  const refreshed: PpmpLine[] =
    ppmp.scope === "division" && ppmp.divisionId ? buildDivisionLines(ppmp.id, eligibleForDivision(proposals, ppmp.fiscalYear, ppmp.divisionId)) : buildAgencyLines(ppmp.id, sourceDivisions);
  const refreshedTotal = sumAmounts(refreshed.map((line) => line.amount));
  const mooe = sumAmounts(ppmp.lines.filter((line) => line.expenseClass === "MOOE").map((line) => line.amount));
  const co = sumAmounts(ppmp.lines.filter((line) => line.expenseClass === "CO").map((line) => line.amount));
  const groupKey = (line: PpmpLine) => (ppmp.scope === "agency" ? (divisionOf(line.officeId) ?? line.officeId) : line.officeId);
  const groups = Array.from(new Set(ppmp.lines.map(groupKey))).map((key) => ({ key, amount: sumAmounts(ppmp.lines.filter((line) => groupKey(line) === key).map((line) => line.amount)), count: ppmp.lines.filter((line) => groupKey(line) === key).length }));
  const fromThis = bp202s.filter((pkg) => pkg.sourcePpmpId === ppmp.id);
  const usedByAgency = all.filter((item) => item.scope === "agency" && (item.sourcePpmpIds ?? []).includes(ppmp.id));
  const sources = (ppmp.sourcePpmpIds ?? []).map((id) => all.find((item) => item.id === id)).filter((item): item is IndicativePpmp => item !== undefined);

  function refresh(): string | void {
    if (ppmp?.scope === "agency" && sourceDivisions.length === 0) {
      return "No division PPMP is consolidated yet.";
    }

    patchPlanningRecord<IndicativePpmp>(
      "indicativePpmps",
      current.id,
      { lines: refreshed, totalAmount: refreshedTotal, sourcePpmpIds: current.scope === "agency" ? sourceDivisions.map((item) => item.id) : current.sourcePpmpIds },
      actorOf(sessionUser),
      `Refreshed the lines of ${ppmpLabel(current)}`,
      { historyAction: current.scope === "agency" ? "Refreshed lines from the consolidated division PPMPs" : "Refreshed lines from approved proposals" },
    );
    toast.success("Lines refreshed", `${refreshed.length} line${refreshed.length === 1 ? "" : "s"} totalling ${formatMoney(refreshedTotal)}.`);
  }

  function reschedule(line: PpmpLine, quarter: Quarter) {
    patchPlanningRecord<IndicativePpmp>(
      "indicativePpmps",
      current.id,
      (record) => ({ lines: record.lines.map((item) => (item.id === line.id ? { ...item, schedule: quarter } : item)) }),
      actorOf(sessionUser),
      `Changed the schedule of line ${line.lineNo} (${line.proposalNo}) to ${quarter} in ${ppmpLabel(current)}`,
      { historyAction: `Line ${line.lineNo} (${line.proposalNo}) rescheduled to ${quarter}` },
    );
  }

  function handleDone(toStatus: string) {
    if (toStatus !== "superseded") {
      return;
    }

    const fresh = readCollection<IndicativePpmp>("indicativePpmps").find((item) => item.id === current.id);

    if (!fresh) {
      return;
    }

    const reason = [...fresh.history].reverse().find((entry) => entry.actionCode === "revise")?.reason ?? "";
    const at = nowIso();
    const actor = actorOf(sessionUser);
    const nextId = newId("ippmp");
    const next: IndicativePpmp = {
      ...fresh,
      id: nextId,
      status: "draft",
      version: Math.max(fresh.version, ...versions.map((item) => item.version)) + 1,
      previousVersionId: fresh.id,
      revisionReason: reason,
      lines: fresh.lines.map((line, index) => ({ ...line, id: `${nextId}-l${index + 1}` })),
      consolidatedAt: undefined,
      consolidatedByName: undefined,
      supersededAt: undefined,
      createdByName: sessionUser.name,
      history: [historyItem(actor, at, "Created controlled revision", { toStatus: "draft", note: `Revision of v${fresh.version}: ${reason}` })],
      createdAt: at,
      updatedAt: at,
    };

    addPlanningRecord("indicativePpmps", next, actor, `Created ${ppmpLabel(next)} as a revision of v${fresh.version}`);
    toast.info("New draft version created", `${ppmpLabel(next)} is open for changes.`);
    router.push(routes.indicativePpmpDetail(nextId));
  }

  const columns: Column<PpmpLine>[] = [
    { key: "no", header: "#", sortValue: (line) => line.lineNo, cell: (line) => <span className="tabular-nums text-slate-400">{line.lineNo}</span> },
    {
      key: "item",
      header: "Item",
      sortValue: (line) => line.description,
      cell: (line) => (
        <div className="min-w-60 max-w-md">
          <RecordLink href={routes.proposal(line.proposalId)} className="font-mono text-xs">
            {line.proposalNo}
          </RecordLink>
          <p className="font-medium text-slate-900">{line.description}</p>
          <p className="text-xs text-slate-500">
            {officeName(line.officeId, true)} · {line.category}
            {line.requiresMyca ? " · MYCA" : ""}
          </p>
        </div>
      ),
    },
    { key: "class", header: "Class", sortValue: (line) => line.expenseClass, cell: (line) => <Badge tone={line.expenseClass === "CO" ? "violet" : "info"}>{line.expenseClass}</Badge>, hideBelow: "md" },
    {
      key: "qty",
      header: "Quantity",
      align: "right",
      sortValue: (line) => line.quantity,
      cell: (line) => (
        <span className="whitespace-nowrap tabular-nums text-slate-700">
          {formatNumber(line.quantity)} {line.unit}
        </span>
      ),
      hideBelow: "lg",
    },
    {
      key: "schedule",
      header: "Schedule",
      sortValue: (line) => line.schedule,
      cell: (line) =>
        editable ? (
          <Select aria-label={`Schedule of line ${line.lineNo}`} value={line.schedule} options={QUARTER_OPTIONS} className="w-20 py-1" onChange={(event) => reschedule(line, event.target.value as Quarter)} />
        ) : (
          <span title={QUARTER_LABELS[line.schedule]} className="tabular-nums text-slate-700">
            {line.schedule}
          </span>
        ),
    },
    { key: "fund", header: "Fund source", sortValue: (line) => line.fundSource, cell: (line) => <span className="text-xs text-slate-600">{fundLabel(line.fundSource, ppmp.fiscalYear)}</span>, hideBelow: "lg" },
    { key: "amount", header: `FY ${ppmp.fiscalYear} amount`, align: "right", sortValue: (line) => Number(line.amount), cell: (line) => <Money value={line.amount} className="whitespace-nowrap font-medium text-slate-900" /> },
  ];

  const filters: TableFilter<PpmpLine>[] = [
    { key: "class", label: "Class", options: [{ value: "MOOE", label: "MOOE" }, { value: "CO", label: "CO" }], predicate: (line, value) => line.expenseClass === value },
    { key: "schedule", label: "Schedule", options: QUARTER_OPTIONS, predicate: (line, value) => line.schedule === value },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={ppmpTitle(ppmp)}
        breadcrumbs={[{ label: "Planning" }, { label: "Indicative PPMP", href: routes.indicativePpmp }, { label: ppmpLabel(ppmp) }]}
        badges={
          <>
            <WorkflowStatusBadge workflow={ppmpWorkflow} status={ppmp.status} size="md" />
            <FyBadge fy={ppmp.fiscalYear} />
            <Badge tone="neutral">Version {ppmp.version}</Badge>
          </>
        }
        meta={
          <>
            <MetaItem icon={Hash}>{ppmp.number}</MetaItem>
            <MetaItem icon={Layers}>{ppmp.scope === "agency" ? "Agency-wide" : officeName(ppmp.divisionId)}</MetaItem>
            <MetaItem icon={ClipboardList}>
              {ppmp.lines.length} line{ppmp.lines.length === 1 ? "" : "s"}
            </MetaItem>
            <MetaItem icon={Wallet}>
              <Money value={ppmp.totalAmount} className="font-medium text-slate-800" />
            </MetaItem>
          </>
        }
      />

      {ppmp.status === "superseded" && newer ? (
        <Alert tone="neutral" icon={GitBranch} title="Superseded version" action={<RecordLink href={routes.indicativePpmpDetail(newer.id)}>Open {ppmpLabel(newer)}</RecordLink>}>
          This version is kept unchanged for the record. {ppmpLabel(newer)} replaced it{newer.revisionReason ? `: ${newer.revisionReason}` : "."}
        </Alert>
      ) : null}
      {ppmp.revisionReason && ppmp.status !== "superseded" ? (
        <Alert tone="info" icon={GitBranch} title={`Revision of version ${ppmp.version - 1}`}>
          {ppmp.revisionReason}
        </Alert>
      ) : null}
      {staleLines.length > 0 && ppmp.status === "draft" ? (
        <Alert tone="warning" title="Some lines are out of date">
          {staleLines.map((line) => line.proposalNo).join(", ")} {staleLines.length === 1 ? "is" : "are"} no longer approved. Refresh the lines before consolidating.
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <DataTable
            rows={ppmp.lines}
            columns={columns}
            rowKey={(line) => line.id}
            searchText={(line) => `${line.proposalNo} ${line.description} ${officeName(line.officeId)} ${line.category}`}
            searchPlaceholder="Search lines…"
            filters={filters}
            initialSort={{ key: "no", direction: "asc" }}
            pageSize={15}
            emptyTitle="No lines yet"
            emptyDescription={ppmp.scope === "agency" ? "Refresh the lines once the division PPMPs are consolidated." : "Refresh the lines from the approved proposals of this division."}
            toolbar={
              <span className="text-xs text-slate-500">
                Total <Money value={ppmp.totalAmount} className="font-semibold text-slate-900" />
              </span>
            }
            caption="Indicative PPMP lines"
          />

          <Card title="History">
            <HistoryTimeline history={ppmp.history} workflow={ppmpWorkflow} />
          </Card>
          {can("audit.trail.view") ? (
            <Card title="Audit events (this session)">
              <AuditTrailPanel entityType="indicativePpmps" entityId={ppmp.id} />
            </Card>
          ) : null}
        </div>

        <div className="space-y-6">
          <PlanningStatusCard workflow={ppmpWorkflow} record={ppmp} onDone={handleDone}>
            {editable ? (
              <div className="space-y-2 rounded-lg border border-slate-200 p-3">
                <p className="text-sm text-slate-600">
                  {ppmp.scope === "agency" ? `${sourceDivisions.length} consolidated division plan${sourceDivisions.length === 1 ? "" : "s"}` : "Approved proposals"} would give <span className="font-medium text-slate-900">{refreshed.length} lines</span> totalling{" "}
                  <Money value={refreshedTotal} className="font-medium text-slate-900" />.
                </p>
                <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => setConfirmRefresh(true)}>
                  Refresh lines
                </Button>
              </div>
            ) : null}
          </PlanningStatusCard>

          <Card title="Totals">
            <SummaryRow label="Maintenance and Other Operating Expenses">
              <Money value={mooe} />
            </SummaryRow>
            <SummaryRow label="Capital Outlay">
              <Money value={co} />
            </SummaryRow>
            <div className="border-t border-slate-100">
              <SummaryRow label={`Total FY ${ppmp.fiscalYear}`} strong>
                <Money value={ppmp.totalAmount} />
              </SummaryRow>
            </div>
            {groups.length > 0 ? (
              <div className="mt-3 border-t border-slate-100 pt-3">
                <p className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">{ppmp.scope === "agency" ? "By division" : "By office"}</p>
                {groups.map((group) => (
                  <SummaryRow key={group.key} label={`${officeName(group.key, true)} (${group.count})`}>
                    <Money value={group.amount} />
                  </SummaryRow>
                ))}
              </div>
            ) : null}
          </Card>

          <Card title="Versions">
            <ul className="space-y-2 text-sm">
              {versions.map((item) => {
                const meta = stateMeta(ppmpWorkflow, item.status);

                return (
                  <li key={item.id} className="flex items-center justify-between gap-3">
                    {item.id === ppmp.id ? <span className="font-medium text-slate-900">{ppmpLabel(item)} (this version)</span> : <RecordLink href={routes.indicativePpmpDetail(item.id)}>{ppmpLabel(item)}</RecordLink>}
                    <span className="flex items-center gap-2">
                      <span className="text-xs text-slate-500">{formatDate(item.consolidatedAt ?? item.createdAt)}</span>
                      <StatusBadge label={meta.label} tone={meta.tone} />
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>

          {sources.length > 0 || usedByAgency.length > 0 || fromThis.length > 0 ? (
            <Card title="Related plans">
              <ul className="space-y-3 text-sm">
                {sources.length > 0 ? (
                  <li>
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Consolidated from</p>
                    {sources.map((item) => (
                      <p key={item.id}>
                        <RecordLink href={routes.indicativePpmpDetail(item.id)}>{ppmpLabel(item)}</RecordLink> <span className="text-xs text-slate-500">{officeName(item.divisionId, true)}</span>
                      </p>
                    ))}
                  </li>
                ) : null}
                {usedByAgency.length > 0 ? (
                  <li>
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Included in</p>
                    {usedByAgency.map((item) => (
                      <p key={item.id}>
                        <RecordLink href={routes.indicativePpmpDetail(item.id)}>{ppmpLabel(item)}</RecordLink>
                      </p>
                    ))}
                  </li>
                ) : null}
                {fromThis.length > 0 ? (
                  <li>
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-500">BP202 / WFP generated from this version</p>
                    {fromThis.map((pkg) =>
                      canAny(BP202_VIEW) ? (
                        <p key={pkg.id}>
                          <RecordLink href={`${routes.bp202}?fy=${pkg.fiscalYear}`}>{bp202Label(pkg)}</RecordLink> <span className="text-xs text-slate-500">{formatDateTime(pkg.generatedAt)}</span>
                        </p>
                      ) : (
                        <p key={pkg.id}>{bp202Label(pkg)}</p>
                      ),
                    )}
                  </li>
                ) : null}
              </ul>
            </Card>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={confirmRefresh}
        onClose={() => setConfirmRefresh(false)}
        title="Refresh the lines?"
        message={
          ppmp.scope === "agency"
            ? "The lines are rebuilt from the latest consolidated division PPMPs."
            : "The lines are rebuilt from the currently approved proposals of this division. Manual schedule changes in this draft are replaced."
        }
        confirmLabel="Refresh lines"
        onConfirm={() => refresh()}
      />
    </div>
  );
}

export default function IndicativePpmpDetailPage() {
  return (
    <RequirePermission anyOf={PPMP_VIEW}>
      <PpmpDetailContent />
    </RequirePermission>
  );
}
