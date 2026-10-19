"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ClipboardList, GitBranch, Printer, RefreshCw } from "lucide-react";
import { AccessDenied, RequirePermission } from "@/components/access/guards";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Money, RefCode } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { Alert } from "@/components/ui/feedback";
import { Select } from "@/components/ui/form";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { TextLink } from "@/components/ui/text-link";
import { useToast } from "@/components/ui/toast";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { RecordLayout } from "@/components/workflow/record-layout";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { PLANNING_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { refreshPpmpLines } from "@/lib/api/planning-commands";
import { BP202_VIEW, PPMP_VIEW } from "@/features/planning/permissions";
import { addPlanningRecord, historyItem, patchPlanningRecord, readCollection } from "@/features/planning/store-ops";
import { LinkedRecordList, LinkedRef, NotFoundCard, PlanningStatusCard, RecordLink, SummaryRow, type LinkedItem } from "@/features/planning/ui";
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
  eligibleForOffice,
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
  // A proponent may refresh the draft plan of their own office. The Division Head refreshes the division draft and the
  // BAC Secretariat the agency-wide one; only an agency-wide user may change the agency-wide draft.
  const ownOffice = ppmp.scope === "office" && ppmp.officeId === user.officeId && can("planning.ppmp.prepare_own");
  const consolidator = can("planning.ppmp.consolidate") && (ppmp.scope !== "agency" || user.scope === "agency_wide");
  const editable = ppmp.status === "draft" && (consolidator || ownOffice);
  const proposalsById = new Map(proposals.map((proposal) => [proposal.id, proposal]));
  const staleLines = ppmp.scope !== "agency" ? ppmp.lines.filter((line) => proposalsById.get(line.proposalId)?.status !== "approved") : [];
  const sourceDivisions = consolidatedDivisionPpmps(all, ppmp.fiscalYear);
  const refreshed: PpmpLine[] =
    ppmp.scope === "office" && ppmp.officeId
      ? buildDivisionLines(ppmp.id, eligibleForOffice(proposals, ppmp.fiscalYear, ppmp.officeId))
      : ppmp.scope === "division" && ppmp.divisionId
        ? buildDivisionLines(ppmp.id, eligibleForDivision(proposals, ppmp.fiscalYear, ppmp.divisionId))
        : buildAgencyLines(ppmp.id, sourceDivisions);
  const refreshedTotal = sumAmounts(refreshed.map((line) => line.amount));
  const mooe = sumAmounts(ppmp.lines.filter((line) => line.expenseClass === "MOOE").map((line) => line.amount));
  const co = sumAmounts(ppmp.lines.filter((line) => line.expenseClass === "CO").map((line) => line.amount));
  const groupKey = (line: PpmpLine) => (ppmp.scope === "agency" ? (divisionOf(line.officeId) ?? line.officeId) : line.officeId);
  const groups = Array.from(new Set(ppmp.lines.map(groupKey))).map((key) => ({ key, amount: sumAmounts(ppmp.lines.filter((line) => groupKey(line) === key).map((line) => line.amount)), count: ppmp.lines.filter((line) => groupKey(line) === key).length }));
  const fromThis = bp202s.filter((pkg) => pkg.sourcePpmpId === ppmp.id);
  const usedByAgency = all.filter((item) => item.scope === "agency" && (item.sourcePpmpIds ?? []).includes(ppmp.id));
  const sources = (ppmp.sourcePpmpIds ?? []).map((id) => all.find((item) => item.id === id)).filter((item): item is IndicativePpmp => item !== undefined);

  async function refresh(): Promise<string | void> {
    if (ppmp?.scope === "agency" && sourceDivisions.length === 0) {
      return "No division PPMP is consolidated yet.";
    }

    if (PLANNING_FROM_API) {
      const outcome = await refreshPpmpLines(current);

      if (!outcome.ok) {
        return outcome.error;
      }

      toast.success("Lines refreshed", "The lines were rebuilt from the current sources.");

      return;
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
    if (PLANNING_FROM_API) {
      toast.info("Schedule follows the proposal", "The schedule comes from the proposal's target quarter. Change it on the proposal, then refresh the lines.");

      return;
    }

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

    if (PLANNING_FROM_API) {
      // The backend created the revision; open it.
      const revision = readCollection<IndicativePpmp>("indicativePpmps").find((item) => item.previousVersionId === current.id);

      if (revision) {
        toast.info("New draft version created", `${ppmpLabel(revision)} is open for changes.`);
        router.push(routes.indicativePpmpDetail(revision.id));
      }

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
    { key: "no", header: "#", sortValue: (line) => line.lineNo, cell: (line) => <span className="tabular-nums text-slate-500">{line.lineNo}</span> },
    {
      key: "item",
      header: "Item",
      sortValue: (line) => line.description,
      cell: (line) => (
        <div className="min-w-60 max-w-md">
          <RecordLink href={routes.proposal(line.proposalId)} muted className="text-xs">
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
    { key: "class", header: "Class", sortValue: (line) => line.expenseClass, cell: (line) => <span className="text-slate-600">{line.expenseClass}</span>, hideBelow: "md" },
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
    { key: "fund", header: "Fund source", sortValue: (line) => line.fundSource, cell: (line) => <span className="text-xs text-slate-600">{fundLabel(line.fundSource, ppmp.fiscalYear)}</span>, hideBelow: "xl" },
    { key: "amount", header: `FY ${ppmp.fiscalYear} amount`, align: "right", sortValue: (line) => Number(line.amount), cell: (line) => <Money value={line.amount} className="whitespace-nowrap font-medium text-slate-900" /> },
  ];

  const filters: TableFilter<PpmpLine>[] = [
    { key: "class", label: "Class", options: [{ value: "MOOE", label: "MOOE" }, { value: "CO", label: "CO" }], predicate: (line, value) => line.expenseClass === value },
    { key: "schedule", label: "Schedule", options: QUARTER_OPTIONS, predicate: (line, value) => line.schedule === value },
  ];

  const linked: LinkedItem[] = [
    {
      label: "Versions",
      value: versions.map((item) => (
        <LinkedRef key={item.id} href={item.id === ppmp.id ? undefined : routes.indicativePpmpDetail(item.id)} detail={`${stateMeta(ppmpWorkflow, item.status).label} · ${formatDate(item.consolidatedAt ?? item.createdAt)}`}>
          {item.id === ppmp.id ? `${ppmpLabel(item)} (this version)` : ppmpLabel(item)}
        </LinkedRef>
      )),
    },
    ...(sources.length > 0
      ? [
          {
            label: "Consolidated from",
            value: sources.map((item) => (
              <LinkedRef key={item.id} href={routes.indicativePpmpDetail(item.id)} detail={officeName(item.divisionId, true)}>
                {ppmpLabel(item)}
              </LinkedRef>
            )),
          },
        ]
      : []),
    ...(usedByAgency.length > 0
      ? [
          {
            label: "Included in",
            value: usedByAgency.map((item) => (
              <LinkedRef key={item.id} href={routes.indicativePpmpDetail(item.id)}>
                {ppmpLabel(item)}
              </LinkedRef>
            )),
          },
        ]
      : []),
    ...(fromThis.length > 0
      ? [
          {
            label: "BP202 / WFP",
            value: fromThis.map((pkg) => (
              <LinkedRef key={pkg.id} href={canAny(BP202_VIEW) ? `${routes.bp202}?fy=${pkg.fiscalYear}` : undefined} detail={`Generated ${formatDateTime(pkg.generatedAt)}`}>
                {bp202Label(pkg)}
              </LinkedRef>
            )),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={ppmpTitle(ppmp)}
        breadcrumbs={[{ label: "Planning" }, { label: "Indicative PPMP", href: routes.indicativePpmp }, { label: ppmpLabel(ppmp) }]}
        badges={<WorkflowStatusBadge workflow={ppmpWorkflow} status={ppmp.status} size="md" />}
        meta={
          <>
            <MetaItem>
              <RefCode>{ppmp.number}</RefCode>
            </MetaItem>
            <MetaItem>Version {ppmp.version}</MetaItem>
            <MetaItem>
              {ppmp.lines.length} line{ppmp.lines.length === 1 ? "" : "s"}
            </MetaItem>
            <MetaItem>
              Total <Money value={ppmp.totalAmount} className="font-medium text-slate-900" />
            </MetaItem>
          </>
        }
      />

      <RecordLayout
        actions={
          <PlanningStatusCard
            workflow={ppmpWorkflow}
            record={ppmp}
            onDone={handleDone}
            extraActions={
              <>
                {editable ? (
                  <Button variant="secondary" icon={RefreshCw} onClick={() => setConfirmRefresh(true)}>
                    Refresh lines
                  </Button>
                ) : null}
                <LinkButton href={routes.indicativePpmpPrint(ppmp.id)} variant="secondary" icon={Printer}>
                  Print PPMP form
                </LinkButton>
              </>
            }
          >
            {editable ? (
              <p className="text-sm text-slate-600">
                {ppmp.scope === "agency" ? `${sourceDivisions.length} consolidated division plan${sourceDivisions.length === 1 ? "" : "s"}` : "Approved proposals"} would give <span className="font-medium text-slate-900">{refreshed.length} lines</span> totalling{" "}
                <Money value={refreshedTotal} className="font-medium text-slate-900" />.
              </p>
            ) : null}
          </PlanningStatusCard>
        }
        aside={
          <Card title="Linked records">
            <LinkedRecordList items={linked} />
          </Card>
        }
      >
        {ppmp.status === "superseded" && newer ? (
          <Alert
            tone="neutral"
            icon={GitBranch}
            title="Superseded version"
            action={
              <TextLink href={routes.indicativePpmpDetail(newer.id)} arrow>
                Open {ppmpLabel(newer)}
              </TextLink>
            }
          >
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
          emptyDescription={ppmp.scope === "agency" ? "Refresh the lines once the division PPMPs are consolidated." : `Refresh the lines from the approved proposals of this ${ppmp.scope === "office" ? "office" : "division"}.`}
          caption="Indicative PPMP lines"
        />

        <Card title="Totals">
          <div className="grid gap-x-10 gap-y-4 sm:grid-cols-2">
            <div>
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
            </div>
            {groups.length > 0 ? (
              <div>
                <p className="py-1.5 text-[13px] font-medium text-slate-500">{ppmp.scope === "agency" ? "By division" : "By office"}</p>
                {groups.map((group) => (
                  <SummaryRow key={group.key} label={`${officeName(group.key, true)} (${group.count})`}>
                    <Money value={group.amount} />
                  </SummaryRow>
                ))}
              </div>
            ) : null}
          </div>
        </Card>

        <Card title="History">
          <HistoryTimeline history={ppmp.history} workflow={ppmpWorkflow} />
        </Card>
        {can("audit.trail.view") ? (
          <Card title="Audit events (this session)">
            <AuditTrailPanel entityType="indicativePpmps" entityId={ppmp.id} />
          </Card>
        ) : null}
      </RecordLayout>

      <ConfirmDialog
        open={confirmRefresh}
        onClose={() => setConfirmRefresh(false)}
        title="Refresh the lines?"
        message={
          ppmp.scope === "agency"
            ? "The lines are rebuilt from the latest consolidated division PPMPs."
            : `The lines are rebuilt from the currently approved proposals of this ${ppmp.scope === "office" ? "office" : "division"}. Manual schedule changes in this draft are replaced.`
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
