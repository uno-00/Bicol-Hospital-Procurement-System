"use client";

import { useState } from "react";
import { CircleDashed, LockKeyhole } from "lucide-react";
import { Button, type ButtonVariant } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { formatDate } from "@/lib/format";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { findProfile, addSupplierNotice } from "@/features/suppliers/actions";
import { runSupplierAction } from "@/lib/api/procurement-commands";
import { runTransition } from "@/mock/actions";
import type { SupplierNotice, SupplierProfile, SupplierStatus } from "@/mock/modules/suppliers/types";
import { staffRegistrationWorkflow, supplierEligibilityWorkflow } from "@/mock/modules/suppliers/workflows";
import { actorOf, useSession } from "@/mock/session";
import { evaluateActions, isOutOfReach, type ActionAvailability, type WorkflowDef } from "@/mock/workflow";
import { SampleValue } from "./disclosure";
import { ReasonNote } from "./reason-note";

type NoticeDraft = Pick<SupplierNotice, "kind" | "title" | "body" | "tone">;

function noticeFor(profile: SupplierProfile, fromStatus: SupplierStatus, toStatus: string, reason: string | undefined): NoticeDraft | null {
  switch (toStatus) {
    case "under_review":
      return { kind: "registration", title: "Registration review started", body: `The BAC Secretariat has started reviewing registration ${profile.number}. You will be notified of the result.`, tone: "info" };
    case "approved":
      return fromStatus === "suspended" || fromStatus === "blacklisted"
        ? { kind: "eligibility", title: "Account reinstated", body: reason ?? "Your company is back in good standing and may join opportunities again.", tone: "success" }
        : {
            kind: "registration",
            title: "Registration approved",
            body: `Your company is now an approved BRHMC supplier (registration ${profile.number}). You may join opportunities and submit bids. Each opportunity still has its own eligibility requirements.`,
            tone: "success",
          };
    case "returned":
      return { kind: "registration", title: "Registration returned for correction", body: reason ?? "Please correct the flagged items and resubmit.", tone: "warning" };
    case "rejected":
      return { kind: "registration", title: "Registration rejected", body: reason ?? "Your registration was not approved.", tone: "danger" };
    case "suspended":
      return { kind: "eligibility", title: "Account suspended", body: reason ?? "Your company cannot join opportunities or submit bids while suspended.", tone: "danger" };
    case "blacklisted":
      return { kind: "eligibility", title: "Company blacklisted", body: reason ?? "Your company is barred from BRHMC procurement.", tone: "danger" };
    default:
      return null;
  }
}

interface Candidate {
  workflow: WorkflowDef<SupplierProfile>;
  item: ActionAvailability<SupplierProfile>;
}

/** Destructive actions are outlined on the page (the dialog keeps the solid confirm); the first plain action is the one primary. */
function buttonVariant(candidate: Candidate, primaryCode: string | undefined): ButtonVariant {
  const variant = candidate.item.action.variant;

  if (variant === "danger") return "danger-outline";
  if (variant === "secondary") return "secondary";

  return candidate.item.action.code === primaryCode ? "primary" : "secondary";
}

function WaitingRow({ label, reason }: { label: string; reason: string }) {
  return (
    <li className="flex items-start gap-2.5">
      <CircleDashed className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
      <span className="min-w-0">
        <span className="block text-sm font-medium text-slate-800">{label}</span>
        <span className="mt-0.5 block text-xs text-slate-500">{reason}</span>
      </span>
    </li>
  );
}

/**
 * Staff "Next step" for a supplier record: registration review while the
 * registration is open, then the account-level eligibility standing. Actions
 * this person can never take are hidden; gate and segregation-of-duties blocks
 * are listed as what the record is waiting on.
 */
