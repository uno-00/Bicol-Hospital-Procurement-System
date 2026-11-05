"use client";

import type { ReactNode } from "react";
import { Printer, Sparkles } from "lucide-react";
import { MockBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/data-display";
import { THEAD_CLASS, TH_CLASS } from "@/components/ui/data-table";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { generateBidAbstract } from "@/lib/api/procurement-commands";
import { cn } from "@/lib/cn";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { nowIso } from "@/mock/actions";
import { supplierName } from "@/mock/directory";
import { BAC_ROSTER } from "@/mock/modules/bidding/constants";
import { STANDING_LABELS, bidderStanding, computeRanking, correctionTotal, openingRoster } from "@/mock/modules/bidding/rules";
import type { BidEvaluation, BidOpening } from "@/mock/modules/bidding/types";
import { officeName } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import { patchBiddingRecord } from "../store-ops";

/** Sentence case on screen; the printed abstract keeps its formal capitals. */
const FIELD_LABEL = "text-[13px] text-slate-500 print:text-xs print:font-medium print:uppercase print:tracking-wide";

/** EVAL-04: the Bid Abstract, printable, with its source and version. */
export function AbstractTab({ evaluation, opening, canGenerate }: { evaluation: BidEvaluation; opening?: BidOpening; canGenerate: boolean }) {
  const { user } = useSession();
  const toast = useToast();
  const calculatedStage = evaluation.status === "completed" || evaluation.status === "ranked" || evaluation.status === "failed";
  const ranking = evaluation.ranking ?? (calculatedStage ? computeRanking(evaluation) : []);
  const rankOf = (submissionId: string) => ranking.find((entry) => entry.submissionId === submissionId)?.rank;
  const ordered = [...evaluation.bidders].sort((a, b) => (rankOf(a.submissionId) ?? 99) - (rankOf(b.submissionId) ?? 99));
  const suffix = evaluation.activityId.replace(/^act-/, "");

  async function generate() {
    if (!user) {
      return;
    }

    if (PROCUREMENT_FROM_API) {
      // Numbered and frozen with a hash by the backend from the findings on record.
      const outcome = await generateBidAbstract(evaluation.activityId);

      if (!outcome.ok) {
        toast.error("Bid Abstract not generated", outcome.error);
        return;
      }

      toast.success("Bid Abstract generated", "The BAC Chairperson can now record the ranking.");
      return;
    }

    const abstractNo = `BA-${suffix}`;

    patchBiddingRecord<BidEvaluation>("bidEvaluations", evaluation.id, { abstractNo, abstractGeneratedAt: nowIso(), abstractGeneratedBy: user.name }, actorOf(user), `Generated Bid Abstract ${abstractNo}: ${evaluation.activityRef}`, {
      historyAction: `Generated Bid Abstract ${abstractNo}`,
      auditAction: "bidding.abstract.generate",
    });
    toast.success(`Bid Abstract ${abstractNo} generated`, "The BAC Chairperson can now record the ranking.");
  }

  const fields: Array<{ label: string; value: ReactNode }> = [
    { label: "Procurement", value: evaluation.title },
    { label: "Reference", value: `${evaluation.activityRef} · ${evaluation.modeLabel}` },
    { label: "End-user office", value: officeName(evaluation.officeId) },
    { label: "Approved budget (ABC)", value: <span className="font-semibold">{formatMoney(evaluation.abc)}</span> },
    { label: "Bids opened", value: formatDateTime(evaluation.openedAt) },
    {
      label: "Abstract",
      value: evaluation.abstractGeneratedAt ? `${evaluation.abstractNo} · generated ${formatDate(evaluation.abstractGeneratedAt)}${evaluation.abstractGeneratedBy ? ` by ${evaluation.abstractGeneratedBy}` : ""}` : "Not yet generated",
    },
  ];

  return (
    <Card
      title={evaluation.abstractNo ? `Bid Abstract ${evaluation.abstractNo}` : "Bid Abstract"}
      description={`${calculatedStage ? "Abstract of bids as calculated" : "Abstract of bids as read — the calculated version follows the financial evaluation"}. Source: Bid Opening record v${opening?.recordVersion ?? 1}.`}
      className="print:border-0 print:shadow-none"
      actions={
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {canGenerate && evaluation.status === "completed" && (!evaluation.abstractGeneratedAt || evaluation.abstractStale) ? (
            <Button size="sm" icon={Sparkles} onClick={() => void generate()}>
              {evaluation.abstractStale ? "Generate again" : "Generate Bid Abstract"}
            </Button>
          ) : null}
          <Button size="sm" variant="secondary" icon={Printer} onClick={() => window.print()}>
            Print
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="hidden text-center print:block">
          <p className="text-sm font-semibold uppercase tracking-wide">Bicol Regional Hospital and Medical Center</p>
          <p className="text-sm">Bids and Awards Committee</p>
          <p className="mt-3 text-base font-bold uppercase">Abstract of Bids {calculatedStage ? "as Calculated" : "as Read"}</p>
        </div>

        <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
          {fields.map((field) => (
            <div key={field.label}>
              <dt className={FIELD_LABEL}>{field.label}</dt>
              <dd className="mt-0.5 text-slate-900">{field.value}</dd>
            </div>
          ))}
        </dl>

        <div className="overflow-x-auto scroll-thin rounded-lg border border-slate-200 print:overflow-visible">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className={THEAD_CLASS}>
              <tr className="print:uppercase print:tracking-wide">
                <th scope="col" className={TH_CLASS}>
                  Rank
                </th>
                <th scope="col" className={TH_CLASS}>
                  Bidder
                </th>
                <th scope="col" className={TH_CLASS}>
                  Bid security
                </th>
                <th scope="col" className={cn(TH_CLASS, "text-right")}>
                  As read
                </th>
                <th scope="col" className={cn(TH_CLASS, "text-right")}>
                  Corrections
                </th>
                <th scope="col" className={cn(TH_CLASS, "text-right")}>
                  Calculated
                </th>
                <th scope="col" className={TH_CLASS}>
                  Remarks
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ordered.map((bidder) => {
                const rank = rankOf(bidder.submissionId);
                const standing = bidderStanding(bidder, evaluation.abc);

                return (
                  <tr key={bidder.submissionId}>
                    <td className="px-4 py-2.5 font-semibold tabular-nums text-slate-900">{rank ?? "—"}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{supplierName(bidder.supplierId)}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">
                      {bidder.bidSecurity ? `${bidder.bidSecurity.form}${bidder.bidSecurity.form.toLowerCase().includes("declaration") ? "" : ` · ${formatMoney(bidder.bidSecurity.amount)}`}` : "Not required"}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Money value={bidder.amountAsRead} />
                    </td>
                    <td className="px-4 py-2.5 text-right">{bidder.financial.corrections.length > 0 ? <Money value={correctionTotal(bidder)} /> : "—"}</td>
                    <td className="px-4 py-2.5 text-right font-semibold">{bidder.financial.calculatedAmount ? <Money value={bidder.financial.calculatedAmount} /> : "—"}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">{rank === 1 ? "Lowest calculated responsive bid" : STANDING_LABELS[standing]}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="grid gap-6 pt-4 text-center text-xs text-slate-600 sm:grid-cols-3 lg:grid-cols-5">
          {(opening ? openingRoster(opening) : BAC_ROSTER).map((member) => (
            <div key={member.id}>
              <div className="mx-auto mb-1 h-8 w-full max-w-40 border-b border-slate-400" aria-hidden />
              <p className="font-medium text-slate-800">{member.name}</p>
              <p>{member.position}</p>
            </div>
          ))}
        </div>

        <p className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <MockBadge>Layout pending BRHMC approval</MockBadge>
          Printed from BPMS. Signatures are applied on paper; the system does not claim a digital signature.
        </p>
      </div>
    </Card>
  );
}
