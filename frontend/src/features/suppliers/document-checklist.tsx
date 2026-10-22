"use client";

import { useMemo, useState } from "react";
import { ChevronDown, CircleCheck, CircleX, Download, FileText, Upload } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { RefCode } from "@/components/ui/data-display";
import { useToast } from "@/components/ui/toast";
import { ExpiryBadge } from "@/components/workflow/documents";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { apiDownload, errorMessage } from "@/lib/api/client";
import { uploadPortalDocument } from "@/lib/api/portal-sync";
import { validateSupplierDocument } from "@/lib/api/procurement-commands";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";
import { buildSimplePdf, downloadBlob } from "@/lib/simple-pdf";
import type { Actor } from "@/mock/actions";
import { checklistFor, type ChecklistItem, type DocumentRequirement } from "@/mock/modules/suppliers/rules";
import type { SupplierDocument, SupplierProfile } from "@/mock/modules/suppliers/types";
import { uploadDocumentVersion, validateDocument } from "./actions";
import { DOCUMENT_STATE_META, shortHash } from "./labels";
import { UploadDocumentDialog } from "./upload-document-dialog";

export interface DocumentChecklistProps {
  profile: SupplierProfile;
  mode: "portal" | "staff";
  canUpload: boolean;
  canValidate: boolean;
  actor: Actor | null;
  /** Draw the list's own border. Turn off when the list already sits inside a card. */
  bordered?: boolean;
}

type PendingValidation = { document: SupplierDocument; label: string; outcome: "valid" | "needs_correction" };

const VALIDATION_LABEL: Record<SupplierDocument["validation"], string> = {
  valid: "Valid",
  pending: "Awaiting validation",
  needs_correction: "Needed correction",
};

/** Produces the document's cover sheet as a PDF. Call from an event handler. */
function downloadSupplierDocument(profile: SupplierProfile, label: string, document: SupplierDocument): void {
  const lines = [
    `Supplier: ${profile.name} (${profile.number})`,
    `Document: ${label}`,
    `File name: ${document.fileName}`,
    `Version: ${document.version}`,
    `Reference no.: ${document.referenceNo}`,
    `Issued: ${formatDate(document.issuedAt)}`,
    `Valid until: ${document.expiresAt ? formatDate(document.expiresAt) : "No expiry"}`,
    `Uploaded by: ${document.uploadedBy} on ${formatDate(document.uploadedAt)}`,
    `Validation: ${VALIDATION_LABEL[document.validation]}${document.validatedBy ? ` by ${document.validatedBy}` : ""}`,
    `SHA-256: ${document.sha256}`,
    "",
    "Bicol Regional Hospital and Medical Center - Procurement Management System",
  ];

  downloadBlob(buildSimplePdf(document.fileName, lines), `${document.fileName.replace(/\.[^.]+$/, "")}.pdf`);
}

/**
 * The required-document checklist with the current version of each document,
 * its validity, validation state and version history. Suppliers upload new
 * versions; the BAC Secretariat validates each one.
 */
