"use client";

import { useState } from "react";
import { Upload } from "lucide-react";
import { MockBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FileChip, FileDrop, Input, type PickedFile } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { formatDate } from "@/lib/format";
import { DEMO_TODAY } from "@/mock/clock";
import type { DocumentRequirement } from "@/mock/modules/suppliers/rules";
import type { SupplierDocument } from "@/mock/modules/suppliers/types";
import type { NewDocumentInput } from "./actions";

export interface UploadDocumentDialogProps {
  open: boolean;
  onClose: () => void;
  requirement: DocumentRequirement | null;
  current?: SupplierDocument;
  /** Staff upload on the supplier's behalf (the record shows who uploaded it). */
  onBehalfOf?: string;
  onSubmit: (input: NewDocumentInput) => Promise<void>;
}

export function UploadDocumentDialog(props: UploadDocumentDialogProps) {
  if (!props.open || !props.requirement) {
    return null;
  }

  // A fresh body each time the dialog opens resets the form.
  return <UploadDocumentDialogBody {...props} requirement={props.requirement} />;
}

type Errors = Partial<Record<"file" | "referenceNo" | "issuedAt" | "expiresAt" | "form", string>>;

function UploadDocumentDialogBody({ onClose, requirement, current, onBehalfOf, onSubmit }: UploadDocumentDialogProps & { requirement: DocumentRequirement }) {
  const [file, setFile] = useState<PickedFile | null>(null);
  const [referenceNo, setReferenceNo] = useState("");
  const [issuedAt, setIssuedAt] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  function validate(): Errors {
    const found: Errors = {};

    if (!file) found.file = "Choose the file to upload.";
    if (referenceNo.trim().length < 3) found.referenceNo = "Enter the certificate, permit or reference number shown on the document.";

    if (!issuedAt) {
      found.issuedAt = "Enter the date the document was issued.";
    } else if (issuedAt > DEMO_TODAY) {
      found.issuedAt = "The issue date cannot be in the future.";
    }

    if (requirement.expires && !expiresAt) {
      found.expiresAt = "Enter the date this document is valid until.";
    } else if (expiresAt && issuedAt && expiresAt <= issuedAt) {
      found.expiresAt = "The validity date must be after the issue date.";
    } else if (expiresAt && expiresAt < DEMO_TODAY) {
      found.expiresAt = "This document has already expired. Upload a current version.";
    }

    return found;
  }

  async function submit() {
    const found = validate();
    setErrors(found);

    if (Object.keys(found).length > 0 || !file) {
      return;
    }

    setSaving(true);

    try {
      await onSubmit({
        requirement: requirement.code,
        fileName: file.name,
        fileType: file.fileType,
        sizeKb: file.sizeKb,
        referenceNo: referenceNo.trim(),
        issuedAt,
        expiresAt: expiresAt || null,
        file: file.file,
      });
      onClose();
    } catch (error) {
      setSaving(false);
      setErrors({ form: error instanceof Error && error.message ? error.message : "The document could not be saved. Please try again." });
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={current ? `Upload a new version: ${requirement.shortLabel}` : `Upload ${requirement.shortLabel}`}
      description={
        onBehalfOf
          ? `Recorded as uploaded by the BAC Secretariat on behalf of ${onBehalfOf}. The new version still needs validation.`
          : "The file is checked and stored as a new version for validation by the BAC Secretariat. Earlier versions stay on record."
      }
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button icon={Upload} onClick={() => void submit()} loading={saving}>
            Upload version
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm">
          <p className="font-medium text-slate-900">{requirement.label}</p>
          {requirement.description ? <p className="mt-0.5 text-xs text-slate-500">{requirement.description}</p> : null}
          {requirement.validity ? (
            <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
              Validity: {requirement.validity} <MockBadge>Pending validation · A9</MockBadge>
            </p>
          ) : null}
          {current ? (
            <p className="mt-1.5 text-xs text-slate-500">
              Replaces v{current.version} ({current.referenceNo}
              {current.expiresAt ? `, valid until ${formatDate(current.expiresAt)}` : ""}). The earlier version is kept for audit.
            </p>
          ) : null}
        </div>

        <Field label="File" required error={errors.file}>
          {file ? (
            <FileChip file={file} onRemove={() => setFile(null)} />
          ) : (
            <FileDrop
              onPick={(picked) => {
                setFile(picked);
                setErrors((previous) => ({ ...previous, file: undefined }));
              }}
            />
          )}
        </Field>

        <Field label="Certificate, permit or reference no." htmlFor="doc-reference" required error={errors.referenceNo}>
          <Input id="doc-reference" value={referenceNo} invalid={Boolean(errors.referenceNo)} placeholder="e.g. BP-LGZ-2026-004518" onChange={(event) => setReferenceNo(event.target.value)} />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date issued" htmlFor="doc-issued" required error={errors.issuedAt}>
            <Input id="doc-issued" type="date" max={DEMO_TODAY} value={issuedAt} invalid={Boolean(errors.issuedAt)} onChange={(event) => setIssuedAt(event.target.value)} />
          </Field>
          <Field
            label={requirement.expires ? "Valid until" : "Valid until (if stated)"}
            htmlFor="doc-expires"
            required={requirement.expires}
            error={errors.expiresAt}
            hint={requirement.expires ? "Expired documents cannot be accepted." : "Leave blank if the document has no expiry."}
          >
            <Input id="doc-expires" type="date" min={DEMO_TODAY} value={expiresAt} invalid={Boolean(errors.expiresAt)} onChange={(event) => setExpiresAt(event.target.value)} />
          </Field>
        </div>

        {errors.form ? (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {errors.form}
          </p>
        ) : null}
        <p className="text-xs text-slate-500">Files are scanned for malware, fingerprinted with SHA-256 and stored privately. Only the BAC Secretariat and your company can open them.</p>
      </div>
    </Modal>
  );
}
