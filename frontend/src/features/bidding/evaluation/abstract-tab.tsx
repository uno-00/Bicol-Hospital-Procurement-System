"use client";

import { FileSpreadsheet, Printer, Sparkles } from "lucide-react";
import { Badge, MockBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/data-display";
import { useToast } from "@/components/ui/toast";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { nowIso } from "@/mock/actions";
import { supplierName } from "@/mock/directory";
import { BAC_ROSTER } from "@/mock/modules/bidding/constants";
import { STANDING_LABELS, bidderStanding, computeRanking, correctionTotal } from "@/mock/modules/bidding/rules";
import type { BidEvaluation, BidOpening } from "@/mock/modules/bidding/types";
import { officeName } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import { patchBiddingRecord } from "../store-ops";

/** EVAL-04: the Bid Abstract, printable, with its source and version. */
export function AbstractTab({ evaluation, opening, canGenerate }: { evaluation: BidEvaluation; opening?: BidOpening; canGenerate: boolean }) {
  const { user } = useSession();
  const toast = useToast();
  const calculatedStage = evaluation.status === "completed" || evaluation.status === "ranked" || evaluation.status === "failed";
  const ranking = evaluation.ranking ?? (calculatedStage ? computeRanking(evaluation) : []);
  const rankOf = (submissionId: string) => ranking.find((entry) => entry.submissionId === submissionId)?.rank;
  const ordered = [...evaluation.bidders].sort((a, b) => (rankOf(a.submissionId) ?? 99) - (rankOf(b.submissionId) ?? 99));
  const suffix = evaluation.activityId.replace(/^act-/, "");

  function generate() {
    if (!user) {
      return;
    }

    const abstractNo = `BA-${suffix}`;

    patchBiddingRecord<BidEvaluation>("bidEvaluations", evaluation.id, { abstractNo, abstractGeneratedAt: nowIso(), abstractGeneratedBy: user.name }, actorOf(user), `Generated Bid Abstract ${abstractNo}: ${evaluation.activityRef}`, {
      historyAction: `Generated Bid Abstract ${abstractNo}`,
      auditAction: "bidding.abstract.generate",
    });
    toast.success(`Bid Abstract ${abstractNo} generated`, "The BAC Chairperson can now record the ranking.");
  }

  return (
    <Card
      title={evaluation.abstractNo ? `Bid Abstract ${evaluation.abstractNo}` : "Bid Abstract"}
      description={calculatedStage ? "Abstract of bids as calculated." : "Abstract of bids as read — the calculated version follows the financial evaluation."}
      icon={FileSpreadsheet}
      className="print:border-0 print:shadow-none"
      actions={
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Badge tone="neutral">Source: Bid Opening record v{opening?.recordVersion ?? 1}</Badge>
          <Badge tone={calculatedStage ? "violet" : "info"}>{calculatedStage ? "As calculated" : "As read"}</Badge>
          {canGenerate && evaluation.status === "completed" && !evaluation.abstractGeneratedAt ? (
            <Button size="sm" icon={Sparkles} onClick={generate}>
              Generate Bid Abstract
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

        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Procurement</dt>
            <dd className="text-slate-900">{evaluation.title}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Reference</dt>
            <dd className="text-slate-900">
              {evaluation.activityRef} · {evaluation.modeLabel}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">End-user office</dt>
            <dd className="text-slate-900">{officeName(evaluation.officeId)}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Approved budget (ABC)</dt>
            <dd className="font-semibold text-slate-900">{formatMoney(evaluation.abc)}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Bids opened</dt>
            <dd className="text-slate-900">{formatDateTime(evaluation.openedAt)}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Abstract</dt>
            <dd className="text-slate-900">
              {evaluation.abstractGeneratedAt ? `${evaluation.abstractNo} · generated ${formatDate(evaluation.abstractGeneratedAt)} by ${evaluation.abstractGeneratedBy}` : "Not yet generated"}
            </dd>
          </div>
        </dl>

        <div className="overflow-x-auto scroll-thin rounded-lg border border-slate-200 print:overflow-visible">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50">
              <tr className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                <th scope="col" className="px-3 py-2.5 text-left">Rank</th>
                <th scope="col" className="px-3 py-2.5 text-left">Bidder</th>
                <th scope="col" className="px-3 py-2.5 text-left">Bid security</th>
                <th scope="col" className="px-3 py-2.5 text-right">As read</th>
                <th scope="col" className="px-3 py-2.5 text-right">Corrections</th>
                <th scope="col" className="px-3 py-2.5 text-right">Calculated</th>
                <th scope="col" className="px-3 py-2.5 text-left">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ordered.map((bidder) => {
                const rank = rankOf(bidder.submissionId);
                const standing = bidderStanding(bidder, evaluation.abc);

                return (
                  <tr key={bidder.submissionId}>
                    <td className="px-3 py-2.5 tabular-nums font-semibold text-slate-900">{rank ?? "—"}</td>
                    <td className="px-3 py-2.5 font-medium text-slate-900">{supplierName(bidder.supplierId)}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">
                      {bidder.bidSecurity ? `${bidder.bidSecurity.form}${bidder.bidSecurity.form.toLowerCase().includes("declaration") ? "" : ` · ${formatMoney(bidder.bidSecurity.amount)}`}` : "Not required"}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <Money value={bidder.amountAsRead} />
                    </td>
                    <td className="px-3 py-2.5 text-right">{bidder.financial.corrections.length > 0 ? <Money value={correctionTotal(bidder)} /> : "—"}</td>
                    <td className="px-3 py-2.5 text-right font-semibold">{bidder.financial.calculatedAmount ? <Money value={bidder.financial.calculatedAmount} /> : "—"}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">{rank === 1 ? "Lowest calculated responsive bid" : STANDING_LABELS[standing]}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="grid gap-6 pt-4 text-center text-xs text-slate-600 sm:grid-cols-3 lg:grid-cols-5">
          {BAC_ROSTER.map((member) => (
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
