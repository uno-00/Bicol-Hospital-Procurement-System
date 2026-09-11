"use client";

import Link from "next/link";
import { Gavel, Scale } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DescriptionList } from "@/components/ui/data-display";
import { Alert } from "@/components/ui/feedback";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { DocumentList } from "@/components/workflow/documents";
import { WorkflowActions, WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { formatDateTime } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { supplierName } from "@/mock/directory";
import { PROTEST_KIND_LABELS } from "@/mock/modules/bidding/constants";
import type { BidProtest } from "@/mock/modules/bidding/types";
import { protestWorkflow } from "@/mock/modules/bidding/workflows";
import { officeName } from "@/mock/people";
import { documentRef } from "@/mock/seed-helpers";
import { actorOf, useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";
import { patchBiddingRecord } from "../store-ops";

/** EVAL-07: filing, status, suspension indicator, decision and history. */
export function ProtestDetail({ protest }: { protest: BidProtest }) {
  const { user, can } = useSession();
  const meta = stateMeta(protestWorkflow, protest.status);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <WorkflowStatusBadge workflow={protestWorkflow} status={protest.status} size="md" />
        <Badge tone="neutral">{PROTEST_KIND_LABELS[protest.kind]}</Badge>
        {protest.decision ? <Badge tone={protest.decision === "granted" ? "info" : "neutral"}>{protest.decision === "granted" ? "Granted" : "Denied"}</Badge> : null}
      </div>
      {meta.description ? <p className="text-sm text-slate-600">{meta.description}</p> : null}

      {protest.status !== "resolved" ? (
        <Alert tone="warning" icon={Gavel} title="Award recommendation blocked">
          No award recommendation can be prepared for {protest.activityRef} while this {protest.kind === "protest" ? "protest" : "motion"} is unresolved. How long the suspension may last and who resolves it are pending BRHMC
          confirmation (question A8).
        </Alert>
      ) : null}

      <DescriptionList
        columns={2}
        items={[
          { label: "Procurement", value: <Link href={routes.evaluation(protest.activityId)} className="font-medium text-brand-700 hover:underline">{protest.activityRef}</Link>, hint: protest.title },
          { label: "End-user office", value: officeName(protest.officeId) },
          { label: "Filed by", value: supplierName(protest.supplierId) },
          { label: "Filed", value: formatDateTime(protest.filedAt), hint: `Received by ${protest.receivedBy}` },
          { label: "Contested decision", value: protest.contestedDecision, span: 2 },
        ]}
      />

      <section>
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Grounds stated by the bidder</h3>
        <p className="mt-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">{protest.grounds}</p>
      </section>

      {protest.decisionReason ? (
        <Alert tone={protest.decision === "granted" ? "info" : "neutral"} icon={Scale} title={`Decision: ${protest.decision === "granted" ? "granted" : "denied"} — ${protest.resolvedBy ?? ""}, ${formatDateTime(protest.resolvedAt)}`}>
          {protest.decisionReason}
        </Alert>
      ) : null}

      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Actions</h3>
        <WorkflowActions workflow={protestWorkflow} record={protest} />
      </section>

      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Documents</h3>
        <DocumentList
          documents={protest.documents}
          canUpload={can("document.version.upload")}
          kinds={["Motion for reconsideration", "Protest", "Supporting evidence", "Legal opinion", "Resolution"]}
          onUpload={(file, kind) => {
            if (!user) {
              return;
            }

            patchBiddingRecord<BidProtest>(
              "bidProtests",
              protest.id,
              { documents: [...protest.documents, documentRef(newId("doc"), file.name, kind, nowIso(), user.name, { fileType: file.fileType, sizeKb: file.sizeKb, status: "pending_review" })] },
              actorOf(user),
              `Uploaded ${file.name} to ${protest.referenceNo}`,
              { historyAction: `Uploaded document: ${file.name}` },
            );
          }}
        />
      </section>

      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">History</h3>
        <HistoryTimeline history={protest.history} workflow={protestWorkflow} />
        {can("audit.trail.view") ? <AuditTrailPanel entityType="bidProtests" entityId={protest.id} /> : null}
      </section>
    </div>
  );
}
