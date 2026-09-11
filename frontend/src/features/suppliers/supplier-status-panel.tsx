"use client";

import { Info } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { WorkflowActions } from "@/components/workflow/workflow-actions";
import { formatDate } from "@/lib/format";
import { findProfile, addSupplierNotice } from "@/features/suppliers/actions";
import type { SupplierNotice, SupplierProfile, SupplierStatus } from "@/mock/modules/suppliers/types";
import { staffRegistrationWorkflow, supplierEligibilityWorkflow } from "@/mock/modules/suppliers/workflows";
import { actorOf, useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";
import { SampleValue } from "./disclosure";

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

/** Internal side panel: registration review actions and the account-level eligibility standing. */
export function SupplierStatusPanel({ profile }: { profile: SupplierProfile }) {
  const { user, can } = useSession();
  const meta = stateMeta(staffRegistrationWorkflow, profile.status);
  const reviewable = profile.status === "pending" || profile.status === "under_review";
  const standing = profile.status === "approved" || profile.status === "suspended" || profile.status === "blacklisted";

  function notifySupplier(toStatus: string) {
    if (!user) {
      return;
    }

    const fresh = findProfile(profile.id);
    const reason = fresh?.history[fresh.history.length - 1]?.reason;
    const draft = noticeFor(profile, profile.status, toStatus, reason);

    if (draft) {
      addSupplierNotice({ ...draft, audience: "supplier", supplierId: profile.id, reference: profile.number }, actorOf(user));
    }
  }

  return (
    <Card title="Registration & standing">
      <div className="space-y-4">
        <div>
          <StatusBadge label={meta.label} tone={meta.tone} size="md" />
          {meta.description ? <p className="mt-2 text-sm text-slate-600">{meta.description}</p> : null}
        </div>

        {profile.status === "returned" && profile.returnReason ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
            <p className="text-xs font-semibold uppercase tracking-wide">Returned {formatDate(profile.returnedAt)}</p>
            <p className="mt-1">{profile.returnReason}</p>
          </div>
        ) : null}
        {(profile.status === "rejected" || profile.status === "suspended" || profile.status === "blacklisted") && profile.decisionReason ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-900">
            <p className="text-xs font-semibold uppercase tracking-wide">
              {profile.status === "rejected" ? `Rejected ${formatDate(profile.rejectedAt)}` : profile.status === "suspended" ? `Suspended since ${formatDate(profile.suspendedAt)}` : `Blacklisted ${formatDate(profile.blacklistedAt)}`}
            </p>
            <p className="mt-1">{profile.decisionReason}</p>
            {profile.status === "blacklisted" && profile.blacklistUntil ? (
              <p className="mt-2 text-xs">
                Blacklisting period until <SampleValue question="A10">{formatDate(profile.blacklistUntil)}</SampleValue>
              </p>
            ) : null}
          </div>
        ) : null}

        {reviewable ? (
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Registration review</p>
            <WorkflowActions workflow={staffRegistrationWorkflow} record={profile} onDone={notifySupplier} />
          </div>
        ) : null}

        {profile.status === "returned" ? <p className="text-sm text-slate-600">Waiting for the supplier to correct the flagged items and resubmit from the supplier portal.</p> : null}
        {profile.status === "rejected" ? <p className="text-sm text-slate-600">This registration is closed. The company may submit a new registration.</p> : null}

        {standing ? (
          <div className={reviewable ? "border-t border-slate-100 pt-4" : undefined}>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Eligibility standing</p>
            <WorkflowActions workflow={supplierEligibilityWorkflow} record={profile} onDone={notifySupplier} showBlocked={can("supplier.eligibility.manage")} />
            {!can("supplier.eligibility.manage") ? <p className="text-sm text-slate-600">Suspension, blacklisting and reinstatement are recorded by the BAC Secretariat.</p> : null}
          </div>
        ) : null}

        <p className="flex items-start gap-1.5 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          General registration is not automatic eligibility for every procurement — each opportunity applies its own eligibility check. Every action is recorded in the history and audit trail.
        </p>
      </div>
    </Card>
  );
}
