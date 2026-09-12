"use client";

import { StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/data-display";
import { THEAD_CLASS, TH_CLASS } from "@/components/ui/data-table";
import { Alert } from "@/components/ui/feedback";
import { cn } from "@/lib/cn";
import { percentOf, subtractAmounts } from "@/lib/decimal";
import { formatDateTime } from "@/lib/format";
import { supplierName } from "@/mock/directory";
import { bidderStanding, computeRanking, STANDING_LABELS } from "@/mock/modules/bidding/rules";
import type { BidEvaluation } from "@/mock/modules/bidding/types";
import { SampleValueNote } from "../ui";
import { POSTQUAL_STANDING } from "./bidder-cards";

/** EVAL-05: ranked bidders with their eligibility state. */
export function RankingTab({ evaluation }: { evaluation: BidEvaluation }) {
  const recorded = evaluation.ranking !== undefined;
  const ranking = evaluation.ranking ?? computeRanking(evaluation);
  const lowest = ranking[0]?.calculatedAmount;
  const excluded = evaluation.bidders.filter((bidder) => !ranking.some((entry) => entry.submissionId === bidder.submissionId));

  return (
    <div className="space-y-6">
      {recorded ? (
        <Alert tone="success" title="Ranking recorded">
          Recorded by {evaluation.rankedBy ?? "the BAC Chairperson"} on {formatDateTime(evaluation.rankedAt)}. Post-qualification proceeds strictly in rank order.
        </Alert>
      ) : (
        <Alert variant="provisional" title="Provisional order — not yet recorded">
          The BAC Chairperson records the ranking after the evaluation is completed and the Bid Abstract is generated. The order below updates as results are recorded.
        </Alert>
      )}

      <Card title="Ranking" description="Lowest calculated responsive bid first." padded={false}>
        {ranking.length === 0 ? (
          <p className="px-5 py-6 text-sm text-slate-500">No bid is responsive yet. Ranking needs completed technical and financial results.</p>
        ) : (
          <div className="overflow-x-auto scroll-thin">
            <table className="min-w-full divide-y divide-slate-100 text-sm">
              <thead className={THEAD_CLASS}>
                <tr>
                  <th scope="col" className={TH_CLASS}>
                    Rank
                  </th>
                  <th scope="col" className={TH_CLASS}>
                    Bidder
                  </th>
                  <th scope="col" className={cn(TH_CLASS, "text-right")}>
                    Calculated bid
                  </th>
                  <th scope="col" className={cn(TH_CLASS, "hidden text-right sm:table-cell")}>
                    Above rank 1
                  </th>
                  <th scope="col" className={cn(TH_CLASS, "hidden text-right md:table-cell")}>
                    % of ABC
                  </th>
                  <th scope="col" className={TH_CLASS}>
                    Post-qualification
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ranking.map((entry) => (
                  <tr key={entry.submissionId}>
                    <td className="px-4 py-3 font-semibold tabular-nums text-slate-900">{entry.rank}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{supplierName(entry.supplierId)}</td>
                    <td className="px-4 py-3 text-right font-semibold">
                      <Money value={entry.calculatedAmount} />
                    </td>
                    <td className="hidden px-4 py-3 text-right text-slate-600 sm:table-cell">{lowest && entry.rank > 1 ? <Money value={subtractAmounts(entry.calculatedAmount, lowest)} /> : "—"}</td>
                    <td className="hidden px-4 py-3 text-right tabular-nums text-slate-600 md:table-cell">{percentOf(entry.calculatedAmount, evaluation.abc).toFixed(2)}%</td>
                    <td className="px-4 py-3">
                      {recorded ? <StatusBadge label={POSTQUAL_STANDING[entry.postQual].label} tone={POSTQUAL_STANDING[entry.postQual].tone} /> : <span className="text-xs text-slate-500">After ranking</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {excluded.length > 0 ? (
          <div className="border-t border-slate-100 px-5 py-3">
            <p className="text-[13px] text-slate-500">Not ranked</p>
            <ul className="mt-1.5 space-y-1 text-sm text-slate-600">
              {excluded.map((bidder) => (
                <li key={bidder.submissionId}>
                  <span className="font-medium text-slate-800">{supplierName(bidder.supplierId)}</span> — {STANDING_LABELS[bidderStanding(bidder, evaluation.abc)]}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </Card>

      <SampleValueNote decision="tie-breaking between equal calculated bids — the earlier submission is ranked first" />
    </div>
  );
}
