"use client";

import { useMemo, useState } from "react";
import { FolderOpen, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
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
  const blocker = profile.status === "returned" ? resubmitBlocker(profile) : null;
  const corrections = readiness.needsCorrection.length + readiness.expired.length + readiness.missing.length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Documents"
        description="Your registration documents, their validity and validation status. Upload a new version when a document is renewed or corrected; earlier versions stay on record."
        badges={<SampleChecklistNote compact />}
      />

      {profile.status === "returned" ? (
        <Alert tone="warning" title={`Registration returned for correction on ${formatDate(profile.returnedAt)}`}>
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
        <KeyFigure label="Valid" value={`${readiness.valid.length + readiness.expiring.length} / ${readiness.total}`} tone="success" />
        <KeyFigure label="Expiring within 30 days" value={readiness.expiring.length + readiness.pendingExpiring.length} tone={readiness.expiring.length + readiness.pendingExpiring.length > 0 ? "warning" : "neutral"} />
        <KeyFigure label="Awaiting validation" value={readiness.pending.length} />
        <KeyFigure label="Needs correction" value={readiness.needsCorrection.length} tone={readiness.needsCorrection.length > 0 ? "warning" : "neutral"} />
        <KeyFigure label="Expired or missing" value={readiness.expired.length + readiness.missing.length} tone={readiness.expired.length + readiness.missing.length > 0 ? "danger" : "neutral"} />
      </div>

      {profile.status === "returned" ? (
        <Card title="Resubmit your registration" icon={Send}>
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

      <Card
        title="Required documents"
        description={corrections > 0 ? `${corrections} item${corrections === 1 ? " needs" : "s need"} your action.` : "All required documents are on file."}
        icon={FolderOpen}
      >
        <DocumentChecklist profile={profile} mode="portal" canUpload={canUpload} canValidate={false} actor={portal.actor} />
      </Card>

      <SampleChecklistNote />

      <ConfirmDialog
        open={confirmResubmit}
        onClose={() => setConfirmResubmit(false)}
        title="Resubmit your registration?"
        message="Your corrected registration goes back to the BAC Secretariat. You can still update documents while it waits for review."
        confirmLabel="Resubmit registration"
        onConfirm={() => {
          if (!portal.actor) {
            return "Your session has ended. Sign in again to continue.";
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
