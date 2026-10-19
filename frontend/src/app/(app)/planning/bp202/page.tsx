"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { FileSpreadsheet, Printer, RefreshCw } from "lucide-react";
import { FullPageLoader, RequirePermission } from "@/components/access/guards";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DescriptionList, Money, RefCode } from "@/components/ui/data-display";
import { DataTable, TH_CLASS, THEAD_CLASS, type Column } from "@/components/ui/data-table";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { HistoryTimeline } from "@/components/workflow/history";
import { PLANNING_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { generateBp202 } from "@/lib/api/planning-commands";
import { BP202_VIEW } from "@/features/planning/permissions";
import { addPlanningRecord, historyItem, patchPlanningRecord, readCollection } from "@/features/planning/store-ops";
import { Bp202Form, WfpForm, wfpGroupOf, type WfpFormGroup } from "@/features/planning/official-forms";
import { FySwitcher, RecordLink } from "@/features/planning/ui";
import { cn } from "@/lib/cn";
import { sumAmounts } from "@/lib/decimal";
import { formatDateTime, formatMoney, formatMoneyCompact } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { useCollection } from "@/mock/hooks";
import { bp202Label, buildBp202, firstRanks, latestVersion, ppmpLabel, QUARTERS } from "@/mock/modules/planning/logic";
import type { Bp202Line, Bp202Package, BudgetCall, IndicativePpmp, Proposal, RankingRound, WfpLine } from "@/mock/modules/planning/types";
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
  const proposals = useCollection<Proposal>("proposals");
  const rounds = useCollection<RankingRound>("rankingRounds");
  const [fy, setFy] = useState<string | null>(null);
  const [tab, setTab] = useState("bp202");
  const [profileId, setProfileId] = useState("");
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
  const proposalsById = new Map(proposals.map((proposal) => [proposal.id, proposal]));
  const ranks = firstRanks(rounds, activeFy);
  // The consolidated Work and Financial Plan: one Key Result Area per office, one program item per project.
  const wfpGroups: WfpFormGroup[] = (current?.wfpLines ?? []).flatMap((line, index) => {
    const proposal = proposalsById.get(line.proposalId);

    return proposal ? [{ ...wfpGroupOf(proposal, index === 0 ? "Key Result Area 1" : ""), programItem: `${index + 1}. ${line.description}` }] : [];
  });
  const profileLines = (current?.bp202Lines ?? []).filter((line) => proposalsById.has(line.proposalId));
  const profileLine = profileLines.find((line) => line.id === profileId) ?? profileLines[0];
  const profileProposal = profileLine ? proposalsById.get(profileLine.proposalId) : undefined;

  async function generate(): Promise<string | void> {
    if (!source || blocked) {
      return blocked ?? "Nothing to generate.";
    }

    if (PLANNING_FROM_API) {
      const outcome = await generateBp202(source.budgetCallId);

      if (!outcome.ok) {
        return outcome.error;
      }

      toast.success("BP202 and WFP generated", `From ${ppmpLabel(source)}.`);

      return;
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
    { key: "no", header: "#", sortValue: (line) => line.lineNo, cell: (line) => <span className="tabular-nums text-slate-500">{line.lineNo}</span> },
    {
      key: "item",
      header: "Project",
      sortValue: (line) => line.description,
      cell: (line) => (
        <div className="min-w-56 max-w-sm">
          <RecordLink href={routes.proposal(line.proposalId)} muted className="text-xs">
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
        <div className="flex flex-col items-start gap-0.5 text-slate-600">
          <span>{line.expenseClass}</span>
          {line.requiresMyca ? <span className="text-xs text-slate-500">MYCA</span> : null}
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
    { key: "no", header: "#", sortValue: (line) => line.lineNo, cell: (line) => <span className="tabular-nums text-slate-500">{line.lineNo}</span> },
    {
      key: "item",
      header: "Project and physical targets",
      sortValue: (line) => line.description,
      cell: (line) => (
        <div className="min-w-56 max-w-sm">
          <RecordLink href={routes.proposal(line.proposalId)} muted className="text-xs">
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
      <div className="space-y-6 print:hidden">
      <PageHeader
        title="BP202 and Work and Financial Plan"
        description="BP Form 202 and the quarterly Work and Financial Plan, generated from the agency-wide Indicative PPMP."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Planning" }, { label: "BP202 / WFP" }]}
        actions={
          <>
            {current ? (
              <Button variant="secondary" icon={Printer} onClick={() => window.print()}>
                Print {tab === "wfp" ? "WFP form" : "BP Form 202"}
              </Button>
            ) : null}
            {can("planning.bp202.generate") ? (
              <Button icon={RefreshCw} onClick={() => setConfirming(true)} disabled={blocked !== null} title={blocked ?? undefined}>
                Generate from {source ? ppmpLabel(source) : "the agency PPMP"}
              </Button>
            ) : null}
          </>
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
            <StatCard label={`FY ${activeFy} total`} value={formatMoneyCompact(current.totals.total)} tone="neutral" hint={formatMoney(current.totals.total)} />
            <StatCard label="Maintenance and Other Operating Expenses" value={formatMoneyCompact(current.totals.mooe)} tone="neutral" hint={`${current.bp202Lines.filter((line) => line.expenseClass === "MOOE").length} lines`} />
            <StatCard label="Capital Outlay" value={formatMoneyCompact(current.totals.co)} tone="neutral" hint={`${current.bp202Lines.filter((line) => line.expenseClass === "CO").length} lines`} />
            <StatCard label="Later-year commitments" value={formatMoneyCompact(laterYears)} tone="neutral" hint="Multi-year projects after this year" />
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="min-w-0 space-y-6 lg:col-span-2">
              <Card title="Totals per fiscal year" description="Every year a line is charged to, including the later years of multi-year projects." padded={false}>
                <div className="overflow-x-auto scroll-thin">
                  <table className="min-w-full divide-y divide-slate-100 text-sm">
                    <thead className={THEAD_CLASS}>
                      <tr>
                        <th scope="col" className={cn(TH_CLASS, "text-left")}>
                          Fiscal year
                        </th>
                        <th scope="col" className={cn(TH_CLASS, "text-right")}>
                          Lines
                        </th>
                        <th scope="col" className={cn(TH_CLASS, "text-right")}>
                          MOOE
                        </th>
                        <th scope="col" className={cn(TH_CLASS, "text-right")}>
                          CO
                        </th>
                        <th scope="col" className={cn(TH_CLASS, "text-right")}>
                          Total
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {yearTotals.map((row) => (
                        <tr key={row.year}>
                          <td className="whitespace-nowrap px-4 py-2.5 font-medium text-slate-800">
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

              {tab === "bp202" && profileLine && profileProposal ? (
                <Card
                  title="BP Form 202 — Profile for Locally-Funded Projects"
                  description="One profile per project, in the form's layout. Print produces every profile."
                  padded={false}
                >
                  <div className="border-b border-slate-100 px-4 py-3">
                    <Select aria-label="Project profile" className="max-w-xl py-1.5" value={profileLine.id} options={profileLines.map((line) => ({ value: line.id, label: `${line.proposalNo} — ${line.description}` }))} onChange={(event) => setProfileId(event.target.value)} />
                  </div>
                  <div className="overflow-x-auto p-4">
                    <Bp202Form proposal={profileProposal} fiscalYear={activeFy} rank={ranks.get(profileProposal.id)} generatedAt={current.generatedAt} />
                  </div>
                </Card>
              ) : null}

              {tab === "wfp" ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4">
                    {QUARTERS.map((quarter, index) => (
                      <StatCard key={quarter} label={`${quarter} obligations`} value={formatMoney(quarterTotals[index])} tone="neutral" />
                    ))}
                  </div>
                  <div className="overflow-x-auto scroll-thin">
                    <WfpForm header={{ proponent: "Bicol Regional Hospital and Medical Center", fiscalYear: activeFy, overallObjective: `Consolidated Work and Financial Plan for FY ${activeFy}, generated from ${current.sourcePpmpNumber} · v${current.sourcePpmpVersion}.`, planLevel: "Draft Budget" }} groups={wfpGroups} preparedBy={{ name: current.generatedByName, title: "Budget Officer", date: current.generatedAt }} />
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
                    { label: "Reference", value: <RefCode className="font-medium">{bp202Label(current)}</RefCode>, hint: current.status === "generated" ? "Current version" : "Superseded" },
                    {
                      label: "Generated from",
                      value: <RecordLink href={routes.indicativePpmpDetail(current.sourcePpmpId)}>{`${current.sourcePpmpNumber} · v${current.sourcePpmpVersion}`}</RecordLink>,
                      hint: source && source.id === current.sourcePpmpId ? `Consolidated agency-wide plan · ${stateMeta(ppmpWorkflow, source.status).label}` : undefined,
                    },
                    { label: "Generated", value: formatDateTime(current.generatedAt), hint: current.generatedByName },
                  ]}
                />
                {versions.length > 1 ? (
                  <div className="mt-5 border-t border-slate-100 pt-4">
                    <p className="text-[13px] text-slate-500">Versions</p>
                    <ul className="mt-2 divide-y divide-slate-100 text-sm">
                      {versions.map((pkg) => (
                        <li key={pkg.id} className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0">
                          <span className="min-w-0">
                            <span className="block font-medium tabular-nums text-slate-900">{bp202Label(pkg)}</span>
                            <span className="block text-xs tabular-nums text-slate-500">
                              from {pkg.sourcePpmpNumber} · v{pkg.sourcePpmpVersion}
                            </span>
                          </span>
                          <span className="shrink-0 text-xs text-slate-500">{pkg.status === "generated" ? "Current" : "Superseded"}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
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

      {/* Printed as the official forms: the WFP tab prints Annex C, any other tab prints one BP Form 202 per project. */}
      {current ? (
        <div className="hidden print:block">
          {tab === "wfp" ? (
            <WfpForm header={{ proponent: "Bicol Regional Hospital and Medical Center", fiscalYear: activeFy, overallObjective: `Consolidated Work and Financial Plan for FY ${activeFy}, generated from ${current.sourcePpmpNumber} · v${current.sourcePpmpVersion}.`, planLevel: "Draft Budget" }} groups={wfpGroups} preparedBy={{ name: current.generatedByName, title: "Budget Officer", date: current.generatedAt }} />
          ) : (
            profileLines.map((line) => {
              const proposal = proposalsById.get(line.proposalId);

              return proposal ? (
                <div key={line.id} className="break-after-page">
                  <Bp202Form proposal={proposal} fiscalYear={activeFy} rank={ranks.get(proposal.id)} generatedAt={current.generatedAt} />
                </div>
              ) : null;
            })
          )}
        </div>
      ) : null}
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