export function DocumentChecklist({ profile, mode, canUpload, canValidate, actor, bordered = true }: DocumentChecklistProps) {
  const toast = useToast();
  const items = useMemo(() => checklistFor(profile), [profile]);
  const [uploadFor, setUploadFor] = useState<ChecklistItem | null>(null);
  const [pending, setPending] = useState<PendingValidation | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  async function handleUpload(requirement: DocumentRequirement, input: Parameters<typeof uploadDocumentVersion>[1]) {
    if (!actor) {
      throw new Error("Not signed in");
    }

    if (PROCUREMENT_FROM_API && mode === "portal") {
      if (!input.file) {
        throw new Error("Choose the file again; it could not be read.");
      }

      // The backend stores the file, scans it and keeps the earlier versions.
      const outcome = await uploadPortalDocument({ type: requirement.code, file: input.file, referenceNo: input.referenceNo, issuedOn: input.issuedAt, validUntil: input.expiresAt });

      if (!outcome.ok) {
        throw new Error(outcome.error);
      }

      toast.success(`${requirement.shortLabel} uploaded`, "The new version is waiting for validation by the BAC Secretariat.");
      return;
    }

    const saved = await uploadDocumentVersion(profile.id, input, actor, mode);

    if (saved) {
      toast.success(`${requirement.shortLabel} uploaded`, `Version ${saved.version} is waiting for validation by the BAC Secretariat.`);
    }
  }

  return (
    <>
      <ul className={cn("divide-y divide-slate-100", bordered && "rounded-lg border border-slate-200 bg-white")}>
        {items.map((item) => {
          const current = item.current;
          const meta = DOCUMENT_STATE_META[item.state];
          const open = expanded[item.requirement.code] ?? false;
          const expired = item.state === "expired";

          return (
            <li key={item.requirement.code} className="px-4 py-4 sm:px-5">
              <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
                <div className="min-w-0 flex-1 basis-72">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900">{item.requirement.label}</p>
                    {item.requirement.appliesTo !== "all" ? <Badge tone="neutral">Where applicable</Badge> : null}
                  </div>
                  {item.requirement.description || item.requirement.validity ? (
                    <p className="mt-0.5 text-xs text-slate-500">
                      {item.requirement.description} {item.requirement.validity ? `Validity: ${item.requirement.validity}.` : null}
                    </p>
                  ) : null}

                  {current ? (
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex min-w-0 items-center gap-1 font-medium text-slate-800">
                        <FileText className="size-3.5 shrink-0 text-slate-400" aria-hidden />
                        <span className="truncate">{current.fileName}</span>
                      </span>
                      <span>v{current.version}</span>
                      <span>
                        Ref. <RefCode>{current.referenceNo}</RefCode>
                      </span>
                      <span>Issued {formatDate(current.issuedAt)}</span>
                      {current.expiresAt ? <ExpiryBadge expiresAt={current.expiresAt} /> : <span className="text-slate-500">No expiry</span>}
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-slate-500">Not uploaded yet.</p>
                  )}

                  {current ? (
                    <p className="mt-1 text-xs text-slate-500">
                      Uploaded by {current.uploadedBy}
                      {current.uploadedVia === "staff" ? " (BAC Secretariat, on the supplier's behalf)" : ""} on {formatDate(current.uploadedAt)}
                      {current.validation !== "pending" && current.validatedBy ? ` · reviewed by ${current.validatedBy} on ${formatDate(current.validatedAt)}` : ""}
                    </p>
                  ) : null}

                  {current?.validation === "needs_correction" && current.validationNote ? (
                    <div className="mt-2 rounded-r-md border-l-2 border-amber-400 bg-slate-50 px-3 py-2 text-xs text-slate-800">
                      <span className="font-medium">Correction requested:</span> {current.validationNote}
                    </div>
                  ) : null}

                  {mode === "staff" && current ? <p className="mt-1 font-mono text-xs text-slate-500">SHA-256 {shortHash(current.sha256)}</p> : null}
                </div>

                <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
                  <StatusBadge label={meta.label} tone={meta.tone} />
                  <div className="flex flex-wrap gap-1.5 sm:justify-end">
                    {canValidate && current && current.validation !== "valid" ? (
                      <Button
                        size="xs"
                        variant="secondary"
                        icon={CircleCheck}
                        disabled={expired}
                        title={expired ? "Expired documents cannot be accepted." : undefined}
                        onClick={() => setPending({ document: current, label: item.requirement.shortLabel, outcome: "valid" })}
                      >
                        Mark valid
                      </Button>
                    ) : null}
                    {canValidate && current && current.validation !== "needs_correction" ? (
                      <Button size="xs" variant="secondary" icon={CircleX} onClick={() => setPending({ document: current, label: item.requirement.shortLabel, outcome: "needs_correction" })}>
                        {current.validation === "valid" ? "Flag for correction" : "Needs correction"}
                      </Button>
                    ) : null}
                    {canUpload ? (
                      <Button size="xs" variant="secondary" icon={Upload} onClick={() => setUploadFor(item)}>
                        {mode === "staff" ? "Upload on behalf" : current ? "Upload new version" : "Upload"}
                      </Button>
                    ) : null}
                    {current ? (
                      <Button
                        size="xs"
                        variant="ghost"
                        icon={Download}
                        onClick={async () => {
                          if (PROCUREMENT_FROM_API && mode === "staff") {
                            // The real file, served by the backend after the malware scan; the access is audited.
                            try {
                              downloadBlob(await apiDownload(`/suppliers/documents/${current.id}/file`), current.fileName);
                              toast.success("Download started", current.fileName);
                            } catch (error) {
                              toast.error("The file could not be opened", errorMessage(error));
                            }

                            return;
                          }

                          downloadSupplierDocument(profile, item.requirement.label, current);
                          toast.success("Download started", current.fileName);
                        }}
                      >
                        View
                      </Button>
                    ) : null}
                  </div>
                </div>
              </div>

              {item.previous.length > 0 ? (
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => setExpanded((values) => ({ ...values, [item.requirement.code]: !open }))}
                    aria-expanded={open}
                    className="inline-flex items-center gap-1 rounded text-xs font-medium text-slate-500 hover:text-slate-800"
                  >
                    <ChevronDown className={cn("size-3.5 transition-transform duration-200", open && "rotate-180")} aria-hidden />
                    {item.previous.length} earlier version{item.previous.length === 1 ? "" : "s"} kept on record
                  </button>
                  {open ? (
                    <ul className="mt-2 space-y-1.5 border-l-2 border-slate-100 pl-3">
                      {item.previous.map((document) => (
                        <li key={document.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                          <Badge tone="neutral">Superseded</Badge>
                          <span className="font-medium text-slate-700">v{document.version}</span>
                          <span>{document.fileName}</span>
                          <span>
                            Ref. <RefCode>{document.referenceNo}</RefCode>
                          </span>
                          <span>{document.expiresAt ? `Valid until ${formatDate(document.expiresAt)}` : "No expiry"}</span>
                          <span>
                            {VALIDATION_LABEL[document.validation]}
                            {document.validatedBy ? ` · ${document.validatedBy}` : ""}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      <UploadDocumentDialog
        open={uploadFor !== null}
        onClose={() => setUploadFor(null)}
        requirement={uploadFor?.requirement ?? null}
        current={uploadFor?.current}
        onBehalfOf={mode === "staff" ? profile.name : undefined}
        onSubmit={(input) => (uploadFor ? handleUpload(uploadFor.requirement, input) : Promise.resolve())}
      />

      <ConfirmDialog
        open={pending !== null}
        onClose={() => setPending(null)}
        title={pending?.outcome === "valid" ? `Mark ${pending.label} as valid?` : `Flag ${pending?.label ?? "document"} for correction?`}
        message={
          pending?.outcome === "valid" ? (
            <>
              Confirm that version {pending.document.version} (Ref. {pending.document.referenceNo}
              {pending.document.expiresAt ? `, valid until ${formatDate(pending.document.expiresAt)}` : ""}) is authentic, complete and current.
            </>
          ) : (
            "The supplier sees your note in the portal and uploads a corrected version. The flagged version stays on record."
          )
        }
        confirmLabel={pending?.outcome === "valid" ? "Mark valid" : "Flag for correction"}
        requireReason={pending?.outcome === "needs_correction"}
        reasonLabel="What must the supplier correct?"
        reasonPlaceholder="For example: the permit shown is for 2025; upload the 2026 permit."
        onConfirm={async ({ reason }) => {
          if (!pending || !actor) {
            return "Your session has ended. Sign in again to continue.";
          }

          if (PROCUREMENT_FROM_API) {
            const outcome = await validateSupplierDocument(pending.document.id, pending.outcome, reason || undefined);

            if (!outcome.ok) {
              return outcome.error;
            }
          } else {
            validateDocument(profile.id, pending.document.id, pending.outcome, actor, reason);
          }

          toast.success(pending.outcome === "valid" ? `${pending.label} marked valid` : `${pending.label} flagged for correction`, "Recorded in the supplier's history and the audit trail.");
        }}
      />
    </>
  );
}
