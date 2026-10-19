"use client";

import { useState } from "react";
import { CheckCheck, Download, FileImage, FileSpreadsheet, FileText, Upload } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { Field, FileChip, FileDrop, Select, type PickedFile } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { buildSimplePdf, downloadBlob } from "@/lib/simple-pdf";
import { daysFromToday } from "@/mock/clock";
import type { DocumentRef, DocumentStatus, Tone } from "@/mock/types";
import { formatDate } from "@/lib/format";

const STATUS: Record<DocumentStatus, { label: string; tone: Tone }> = {
  approved: { label: "Approved", tone: "success" },
  pending_review: { label: "Pending review", tone: "info" },
  draft: { label: "Draft", tone: "neutral" },
  superseded: { label: "Superseded", tone: "neutral" },
  quarantined: { label: "Quarantined", tone: "danger" },
  rejected: { label: "Rejected", tone: "danger" },
};

/** "Pending review of the Budget Account" while a version waits for that account type; the plain status otherwise. */
export function documentStatusLabel(document: Pick<DocumentRef, "status" | "reviewBy">): string {
  return document.status === "pending_review" && document.reviewBy ? `Pending review of the ${document.reviewBy}` : STATUS[document.status].label;
}

/** The file type is told by the icon's shape; colour is kept for status. */
function FileIcon({ type }: { type: DocumentRef["fileType"] }) {
  const Icon = type === "xlsx" ? FileSpreadsheet : type === "jpg" || type === "png" ? FileImage : FileText;

  return <Icon className="size-5 shrink-0 text-slate-400" aria-hidden />;
}

export function ExpiryBadge({ expiresAt }: { expiresAt?: string }) {
  if (!expiresAt) {
    return null;
  }

  const days = daysFromToday(expiresAt);

  if (days < 0) return <StatusBadge label={`Expired ${formatDate(expiresAt)}`} tone="danger" />;
  if (days <= 30) return <StatusBadge label={`Expires in ${days} day${days === 1 ? "" : "s"}`} tone="warning" />;

  return <span className="text-xs text-slate-500">Valid until {formatDate(expiresAt)}</span>;
}

function downloadDocument(document: DocumentRef): void {
  const lines = [
    `Document type: ${document.kind}`,
    `File name: ${document.name}`,
    `Version: ${document.version}`,
    `Status: ${documentStatusLabel(document)}`,
    `Uploaded by: ${document.uploadedBy}`,
    `Uploaded on: ${formatDate(document.uploadedAt)}`,
    ...(document.expiresAt ? [`Valid until: ${formatDate(document.expiresAt)}`] : []),
    ...(document.sha256 ? [`SHA-256: ${document.sha256}`] : []),
    "",
    "Bicol Regional Hospital and Medical Center - Procurement Management System",
  ];

  downloadBlob(buildSimplePdf(document.name, lines), `${document.name.replace(/\.[^.]+$/, "")}.pdf`);
}

/**
 * Versioned document list. Approved versions are never overwritten — a new
 * upload becomes a new version for review.
 */
export function DocumentList({
  documents,
  canUpload = false,
  kinds = [],
  onUpload,
  canReview,
  onReview,
  emptyText = "No documents attached yet.",
}: {
  documents: DocumentRef[];
  canUpload?: boolean;
  kinds?: string[];
  /** Return an error message to keep the dialog open. */
  onUpload?: (file: PickedFile, kind: string) => void | string | Promise<void | string>;
  /** Whether the current account may record its review of this version. */
  canReview?: (document: DocumentRef) => boolean;
  onReview?: (document: DocumentRef) => void | Promise<void>;
  emptyText?: string;
}) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<PickedFile | null>(null);
  const [kind, setKind] = useState(kinds[0] ?? "Supporting document");

  return (
    <div className="space-y-3">
      {documents.length === 0 ? (
        <EmptyState icon={FileText} title={emptyText} compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {documents.map((document) => (
            <li key={document.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 first:pt-0 last:pb-0">
              <FileIcon type={document.fileType} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900">{document.name}</p>
                <p className="text-xs text-slate-500">
                  {document.kind} · <span className="tabular-nums">v{document.version}</span> · <span className="tabular-nums">{document.sizeKb.toLocaleString()} KB</span> · {document.uploadedBy},{" "}
                  {formatDate(document.uploadedAt)}
                </p>
              </div>
              <ExpiryBadge expiresAt={document.expiresAt} />
              <span className="flex flex-col items-end gap-0.5">
                <StatusBadge label={documentStatusLabel(document)} tone={STATUS[document.status].tone} />
                {document.reviewedBy && document.reviewedAt ? (
                  <span className="text-[11px] text-slate-500">
                    Reviewed by {document.reviewedBy}, {formatDate(document.reviewedAt)}
                  </span>
                ) : null}
              </span>
              {document.status === "pending_review" && onReview && canReview?.(document) ? (
                <Button size="xs" variant="secondary" icon={CheckCheck} onClick={() => onReview(document)}>
                  Mark reviewed
                </Button>
              ) : null}
              <Button
                size="xs"
                variant="ghost"
                icon={Download}
                disabled={document.status === "quarantined"}
                title={document.status === "quarantined" ? "Quarantined files cannot be downloaded" : undefined}
                onClick={() => {
                  downloadDocument(document);
                  toast.success("Download started", document.name);
                }}
              >
                Download
              </Button>
            </li>
          ))}
        </ul>
      )}

      {canUpload && onUpload ? (
        <>
          <Button variant="secondary" size="sm" icon={Upload} onClick={() => setOpen(true)}>
            Upload document
          </Button>
          <Modal
            open={open}
            onClose={() => {
              setOpen(false);
              setFile(null);
            }}
            title="Upload document"
            description="Files are scanned for malware and versioned. An approved document is never overwritten."
            footer={
              <>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setOpen(false);
                    setFile(null);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  disabled={!file}
                  onClick={async () => {
                    if (file) {
                      const problem = await onUpload(file, kind);

                      if (typeof problem === "string") {
                        toast.error("Document not uploaded", problem);
                        return;
                      }

                      toast.success("Document uploaded", `${file.name} was added as a new version pending review.`);
                      setOpen(false);
                      setFile(null);
                    }
                  }}
                >
                  Upload
                </Button>
              </>
            }
          >
            <div className="space-y-4">
              {kinds.length > 0 ? (
                <Field label="Document type" htmlFor="document-kind">
                  <Select id="document-kind" value={kind} onChange={(event) => setKind(event.target.value)} options={kinds.map((value) => ({ value, label: value }))} />
                </Field>
              ) : null}
              {file ? <FileChip file={file} onRemove={() => setFile(null)} /> : <FileDrop onPick={setFile} />}
            </div>
          </Modal>
        </>
      ) : null}
    </div>
  );
}
