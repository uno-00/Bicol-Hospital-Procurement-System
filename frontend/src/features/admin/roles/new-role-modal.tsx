"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { createRole } from "@/lib/api/admin-sync";

/**
 * Creates an empty role on the server (identity.role.manage). It is never a platform administrator
 * role. Its permissions are then chosen in the role editor, which asks for the password.
 */
export function NewRoleModal({ onClose, onCreated }: { onClose: () => void; onCreated: (code: string) => void }) {
  const toast = useToast();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function create() {
    const clean = code.trim().toLowerCase();

    if (!/^[a-z][a-z0-9_]{2,63}$/.test(clean) || name.trim().length < 3) {
      setError("Code: lowercase letters, digits and underscores (3–64), starting with a letter. Name: at least 3 characters.");
      return;
    }

    setBusy(true);
    const outcome = await createRole(clean, name.trim());
    setBusy(false);

    if (!outcome.ok) {
      setError(outcome.error);
      return;
    }

    toast.success("Role created", "Now choose what it may do.");
    onClose();
    onCreated(clean);
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="New role"
      description="The role starts with no permissions; you choose them next. It can never be a platform administrator role."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void create()} disabled={busy}>
            Create role
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Code" htmlFor="role-code" required hint="Permanent, e.g. pharmacy_reviewer">
          <Input id="role-code" value={code} onChange={(event) => setCode(event.target.value)} />
        </Field>
        <Field label="Name" htmlFor="role-name" required error={error ?? undefined}>
          <Input id="role-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Pharmacy reviewer" />
        </Field>
      </div>
    </Modal>
  );
}
