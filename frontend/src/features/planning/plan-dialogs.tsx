"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ClipboardList, FilePlus2, ListOrdered, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field, Input, MoneyInput, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { PLANNING_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import * as planningApi from "@/lib/api/planning-commands";
import { compareAmounts, isValidAmount, sumAmounts } from "@/lib/decimal";
import { formatMoney } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { useCollection } from "@/mock/hooks";
import {
  appLabel,
  buildDivisionLines,
  DIVISION_IDS,
  eligibleForDivision,
  fyAmount,
  latestDecisions,
  latestVersion,
  nextNumber,
  normalizeAmount,
  ppmpLabel,
  ppmpNumber,
  RANKING_CRITERIA,
  TIE_BREAK_RULE,
} from "@/mock/modules/planning/logic";
import type { BudgetCall, DbmPackage, IndicativeApp, IndicativePpmp, Proposal, RankingEntry, RankingRound } from "@/mock/modules/planning/types";
import { appWorkflow, ppmpWorkflow } from "@/mock/modules/planning/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";
import { addPlanningRecord, historyItem, readCollection } from "./store-ops";

interface DialogProps {
  open: boolean;
  onClose: () => void;
}

function yearsOf(calls: BudgetCall[]): number[] {
  return Array.from(new Set(calls.map((call) => call.fiscalYear))).sort((a, b) => b - a);
}

function callFor(calls: BudgetCall[], fiscalYear: number): BudgetCall | undefined {
  return [...calls].filter((call) => call.fiscalYear === fiscalYear).sort((a, b) => a.number.localeCompare(b.number))[0];
}

/* ------------------------------------------------------------------ */
/* Prepare Indicative PPMP drafts                                      */
/* ------------------------------------------------------------------ */

/** What preparing does for one plan: keep the active version, or create a draft. */
function PlanOutcome({ active }: { active?: IndicativePpmp }) {
  if (!active) {
    return <span className="text-xs font-medium text-slate-900">Draft will be created</span>;
  }

  return (
    <span className="text-xs text-slate-500">
      <span className="tabular-nums">{ppmpLabel(active)}</span> · {stateMeta(ppmpWorkflow, active.status).label}
    </span>
  );
}

