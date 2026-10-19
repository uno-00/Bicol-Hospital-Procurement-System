"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { RefCode } from "@/components/ui/data-display";
import { THEAD_CLASS, TH_CLASS } from "@/components/ui/data-table";
import { Alert } from "@/components/ui/feedback";
import { Field, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { BUDGET_FROM_API } from "@/config/env";
import { consolidateFinalApp as consolidateOnServer } from "@/lib/api/budget-commands";
import { cn } from "@/lib/cn";
import { sumAmounts } from "@/lib/decimal";
import { formatMoney } from "@/lib/format";
import { itemsTotal } from "@/mock/modules/budget/balances";
import { BUDGET_FY } from "@/mock/modules/budget/constants";
import { officeName } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import { consolidateFinalApp, consolidationPlan } from "./effects";
import { useBudgetData } from "./use-budget";

/** Consolidate a new draft Final APP version from the current approved Final PPMPs. */
export function ConsolidateAppModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  return open ? <ConsolidateBody onClose={onClose} onCreated={onCreated} /> : null;
}

function ConsolidateBody({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const { user } = useSession();
  const toast = useToast();
  const { finalPpmps, finalApps } = useBudgetData();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const plan = consolidationPlan(finalPpmps, finalApps);
  const total = sumAmounts(plan.sources.map((ppmp) => itemsTotal(ppmp.items)));
  const lines = plan.sources.reduce((count, ppmp) => count + ppmp.items.length, 0);
  const changed = plan.sources.filter((ppmp) => !plan.previous?.sourcePpmpIds.includes(ppmp.id));

  async function consolidate() {
    if (!user) {
      return;
    }

    if (note.trim().length < 10) {
      setError("Describe what this version changes (at least 10 characters).");
      return;
    }

    if (BUDGET_FROM_API) {
      const outcome = await consolidateOnServer(BUDGET_FY, note.trim());

      if (!outcome.ok) {
        setError(outcome.error);
        return;
      }

      toast.success("Final APP version consolidated", "Review it with the BAC, then submit it for HoPE approval.");
      onCreated(outcome.value);

      return;
    }

    const result = consolidateFinalApp(note.trim(), actorOf(user));

    if (result.error || !result.id) {
      setError(result.error ?? "The version could not be consolidated.");
      return;
    }

    toast.success("Final APP version consolidated", "Review it with the BAC, then submit it for HoPE approval.");
    onCreated(result.id);
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`Consolidate Final APP version ${plan.version}`}
      description="Every line is taken unchanged from the current approved Final PPMP of each division."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void consolidate()} disabled={!plan.ok}>
            Consolidate draft
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {!plan.ok ? <Alert tone="warning">{plan.reason}</Alert> : null}
        <div className="overflow-hidden rounded-lg border border-slate-200">
          <table className="min-w-full divide-y divide-slate-100 text-sm">
            <thead className={THEAD_CLASS}>
              <tr>
                <th className={TH_CLASS}>Source Final PPMP</th>
                <th className={cn(TH_CLASS, "text-right")}>Lines</th>
                <th className={cn(TH_CLASS, "text-right")}>Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {plan.sources.map((ppmp) => (
                <tr key={ppmp.id}>
                  <td className="px-4 py-2.5">
                    <p className="font-medium text-slate-900">
                      <RefCode>{ppmp.number}</RefCode>
                      {changed.includes(ppmp) ? <span className="ml-2 text-xs font-medium text-slate-700">new since {plan.previous?.number ?? "the last version"}</span> : null}
                    </p>
                    <p className="text-xs text-slate-500">{officeName(ppmp.officeId)}</p>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{ppmp.items.length}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{formatMoney(itemsTotal(ppmp.items))}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-50/60 font-semibold">
              <tr>
                <td className="px-4 py-2.5">Version {plan.version}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{lines}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{formatMoney(total)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <Field label="What this version changes" htmlFor="app-note" required error={error}>
          <Textarea
            id="app-note"
            rows={3}
            value={note}
            invalid={error !== null}
            placeholder="e.g. Consolidates the approved Nursing Service Final PPMP Revision 2 (ICU beds re-bid moved to Q4; PPE buffer stock)."
            onChange={(event) => {
              setNote(event.target.value);
              setError(null);
            }}
          />
        </Field>
      </div>
    </Modal>
  );
}
