"use client";

import { Gavel, Scale } from "lucide-react";
import { DescriptionList, RefCode } from "@/components/ui/data-display";
import { Alert } from "@/components/ui/feedback";
import { TextLink } from "@/components/ui/text-link";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { DocumentList } from "@/components/workflow/documents";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { runProtestAction } from "@/lib/api/procurement-commands";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { supplierName } from "@/mock/directory";
import type { BidProtest } from "@/mock/modules/bidding/types";
import { protestWorkflow } from "@/mock/modules/bidding/workflows";
import { officeName } from "@/mock/people";
import { documentRef } from "@/mock/seed-helpers";
import { actorOf, useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";
import { NextStepActions } from "../status-card";
import { patchBiddingRecord } from "../store-ops";

const SECTION_TITLE = "text-sm font-semibold text-slate-900";

/** EVAL-07: filing, status, suspension indicator, decision and history. */
export function ProtestDetail({ protest }: { protest: BidProtest }) {
  const { user, can } = useSession();
  const meta = stateMeta(protestWorkflow, protest.status);

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <WorkflowStatusBadge workflow={protestWorkflow} status={protest.status} size="md" />
        {meta.description ? <p className="text-sm text-slate-600">{meta.description}</p> : null}
      </div>

      {protest.status !== "resolved" ? (
        <Alert tone="warning" icon={Gavel} title="Award recommendation blocked">
          No award recommendation can be prepared for {protest.activityRef} while this {protest.kind === "protest" ? "protest" : "motion"} is unresolved.{" "}
          {protest.decisionDueOn
            ? `The ${protest.kind === "protest" ? "HoPE" : "BAC"} decides by ${formatDate(protest.decisionDueOn)} (IRR Sec. ${protest.kind === "protest" ? "84.1" : "83.1"}).`
            : PROCUREMENT_FROM_API
              ? "The decision periods of IRR Sec. 83 and 84 are not loaded on this server."
              : "How long the suspension may last and who resolves it are pending BRHMC confirmation (question A8)."}
        </Alert>
      ) : null}

      {protest.decisionReason ? (
        <Alert tone="info" icon={Scale} title={`Decision: ${protest.decision === "granted" ? "granted" : "denied"} — ${protest.resolvedBy ?? ""}, ${formatDateTime(protest.resolvedAt)}`}>
          {protest.decisionReason}
        </Alert>
      ) : null}

      <section className="space-y-3">
        <h3 className={SECTION_TITLE}>Next step</h3>
        <NextStepActions workflow={protestWorkflow} record={protest} runner={PROCUREMENT_FROM_API ? (actionCode, reason) => runProtestAction(protest, actionCode, reason) : undefined} />
      </section>

      <DescriptionList
        columns={2}
        items={[
          {
            label: "Procurement",
            value: (
              <TextLink href={routes.evaluation(protest.activityId)}>
                <RefCode>{protest.activityRef}</RefCode>
              </TextLink>
            ),
            hint: protest.title,
          },
          { label: "End-user office", value: officeName(protest.officeId) },
          { label: "Filed by", value: supplierName(protest.supplierId) },
          { label: "Filed", value: formatDateTime(protest.filedAt), hint: `Received by ${protest.receivedBy}` },
          ...(protest.notifiedOn ? [{ label: "Bidder notified of the decision", value: formatDate(protest.notifiedOn) }] : []),
          ...(protest.protestFee ? [{ label: "Protest fee", value: formatMoney(protest.protestFee), hint: "Non-refundable, IRR Sec. 83.2" }] : []),
          ...(protest.decisionDueOn ? [{ label: "Decision due", value: formatDate(protest.decisionDueOn), hint: protest.kind === "protest" ? "HoPE, IRR Sec. 84.1" : "BAC, IRR Sec. 83.1" }] : []),
          { label: "Contested decision", value: protest.contestedDecision, span: 2 },
        ]}
      />

      <section>
        <h3 className={SECTION_TITLE}>Grounds stated by the bidder</h3>
        <p className="mt-2 border-l-2 border-slate-200 pl-3 text-sm text-slate-700">{protest.grounds}</p>
      </section>

      <section className="space-y-3">
        <h3 className={SECTION_TITLE}>Documents</h3>
        <DocumentList
          documents={protest.documents}
          canUpload={!PROCUREMENT_FROM_API && can("document.version.upload")}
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
        <h3 className={SECTION_TITLE}>History</h3>
        <HistoryTimeline history={protest.history} workflow={protestWorkflow} />
        {can("audit.trail.view") ? <AuditTrailPanel entityType="bidProtests" entityId={protest.id} /> : null}
      </section>
    </div>
  );
}