function PreparePpmpBody({ onClose, defaultFiscalYear }: DialogProps & { defaultFiscalYear: number }) {
  const { user } = useSession();
  const router = useRouter();
  const toast = useToast();
  const calls = useCollection<BudgetCall>("budgetCalls");
  const proposals = useCollection<Proposal>("proposals");
  const ppmps = useCollection<IndicativePpmp>("indicativePpmps");
  const [fy, setFy] = useState(String(defaultFiscalYear));

  if (!user) {
    return null;
  }

  const sessionUser = user;
  const year = Number(fy);
  // A Division Head prepares only the divisions in their scope; the agency-wide draft needs an agency-wide user.
  const rows = DIVISION_IDS.filter((divisionId) => canSeeOffice(user, divisionId)).map((divisionId) => {
    const eligible = eligibleForDivision(proposals, year, divisionId);
    const versions = ppmps.filter((item) => item.fiscalYear === year && item.divisionId === divisionId);
    const active = latestVersion(versions.filter((item) => item.status !== "superseded"));

    return { divisionId, eligible, latest: latestVersion(versions), active, create: eligible.length > 0 && !active };
  }).filter((row) => row.eligible.length > 0 || row.active);
  const agencyVersions = ppmps.filter((item) => item.fiscalYear === year && item.scope === "agency");
  const agencyActive = latestVersion(agencyVersions.filter((item) => item.status !== "superseded"));
  const agencyWide = user.scope === "agency_wide";
  const createAgency = agencyWide && !agencyActive && rows.length > 0;
  const toCreate = rows.filter((row) => row.create);

  async function prepare() {
    if (PLANNING_FROM_API) {
      const call = callFor(calls, year);

      if (!call) {
        toast.error("No Budget Call", `There is no Budget Call for FY ${year}.`);
        return;
      }

      // A division that already has a PPMP changes through a revision on its page.
      const requests = [
        ...toCreate.filter((row) => !row.latest).map((row) => planningApi.createPpmp(call.id, "division", row.divisionId)),
        ...(createAgency && agencyVersions.length === 0 ? [planningApi.createPpmp(call.id, "agency", null)] : []),
      ];
      const outcomes = await Promise.all(requests);
      const failed = outcomes.filter((outcome) => !outcome.ok);
      const created = outcomes.filter((outcome): outcome is { ok: true; value: string } => outcome.ok);

      if (failed.length > 0) {
        toast.error("Some drafts were not prepared", failed.map((outcome) => (outcome.ok ? "" : outcome.error)).join(" "));
      }

      if (created.length > 0) {
        toast.success("Indicative PPMP drafts prepared", `${created.length} draft${created.length === 1 ? "" : "s"} for FY ${year}. Review the lines, then consolidate each division.`);
        onClose();

        if (created.length === 1) {
          router.push(routes.indicativePpmpDetail(created[0].value));
        }
      }

      return;
    }

    const actor = actorOf(sessionUser);
    const at = nowIso();
    const call = callFor(calls, year);
    const created: IndicativePpmp[] = toCreate.map((row) => {
      const id = newId("ippmp");
      const lines = buildDivisionLines(id, row.eligible);

      return {
        id,
        status: "draft",
        number: ppmpNumber(year, row.divisionId),
        fiscalYear: year,
        budgetCallId: call?.id ?? "",
        scope: "division",
        divisionId: row.divisionId,
        officeId: row.divisionId,
        version: (row.latest?.version ?? 0) + 1,
        previousVersionId: row.latest?.id,
        lines,
        totalAmount: sumAmounts(lines.map((line) => line.amount)),
        createdByName: sessionUser.name,
        history: [historyItem(actor, at, "Assembled from approved proposals", { toStatus: "draft", note: `${lines.length} line(s) from approved FY ${year} proposals.` })],
        createdAt: at,
        updatedAt: at,
      };
    });

    if (createAgency) {
      const latestAgency = latestVersion(agencyVersions);

      created.push({
        id: newId("ippmp"),
        status: "draft",
        number: ppmpNumber(year, null),
        fiscalYear: year,
        budgetCallId: call?.id ?? "",
        scope: "agency",
        divisionId: null,
        officeId: null,
        version: (latestAgency?.version ?? 0) + 1,
        previousVersionId: latestAgency?.id,
        lines: [],
        totalAmount: "0.00",
        sourcePpmpIds: [],
        createdByName: sessionUser.name,
        history: [historyItem(actor, at, "Created agency-wide draft", { toStatus: "draft", note: "Lines are added from the consolidated division PPMPs with “Refresh lines”." })],
        createdAt: at,
        updatedAt: at,
      });
    }

    created.forEach((record) => addPlanningRecord("indicativePpmps", record, actor, `Prepared ${ppmpLabel(record)}`));
    toast.success("Indicative PPMP drafts prepared", `${created.length} draft${created.length === 1 ? "" : "s"} for FY ${year}. Review the lines, then consolidate each division.`);
    onClose();

    if (created.length === 1) {
      router.push(routes.indicativePpmpDetail(created[0].id));
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Prepare Indicative PPMP drafts"
      description="Division drafts are assembled from the approved proposals of each service; departments roll up to their service."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={ClipboardList} disabled={toCreate.length === 0 && !createAgency} onClick={() => void prepare()}>
            Prepare drafts
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Fiscal year" htmlFor="pp-fy">
          <Select id="pp-fy" value={fy} options={yearsOf(calls).map((value) => ({ value: String(value), label: `FY ${value}` }))} onChange={(event) => setFy(event.target.value)} />
        </Field>
        {rows.length === 0 ? (
          <Alert tone="info" title={`No approved FY ${year} proposals yet`}>
            Division drafts can be prepared once the Budget Officer approves proposals for this fiscal year.
          </Alert>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {rows.map((row) => (
              <li key={row.divisionId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="min-w-0">
                  <span className="block font-medium text-slate-900">{officeName(row.divisionId)}</span>
                  <span className="block text-xs text-slate-500">
                    {row.eligible.length} approved proposal{row.eligible.length === 1 ? "" : "s"} · {formatMoney(sumAmounts(row.eligible.map((proposal) => fyAmount(proposal, year))))}
                  </span>
                </span>
                <PlanOutcome active={row.active} />
              </li>
            ))}
            {agencyWide ? (
              <li className="flex flex-wrap items-center justify-between gap-3 bg-slate-50/60 px-4 py-3 text-sm">
                <span className="font-medium text-slate-900">Agency-wide Indicative PPMP</span>
                <PlanOutcome active={agencyActive} />
              </li>
            ) : null}
          </ul>
        )}
        {rows.length > 0 && toCreate.length === 0 && !createAgency ? <Alert tone="neutral">Every division already has an active version for FY {year}. Changes to a consolidated version are made through a controlled revision.</Alert> : null}
      </div>
    </Modal>
  );
}

export function PreparePpmpModal(props: DialogProps & { defaultFiscalYear: number }) {
  return props.open ? <PreparePpmpBody {...props} /> : null;
}

/* ------------------------------------------------------------------ */
/* New ranking round                                                   */
/* ------------------------------------------------------------------ */

function NewRoundBody({ onClose }: DialogProps) {
  const { user } = useSession();
  const router = useRouter();
  const toast = useToast();
  const calls = useCollection<BudgetCall>("budgetCalls");
  const proposals = useCollection<Proposal>("proposals");
  const rounds = useCollection<RankingRound>("rankingRounds");
  const approvedYears = Array.from(new Set(proposals.filter((proposal) => proposal.status === "approved").map((proposal) => proposal.fiscalYear))).sort((a, b) => b - a);
  const [fy, setFy] = useState(String(approvedYears[0] ?? ""));
  const [title, setTitle] = useState("");
  const [purpose, setPurpose] = useState("");
  const [ceiling, setCeiling] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (!user) {
    return null;
  }

  const sessionUser = user;
  const year = Number(fy);
  const decisions = latestDecisions(rounds, year);
  const busy = new Set(rounds.filter((round) => round.fiscalYear === year && round.status !== "selection_recorded").flatMap((round) => round.entries.map((entry) => entry.proposalId)));
  const eligible = proposals
    .filter((proposal) => proposal.fiscalYear === year && proposal.status === "approved" && !proposal.deferredTo && compareAmounts(fyAmount(proposal, year), "0") > 0 && decisions.get(proposal.id)?.decision !== "selected" && !busy.has(proposal.id))
    .sort((a, b) => a.number.localeCompare(b.number));
  const hasSelection = rounds.some((round) => round.fiscalYear === year && round.status === "selection_recorded");
  const defaultTitle = hasSelection ? `FY ${year} supplemental ranking` : `FY ${year} project ranking`;
  const total = sumAmounts(eligible.map((proposal) => fyAmount(proposal, year)));

  async function create() {
    if (PLANNING_FROM_API) {
      // The backend lists every approved project of the agency Indicative PPMP; the HoPE ranks them.
      const call = callFor(calls, year);

      if (!call) {
        setErrors({ fy: `There is no Budget Call for FY ${year}.` });
        return;
      }

      const outcome = await planningApi.createRanking(call.id);

      if (!outcome.ok) {
        setErrors({ fy: outcome.error });
        return;
      }

      toast.success("Ranking round created", "Enter the rank of each project, then complete the round.");
      onClose();
      router.push(routes.rankingRound(outcome.value));

      return;
    }

    const next: Record<string, string> = {};

    if (eligible.length === 0) next.fy = "No approved project is waiting to be ranked for this fiscal year.";
    if (!isValidAmount(ceiling) || compareAmounts(normalizeAmount(ceiling), "0") <= 0) next.ceiling = "Enter the funding envelope used for the recommendation.";

    setErrors(next);

    if (Object.keys(next).length > 0) {
      return;
    }

    const actor = actorOf(sessionUser);
    const at = nowIso();
    const id = newId("rr");
    const number = nextNumber(`RR-${year}-`, rounds.map((round) => round.number), 2);
    const entries: RankingEntry[] = eligible.map((proposal) => ({
      proposalId: proposal.id,
      proposalNo: proposal.number,
      title: proposal.title,
      officeId: proposal.officeId,
      amount: fyAmount(proposal, year),
      scores: Object.fromEntries(RANKING_CRITERIA.map((criterion) => [criterion.code, null])),
    }));
    const record: RankingRound = {
      id,
      status: "draft",
      number,
      title: title.trim() || defaultTitle,
      purpose: purpose.trim() || `Rank the approved FY ${year} proposals for the HoPE's selection into the Indicative APP.`,
      fiscalYear: year,
      budgetCallId: hasSelection ? null : (callFor(calls, year)?.id ?? null),
      criteria: RANKING_CRITERIA,
      tieBreak: TIE_BREAK_RULE,
      ceiling: normalizeAmount(ceiling),
      entries,
      createdByName: sessionUser.name,
      officeId: null,
      history: [historyItem(actor, at, "Created ranking round", { toStatus: "draft", note: `${entries.length} approved project${entries.length === 1 ? "" : "s"} listed as eligible.` })],
      createdAt: at,
      updatedAt: at,
    };

    addPlanningRecord("rankingRounds", record, actor, `Created ranking round ${number}`);
    toast.success("Ranking round created", `${number} lists ${entries.length} eligible project${entries.length === 1 ? "" : "s"}. Start scoring when the ranking users are ready.`);
    onClose();
    router.push(routes.rankingRound(id));
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="New ranking round"
      description="Approved projects not yet selected by the HoPE are listed automatically. Criteria and weights come from the current configuration."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={ListOrdered} onClick={() => void create()}>
            Create round
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Fiscal year" htmlFor="rr-fy" required error={errors.fy}>
            <Select id="rr-fy" value={fy} options={approvedYears.map((value) => ({ value: String(value), label: `FY ${value}` }))} placeholder={approvedYears.length === 0 ? "No approved proposals yet" : undefined} onChange={(event) => setFy(event.target.value)} />
          </Field>
          <Field label="Funding envelope" htmlFor="rr-ceiling" required error={errors.ceiling} hint="Projects are recommended in rank order until the envelope is used up.">
            <MoneyInput id="rr-ceiling" value={ceiling} invalid={Boolean(errors.ceiling)} onChange={setCeiling} />
          </Field>
        </div>
        <Field label="Title" htmlFor="rr-title">
          <Input id="rr-title" value={title} placeholder={defaultTitle} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <Field label="Purpose" htmlFor="rr-purpose" hint="Optional. Shown to the HoPE with the ranked list.">
          <Textarea id="rr-purpose" rows={2} value={purpose} onChange={(event) => setPurpose(event.target.value)} />
        </Field>
        {eligible.length > 0 ? (
          <div className="rounded-lg border border-slate-200">
            <p className="border-b border-slate-100 px-4 py-2.5 text-xs font-medium tabular-nums text-slate-500">
              {eligible.length} eligible project{eligible.length === 1 ? "" : "s"} · {formatMoney(total)} for FY {year}
            </p>
            <ul className="max-h-56 divide-y divide-slate-100 overflow-y-auto scroll-thin">
              {eligible.map((proposal) => (
                <li key={proposal.id} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
                  <span className="min-w-0 truncate">
                    <span className="text-xs tabular-nums text-slate-500">{proposal.number}</span> {proposal.title}
                  </span>
                  <span className="shrink-0 tabular-nums text-slate-700">{formatMoney(fyAmount(proposal, year))}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <Alert tone="info">No approved FY {year || ""} project is waiting to be ranked. Projects already selected by the HoPE, or listed in an unfinished round, are not listed again.</Alert>
        )}
      </div>
    </Modal>
  );
}

export function NewRankingRoundModal(props: DialogProps) {
  return props.open ? <NewRoundBody {...props} /> : null;
}

/* ------------------------------------------------------------------ */
/* New Indicative APP version                                          */
/* ------------------------------------------------------------------ */

function NewAppBody({ onClose, defaultFiscalYear }: DialogProps & { defaultFiscalYear: number }) {
  const { user } = useSession();
  const router = useRouter();
  const toast = useToast();
  const calls = useCollection<BudgetCall>("budgetCalls");
  const apps = useCollection<IndicativeApp>("indicativeApps");
  const rounds = useCollection<RankingRound>("rankingRounds");
  const [fy, setFy] = useState(String(defaultFiscalYear));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!user) {
    return null;
  }

  const sessionUser = user;
  const year = Number(fy);
  const latest = latestVersion(apps.filter((app) => app.fiscalYear === year));
  const blocked = latest && latest.status !== "locked" ? `${appLabel(latest)} is still ${stateMeta(appWorkflow, latest.status).label.toLowerCase()}. Finish that version before starting another.` : null;
  const hasSelection = rounds.some((round) => round.fiscalYear === year && round.status === "selection_recorded");

  async function create() {
    if (blocked) {
      setError(blocked);
      return;
    }

    if (latest && reason.trim().length < 10) {
      setError("Give the reason for the new version (at least 10 characters). It is kept with the version history.");
      return;
    }

    if (PLANNING_FROM_API) {
      // First version: generated from the HoPE selection. Later versions: a revision of the locked one.
      const call = callFor(calls, year);
      const outcome = latest ? await planningApi.reviseApp(latest, reason.trim()) : call ? await planningApi.generateApp(call.id) : null;

      if (!outcome) {
        setError(`There is no Budget Call for FY ${year}.`);
        return;
      }

      if (!outcome.ok) {
        setError(outcome.error);
        return;
      }

      toast.success("Indicative APP generated", "Built from the HoPE-selected projects. Submit it for budget review when ready.");
      onClose();
      router.push(routes.indicativeAppDetail(outcome.value));

      return;
    }

    const actor = actorOf(sessionUser);
    const at = nowIso();
    const id = newId("iapp");
    const record: IndicativeApp = {
      id,
      status: "draft",
      number: `IAPP-${year}`,
      title: `Indicative Annual Procurement Plan FY ${year}`,
      fiscalYear: year,
      version: (latest?.version ?? 0) + 1,
      previousVersionId: latest?.id,
      revisionReason: latest ? reason.trim() : undefined,
      sourceRoundIds: [],
      items: [],
      totalAbc: "0.00",
      createdByName: sessionUser.name,
      officeId: null,
      history: [historyItem(actor, at, latest ? "Created new version" : "Created Indicative APP draft", { toStatus: "draft", note: latest ? reason.trim() : undefined })],
      createdAt: at,
      updatedAt: at,
    };

    addPlanningRecord("indicativeApps", record, actor, `Created ${appLabel(record)}`);
    toast.success("Indicative APP draft created", `${appLabel(record)} — generate it from the HoPE-selected projects when ready.`);
    onClose();
    router.push(routes.indicativeAppDetail(id));
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={latest ? "New Indicative APP version" : "New Indicative APP"}
      description="Items are generated only from approved proposals the HoPE selected. Free-form items cannot be added."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={FilePlus2} onClick={() => void create()}>
            Create draft
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Fiscal year" htmlFor="app-fy">
          <Select
            id="app-fy"
            value={fy}
            options={yearsOf(calls).map((value) => ({ value: String(value), label: `FY ${value}` }))}
            onChange={(event) => {
              setFy(event.target.value);
              setError(null);
            }}
          />
        </Field>
        {latest ? (
          <Alert tone={blocked ? "warning" : "info"} title={`Latest: ${appLabel(latest)} · ${stateMeta(appWorkflow, latest.status).label}`}>
            {blocked ?? "The locked version stays unchanged. The new version starts as a draft and needs HoPE approval and locking again."}
          </Alert>
        ) : null}
        {!hasSelection ? <Alert tone="neutral">No HoPE selection is recorded for FY {year} yet. You can create the draft now; it can be generated once a selection exists.</Alert> : null}
        {latest && !blocked ? (
          <Field label="Reason for the new version" htmlFor="app-reason" required>
            <Textarea id="app-reason" rows={3} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="e.g. Supplemental version for projects selected from the Unfunded Priority List." />
          </Field>
        ) : null}
        {error ? (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

export function NewAppVersionModal(props: DialogProps & { defaultFiscalYear: number }) {
  return props.open ? <NewAppBody {...props} /> : null;
}

/* ------------------------------------------------------------------ */
/* New DBM submission package                                          */
/* ------------------------------------------------------------------ */

function NewDbmBody({ onClose }: DialogProps) {
  const { user } = useSession();
  const router = useRouter();
  const toast = useToast();
  const calls = useCollection<BudgetCall>("budgetCalls");
  const packages = useCollection<DbmPackage>("dbmPackages");
  const available = yearsOf(calls).filter((year) => !packages.some((pkg) => pkg.fiscalYear === year));
  const [fy, setFy] = useState(String(available[0] ?? ""));

  if (!user) {
    return null;
  }

  const sessionUser = user;

  async function create() {
    const year = Number(fy);

    if (!year) {
      return;
    }

    if (PLANNING_FROM_API) {
      const lockedApp = latestVersion(readCollection<IndicativeApp>("indicativeApps").filter((app) => app.fiscalYear === year && app.status === "locked"));

      if (!lockedApp) {
        toast.error("No locked Indicative APP", `Lock the FY ${year} Indicative APP before preparing the package.`);
        return;
      }

      const outcome = await planningApi.prepareDbmPackage(
        lockedApp.id,
        `FY ${year} budget proposal package`,
        "Agency-wide Indicative PPMP, BP202 and Work and Financial Plan, and the locked Indicative APP, submitted by staff to DBM through the official channel.",
      );

      if (!outcome.ok) {
        toast.error("Package not prepared", outcome.error);
        return;
      }

      toast.success("DBM submission package prepared", "Submit it to DBM through the official channel, then record the reference here.");
      onClose();

      return;
    }

    const actor = actorOf(sessionUser);
    const at = nowIso();
    const id = newId("dbm");
    const record: DbmPackage = {
      id,
      status: "preparing",
      number: `DBM-${year}`,
      title: `FY ${year} budget proposal package`,
      fiscalYear: year,
      purpose: "Agency-wide Indicative PPMP, BP202 and Work and Financial Plan, and the locked Indicative APP, submitted by staff to DBM through the official channel.",
      createdByName: sessionUser.name,
      documents: [],
      officeId: null,
      history: [historyItem(actor, at, "Created submission package", { toStatus: "preparing" })],
      createdAt: at,
      updatedAt: at,
    };

    addPlanningRecord("dbmPackages", record, actor, `Created DBM submission package ${record.number}`);
    toast.success("Submission package created", `${record.number} tracks the components until they are ready.`);
    onClose();
    router.push(`${routes.dbmPackages}?id=${id}`);
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="New DBM submission package"
      description="The package tracks readiness of its components. BPMS never transmits anything to DBM."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={Send} disabled={available.length === 0} onClick={() => void create()}>
            Create package
          </Button>
        </>
      }
    >
      {available.length === 0 ? (
        <Alert tone="info">Every fiscal year with a Budget Call already has a submission package.</Alert>
      ) : (
        <Field label="Fiscal year" htmlFor="dbm-fy">
          <Select id="dbm-fy" value={fy} options={available.map((value) => ({ value: String(value), label: `FY ${value}` }))} onChange={(event) => setFy(event.target.value)} />
        </Field>
      )}
    </Modal>
  );
}

export function NewDbmPackageModal(props: DialogProps) {
  return props.open ? <NewDbmBody {...props} /> : null;
}