export function SupplierStatusPanel({ profile }: { profile: SupplierProfile }) {
  const { user } = useSession();
  const toast = useToast();
  const [pending, setPending] = useState<Candidate | null>(null);
  const reviewable = profile.status === "pending" || profile.status === "under_review";
  const standing = profile.status === "approved" || profile.status === "suspended" || profile.status === "blacklisted";

  if (!user) {
    return null;
  }

  const actor = actorOf(user);
  const workflows: WorkflowDef<SupplierProfile>[] = [...(reviewable ? [staffRegistrationWorkflow] : []), ...(standing ? [supplierEligibilityWorkflow] : [])];
  const candidates: Candidate[] = workflows.flatMap((workflow) => evaluateActions(workflow, profile, actor).map((item) => ({ workflow, item })));
  const inReach = candidates.filter((candidate) => !isOutOfReach(candidate.item));
  const ready = inReach.filter((candidate) => candidate.item.permitted);
  const waiting = inReach.filter((candidate) => !candidate.item.permitted);
  const primaryCode = ready.find((candidate) => candidate.item.action.variant !== "danger" && candidate.item.action.variant !== "secondary")?.item.action.code;
  const awaitingSupplier = profile.status === "returned";
  const closed = profile.status === "rejected";
  const nothing = ready.length === 0 && waiting.length === 0 && !awaitingSupplier && !closed;

  function notifySupplier(toStatus: string) {
    const fresh = findProfile(profile.id);
    const reason = fresh?.history[fresh.history.length - 1]?.reason;
    const draft = noticeFor(profile, profile.status, toStatus, reason);

    if (draft) {
      addSupplierNotice({ ...draft, audience: "supplier", supplierId: profile.id, reference: profile.number }, actor);
    }
  }

  const decisionHeading =
    profile.status === "rejected"
      ? `Rejected ${formatDate(profile.rejectedAt)}`
      : profile.status === "suspended"
        ? `Suspended since ${formatDate(profile.suspendedAt)}`
        : `Blacklisted ${formatDate(profile.blacklistedAt)}`;

  return (
    <Card title="Next step">
      <div className="space-y-4">
        {profile.status === "returned" && profile.returnReason ? (
          <ReasonNote tone="warning" heading={`Returned ${formatDate(profile.returnedAt)}`}>
            {profile.returnReason}
          </ReasonNote>
        ) : null}
        {(profile.status === "rejected" || profile.status === "suspended" || profile.status === "blacklisted") && profile.decisionReason ? (
          <ReasonNote tone="danger" heading={decisionHeading}>
            <p>{profile.decisionReason}</p>
            {profile.status === "blacklisted" && profile.blacklistUntil ? (
              <p className="mt-2 text-xs text-slate-600">
                Blacklisting period until <SampleValue question="A10">{formatDate(profile.blacklistUntil)}</SampleValue>
              </p>
            ) : null}
          </ReasonNote>
        ) : null}

        {ready.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {ready.map((candidate) => (
              <Button
                key={candidate.item.action.code}
                variant={buttonVariant(candidate, primaryCode)}
                icon={candidate.item.stepUp ? LockKeyhole : undefined}
                onClick={() => setPending(candidate)}
              >
                {candidate.item.action.label}
              </Button>
            ))}
          </div>
        ) : null}

        {waiting.length > 0 || awaitingSupplier ? (
          <div>
            <p className="text-xs font-medium text-slate-500">Waiting on</p>
            <ul className="mt-2 space-y-2.5">
              {awaitingSupplier ? <WaitingRow label="The supplier's corrections" reason="Waiting for the supplier to correct the flagged items and resubmit from the supplier portal." /> : null}
              {waiting.map((candidate) => (
                <WaitingRow key={candidate.item.action.code} label={candidate.item.action.label} reason={candidate.item.reasons.join(" ")} />
              ))}
            </ul>
          </div>
        ) : null}

        {closed ? <p className="text-sm text-slate-600">This registration is closed. The company may submit a new registration.</p> : null}
        {nothing ? <p className="text-sm text-slate-500">No action for you at this stage.</p> : null}
      </div>

      <ConfirmDialog
        open={pending !== null}
        onClose={() => setPending(null)}
        title={pending?.item.action.confirmTitle ?? `${pending?.item.action.label ?? ""}?`}
        message={pending?.item.action.confirmMessage}
        confirmLabel={pending?.item.action.label}
        tone={pending?.item.action.variant === "danger" ? "danger" : "primary"}
        requireReason={pending?.item.action.requiresReason}
        reasonLabel={pending?.item.action.reasonLabel}
        stepUp={pending?.item.stepUp}
        onConfirm={async ({ reason }) => {
          if (!pending) {
            return;
          }

          if (PROCUREMENT_FROM_API) {
            // The backend applies the decision, checks the gates and notifies the supplier.
            const outcome = await runSupplierAction(profile, pending.item.action.code, reason || undefined);

            if (!outcome.ok) {
              return outcome.error;
            }

            toast.success(pending.item.action.successMessage ?? `${pending.item.action.label} recorded.`);

            return;
          }

          const result = runTransition(pending.workflow, profile.id, pending.item.action.code, actor, reason);

          if (!result.ok) {
            return result.reasons.join(" ");
          }

          toast.success(result.message);
          notifySupplier(result.toStatus);
        }}
      />
    </Card>
  );
}
