"use client";

import { useState } from "react";
import { Gavel, Scale } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { TH_CLASS, THEAD_CLASS } from "@/components/ui/data-table";
import { Alert, EmptyState, HelpDisclosure, ProgressBar } from "@/components/ui/feedback";
import { Field, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { routes } from "@/config/routes";
import { cn } from "@/lib/cn";
import { compareAmounts } from "@/lib/decimal";
import { formatDateTime, formatMoney } from "@/lib/format";
import { nowIso, runTransition } from "@/mock/actions";
import { computeRanking, isFullyScored, roundAmount, SAMPLE_METHOD_LABEL, SCORE_SCALE, weightedScoreOf } from "@/mock/modules/planning/logic";
import type { RankingEntry, RankingRound } from "@/mock/modules/planning/types";
import { rankingWorkflow, withAction } from "@/mock/modules/planning/workflows";
import { officeName } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import { evaluateActions } from "@/mock/workflow";
import { patchPlanningRecord } from "./store-ops";
import { PendingValidation, RecordLink, WaitingRow } from "./ui";

/** Anchor of the HoPE selection panel on the ranking round page. */
export const SELECTION_ANCHOR = "hope-selection";

/** Provisional ranks among the fully scored entries while scoring is under way. */
export function rankedEntries(round: RankingRound): RankingEntry[] {
  if (round.status === "completed" || round.status === "selection_recorded") {
    return [...round.entries].sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
  }

  const scored = computeRanking(round.entries.filter((entry) => isFullyScored(entry, round.criteria)), round.criteria, round.ceiling);
  const unscored = round.entries.filter((entry) => !isFullyScored(entry, round.criteria)).map((entry) => ({ ...entry, rank: undefined, recommended: undefined, weightedScore: undefined }));

  return [...scored, ...unscored.sort((a, b) => a.proposalNo.localeCompare(b.proposalNo))];
}

/** How projects are scored: criteria, weights, formula and tie-break. Closed by default. */
export function ScoringMethod({ round }: { round: RankingRound }) {
  return (
    <HelpDisclosure
      title={
        <span className="inline-flex flex-wrap items-center gap-2">
          How projects are scored <PendingValidation />
        </span>
      }
    >
      <ul className="divide-y divide-slate-100">
        {round.criteria.map((criterion) => (
          <li key={criterion.code} className="flex items-start justify-between gap-4 py-2.5 first:pt-0">
            <span className="min-w-0">
              <span className="block font-medium text-slate-800">{criterion.label}</span>
              <span className="block text-xs text-slate-500">{criterion.description}</span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-slate-900">{criterion.weight}%</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-500">
        <p>Scores run from 1 (very low) to 5 (very high). Weighted score = Σ(score × weight) ÷ 5, on a 0–100 scale.</p>
        <p>
          <span className="font-medium text-slate-600">Tie-break:</span> {round.tieBreak}
        </p>
        <p>{SAMPLE_METHOD_LABEL}.</p>
      </div>
    </HelpDisclosure>
  );
}

const SCORE_OPTIONS = SCORE_SCALE.map((option) => ({ value: String(option.value), label: String(option.value), title: option.label }));

function ScoreCell({ value, editable, label, onChange }: { value: number | null; editable: boolean; label: string; onChange: (value: number | null) => void }) {
  if (!editable) {
    return <span className={cn("tabular-nums", value === null ? "text-slate-300" : "font-medium text-slate-800")}>{value ?? "—"}</span>;
  }

  return (
    <select
      aria-label={label}
      value={value === null ? "" : String(value)}
      onChange={(event) => onChange(event.target.value === "" ? null : Number(event.target.value))}
      className={cn(
        "w-16 rounded-md border-0 bg-white px-2 py-1 text-center text-sm tabular-nums shadow-sm ring-1 ring-inset focus:outline-hidden focus:ring-2 focus:ring-brand-600",
        value === null ? "text-slate-400 ring-amber-300" : "text-slate-900 ring-slate-300",
      )}
    >
      <option value="">—</option>
      {SCORE_OPTIONS.map((option) => (
        <option key={option.value} value={option.value} title={option.title}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

function OutcomeCell({ entry, round }: { entry: RankingEntry; round: RankingRound }) {
  if (entry.decision) {
    const override = (entry.decision === "selected") !== Boolean(entry.recommended);

    return (
      <div className="flex flex-col items-start gap-1">
        <StatusBadge label={entry.decision === "selected" ? "Selected" : "Not selected"} tone={entry.decision === "selected" ? "success" : "neutral"} />
        {override ? <Badge tone="neutral">HoPE decision differs from rank</Badge> : null}
      </div>
    );
  }

  if (entry.recommended === undefined) {
    return <span className="text-xs text-slate-500">{isFullyScored(entry, round.criteria) ? "—" : "Scoring"}</span>;
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <StatusBadge label={entry.recommended ? "Within envelope" : "Beyond envelope"} tone={entry.recommended ? "info" : "neutral"} />
      {round.status === "scoring" ? <span className="text-xs text-slate-500">Provisional</span> : null}
    </div>
  );
}

/** Criterion headers wrap onto two lines (label, weight), so they do not use the single-line TH_CLASS. */
const CRITERION_TH = "px-2 py-2 text-center align-bottom text-xs font-medium text-slate-500";

/** Scores per criterion, weighted total and rank. Editable while the round is in scoring. */
export function ScoringTable({ round, editable }: { round: RankingRound; editable: boolean }) {
  const { user } = useSession();
  const rows = rankedEntries(round);
  const scoredCount = round.entries.filter((entry) => isFullyScored(entry, round.criteria)).length;
  const eligibleAmount = roundAmount(rows, () => true);
  const recommendedAmount = roundAmount(rows, (entry) => entry.recommended === true);
  const selectedAmount = roundAmount(rows, (entry) => entry.decision === "selected");

  function score(entry: RankingEntry, code: string, value: number | null) {
    if (!user) {
      return;
    }

    const at = nowIso();
    const name = user.name;

    patchPlanningRecord<RankingRound>(
      "rankingRounds",
      round.id,
      (current) => ({
        entries: current.entries.map((item) => (item.proposalId === entry.proposalId ? { ...item, scores: { ...item.scores, [code]: value }, scoredByName: name, scoredAt: at } : item)),
      }),
      actorOf(user),
      `Recorded ${code.replaceAll("_", " ")} score ${value ?? "cleared"} for ${entry.proposalNo} in ${round.number}`,
      { auditAction: "planning.ranking.record" },
    );
  }

  return (
    <Card
      title="Scoring and rank"
      description={
        round.status === "scoring"
          ? `${scoredCount} of ${round.entries.length} projects fully scored. Ranks are provisional until the round is completed.`
          : round.status === "draft"
            ? "Scoring opens when the round is started."
            : "Ranks computed from the weighted scores when the round was completed."
      }
      padded={false}
    >
      {round.entries.length === 0 ? (
        <EmptyState icon={Scale} title="No eligible projects in this round" compact />
      ) : (
        <div className="overflow-x-auto scroll-thin">
          <table className="min-w-full divide-y divide-slate-100 text-sm">
            <thead className={THEAD_CLASS}>
              <tr>
                <th scope="col" className={cn(TH_CLASS, "align-bottom text-center")}>
                  Rank
                </th>
                <th scope="col" className={cn(TH_CLASS, "align-bottom text-left")}>
                  Project
                </th>
                <th scope="col" className={cn(TH_CLASS, "align-bottom text-right")}>
                  FY {round.fiscalYear} amount
                </th>
                {round.criteria.map((criterion) => (
                  <th key={criterion.code} scope="col" className={CRITERION_TH} title={criterion.description}>
                    <span className="block">{criterion.label}</span>
                    <span className="block font-normal tabular-nums">{criterion.weight}%</span>
                  </th>
                ))}
                <th scope="col" className={cn(TH_CLASS, "align-bottom text-center")}>
                  Weighted
                </th>
                <th scope="col" className={cn(TH_CLASS, "align-bottom text-left")}>
                  {round.selection ? "HoPE decision" : "Envelope"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((entry) => {
                const weighted = weightedScoreOf(entry, round.criteria);

                return (
                  <tr key={entry.proposalId}>
                    <td className="px-4 py-3 text-center">
                      {entry.rank ? <span className="inline-flex size-7 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold tabular-nums text-slate-700">{entry.rank}</span> : <span className="text-slate-300">—</span>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="min-w-56 max-w-sm">
                        <RecordLink href={routes.proposal(entry.proposalId)} muted className="text-xs">
                          {entry.proposalNo}
                        </RecordLink>
                        <p className="font-medium text-slate-900">{entry.title}</p>
                        <p className="text-xs text-slate-500">{officeName(entry.officeId, true)}</p>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-800">{formatMoney(entry.amount)}</td>
                    {round.criteria.map((criterion) => (
                      <td key={criterion.code} className="px-2 py-3 text-center">
                        <ScoreCell value={entry.scores[criterion.code] ?? null} editable={editable} label={`${criterion.label} score for ${entry.proposalNo}`} onChange={(value) => score(entry, criterion.code, value)} />
                      </td>
                    ))}
                    <td className="px-4 py-3 text-center">
                      {weighted === null ? (
                        <span className="text-slate-300">—</span>
                      ) : (
                        <div className="mx-auto w-16">
                          <p className="font-semibold tabular-nums text-slate-900">{weighted.toFixed(1)}</p>
                          <ProgressBar className="mt-1" value={weighted} />
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <OutcomeCell entry={entry} round={round} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-slate-100 px-5 py-3 text-xs text-slate-600">
        <span>
          Eligible <span className="font-semibold tabular-nums text-slate-900">{formatMoney(eligibleAmount)}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          Funding envelope <span className="font-semibold tabular-nums text-slate-900">{formatMoney(round.ceiling)}</span> <PendingValidation />
        </span>
        <span>
          Within envelope <span className="font-semibold tabular-nums text-slate-900">{formatMoney(recommendedAmount)}</span>
        </span>
        {round.selection ? (
          <span>
            Selected by the HoPE <span className="font-semibold tabular-nums text-slate-900">{formatMoney(selectedAmount)}</span>
          </span>
        ) : null}
      </div>
    </Card>
  );
}

/** The HoPE's selection: defaults to the recommendation; a different set needs a reason. */
export function SelectionPanel({ round }: { round: RankingRound }) {
  const { user } = useSession();
  const toast = useToast();
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(round.entries.filter((entry) => entry.recommended).map((entry) => entry.proposalId)));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  if (!user) {
    return null;
  }

  if (round.status === "selection_recorded" && round.selection) {
    const selection = round.selection;
    const selected = rankedEntries(round).filter((entry) => entry.decision === "selected");

    return (
      <Card id={SELECTION_ANCHOR} className="scroll-mt-20" title="HoPE selection" description={`Recorded by ${selection.decidedByName} on ${formatDateTime(selection.decidedAt)}.`}>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-600">
            <StatusBadge label={`${selection.selectedCount} project${selection.selectedCount === 1 ? "" : "s"} selected`} tone="success" />
            <span>
              <span className="font-medium tabular-nums text-slate-900">{formatMoney(selection.selectedAmount)}</span> for FY {round.fiscalYear}
            </span>
            <span>{selection.deviates ? "Departs from the rank order" : "Follows the rank order"}</span>
          </div>
          {selection.reason ? <blockquote className="border-l-2 border-slate-300 py-1 pl-3 text-sm text-slate-700">“{selection.reason}”</blockquote> : null}
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
            {selected.map((entry) => (
              <li key={entry.proposalId} className="flex items-center justify-between gap-3 px-4 py-2">
                <span className="min-w-0 truncate">
                  <span className="mr-2 tabular-nums text-slate-500">#{entry.rank}</span>
                  {entry.title}
                </span>
                <span className="shrink-0 tabular-nums text-slate-700">{formatMoney(entry.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
      </Card>
    );
  }

  if (round.status !== "completed") {
    return (
      <Card id={SELECTION_ANCHOR} className="scroll-mt-20" title="HoPE selection">
        <p className="text-sm text-slate-500">The HoPE records the selection after the ranking is completed. Non-selected projects stay on record.</p>
      </Card>
    );
  }

  const sessionUser = user;
  const panelFlow = withAction(rankingWorkflow, "record_selection", { guard: undefined });
  const availability = evaluateActions(panelFlow, round, actorOf(user)).find((item) => item.action.code === "record_selection");
  const ordered = rankedEntries(round);
  const recommended = new Set(round.entries.filter((entry) => entry.recommended).map((entry) => entry.proposalId));

  if (!availability?.permitted) {
    return (
      <Card id={SELECTION_ANCHOR} className="scroll-mt-20" title="HoPE selection" description="Awaiting the Head of Procuring Entity.">
        <div className="space-y-3 text-sm text-slate-600">
          <p>
            The ranked list recommends {recommended.size} project{recommended.size === 1 ? "" : "s"} within the envelope ({formatMoney(roundAmount(round.entries, (entry) => entry.recommended === true))}). The HoPE may select differently with a recorded reason.
          </p>
          {availability && sessionUser.permissions.includes(availability.action.permission) ? (
            <ul>
              <WaitingRow label={availability.action.label} reason={availability.reasons.join(" ")} />
            </ul>
          ) : null}
        </div>
      </Card>
    );
  }

  const deviates = chosen.size !== recommended.size || Array.from(chosen).some((id) => !recommended.has(id));
  const selectedAmount = roundAmount(round.entries, (entry) => chosen.has(entry.proposalId));
  const overEnvelope = compareAmounts(selectedAmount, round.ceiling) > 0;

  function toggle(id: string) {
    setChosen((previous) => {
      const next = new Set(previous);

      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }

      return next;
    });
    setError(null);
  }

  function attempt() {
    if (chosen.size === 0) {
      setError("Select at least one project to include in the Indicative APP.");
      return;
    }

    if (deviates && reason.trim().length < 20) {
      setError("Explain why the selection departs from the rank order (at least 20 characters). The reason is kept with the decision.");
      return;
    }

    setConfirming(true);
  }

  function record(): string | void {
    const decisionReason = deviates ? reason.trim() : undefined;
    const selectedCount = chosen.size;
    const flow = withAction(rankingWorkflow, "record_selection", {
      guard: undefined,
      patch: (current, context) => ({
        entries: current.entries.map((entry): RankingEntry => ({ ...entry, decision: chosen.has(entry.proposalId) ? "selected" : "not_selected" })),
        selection: {
          decidedAt: context.at,
          decidedById: context.actorId,
          decidedByName: context.actorName,
          deviates,
          reason: decisionReason,
          selectedCount,
          selectedAmount,
        },
      }),
    });
    const result = runTransition(flow, round.id, "record_selection", actorOf(sessionUser), decisionReason);

    if (!result.ok) {
      return result.reasons.join(" ");
    }

    toast.success(result.message, `${selectedCount} project${selectedCount === 1 ? "" : "s"} selected for the FY ${round.fiscalYear} Indicative APP.`);
  }

  return (
    <Card id={SELECTION_ANCHOR} className="scroll-mt-20" title="Record your selection" description="Pre-filled with the projects recommended within the envelope. Adjust the selection if needed.">
      <div className="space-y-4">
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {ordered.map((entry) => (
            <li key={entry.proposalId}>
              <label className="row-link flex cursor-pointer items-center gap-3 px-3 py-2.5">
                <input type="checkbox" className="size-4 rounded border-slate-300 accent-brand-600" checked={chosen.has(entry.proposalId)} onChange={() => toggle(entry.proposalId)} />
                <span className="w-8 shrink-0 text-center text-xs font-semibold tabular-nums text-slate-500">#{entry.rank}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900">{entry.title}</span>
                  <span className="block text-xs tabular-nums text-slate-500">
                    {entry.proposalNo} · weighted {entry.weightedScore?.toFixed(1) ?? "—"}
                  </span>
                </span>
                {recommended.has(entry.proposalId) ? <span className="hidden shrink-0 text-xs text-slate-500 sm:inline">Recommended</span> : null}
                <span className="shrink-0 text-sm tabular-nums text-slate-700">{formatMoney(entry.amount)}</span>
              </label>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm text-slate-700">
          <span>
            Selected <span className="font-semibold tabular-nums text-slate-900">{chosen.size}</span> of {round.entries.length}
          </span>
          <span>
            Amount <span className={cn("font-semibold tabular-nums", overEnvelope ? "text-amber-700" : "text-slate-900")}>{formatMoney(selectedAmount)}</span> of the {formatMoney(round.ceiling)} envelope
          </span>
        </div>
        {deviates ? (
          <>
            <Alert tone="warning" title="Your selection departs from the rank order">
              Record the reason. It is kept with the decision and shown wherever the selection is reviewed.
            </Alert>
            <Field label="Reason for departing from the rank order" htmlFor="sel-reason" required>
              <Textarea id="sel-reason" rows={3} value={reason} onChange={(event) => setReason(event.target.value)} />
            </Field>
          </>
        ) : null}
        {error ? (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end">
          <Button icon={Gavel} onClick={attempt}>
            Record selection
          </Button>
        </div>
      </div>
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Record the HoPE selection?"
        message={`${chosen.size} project${chosen.size === 1 ? "" : "s"} (${formatMoney(selectedAmount)}) will be selected for the FY ${round.fiscalYear} Indicative APP. Non-selected projects stay on record. The decision cannot be changed afterwards.`}
        confirmLabel="Record selection"
        onConfirm={() => record()}
      />
    </Card>
  );
}
