"use client";

import { useMemo, useState } from "react";
import { Send } from "lucide-react";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { KeyFigure } from "@/components/ui/data-display";
import { Alert } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { useToast } from "@/components/ui/toast";
import { addSupplierNotice } from "@/features/suppliers/actions";
import { SampleChecklistNote } from "@/features/suppliers/disclosure";
import { DocumentChecklist } from "@/features/suppliers/document-checklist";
import { RequirePortalPermission, usePortal } from "@/features/suppliers/portal";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { resendVerificationEmail, submitPortalRegistration } from "@/lib/api/portal-sync";
import { formatDate } from "@/lib/format";
import { runTransition } from "@/mock/actions";
import { documentReadiness, resubmitBlocker } from "@/mock/modules/suppliers/rules";
import { supplierRegistrationWorkflow } from "@/mock/modules/suppliers/workflows";

function DocumentsContent() {
  const portal = usePortal();
  const toast = useToast();
  const [confirmResubmit, setConfirmResubmit] = useState(false);
  const profile = portal.profile;
  const readiness = useMemo(() => (profile ? documentReadiness(profile) : null), [profile]);

  if (!profile || !readiness) {
    return null;
  }

  const canUpload = portal.can("portal.document.upload") && profile.status !== "rejected" && profile.status !== "blacklisted";
  // With the backend, the Secretariat's review decides; the portal does not hold back a resubmission.
  const blocker = profile.status === "returned" && !PROCUREMENT_FROM_API ? resubmitBlocker(profile) : null;
  const emailVerified = (profile as { emailVerified?: boolean }).emailVerified !== false;
  const corrections = readiness.needsCorrection.length + readiness.expired.length + readiness.missing.length;
  const expiring = readiness.expiring.length + readiness.pendingExpiring.length;
  const expiredOrMissing = readiness.expired.length + readiness.missing.length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Documents"
        description="Upload a new version when a document is renewed or corrected; earlier versions stay on record."
        badges={<SampleChecklistNote compact />}
      />

      {profile.status === "returned" ? (
        <Alert tone="warning" title={`Registration returned for correction${profile.returnedAt ? ` on ${formatDate(profile.returnedAt)}` : ""}`}>
          <p>{profile.returnReason}</p>
        </Alert>
      ) : null}
      {profile.status === "suspended" ? (
        <Alert tone="danger" title="Your account is suspended — documents are view-only">
          Send renewed documents to the BAC Secretariat ({profile.decisionReason ?? "see your notices"}). The Secretariat uploads and validates them on your behalf, then decides on reinstatement.
        </Alert>
      ) : null}
      {profile.status === "pending" || profile.status === "under_review" ? (
        <Alert tone="info" title={profile.status === "pending" ? "Waiting for review" : "Review in progress"}>
          You can still replace a document. The BAC Secretariat validates the latest version of each document.
        </Alert>
      ) : null}
      {profile.status === "rejected" ? (
        <Alert tone="danger" title="Registration rejected">
          {profile.decisionReason}
        </Alert>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <KeyFigure label="Valid" value={`${readiness.valid.length + readiness.expiring.length} / ${readiness.total}`} />
        <KeyFigure label="Expiring within 30 days" value={expiring} tone={expiring > 0 ? "warning" : "neutral"} />
        <KeyFigure label="Awaiting validation" value={readiness.pending.length} />
        <KeyFigure label="Needs correction" value={readiness.needsCorrection.length} tone={readiness.needsCorrection.length > 0 ? "warning" : "neutral"} />
        <KeyFigure label="Expired or missing" value={expiredOrMissing} tone={expiredOrMissing > 0 ? "danger" : "neutral"} />
      </div>

      {PROCUREMENT_FROM_API && !emailVerified ? (
        <Alert tone="warning" title="Verify your email address">
          <p>Your registration can be submitted once the company email is verified.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <LinkButton size="sm" href={routes.portalVerifyEmail}>
              Enter the verification code
            </LinkButton>
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                const outcome = await resendVerificationEmail();

                if (outcome.ok) {
                  toast.success("A new code was sent", "Check your company email.");
                } else {
                  toast.error("The code was not sent", outcome.error);
                }
              }}
            >
              Send a new code
            </Button>
          </div>
        </Alert>
      ) : null}

      {PROCUREMENT_FROM_API && profile.status === "registering" ? (
        <Card title="Submit your registration">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="max-w-2xl text-sm text-slate-600">Upload the required documents below, then submit the registration. The BAC Secretariat reviews the company details and validates each document.</p>
            <Button icon={Send} disabled={!emailVerified || !portal.can("portal.profile.manage")} onClick={() => setConfirmResubmit(true)}>
              Submit registration
            </Button>
          </div>
        </Card>
      ) : null}

      {profile.status === "returned" ? (
        <Card title="Resubmit your registration">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="max-w-2xl text-sm text-slate-600">
              {blocker ?? "Every flagged item has a new version. Resubmit so the BAC Secretariat can review your registration again."}
            </p>
            <Button icon={Send} disabled={blocker !== null || !portal.can("portal.profile.manage")} onClick={() => setConfirmResubmit(true)}>
              Resubmit registration
            </Button>
          </div>
        </Card>
      ) : null}

      <Card title="Required documents" description={corrections > 0 ? `${corrections} item${corrections === 1 ? " needs" : "s need"} your action.` : "All required documents are on file."} padded={false}>
        <DocumentChecklist profile={profile} mode="portal" canUpload={canUpload} canValidate={false} actor={portal.actor} bordered={false} />
      </Card>

      <SampleChecklistNote />

      <ConfirmDialog
        open={confirmResubmit}
        onClose={() => setConfirmResubmit(false)}
        title={profile.status === "registering" ? "Submit your registration?" : "Resubmit your registration?"}
        message={
          profile.status === "registering"
            ? "Your registration goes to the BAC Secretariat for review. You can still update documents while it waits for review."
            : "Your corrected registration goes back to the BAC Secretariat. You can still update documents while it waits for review."
        }
        confirmLabel={profile.status === "registering" ? "Submit registration" : "Resubmit registration"}
        onConfirm={async () => {
          if (!portal.actor) {
            return "Your session has ended. Sign in again to continue.";
          }

          if (PROCUREMENT_FROM_API) {
            const outcome = await submitPortalRegistration();

            if (!outcome.ok) {
              return outcome.error;
            }

            toast.success("Registration submitted", "The BAC Secretariat reviews it next.");
            return;
          }

          const result = runTransition(supplierRegistrationWorkflow, profile.id, "resubmit", portal.actor);

          if (!result.ok) {
            return result.reasons.join(" ");
          }

          addSupplierNotice(
            { kind: "registration", audience: "supplier", supplierId: profile.id, reference: profile.number, title: "Registration resubmitted", body: "Your corrected registration was sent back to the BAC Secretariat for review.", tone: "info" },
            portal.actor,
          );
          toast.success(result.message, "The BAC Secretariat has been notified.");
        }}
      />
    </div>
  );
}

export default function SupplierDocumentsPage() {
  return (
    <RequirePortalPermission anyOf={["portal.document.view"]}>
      <DocumentsContent />
    </RequirePortalPermission>
  );
}
