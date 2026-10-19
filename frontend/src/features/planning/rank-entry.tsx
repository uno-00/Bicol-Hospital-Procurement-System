"use client";

import { useState } from "react";
import { Gavel, ListOrdered, Save } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { TH_CLASS, THEAD_CLASS } from "@/components/ui/data-table";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Field, Input, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { routes } from "@/config/routes";
import { recordRanks, recordSelections } from "@/lib/api/planning-commands";
import { cn } from "@/lib/cn";
import { sumAmounts } from "@/lib/decimal";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { RankingEntry, RankingRound } from "@/mock/modules/planning/types";
import { officeName } from "@/mock/people";
import { useSession } from "@/mock/session";
import { SELECTION_ANCHOR } from "./ranking";
import { RecordLink } from "./ui";

/**
 * Ranking and HoPE selection on the backend (BRHMC answers B2a, B2d, B2e):
 * the HoPE enters each project's rank, two projects cannot share a rank,
 * and the HoPE then selects projects. Leaving a project out, or selecting
 * out of rank order, needs a reason that is kept with the decision.
 */

function byRank(entries: RankingEntry[]): RankingEntry[] {
  return [...entries].sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999) || a.proposalNo.localeCompare(b.proposalNo));
}

export function RankEntryTable({ round }: { round: RankingRound }) {
  const { can } = useSession();
  const toast = useToast();
  const editable = round.status === "scoring" && can("planning.ranking.record");
  const [ranks, setRanks] = useState<Record<string, string>>(() => Object.fromEntries(round.entries.map((entry) => [entry.proposalId, entry.rank ? String(entry.rank) : ""])));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const rows = byRank(round.entries);
  const ranked = round.entries.filter((entry) => entry.rank).length;

  async function save() {
    const values = round.entries.map((entry) => ({ proposalId: entry.proposalId, rank: ranks[entry.proposalId] ? Number(ranks[entry.proposalId]) : null }));
    const invalid = values.find((value) => value.rank !== null && (!Number.isInteger(value.rank) || value.rank < 1 || value.rank > round.entries.length));

    if (invalid) {
      setError(`Ranks are whole numbers from 1 to ${round.entries.length}.`);
      return;
    }

    const used = values.map((value) => value.rank).filter((rank): rank is number => rank !== null);

    if (new Set(used).size !== used.length) {
      setError("Two projects share a rank. Each project needs its own rank.");
      return;
    }

    setError(null);
    setSaving(true);
    const outcome = await recordRanks(round, values);
    setSaving(false);

    if (!outcome.ok) {
      setError(outcome.error);
      return;
    }

    toast.success("Ranks saved", "Complete the round once every project has a rank.");
  }

  return (
    <Card
      title="Rank"
      description={
        round.status === "scoring"
          ? `${ranked} of ${round.entries.length} projects ranked. Enter 1 for the highest priority. Two projects cannot share a rank.`
          : `Order frozen when the round was completed${round.completedByName ? ` by ${round.completedByName}` : ""}.`
      }
      padded={false}
    >
      {round.entries.length === 0 ? (
        <EmptyState icon={ListOrdered} title="No eligible projects in this round" compact />
      ) : (
        <div className="overflow-x-auto scroll-thin">
          <table className="min-w-full divide-y divide-slate-100 text-sm">
            <thead className={THEAD_CLASS}>
              <tr>
                <th scope="col" className={cn(TH_CLASS, "w-24 text-center")}>
                  Rank
                </th>
                <th scope="col" className={cn(TH_CLASS, "text-left")}>
                  Project
                </th>
                <th scope="col" className={cn(TH_CLASS, "text-left")}>
                  Office
                </th>
                <th scope="col" className={cn(TH_CLASS, "text-right")}>
                  FY amount
                </th>
                <th scope="col" className={cn(TH_CLASS, "text-left")}>
                  Selection
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((entry) => (
                <tr key={entry.proposalId}>
                  <td className="px-4 py-2.5 text-center">
                    {editable ? (
                      <Input
                        type="number"
                        min={1}
                        max={round.entries.length}
                        aria-label={`Rank of ${entry.proposalNo}`}
                        className="w-16 text-center tabular-nums"
                        value={ranks[entry.proposalId] ?? ""}
                        onChange={(event) => setRanks((current) => ({ ...current, [entry.proposalId]: event.target.value }))}
                      />
                    ) : (
                      <span className="font-semibold tabular-nums text-slate-900">{entry.rank ?? "—"}</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    <RecordLink href={routes.proposal(entry.proposalId)} muted className="text-xs">
                      {entry.proposalNo}
                    </RecordLink>
                    <p className="font-medium text-slate-900">{entry.title}</p>
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">{officeName(entry.officeId, true)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">{formatMoney(entry.amount)}</td>
                  <td className="px-4 py-2.5">
                    {entry.decision === "selected" ? <StatusBadge label="Selected" tone="success" /> : entry.decision === "not_selected" ? <StatusBadge label="Not selected" tone="neutral" /> : <span className="text-xs text-slate-500">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editable ? (
        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 px-4 py-3">
          {error ? (
            <p className="mr-auto text-sm text-red-700" role="alert">
              {error}
            </p>
          ) : null}
          <Button icon={Save} onClick={() => void save()} disabled={saving}>
            Save ranks
          </Button>
        </div>
      ) : null}
    </Card>
  );
}

export function RankSelectionPanel({ round }: { round: RankingRound }) {
  const { can } = useSession();
  const toast = useToast();
  const ordered = byRank(round.entries);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(round.entries.filter((entry) => entry.decision !== "not_selected").map((entry) => entry.proposalId)));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  if (round.status === "selection_recorded" && round.selection) {
    const selection = round.selection;
    const selected = ordered.filter((entry) => entry.decision === "selected");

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
        <p className="text-sm text-slate-500">The HoPE records the selection after the ranking is completed. Projects left out stay on record with the reason.</p>
      </Card>
    );
  }

  if (!can("planning.selection.record")) {
    return (
      <Card id={SELECTION_ANCHOR} className="scroll-mt-20" title="HoPE selection" description="Awaiting the Head of Procuring Entity.">
        <p className="text-sm text-slate-600">The HoPE selects the projects for the Indicative APP. Projects left out stay on record with the reason.</p>
      </Card>
    );
  }

  const leftOut = ordered.filter((entry) => !chosen.has(entry.proposalId));
  const bestLeftOut = Math.min(...leftOut.map((entry) => entry.rank ?? 999));
  const deviates = ordered.some((entry) => chosen.has(entry.proposalId) && (entry.rank ?? 0) > bestLeftOut);
  const selectedAmount = sumAmounts(ordered.filter((entry) => chosen.has(entry.proposalId)).map((entry) => entry.amount));
  const needsReason = leftOut.length > 0;

  function toggle(id: string) {
    setChosen((previous) => {
      const next = new Set(previous);

      if (next.has(id)) next.delete(id);
      else next.add(id);

      return next;
    });
    setError(null);
  }

  function attempt() {
    if (chosen.size === 0) {
      setError("Select at least one project to include in the Indicative APP.");
      return;
    }

    if (needsReason && reason.trim().length < 10) {
      setError("Give the reason for the projects left out (at least 10 characters). It is kept with each decision.");
      return;
    }

    setConfirming(true);
  }

  async function record(): Promise<string | void> {
    const outcome = await recordSelections(
      round,
      ordered.map((entry) => {
        const selected = chosen.has(entry.proposalId);
        const outOfOrder = selected && (entry.rank ?? 0) > bestLeftOut;

        return { proposalId: entry.proposalId, decision: selected ? "selected" : "not_selected", reason: !selected || outOfOrder ? reason.trim() : undefined };
      }),
    );

    if (!outcome.ok) {
      return outcome.error;
    }

    toast.success("Selection recorded", `${chosen.size} project${chosen.size === 1 ? "" : "s"} selected for the FY ${round.fiscalYear} Indicative APP.`);
  }

  return (
    <Card id={SELECTION_ANCHOR} className="scroll-mt-20" title="Record your selection" description="Every ranked project starts selected. Clear the projects to leave out and give the reason.">
      <div className="space-y-4">
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {ordered.map((entry) => (
            <li key={entry.proposalId}>
              <label className="row-link flex cursor-pointer items-center gap-3 px-3 py-2.5">
                <input type="checkbox" className="size-4 rounded border-slate-300 accent-brand-600" checked={chosen.has(entry.proposalId)} onChange={() => toggle(entry.proposalId)} />
                <span className="w-8 shrink-0 text-center text-xs font-semibold tabular-nums text-slate-500">#{entry.rank}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900">{entry.title}</span>
                  <span className="block text-xs tabular-nums text-slate-500">{entry.proposalNo}</span>
                </span>
                <span className="shrink-0 text-sm tabular-nums text-slate-700">{formatMoney(entry.amount)}</span>
              </label>
            </li>
          ))}
        </ul>
        <p className="text-sm text-slate-700">
          Selected <span className="font-semibold tabular-nums text-slate-900">{chosen.size}</span> of {round.entries.length} · <span className="font-semibold tabular-nums text-slate-900">{formatMoney(selectedAmount)}</span>
        </p>
        {deviates ? (
          <Alert tone="warning" title="Your selection departs from the rank order">
            The reason below is kept with the decision. The ranking method in force decides whether this is allowed.
          </Alert>
        ) : null}
        {needsReason ? (
          <Field label="Reason for the projects left out" htmlFor="sel-reason" required>
            <Textarea id="sel-reason" rows={3} value={reason} onChange={(event) => setReason(event.target.value)} />
          </Field>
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
        message={`${chosen.size} project${chosen.size === 1 ? "" : "s"} (${formatMoney(selectedAmount)}) will be selected for the FY ${round.fiscalYear} Indicative APP. Projects left out stay on record with the reason.`}
        confirmLabel="Record selection"
        onConfirm={() => record()}
      />
    </Card>
  );
}
