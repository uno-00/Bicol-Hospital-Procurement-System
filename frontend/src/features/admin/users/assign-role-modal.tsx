"use client";

import { useState } from "react";
import { Fingerprint, ShieldAlert, ShieldBan } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Alert } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { formatDate } from "@/lib/format";
import { permissionLabel, STEP_UP_PERMISSIONS, ADMIN_FORBIDDEN_PERMISSIONS } from "@/mock/access/permission-catalog";
import { allRoles, roleByCode, SCOPE_LABELS } from "@/mock/access/roles";
import { newId, nowIso } from "@/mock/actions";
import { DEMO_TODAY } from "@/mock/clock";
import type { RoleAssignment, UserAccount } from "@/mock/modules/admin/types";
import { actorOf, useSession } from "@/mock/session";
import { heldRoleCodes, isIsoDate, platformConflict, type PlatformConflict } from "../lib";
import { assignAccountRole, IDENTITY_FROM_API } from "@/lib/api/admin-sync";
import { updateAdminRecord } from "../store";

interface AssignForm {
  roleCode: string;
  effectiveFrom: string;
  effectiveTo: string;
  basis: string;
}

type Errors = Partial<Record<keyof AssignForm, string>>;

export function ConflictExplanation({ conflict }: { conflict: PlatformConflict }) {
  return (
    <Alert tone="danger" icon={ShieldBan} title="Refused — a platform administrator can never hold procurement authority">
      <p>
        {conflict.adminRoles.map((role) => role.name).join(", ")} is a platform-administration role. Combining it with{" "}
        {conflict.conflicts.map((entry) => entry.role.name).join(", ")} would let the same person exercise:
      </p>
      <ul className="mt-2 list-disc space-y-0.5 pl-5">
        {Array.from(new Set(conflict.conflicts.flatMap((entry) => entry.permissions))).map((code) => (
          <li key={code}>
            {permissionLabel(code)} <code className="text-xs">({code})</code>
          </li>
        ))}
      </ul>
      <p className="mt-2">
        docs/10 §4 and docs/07 §6–7 exclude these from any platform administrator, whatever else the account holds. An administrator can create the account of the person who holds
        these permissions but can never exercise them. Assign this role to a different person, or end the platform-administration role first.
      </p>
    </Alert>
  );
}

export function AssignRoleModal({ account, open, onClose }: { account: UserAccount; open: boolean; onClose: () => void }) {
  if (!open) {
    return null;
  }

  return <AssignRoleBody account={account} onClose={onClose} />;
}

