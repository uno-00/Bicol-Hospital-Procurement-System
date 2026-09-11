"use client";

import { Award } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Money } from "@/components/ui/data-display";
import { cn } from "@/lib/cn";
import { supplierById } from "@/mock/directory";
import { bidderStanding, calculatedOf } from "@/mock/modules/bidding/rules";
import type { BidEvaluation, PostQualStanding } from "@/mock/modules/bidding/types";
import type { Tone } from "@/mock/types";
import { ResultIcon, StandingBadge } from "../ui";

export const POSTQUAL_STANDING: Record<PostQualStanding, { label: string; tone: Tone }> = {
  not_started: { label: "Waiting", tone: "neutral" },
  in_progress: { label: "Post-qual in progress", tone: "info" },
  for_decision: { label: "Post-qual findings submitted", tone: "warning" },
  passed: { label: "Post-qualified", tone: "success" },
  failed: { label: "Post-disqualified", tone: "danger" },
};

/** One card per opened bid, summarising where it stands. */
export function BidderCards({ evaluation }: { evaluation: BidEvaluation }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {evaluation.bidders.map((bidder) => {
        const supplier = supplierById(bidder.supplierId);
        const standing = bidderStanding(bidder, evaluation.abc);
        const rank = evaluation.ranking?.find((entry) => entry.submissionId === bidder.submissionId);
        const passedSpecs = bidder.technical.items.filter((item) => item.result === "pass").length;
        const calculated = calculatedOf(bidder);
        const eliminated = standing === "failed_completeness" || standing === "failed_technical" || standing === "over_abc" || rank?.postQual === "failed";

        return (
          <article key={bidder.submissionId} className={cn("flex flex-col rounded-xl border bg-white p-4 shadow-card", rank?.rank === 1 && rank.postQual !== "failed" ? "border-brand-300" : "border-slate-200", eliminated && "bg-slate-50/70")}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900" title={supplier?.name}>
                  {supplier?.name ?? bidder.supplierId}
                </p>
                <p className="font-mono text-[11px] text-slate-500">{bidder.receiptNo}</p>
              </div>
              {rank ? (
                <Badge tone={rank.rank === 1 ? "brand" : "neutral"} icon={rank.rank === 1 ? Award : undefined}>
                  Rank {rank.rank}
                </Badge>
              ) : null}
            </div>
            <div className="mt-3 flex items-baseline justify-between gap-2">
              <span className="text-xs text-slate-500">As read</span>
              <Money value={bidder.amountAsRead} className="text-sm font-medium text-slate-800" />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs text-slate-500">Calculated</span>
              {calculated ? <Money value={calculated} className="text-sm font-semibold text-slate-900" /> : <span className="text-xs text-slate-400">Not yet</span>}
            </div>
            <ul className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
              <li className="flex items-center gap-2">
                <ResultIcon result={bidder.completeness.result === "pending" ? "pending" : bidder.completeness.result} className="size-3.5" />
                Completeness {bidder.completeness.result === "pending" ? "pending" : bidder.completeness.result === "complete" ? "complete" : `incomplete (${bidder.completeness.missing.length} missing)`}
              </li>
              <li className="flex items-center gap-2">
                <ResultIcon result={bidder.technical.result} className="size-3.5" />
                Technical: {passedSpecs} of {bidder.technical.items.length} specifications passed
              </li>
            </ul>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <StandingBadge standing={standing} />
              {rank && rank.postQual !== "not_started" ? <StatusBadge label={POSTQUAL_STANDING[rank.postQual].label} tone={POSTQUAL_STANDING[rank.postQual].tone} /> : null}
            </div>
          </article>
        );
      })}
    </div>
  );
}
