"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, PencilLine } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DescriptionList, Money } from "@/components/ui/data-display";
import { Alert } from "@/components/ui/feedback";
import { HistoryTimeline } from "@/components/workflow/history";
import { WorkflowActions, WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { compareAmounts } from "@/lib/decimal";
import { formatDateTime, formatMoney } from "@/lib/format";
import { useCollection } from "@/mock/hooks";
import { balanceFor, fundUnallocated, sumLines } from "@/mock/modules/budget/balances";
import type { Allocation, Fund, LedgerEntry } from "@/mock/modules/budget/types";
import { allocationWorkflow } from "@/mock/modules/budget/workflows";
import { canSeeOffice, officeName, userName } from "@/mock/people";
import { useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";
import { AllocationFormModal } from "./allocation-form";
import { BalanceBar, BalanceFigures, FundClassBadge } from "./ui";

function lastReason(allocation: Allocation, code: string): string | undefined {
  return [...allocation.history].reverse().find((entry) => entry.actionCode === code)?.reason;
}

/** Everything about one allocation, shown in the allocations side panel. */
export function AllocationPanel({ allocation }: { allocation: Allocation }) {
  const { user, can } = useSession();
  const funds = useCollection<Fund>("funds");
  const allocations = useCollection<Allocation>("allocations");
  const ledger = useCollection<LedgerEntry>("ledgerEntries");
  const [editing, setEditing] = useState(false);

  if (!user) {
    return null;
  }

  const meta = stateMeta(allocationWorkflow, allocation.status);
  const fundIds = Array.from(new Set([...allocation.lines, ...(allocation.confirmedLines ?? [])].map((line) => line.fundId)));
  const balance = balanceFor(allocations, ledger, allocation.fiscalYear, allocation.officeId);
  const inScope = canSeeOffice(user, allocation.officeId);
  const canEdit = (allocation.status === "draft" || allocation.status === "revision") && can("budget.allocation.create") && inScope;
  const revisionReason = allocation.status === "revision" ? lastReason(allocation, "revise") : undefined;
  const returnReason = allocation.status === "draft" ? lastReason(allocation, "return") : undefined;
  const changed = allocation.confirmedAmount !== null && compareAmounts(allocation.amount, allocation.confirmedAmount) !== 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <WorkflowStatusBadge workflow={allocationWorkflow} status={allocation.status} size="md" />
        <Badge tone={allocation.kind === "annual" ? "brand" : "violet"}>{allocation.kind === "annual" ? "Annual allocation" : "Augmentation"}</Badge>
        <Badge tone="neutral">{officeName(allocation.officeId, true)}</Badge>
      </div>
      {meta.description ? <p className="-mt-3 text-sm text-slate-600">{meta.description}</p> : null}

      {revisionReason ? (
        <Alert tone="violet" title="Opened for revision">
          <p>“{revisionReason}”</p>
          <p className="mt-1 text-xs">The confirmed {formatMoney(allocation.confirmedAmount)} stays in force until the revised amounts are confirmed.</p>
        </Alert>
      ) : null}
      {returnReason ? (
        <Alert tone="warning" title="Returned for correction">
          “{returnReason}”
        </Alert>
      ) : null}
      {allocation.status === "for_confirmation" || allocation.status === "draft" ? (
        <Alert tone="info">{allocation.confirmedLines ? "The last confirmed amounts stay in force until this revision is confirmed." : "Not yet in force. The amounts take effect when the Budget Officer confirms them."}</Alert>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-slate-200">
        <table className="min-w-full divide-y divide-slate-100 text-sm">
          <thead className="bg-slate-50/80 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-2 text-left font-semibold">Fund</th>
              <th className="px-4 py-2 text-right font-semibold">Proposed</th>
              <th className="px-4 py-2 text-right font-semibold">In force</th>
              <th className="hidden px-4 py-2 text-right font-semibold sm:table-cell">Fund unallocated</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {fundIds.map((fundId) => {
              const fund = funds.find((candidate) => candidate.id === fundId);

              return (
                <tr key={fundId}>
                  <td className="px-4 py-2.5">
                    <span className="flex items-center gap-2">
                      <FundClassBadge code={fund?.classCode} />
                      {fund ? (
                        <Link href={routes.fund(fund.id)} className="text-slate-800 hover:text-brand-700 hover:underline">
                          {fund.title}
                        </Link>
                      ) : (
                        <span className="text-slate-500">Unknown fund</span>
                      )}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{formatMoney(sumLines(allocation.lines, fundId))}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{allocation.confirmedLines ? formatMoney(sumLines(allocation.confirmedLines, fundId)) : "—"}</td>
                  <td className="hidden px-4 py-2.5 text-right tabular-nums text-slate-500 sm:table-cell">{fund ? formatMoney(fundUnallocated(fund, allocations)) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="bg-slate-50/60 font-semibold">
            <tr>
              <td className="px-4 py-2.5 text-slate-700">Total</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{formatMoney(allocation.amount)}</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{allocation.confirmedAmount ? formatMoney(allocation.confirmedAmount) : "—"}</td>
              <td className="hidden sm:table-cell" />
            </tr>
          </tfoot>
        </table>
      </div>
      {changed ? <p className="-mt-3 text-xs text-violet-700">The proposed amounts differ from the amounts in force.</p> : null}

      {canEdit ? (
        <Button variant="secondary" size="sm" icon={PencilLine} onClick={() => setEditing(true)}>
          Edit fund lines
        </Button>
      ) : null}

      <DescriptionList
        items={[
          { label: "Reference", value: allocation.number },
          { label: "Fiscal year", value: `FY ${allocation.fiscalYear}` },
          { label: "Purpose", value: allocation.purpose, span: 2 },
          { label: "Requested", value: <Money value={allocation.requestedAmount} /> },
          { label: "Prepared by", value: userName(allocation.preparedById) },
          { label: "Confirmed by", value: allocation.confirmedById ? `${userName(allocation.confirmedById)}, ${formatDateTime(allocation.confirmedAt)}` : "Not yet confirmed", span: 2 },
        ]}
      />

      <div className="space-y-3 rounded-xl border border-slate-200 p-4">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-sm font-semibold text-slate-900">{officeName(allocation.officeId)} — balance FY {allocation.fiscalYear}</p>
          <Link href={routes.ledger} className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline">
            Ledger <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
        <BalanceBar balance={balance} />
        <BalanceFigures balance={balance} />
      </div>

      <div className="space-y-3 rounded-xl border border-slate-200 p-4">
        <p className="text-sm font-semibold text-slate-900">Actions</p>
        <WorkflowActions workflow={allocationWorkflow} record={allocation} />
      </div>

      <div>
        <p className="mb-3 text-sm font-semibold text-slate-900">History</p>
        <HistoryTimeline history={allocation.history} workflow={allocationWorkflow} />
      </div>

      <AllocationFormModal open={editing} onClose={() => setEditing(false)} allocation={allocation} />
    </div>
  );
}