function AssignRoleBody({ account, onClose }: { account: UserAccount; onClose: () => void }) {
  const toast = useToast();
  const { user } = useSession();
  const [form, setForm] = useState<AssignForm>({ roleCode: "", effectiveFrom: DEMO_TODAY, effectiveTo: "", basis: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (!user) {
    return null;
  }

  const actor = actorOf(user);
  const held = heldRoleCodes(account);
  const role = form.roleCode ? roleByCode(form.roleCode) : undefined;
  const conflict = role ? platformConflict([...held, role.code]) : null;
  const duplicate = role ? held.includes(role.code) : false;
  const isSelf = user.id === account.id;
  const disabledAccount = account.status === "disabled";
  const blocked = isSelf || disabledAccount || conflict !== null || duplicate;

  const options = allRoles().map((item) => {
    const notes: string[] = [];

    if (held.includes(item.code)) notes.push("already held");
    if (platformConflict([...held, item.code])) notes.push("refused — conflicts with platform administration");

    return { value: item.code, label: notes.length > 0 ? `${item.name} (${notes.join("; ")})` : item.name };
  });

  function set<K extends keyof AssignForm>(key: K, value: AssignForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  function validate(): boolean {
    const found: Errors = {};

    if (!form.roleCode) found.roleCode = "Choose a role.";

    if (!isIsoDate(form.effectiveFrom)) {
      found.effectiveFrom = "Enter a valid date.";
    } else if (form.effectiveFrom < DEMO_TODAY) {
      found.effectiveFrom = "Role assignments cannot be backdated — use today or a later date.";
    }

    if (form.effectiveTo) {
      if (!isIsoDate(form.effectiveTo)) {
        found.effectiveTo = "Enter a valid date or leave it empty.";
      } else if (form.effectiveTo < form.effectiveFrom) {
        found.effectiveTo = "The end date must be on or after the start date.";
      }
    }

    if (form.basis.trim().length < 5) found.basis = "Record the appointment or designation the role rests on.";

    setErrors(found);

    return Object.keys(found).length === 0;
  }

  async function assign(): Promise<string | void> {
    if (!user || !role) return "Choose a role.";

    // Re-check at the moment of acting — the server does the same.
    if (platformConflict([...heldRoleCodes(account), role.code])) {
      return "Refused: this combination would give a platform administrator procurement authority.";
    }

    if (IDENTITY_FROM_API) {
      const outcome = await assignAccountRole(account.email, role.code, form.effectiveFrom, form.effectiveTo || null, form.basis.trim());

      if (!outcome.ok) return outcome.error;

      toast.success("Role assigned", `${role.name} is recorded for ${account.name}.`);
      onClose();
      return;
    }

    const at = nowIso();
    const assignment: RoleAssignment = {
      id: newId("ras"),
      roleCode: role.code,
      effectiveFrom: form.effectiveFrom,
      effectiveTo: form.effectiveTo || null,
      basis: form.basis.trim(),
      assignedById: user.id,
      assignedByName: user.name,
      assignedAt: at,
    };
    const range = form.effectiveTo ? `${formatDate(form.effectiveFrom)} to ${formatDate(form.effectiveTo)}` : `from ${formatDate(form.effectiveFrom)}`;

    updateAdminRecord<UserAccount>(
      "userAccounts",
      account.id,
      (current) => ({ roleAssignments: [...current.roleAssignments, assignment] }),
      actor,
      `Assigned ${role.name} to ${account.name} ${range} (step-up confirmed)`,
      { historyAction: `Role assigned: ${role.name} (${range})`, reason: assignment.basis, auditAction: "identity.role.assigned" },
    );
    toast.success("Role assigned", form.effectiveFrom > DEMO_TODAY ? `${role.name} starts on ${formatDate(form.effectiveFrom)}.` : `${role.name} applies from today.`);
    onClose();
  }

  const stepUpCount = role ? role.permissions.filter((code) => STEP_UP_PERMISSIONS.has(code)).length : 0;
  const decisionCount = role ? role.permissions.filter((code) => ADMIN_FORBIDDEN_PERMISSIONS.has(code)).length : 0;

  return (
    <>
      <Modal
        open
        onClose={onClose}
        size="lg"
        title={`Assign a role to ${account.name}`}
        description="Roles are bundles of permissions. The assignment takes effect on its start date and is recorded with its basis in the account history and the audit trail."
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              icon={Fingerprint}
              disabled={blocked}
              onClick={() => {
                if (validate()) {
                  setConfirmOpen(true);
                }
              }}
            >
              Continue
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {isSelf ? (
            <Alert tone="warning" icon={ShieldAlert} title="You cannot change your own roles">
              Another administrator must assign roles to your account (segregation of duties).
            </Alert>
          ) : null}
          {disabledAccount ? (
            <Alert tone="warning" title="This account is disabled">
              Re-enable the account before assigning roles.
            </Alert>
          ) : null}

          <Field label="Role" htmlFor="assign-role" required error={errors.roleCode}>
            <Select id="assign-role" value={form.roleCode} invalid={Boolean(errors.roleCode)} onChange={(event) => set("roleCode", event.target.value)} options={options} placeholder="Choose a role" />
          </Field>

          {role ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 text-sm">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Badge size="md">{role.name}</Badge>
                <span className="text-xs text-slate-500">Usual scope: {SCOPE_LABELS[role.scope]}</span>
              </div>
              <p className="mt-2 text-slate-600">{role.description}</p>
              <p className="mt-2 text-xs text-slate-500">
                {role.permissions.length} permissions · {stepUpCount} ask for step-up · {decisionCount} reserved from platform administrators
              </p>
            </div>
          ) : null}

          {conflict ? <ConflictExplanation conflict={conflict} /> : null}
          {duplicate ? (
            <Alert tone="warning" title="Already held">
              {account.name} already holds {role?.name} (active or scheduled). End the existing assignment first if the dates need to change.
            </Alert>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Effective from" htmlFor="assign-from" required error={errors.effectiveFrom}>
              <Input id="assign-from" type="date" min={DEMO_TODAY} value={form.effectiveFrom} invalid={Boolean(errors.effectiveFrom)} onChange={(event) => set("effectiveFrom", event.target.value)} />
            </Field>
            <Field label="Effective to" htmlFor="assign-to" error={errors.effectiveTo} hint="Leave empty for an open-ended assignment.">
              <Input id="assign-to" type="date" min={form.effectiveFrom} value={form.effectiveTo} invalid={Boolean(errors.effectiveTo)} onChange={(event) => set("effectiveTo", event.target.value)} />
            </Field>
            <Field label="Basis (appointment, designation or office order)" htmlFor="assign-basis" required error={errors.basis} className="sm:col-span-2">
              <Input id="assign-basis" value={form.basis} invalid={Boolean(errors.basis)} onChange={(event) => set("basis", event.target.value)} placeholder="e.g. BAC Office Order No. 2026-014" />
            </Field>
          </div>

          {role && role.scope !== account.scope && !conflict ? (
            <Alert tone="info">
              {role.name} is normally used with the scope “{SCOPE_LABELS[role.scope]}”. This account’s scope is “{SCOPE_LABELS[account.scope]}”, and scope is stored per person — change it with Edit
              account if needed.
            </Alert>
          ) : null}
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Assign this role?"
        confirmLabel="Assign role"
        stepUp
        message={
          <p>
            <span className="font-medium text-slate-800">{account.name}</span> will hold <span className="font-medium text-slate-800">{role?.name}</span>{" "}
            {form.effectiveTo ? `from ${formatDate(form.effectiveFrom)} to ${formatDate(form.effectiveTo)}` : `from ${formatDate(form.effectiveFrom)}`}.
          </p>
        }
        onConfirm={() => assign()}
      />
    </>
  );
}
