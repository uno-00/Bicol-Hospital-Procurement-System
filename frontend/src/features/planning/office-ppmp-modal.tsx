"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ClipboardList } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { PLANNING_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import * as planningApi from "@/lib/api/planning-commands";
import { sumAmounts } from "@/lib/decimal";
import { formatMoney } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { useCollection } from "@/mock/hooks";
import { buildDivisionLines, divisionOf, eligibleForOffice, fyAmount, latestVersion, officePpmpNumber, ppmpLabel } from "@/mock/modules/planning/logic";
import type { BudgetCall, IndicativePpmp, Proposal } from "@/mock/modules/planning/types";
import { officeName } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import { addPlanningRecord, historyItem } from "./store-ops";

function yearsOf(calls: BudgetCall[], proposals: Proposal[]): number[] {
  return Array.from(new Set([...calls.map((call) => call.fiscalYear), ...proposals.map((proposal) => proposal.fiscalYear)])).sort((a, b) => b - a);
}

/**
 * Lets a proponent assemble the Indicative PPMP of their own office from the
 * office's approved proposals for a fiscal year (planning.ppmp.prepare_own).
 * The plan is a draft the office can print; the Division Head still prepares
 * and consolidates the division and agency-wide plans.
 */
function Body({ onClose, defaultFiscalYear }: { onClose: () => void; defaultFiscalYear: number }) {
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
  const officeId = user.officeId;
  const eligible = eligibleForOffice(proposals, year, officeId);
  const total = sumAmounts(eligible.map((proposal) => fyAmount(proposal, year)));
  const existing = ppmps.filter((item) => item.scope === "office" && item.officeId === officeId && item.fiscalYear === year);
  const latest = latestVersion(existing);
  const activeDraft = existing.find((item) => item.status === "draft");
  const call = calls.find((item) => item.fiscalYear === year);

  async function generate() {
    if (eligible.length === 0 || activeDraft) {
      return;
    }

    if (PLANNING_FROM_API) {
      if (!call) {
        toast.error("No Budget Call", `There is no Budget Call for FY ${year}.`);
        return;
      }

      const outcome = await planningApi.createPpmp(call.id, "office", officeId);

      if (!outcome.ok) {
        toast.error("Indicative PPMP not generated", outcome.error);
        return;
      }

      toast.success("Indicative PPMP generated", "Built from your office's approved proposals. Open Print for the PPMP form.");
      onClose();
      router.push(routes.indicativePpmpDetail(outcome.value));

      return;
    }

    const actor = actorOf(sessionUser);
    const at = nowIso();
    const id = newId("ippmp");
    const lines = buildDivisionLines(id, eligible);
    const record: IndicativePpmp = {
      id,
      status: "draft",
      number: officePpmpNumber(year, officeId),
      fiscalYear: year,
      budgetCallId: call?.id ?? "",
      scope: "office",
      divisionId: divisionOf(officeId),
      officeId,
      version: (latest?.version ?? 0) + 1,
      previousVersionId: latest?.id,
      lines,
      totalAmount: sumAmounts(lines.map((line) => line.amount)),
      createdByName: sessionUser.name,
      history: [historyItem(actor, at, "Generated from the office's approved proposals", { toStatus: "draft", note: `${lines.length} line(s) from approved FY ${year} proposals of ${officeName(officeId, true)}.` })],
      createdAt: at,
      updatedAt: at,
    };

    addPlanningRecord("indicativePpmps", record, actor, `Generated ${ppmpLabel(record)} for ${officeName(officeId)}`);
    toast.success("Indicative PPMP generated", `${ppmpLabel(record)} lists ${lines.length} line${lines.length === 1 ? "" : "s"} totalling ${formatMoney(record.totalAmount)}. Open Print for the PPMP form.`);
    onClose();
    router.push(routes.indicativePpmpDetail(id));
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`Generate the Indicative PPMP — ${officeName(officeId, true)}`}
      description="Assembled from your office's approved proposals for the fiscal year. Capital Outlay and MOOE items of one project are listed on separate lines."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={ClipboardList} disabled={eligible.length === 0 || Boolean(activeDraft)} onClick={() => void generate()}>
            Generate {latest ? `version ${latest.version + 1}` : "PPMP"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Fiscal year" htmlFor="op-fy">
          <Select id="op-fy" value={fy} options={yearsOf(calls, proposals).map((value) => ({ value: String(value), label: `FY ${value}` }))} onChange={(event) => setFy(event.target.value)} />
        </Field>

        {activeDraft ? (
          <Alert tone="info" title={`${ppmpLabel(activeDraft)} is still a draft`}>
            Open it to refresh its lines or print it. A new version can be generated once this draft is consolidated by the Division Head.
          </Alert>
        ) : eligible.length === 0 ? (
          <Alert tone="info" title={`No approved FY ${year} proposals for ${officeName(officeId, true)}`}>
            The plan is assembled from approved proposals only. Submit your proposals and wait for the Budget Officer’s approval.
          </Alert>
        ) : (
          <div className="rounded-lg border border-slate-200">
            <ul className="divide-y divide-slate-100">
              {eligible.map((proposal) => (
                <li key={proposal.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <span className="min-w-0">
                    <span className="block font-medium text-slate-900">{proposal.title}</span>
                    <span className="block text-xs text-slate-500">
                      {proposal.number} · {(proposal.expenseClasses ?? [proposal.expenseClass]).join(" + ")}
                    </span>
                  </span>
                  <span className="font-medium tabular-nums text-slate-900">{formatMoney(fyAmount(proposal, year))}</span>
                </li>
              ))}
            </ul>
            <p className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm">
              <span className="text-slate-600">
                {eligible.length} approved proposal{eligible.length === 1 ? "" : "s"}
              </span>
              <span className="font-semibold tabular-nums text-slate-900">{formatMoney(total)}</span>
            </p>
          </div>
        )}
      </div>
    </Modal>
  );
}

export function OfficePpmpModal({ open, onClose, defaultFiscalYear }: { open: boolean; onClose: () => void; defaultFiscalYear: number }) {
  return open ? <Body onClose={onClose} defaultFiscalYear={defaultFiscalYear} /> : null;
}
