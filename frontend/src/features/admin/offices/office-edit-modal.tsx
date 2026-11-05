"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { createOffice, updateOffice } from "@/lib/api/admin-sync";
import { descendantOfficeIds, OFFICES } from "@/mock/people";
import type { Office } from "@/mock/types";

const TYPES = [
  { value: "agency", label: "Agency" },
  { value: "office", label: "Office" },
  { value: "service", label: "Service" },
  { value: "division", label: "Division" },
  { value: "department", label: "Department" },
  { value: "section", label: "Section" },
  { value: "unit", label: "Unit" },
  { value: "committee", label: "Committee" },
];

/**
 * Adds an office, or renames, moves or deactivates one, as BRHMC's org chart says. The server refuses a
 * duplicate code, an office placed under itself, and deactivating an office that still has active
 * offices or staff under it. Nothing is deleted.
 */
export function OfficeEditModal({ office, onClose, onSaved }: { office: Office | null; onClose: () => void; onSaved: (id: string | null) => void }) {
  const toast = useToast();
  const isNew = office === null;
  const parentOf = office?.parentId ? OFFICES.find((item) => item.id === office.parentId)?.code ?? "" : "";
  const [code, setCode] = useState(office?.code ?? "");
  const [name, setName] = useState(office?.name ?? "");
  const [type, setType] = useState<string>(office?.type ?? "unit");
  const [parent, setParent] = useState(parentOf);
  const [deactivate, setDeactivate] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const below = office ? new Set(descendantOfficeIds(office.id)) : new Set<string>();
  const parents = OFFICES.filter((item) => !below.has(item.id)).map((item) => ({ value: item.code, label: `${item.name} (${item.code})` }));

  function check() {
    if ((isNew && !/^[A-Za-z0-9-]{2,32}$/.test(code.trim())) || name.trim().length < 3) {
      setError("Give a code (2–32 letters, digits or dashes) and the office's name.");
      return;
    }

    if (!isNew && reason.trim().length < 3) {
      setError("Give the reason (e.g. the office order or the new org chart).");
      return;
    }

    setError(null);
    setConfirmOpen(true);
  }

  async function submit(): Promise<string | void> {
    const outcome = isNew
      ? await createOffice({ code: code.trim(), name: name.trim(), type, parentCode: parent || null })
      : await updateOffice(office.code, deactivate ? { status: "inactive" } : { name: name.trim(), type, parent_code: parent || null }, reason.trim());

    if (!outcome.ok) return outcome.error;

    toast.success(isNew ? "Office added" : deactivate ? "Office deactivated" : "Office updated", name.trim());
    onSaved(isNew ? (OFFICES.find((item) => item.code === code.trim().toUpperCase())?.id ?? null) : deactivate ? null : office.id);
    onClose();
  }

  return (
    <>
      <Modal
        open
        onClose={onClose}
        title={isNew ? "Add office" : `Edit ${office.name}`}
        description="As BRHMC's approved org chart says. Each change is kept in the audit trail; offices are deactivated, never deleted."
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={check}>{isNew ? "Add office" : "Save"}</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Code" htmlFor="off-code" required={isNew} hint={isNew ? "Short and permanent, e.g. OPD" : "The code does not change."}>
            <Input id="off-code" value={code} disabled={!isNew} onChange={(event) => setCode(event.target.value.toUpperCase())} />
          </Field>
          <Field label="Name" htmlFor="off-name" required>
            <Input id="off-name" value={name} disabled={deactivate} onChange={(event) => setName(event.target.value)} />
          </Field>
          <Field label="Type" htmlFor="off-type" required>
            <Select id="off-type" value={type} disabled={deactivate} onChange={(event) => setType(event.target.value)} options={TYPES} />
          </Field>
          <Field label="Under" htmlFor="off-parent" hint="Leave empty only for the agency itself.">
            <Select id="off-parent" value={parent} disabled={deactivate} placeholder="None (top of the hierarchy)" onChange={(event) => setParent(event.target.value)} options={parents} />
          </Field>
          {!isNew ? (
            <>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" className="size-4 accent-brand-600" checked={deactivate} onChange={(event) => setDeactivate(event.target.checked)} />
                Deactivate this office (only when no active office or staff account is under it)
              </label>
              <Field label="Reason" htmlFor="off-reason" required>
                <Textarea id="off-reason" rows={2} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="e.g. Office Order No. 2026-070, new org chart" />
              </Field>
            </>
          ) : null}
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
        </div>
      </Modal>
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={isNew ? "Add this office?" : deactivate ? "Deactivate this office?" : "Save the changes?"}
        confirmLabel={isNew ? "Add office" : deactivate ? "Deactivate" : "Save"}
        message={<p>{isNew ? `${name.trim()} (${code.trim()}) is added to the office hierarchy.` : deactivate ? `${office.name} stays on record but is no longer offered for new accounts or records.` : `${name.trim()} is updated.`}</p>}
        onConfirm={submit}
      />
    </>
  );
}
