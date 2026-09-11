"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CalendarRange, FileSpreadsheet, Landmark, Layers, RefreshCw, Wallet } from "lucide-react";
import { FullPageLoader, RequirePermission } from "@/components/access/guards";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DescriptionList, Money } from "@/components/ui/data-display";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { HistoryTimeline } from "@/components/workflow/history";
import { routes } from "@/config/routes";
import { BP202_VIEW } from "@/features/planning/permissions";
import { addPlanningRecord, historyItem, patchPlanningRecord, readCollection } from "@/features/planning/store-ops";
import { FySwitcher, RecordLink } from "@/features/planning/ui";
import { sumAmounts } from "@/lib/decimal";
import { formatDateTime, formatMoney, formatMoneyCompact } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { useCollection } from "@/mock/hooks";
import { bp202Label, buildBp202, latestVersion, ppmpLabel, QUARTERS } from "@/mock/modules/planning/logic";
import type { Bp202Line, Bp202Package, BudgetCall, IndicativePpmp, Proposal, WfpLine } from "@/mock/modules/planning/types";
import { ppmpWorkflow } from "@/mock/modules/planning/workflows";
import { officeName } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

function Bp202Content() {
  const { user, can } = useSession();
  const searchParams = useSearchParams();
  const toast = useToast();
  const packages = useCollection<Bp202Package>("bp202Packages");
  const ppmps = useCollection<IndicativePpmp>("indicativePpmps");
  const calls = useCollection<BudgetCall>("budgetCalls");
  const [fy, setFy] = useState<string | null>(null);
  const [tab, setTab] = useState("bp202");
  const [confirming, setConfirming] = useState(false);

  if (!user) {
    return null;
  }

  const sessionUser = user;
  const years = Array.from(new Set([...calls.map((call) => call.fiscalYear), ...packages.map((pkg) => pkg.fiscalYear)])).sort((a, b) => b - a);
  const withPackages = years.filter((year) => packages.some((pkg) => pkg.fiscalYear === year));
  const requested = searchParams.get("fy");
  const activeFy = Number(fy ?? (requested && years.includes(Number(requested)) ? requested : String(withPackages[0] ?? years[0] ?? 0)));
  const versions = packages.filter((pkg) => pkg.fiscalYear === activeFy).sort((a, b) => b.version - a.version);
  const current = versions.find((pkg) => pkg.status === "generated") ?? versions[0];
  const source = latestVersion(ppmps.filter((item) => item.fiscalYear === activeFy && item.scope === "agency" && item.status === "consolidated"));
  const latestAgency = latestVersion(ppmps.filter((item) => item.fiscalYear === activeFy && item.scope === "agency"));
  const upToDate = current !== undefined && source !== undefined && current.sourcePpmpId === source.id && current.status === "generated";
  const blocked = !source ? `There is no consolidated agency-wide Indicative PPMP for FY ${activeFy} yet.` : upToDate ? `${bp202Label(current)} was already generated from ${ppmpLabel(source)}.` : null;
  const lineYears = current ? Array.from(new Set(current.bp202Lines.flatMap((line) => line.amounts.map((amount) => amount.fiscalYear)))).sort((a, b) => a - b) : [];
  const yearTotals = lineYears.map((year) => {
    const amountFor = (line: Bp202Line) => line.amounts.find((amount) => amount.fiscalYear === year)?.amount ?? "0.00";
    const lines = current?.bp202Lines ?? [];

    return {
      year,
      mooe: sumAmounts(lines.filter((line) => line.expenseClass === "MOOE").map(amountFor)),
      co: sumAmounts(lines.filter((line) => line.expenseClass === "CO").map(amountFor)),
      total: sumAmounts(lines.map(amountFor)),
      count: lines.filter((line) => line.amounts.some((amount) => amount.fiscalYear === year)).length,
    };
  });
  const laterYears = sumAmounts(yearTotals.filter((row) => row.year > activeFy).map((row) => row.total));
  const quarterTotals = QUARTERS.map((_, index) => sumAmounts((current?.wfpLines ?? []).map((line) => line.quarters[index] ?? "0")));

  function generate(): string | void {
    if (!source || blocked) {
      return blocked ?? "Nothing to generate.";
    }

    const actor = actorOf(sessionUser);
    const at = nowIso();
    const id = newId("bp202");
    const version = (versions[0]?.version ?? 0) + 1;
    const record: Bp202Package = {
      id,
      status: "generated",
      number: `BP202-${activeFy}`,
      fiscalYear: activeFy,
      version,
      sourcePpmpId: source.id,
      sourcePpmpNumber: source.number,
      sourcePpmpVersion: source.version,
      ...buildBp202(id, source, readCollection<Proposal>("proposals")),
      generatedAt: at,
      generatedByName: sessionUser.name,
      officeId: null,
      history: [historyItem(actor, at, "Generated BP202 and Work and Financial Plan", { note: `Generated from ${ppmpLabel(source)}.` })],
      createdAt: at,
      updatedAt: at,
    };

    versions
      .filter((pkg) => pkg.status === "generated")
      .forEach((pkg) => patchPlanningRecord<Bp202Package>("bp202Packages", pkg.id, { status: "superseded" }, actor, `Superseded ${bp202Label(pkg)}`, { historyAction: `Superseded by version ${version}` }));
    addPlanningRecord("bp202Packages", record, actor, `Generated ${bp202Label(record)} from ${ppmpLabel(source)}`);
    toast.success("BP202 and WFP generated", `${bp202Label(record)} from ${ppmpLabel(source)}.`);
  }

  const bp202Columns: Column<Bp202Line>[] = [
    { key: "no", header: "#", sortValue: (line) => line.lineNo, cell: (line) => <span className="tabular-nums text-slate-400">{line.lineNo}</span> },
    {
      key: "item",
      header: "Project",
      sortValue: (line) => line.description,
      cell: (line) => (
        <div className="min-w-56 max-w-sm">
          <RecordLink href={routes.proposal(line.proposalId)} className="font-mono text-xs">
            {line.proposalNo}
          </RecordLink>
          <p className="font-medium text-slate-900">{line.description}</p>
          <p className="text-xs text-slate-500">
            {officeName(line.officeId, true)} · {line.category}
          </p>
        </div>
      ),
    },
    {
      key: "class",
      header: "Class",
      sortValue: (line) => line.expenseClass,
      cell: (line) => (
        <div className="flex flex-col items-start gap-1">
          <Badge tone={line.expenseClass === "CO" ? "violet" : "info"}>{line.expenseClass}</Badge>
          {line.requiresMyca ? <Badge tone="warning">MYCA</Badge> : null}
        </div>
      ),
    },
    ...lineYears.map<Column<Bp202Line>>((year) => ({
      key: `fy-${year}`,
      header: `FY ${year}`,
      align: "right",
      sortValue: (line) => Number(line.amounts.find((amount) => amount.fiscalYear === year)?.amount ?? 0),
      cell: (line) => {
        const amount = line.amounts.find((item) => item.fiscalYear === year)?.amount;

        return amount ? <Money value={amount} className="whitespace-nowrap" /> : <span className="text-slate-300">—</span>;
      },
    })),
  ];

  const wfpColumns: Column<WfpLine>[] = [
    { key: "no", header: "#", sortValue: (line) => line.lineNo, cell: (line) => <span className="tabular-nums text-slate-400">{line.lineNo}</span> },
    {
      key: "item",
      header: "Project and physical targets",
      sortValue: (line) => line.description,
      cell: (line) => (
        <div className="min-w-56 max-w-sm">
          <RecordLink href={routes.proposal(line.proposalId)} className="font-mono text-xs">
            {line.proposalNo}
          </RecordLink>
          <p className="font-medium text-slate-900">{line.description}</p>
          <p className="line-clamp-2 text-xs text-slate-500">{line.physicalTargets}</p>
        </div>
      ),
    },
    ...QUARTERS.map<Column<WfpLine>>((quarter, index) => ({
      key: quarter,
      header: quarter,
      align: "right",
      sortValue: (line) => Number(line.quarters[index] ?? 0),
      cell: (line) => (Number(line.quarters[index] ?? 0) === 0 ? <span className="text-slate-300">—</span> : <Money value={line.quarters[index]} className="whitespace-nowrap" />),
    })),
    { key: "total", header: "Total", align: "right", sortValue: (line) => Number(line.total), cell: (line) => <Money value={line.total} className="whitespace-nowrap font-medium text-slate-900" /> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="BP202 and Work and Financial Plan"
        description="The agency budget proposal (BP Form 202) and the quarterly Work and Financial Plan, generated from the consolidated agency-wide Indicative PPMP."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Planning" }, { label: "BP202 / WFP" }]}
        actions={
          can("planning.bp202.generate") ? (
            <Button icon={RefreshCw} onClick={() => setConfirming(true)} disabled={blocked !== null} title={blocked ?? undefined}>
              Generate from {source ? ppmpLabel(source) : "the agency PPMP"}
            </Button>
          ) : undefined
        }
      />

      <FySwitcher years={years} value={String(activeFy)} onChange={setFy} />

      {latestAgency && latestAgency.status === "draft" ? (
        <Alert tone="info" title={`${ppmpLabel(latestAgency)} is being prepared`}>
          Generate the BP202 again after the new agency-wide version is consolidated.
        </Alert>
      ) : null}
      {current && source && current.sourcePpmpId !== source.id ? (
        <Alert tone="warning" title="A newer consolidated PPMP exists">
          {bp202Label(current)} was generated from {current.sourcePpmpNumber} · v{current.sourcePpmpVersion}. Generate again from {ppmpLabel(source)} before the DBM package is prepared.
        </Alert>
      ) : null}

      {!current ? (
        <Card>
          <EmptyState
            icon={FileSpreadsheet}
            title={`No BP202 for FY ${activeFy} yet`}
            description={blocked ?? `Generate it from ${source ? ppmpLabel(source) : "the consolidated agency PPMP"}.`}
            action={
              can("planning.bp202.generate") && !blocked ? (
                <Button icon={RefreshCw} onClick={() => setConfirming(true)}>
                  Generate BP202 and WFP
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label={`FY ${activeFy} total`} value={formatMoneyCompact(current.totals.total)} icon={Wallet} tone="brand" hint={formatMoney(current.totals.total)} />
            <StatCard label="Maintenance and Other Operating Expenses" value={formatMoneyCompact(current.totals.mooe)} icon={Layers} tone="info" hint={`${current.bp202Lines.filter((line) => line.expenseClass === "MOOE").length} lines`} />
            <StatCard label="Capital Outlay" value={formatMoneyCompact(current.totals.co)} icon={Landmark} tone="violet" hint={`${current.bp202Lines.filter((line) => line.expenseClass === "CO").length} lines`} />
            <StatCard label="Later-year commitments" value={formatMoneyCompact(laterYears)} icon={CalendarRange} tone="warning" hint="Multi-year projects after this year" />
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="min-w-0 space-y-6 lg:col-span-2">
              <Card title="Totals per fiscal year" description="Every year a line is charged to, including the later years of multi-year projects." padded={false}>
                <div className="overflow-x-auto scroll-thin">
                  <table className="min-w-full divide-y divide-slate-100 text-sm">
                    <thead className="bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <tr>
                        <th scope="col" className="px-4 py-2.5 text-left">Fiscal year</th>
                        <th scope="col" className="px-4 py-2.5 text-right">Lines</th>
                        <th scope="col" className="px-4 py-2.5 text-right">MOOE</th>
                        <th scope="col" className="px-4 py-2.5 text-right">CO</th>
                        <th scope="col" className="px-4 py-2.5 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {yearTotals.map((row) => (
                        <tr key={row.year} className={row.year === activeFy ? "bg-brand-50/40" : undefined}>
                          <td className="px-4 py-2.5 font-medium text-slate-800">
                            FY {row.year}
                            {row.year === activeFy ? <span className="ml-2 text-xs font-normal text-slate-500">budget year</span> : null}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">{row.count}</td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">{formatMoney(row.mooe)}</td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">{formatMoney(row.co)}</td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-right font-semibold tabular-nums text-slate-900">{formatMoney(row.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              <Tabs
                tabs={[
                  { id: "bp202", label: "BP202 lines", count: current.bp202Lines.length },
                  { id: "wfp", label: "Work and Financial Plan", count: current.wfpLines.length },
                  { id: "history", label: "History" },
                ]}
                value={tab}
                onChange={setTab}
              />

              {tab === "bp202" ? (
                <DataTable
                  rows={current.bp202Lines}
                  columns={bp202Columns}
                  rowKey={(line) => line.id}
                  searchText={(line) => `${line.proposalNo} ${line.description} ${officeName(line.officeId)} ${line.category}`}
                  searchPlaceholder="Search BP202 lines…"
                  filters={[{ key: "class", label: "Class", options: [{ value: "MOOE", label: "MOOE" }, { value: "CO", label: "CO" }], predicate: (line, value) => line.expenseClass === value }]}
                  initialSort={{ key: "no", direction: "asc" }}
                  pageSize={15}
                  emptyTitle="No BP202 lines"
                  caption="BP202 lines"
                />
              ) : null}

              {tab === "wfp" ? (
                <div className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-4">
                    {QUARTERS.map((quarter, index) => (
                      <div key={quarter} className="rounded-lg border border-slate-200 bg-white px-4 py-3">
                        <p className="text-xs font-medium text-slate-500">{quarter} obligations</p>
                        <p className="mt-0.5 font-semibold tabular-nums text-slate-900">{formatMoney(quarterTotals[index])}</p>
                      </div>
                    ))}
                  </div>
                  <DataTable
                    rows={current.wfpLines}
                    columns={wfpColumns}
                    rowKey={(line) => line.id}
                    searchText={(line) => `${line.proposalNo} ${line.description} ${line.physicalTargets}`}
                    searchPlaceholder="Search WFP lines…"
                    initialSort={{ key: "no", direction: "asc" }}
                    pageSize={15}
                    emptyTitle="No WFP lines"
                    caption="Work and Financial Plan"
                  />
                </div>
              ) : null}

              {tab === "history" ? (
                <Card title={`History of ${bp202Label(current)}`}>
                  <HistoryTimeline history={current.history} />
                </Card>
              ) : null}
            </div>

            <div className="space-y-6">
              <Card title="Package">
                <DescriptionList
                  columns={1}
                  items={[
                    { label: "Reference", value: bp202Label(current) },
                    { label: "Status", value: <StatusBadge label={current.status === "generated" ? "Current" : "Superseded"} tone={current.status === "generated" ? "success" : "neutral"} /> },
                    {
                      label: "Generated from",
                      value: <RecordLink href={routes.indicativePpmpDetail(current.sourcePpmpId)}>{`${current.sourcePpmpNumber} · v${current.sourcePpmpVersion}`}</RecordLink>,
                      hint: source && source.id === current.sourcePpmpId ? `Consolidated agency-wide plan · ${stateMeta(ppmpWorkflow, source.status).label}` : undefined,
                    },
                    { label: "Generated", value: formatDateTime(current.generatedAt), hint: current.generatedByName },
                  ]}
                />
              </Card>

              <Card title="Versions">
                <ul className="space-y-2 text-sm">
                  {versions.map((pkg) => (
                    <li key={pkg.id} className="flex items-center justify-between gap-3">
                      <span className="text-slate-800">
                        {bp202Label(pkg)}
                        <span className="block text-xs text-slate-500">
                          from {pkg.sourcePpmpNumber} · v{pkg.sourcePpmpVersion}
                        </span>
                      </span>
                      <StatusBadge label={pkg.status === "generated" ? "Current" : "Superseded"} tone={pkg.status === "generated" ? "success" : "neutral"} />
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          </div>
        </>
      )}

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Generate the BP202 and WFP?"
        message={
          source
            ? `A new version is generated from ${ppmpLabel(source)} (${formatMoney(source.totalAmount)}). ${current ? `${bp202Label(current)} will be kept as superseded.` : ""}`
            : undefined
        }
        confirmLabel="Generate"
        onConfirm={() => generate()}
      />
    </div>
  );
}

export default function Bp202Page() {
  return (
    <RequirePermission anyOf={BP202_VIEW}>
      <Suspense fallback={<FullPageLoader />}>
        <Bp202Content />
      </Suspense>
    </RequirePermission>
  );
}
