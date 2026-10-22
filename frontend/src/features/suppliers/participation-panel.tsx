"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Lock, LogIn, Receipt, Send, Undo2 } from "lucide-react";
import { MockBadge, StatusBadge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { RefCode } from "@/components/ui/data-display";
import { Alert } from "@/components/ui/feedback";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { joinPortalOpportunity, withdrawPortalBid } from "@/lib/api/portal-sync";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { documentReadiness } from "@/mock/modules/suppliers/rules";
import type { BidSubmissionRecord, SupplierParticipation, SupplierProfile } from "@/mock/modules/suppliers/types";
import { joinOpportunity, withdrawSealedBid } from "./actions";
import { SampleValue } from "./disclosure";
import { GateChecklist, type GateCheck } from "./gate-checklist";
import { PARTICIPATION_META, shortHash, supplierStatusMeta } from "./labels";
import { intakeMessage, isPastDemoNow, type Opportunity } from "./opportunities";
import { effectiveParticipationStatus } from "./participation";
import type { PortalContext } from "./portal";

export interface ParticipationPanelProps {
  opportunity: Opportunity;
  profile: SupplierProfile;
  participation: SupplierParticipation | undefined;
  submission: BidSubmissionRecord | undefined;
  portal: PortalContext;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right text-slate-900">{children}</dd>
    </div>
  );
}

/**
 * The supplier's standing in one opportunity: the eligibility gate and the
 * join action, then the sealed-bid receipt and withdrawal before the deadline.
 */
