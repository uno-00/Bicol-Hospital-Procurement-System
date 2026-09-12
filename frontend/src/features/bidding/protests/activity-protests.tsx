"use client";

import Link from "next/link";
import { Gavel } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { RefCode } from "@/components/ui/data-display";
import { EmptyState } from "@/components/ui/feedback";
import { routes } from "@/config/routes";
import { formatDate } from "@/lib/format";
import { supplierName } from "@/mock/directory";
import { PROTEST_KIND_LABELS } from "@/mock/modules/bidding/constants";
import type { BidProtest } from "@/mock/modules/bidding/types";
import { protestWorkflow } from "@/mock/modules/bidding/workflows";
import { stateMeta } from "@/mock/workflow";

/** Protests and motions filed on one procurement, with the award-blocking rule stated plainly. */
export function ActivityProtests({ protests }: { protests: BidProtest[] }) {
  return (
    <Card
      title="Protests and motions for reconsideration"
      description="While a filing is unresolved, no award recommendation can be prepared for this procurement (FR-BID-009)."
      padded={false}
      className="overflow-hidden"
    >
      {protests.length === 0 ? (
        <EmptyState icon={Gavel} title="None filed" description="Protests and motions for reconsideration on this procurement appear here once recorded by the BAC Secretariat." compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {protests.map((protest) => {
            const meta = stateMeta(protestWorkflow, protest.status);

            return (
              <li key={protest.id}>
                <Link href={`${routes.protests}?id=${protest.id}`} className="row-link flex flex-wrap items-center gap-3 px-5 py-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900">
                      <RefCode>{protest.referenceNo}</RefCode> · {PROTEST_KIND_LABELS[protest.kind]}
                    </p>
                    <p className="text-xs text-slate-500">
                      {supplierName(protest.supplierId)} · filed {formatDate(protest.filedAt)} · {protest.contestedDecision}
                    </p>
                  </div>
                  <StatusBadge label={protest.decision ? `${meta.label} — ${protest.decision}` : meta.label} tone={protest.decision === "granted" ? "info" : meta.tone} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