export function ParticipationPanel({ opportunity, profile, participation, submission, portal }: ParticipationPanelProps) {
  const toast = useToast();
  const [joinOpen, setJoinOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const readiness = useMemo(() => documentReadiness(profile), [profile]);

  const status = participation ? effectiveParticipationStatus(participation, submission) : null;
  const meta = status ? PARTICIPATION_META[status] : null;
  const standing = supplierStatusMeta(profile.status);
  const flagged = [...readiness.missing, ...readiness.expired, ...readiness.needsCorrection];
  const checks: GateCheck[] = [
    {
      id: "standing",
      label: "Company approved and in good standing",
      passed: profile.status === "approved",
      detail: profile.status === "approved" ? undefined : `Registration status: ${standing.label}.`,
    },
    {
      id: "documents",
      label: "Registration documents present, current and not flagged",
      passed: flagged.length === 0,
      detail: flagged.length > 0 ? `Needs attention: ${flagged.map((item) => item.requirement.shortLabel).join(", ")}.` : undefined,
    },
    {
      id: "open",
      label: "Opportunity open to participants",
      passed: opportunity.joinable,
      detail: opportunity.deadline ? `Deadline ${formatDateTime(opportunity.deadline)}` : undefined,
    },
  ];
  const canJoin = portal.can("portal.participation.join");
  const canBid = portal.can("portal.bid.submit");
  const joinReady = canJoin && checks.every((check) => check.passed);
  const canWithdraw = Boolean(submission && submission.status === "submitted" && opportunity.acceptingBids && canBid);
  const withdrawnAt = participation?.status === "withdrawn" ? [...participation.history].reverse().find((entry) => entry.action.startsWith("Withdrew"))?.at : undefined;

  async function join(): Promise<string | void> {
    if (!portal.actor) {
      return "Your session has ended. Sign in again to continue.";
    }

    if (PROCUREMENT_FROM_API) {
      // The backend checks the standing, the documents and the deadline.
      const outcome = await joinPortalOpportunity(opportunity.activityId);

      if (!outcome.ok) {
        return outcome.error;
      }

      toast.success(`You joined ${opportunity.reference}`, opportunity.acceptingBids ? "You can now submit a sealed bid before the deadline." : "Bid bulletins and answers to clarifications will appear in your notices.");
      return;
    }

    if (!opportunity.joinable || isPastDemoNow(opportunity.deadline)) {
      return "This opportunity is no longer open to new participants.";
    }

    if (!joinReady) {
      return "Your company does not pass the eligibility check for joining. Review the items above.";
    }

    joinOpportunity({
      supplierId: profile.id,
      supplierName: profile.name,
      activityId: opportunity.activityId,
      activityRef: opportunity.reference,
      activityTitle: opportunity.title,
      projectKey: opportunity.key,
      negotiated: opportunity.negotiated,
      actor: portal.actor,
    });
    toast.success(`You joined ${opportunity.reference}`, opportunity.acceptingBids ? "You can now submit a sealed bid before the deadline." : "Bid bulletins and answers to clarifications will appear in your notices.");
  }

  async function withdraw(reason: string): Promise<string | void> {
    if (!portal.actor || !submission) {
      return "Your session has ended. Sign in again to continue.";
    }

    if (PROCUREMENT_FROM_API) {
      const outcome = await withdrawPortalBid(submission.id);

      if (!outcome.ok) {
        return outcome.error;
      }

      toast.success("Bid withdrawn", "The sealed bid will not be opened. You may submit a new bid before the deadline.");
      return;
    }

    if (isPastDemoNow(opportunity.deadline)) {
      return "The deadline has passed. Submitted bids can no longer be withdrawn.";
    }

    withdrawSealedBid(submission, participation, reason, portal.actor, profile.name);
    toast.success("Bid withdrawn", "The sealed bid will be returned unopened. You may submit a new bid before the deadline.");
  }

  return (
    <Card title="Your participation">
      <div className="space-y-4">
        {participation && meta ? (
          <>
            <StatusBadge label={meta.label} tone={meta.tone} size="md" />
            <dl className="space-y-2">
              <Fact label="Joined">{formatDate(participation.joinedAt)}</Fact>
              <Fact label="Joined by">{participation.joinedBy}</Fact>
              {opportunity.negotiated || PROCUREMENT_FROM_API ? null : (
                <Fact label="Bidding documents fee">
                  {participation.docsFeeReceiptNo ? (
                    <span className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      OR No. <RefCode>{participation.docsFeeReceiptNo}</RefCode> <MockBadge>Recorded by staff</MockBadge>
                    </span>
                  ) : (
                    <span className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      Pay at the BRHMC Cashier <SampleValue>{formatMoney(opportunity.docsFee)}</SampleValue>
                    </span>
                  )}
                </Fact>
              )}
            </dl>
            {participation.outcome ? <p className="rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-700">{participation.outcome}</p> : null}
          </>
        ) : (
          <p className="text-sm text-slate-600">
            {opportunity.joinable
              ? "Join to obtain the bidding documents, receive bid bulletins, ask clarifications and submit a sealed bid."
              : "This opportunity is not open to new participants."}
          </p>
        )}

        {submission ? (
          <div className="border-t border-slate-100 pt-4">
            <p className="flex items-center gap-2 text-sm font-medium text-slate-900">
              <Lock className="size-4 text-slate-400" aria-hidden /> {submission.sealed ? "Sealed bid received" : "Bid opened"}
            </p>
            <dl className="mt-3 space-y-1.5">
              <Fact label="Receipt no.">
                <RefCode>{submission.receiptNo}</RefCode>
              </Fact>
              <Fact label="Received">{formatDateTime(submission.submittedAt)}</Fact>
              <Fact label="Hash">
                <span className="font-mono text-xs">{shortHash(submission.receiptHash)}</span>
              </Fact>
            </dl>
            <p className="mt-3 text-xs text-slate-500">
              {submission.sealed ? `Unreadable by anyone until the authorised opening on ${formatDateTime(opportunity.openingAt)}.` : "Opened at the authorised opening in the presence of the BAC and observers."}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <LinkButton href={`${routes.portalSubmissions}?receipt=${encodeURIComponent(submission.id)}`} size="sm" variant="secondary" icon={Receipt}>
                View receipt
              </LinkButton>
              {canWithdraw ? (
                <Button size="sm" variant="danger-outline" icon={Undo2} onClick={() => setWithdrawOpen(true)}>
                  Withdraw bid
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}

        {!participation && opportunity.joinable ? (
          <div className="space-y-3 border-t border-slate-100 pt-4">
            <p className="text-sm font-medium text-slate-900">Eligibility check</p>
            <GateChecklist checks={checks} />
            <Button className="w-full" icon={LogIn} disabled={!joinReady} onClick={() => setJoinOpen(true)}>
              Join opportunity
            </Button>
            {!canJoin ? <p className="text-xs text-slate-500">Joining opens once your company is approved and in good standing.</p> : null}
          </div>
        ) : null}

        {participation?.status === "joined" && !submission ? (
          opportunity.acceptingBids ? (
            canBid ? (
              <LinkButton href={routes.portalSubmit(opportunity.activityId)} icon={Send} className="w-full">
                Submit sealed bid
              </LinkButton>
            ) : (
              <Alert tone="warning">Your account cannot submit bids at the moment. Contact the BAC Secretariat.</Alert>
            )
          ) : (
            <Alert tone={opportunity.deadlinePassed ? "neutral" : "info"}>{opportunity.deadlinePassed ? "The deadline passed without a bid from your company." : intakeMessage(opportunity)}</Alert>
          )
        ) : null}

        {participation?.status === "withdrawn" ? (
          <p className="text-sm text-slate-600">
            You withdrew from this opportunity{withdrawnAt ? ` on ${formatDate(withdrawnAt)}` : ""}. Contact the BAC Secretariat if you wish to take part again.
          </p>
        ) : null}
      </div>

      <ConfirmDialog
        open={joinOpen}
        onClose={() => setJoinOpen(false)}
        title={`Join ${opportunity.reference}?`}
        message={
          <div className="space-y-2">
            <p>
              You will receive the bidding documents, every bid bulletin and the answers to clarification requests for <span className="font-medium text-slate-900">{opportunity.title}</span>.
            </p>
            {opportunity.negotiated || PROCUREMENT_FROM_API ? null : (
              <p className="text-xs text-slate-500">
                The bidding documents fee of {formatMoney(opportunity.docsFee)} is paid at the BRHMC Cashier; the BAC Secretariat records the official receipt. Joining does not make your company eligible — each bid is evaluated against the requirements.
              </p>
            )}
          </div>
        }
        confirmLabel="Join opportunity"
        onConfirm={() => join()}
      />

      <ConfirmDialog
        open={withdrawOpen}
        onClose={() => setWithdrawOpen(false)}
        title={`Withdraw sealed bid ${submission?.receiptNo ?? ""}?`}
        message="The sealed bid is returned unopened and cannot be reinstated. You may submit a new bid before the deadline. The withdrawal is recorded in the bid register and your participation history."
        confirmLabel="Withdraw bid"
        tone="danger"
        requireReason={!PROCUREMENT_FROM_API}
        reasonLabel="Reason for withdrawal (as stated in your letter)"
        reasonPlaceholder="For example: revising the technical proposal after Bid Bulletin No. 1."
        onConfirm={({ reason }) => withdraw(reason)}
      />
    </Card>
  );
}
