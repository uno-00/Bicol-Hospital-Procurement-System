"use client";

import { useMemo, useState } from "react";
import { RotateCcw, Save, ShieldBan, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { IDENTITY_FROM_API, setRolePermissions } from "@/lib/api/admin-sync";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { Alert } from "@/components/ui/feedback";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { nowIso } from "@/mock/actions";
import { ADMIN_FORBIDDEN_PERMISSIONS, MODULE_LABELS, PERMISSIONS, permissionLabel, type ModuleCode } from "@/mock/access/permission-catalog";
import { BASE_ROLES_BY_CODE, SCOPE_LABELS, type RoleDef } from "@/mock/access/roles";
import type { RoleOverride, UserAccount } from "@/mock/modules/admin/types";
import { actorOf, useSession } from "@/mock/session";
import type { ScopeType } from "@/mock/types";
import { accountsHoldingRole } from "../lib";
import { addAdminRecord, readAdminCollection, updateAdminRecord } from "../store";
import { PermissionMarkers } from "../ui";

const MODULES = Object.keys(MODULE_LABELS) as ModuleCode[];
const SCOPE_OPTIONS = (Object.keys(SCOPE_LABELS) as ScopeType[]).map((value) => ({ value, label: SCOPE_LABELS[value] }));

interface Errors {
  name?: string;
  description?: string;
  reason?: string;
  permissions?: string;
}

function sameSet(a: string[], b: string[]): boolean {
  return a.length === b.length && new Set([...a, ...b]).size === a.length;
}

/**
 * Edits a role bundle in place. The role code never changes, so the people who
 * hold the role keep it and their assignment dates are untouched — the edit
 * only changes what the bundle grants from the moment it is saved.
 */
function Body({ role, accounts, onClose }: { role: RoleDef; accounts: UserAccount[]; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const base = BASE_ROLES_BY_CODE.get(role.code);
  const [name, setName] = useState(role.name);
  const [description, setDescription] = useState(role.description);
  const [scope, setScope] = useState<ScopeType>(role.scope);
  const [granted, setGranted] = useState<string[]>(role.permissions);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [query, setQuery] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);

  const holders = useMemo(() => accountsHoldingRole(accounts, role.code), [accounts, role.code]);
  const grantedSet = new Set(granted);
  const text = query.trim().toLowerCase();
  const groups = MODULES.map((module) => ({
    module,
    permissions: PERMISSIONS.filter(
      (permission) => permission.module === module && (text === "" || permission.label.toLowerCase().includes(text) || permission.code.toLowerCase().includes(text)),
    ),
  })).filter((group) => group.permissions.length > 0);

  // docs/10 §4 — a platform-administration bundle can never carry procurement authority.
  const blocked = role.isPlatformAdmin ? granted.filter((code) => ADMIN_FORBIDDEN_PERMISSIONS.has(code)) : [];
  const added = granted.filter((code) => !(base?.permissions ?? []).includes(code));
  const removed = (base?.permissions ?? []).filter((code) => !grantedSet.has(code));
  const unchanged = name === role.name && description === role.description && scope === role.scope && sameSet(granted, role.permissions);

  function toggle(code: string) {
    setGranted((current) => (current.includes(code) ? current.filter((item) => item !== code) : [...current, code]));
  }

  function setModule(module: ModuleCode, on: boolean) {
    const codes = PERMISSIONS.filter((permission) => permission.module === module).map((permission) => permission.code);

    setGranted((current) => (on ? Array.from(new Set([...current, ...codes])) : current.filter((code) => !codes.includes(code))));
  }

  function restoreSeeded() {
    if (!base) {
      return;
    }

    setName(base.name);
    setDescription(base.description);
    setScope(base.scope);
    setGranted(base.permissions);
    setReason(reason || "Restored the bundle seeded from docs/10 §15.");
  }

  function save(confirmed = false) {
    if (!user) {
      return;
    }

    const next: Errors = {};

    if (name.trim().length < 3) next.name = "Enter the role name.";
    if (description.trim().length < 20) next.description = "Describe what the role does (at least 20 characters).";
    if (reason.trim().length < 10) next.reason = "Record why the bundle is changing (at least 10 characters).";
    if (granted.length === 0) next.permissions = "A role must grant at least one permission.";
    else if (blocked.length > 0) next.permissions = `A platform-administration role can never hold ${blocked.length} of the chosen permissions (docs/10 §4). Remove them first.`;

    setErrors(next);

    if (Object.keys(next).length > 0) {
      return;
    }

    // Connected: the server holds what the role grants; confirm the password, then send the full set.
    if (IDENTITY_FROM_API && !confirmed) {
      setConfirmOpen(true);
      return;
    }

    const at = nowIso();
    const actor = actorOf(user);
    const existing = readAdminCollection<RoleOverride>("roleOverrides").find((item) => item.roleCode === role.code);
    const patch = {
      name: name.trim(),
      description: description.trim(),
      scope,
      permissions: Array.from(new Set(granted)).sort(),
      reason: reason.trim(),
      updatedByName: user.name,
    };
    const summary = `Updated the ${name.trim()} role bundle (${granted.length} permissions)`;

    if (existing) {
      updateAdminRecord<RoleOverride>("roleOverrides", existing.id, patch, actor, summary, {
        historyAction: "Role bundle updated",
        reason: reason.trim(),
        auditAction: "identity.role.manage",
      });
    } else {
      addAdminRecord<RoleOverride>(
        "roleOverrides",
        {
          id: role.code,
          status: "edited",
          officeId: null,
          roleCode: role.code,
          ...patch,
          history: [{ id: `his-${role.code}-1`, at, actorId: user.id, actorName: user.name, actorRole: user.primaryRole.name, action: "Role bundle updated", reason: reason.trim() }],
          createdAt: at,
          updatedAt: at,
        },
        actor,
        summary,
      );
    }

    toast.success(
      "Role updated",
      holders.length > 0
        ? `${holders.length} ${holders.length === 1 ? "person keeps" : "people keep"} the role; what it grants changed immediately.`
        : "Nobody holds this role at the moment.",
    );
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={`Edit role — ${role.name}`}
      description="The role code stays the same, so everybody who holds it keeps it. Only what the bundle grants changes."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={Save} onClick={() => save()} disabled={unchanged} title={unchanged ? "Nothing has changed yet" : undefined}>
            Save changes
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {holders.length > 0 ? (
          <Alert tone="info" icon={Users} title={`${holders.length} ${holders.length === 1 ? "person holds" : "people hold"} this role`}>
            {holders
              .slice(0, 6)
              .map((account) => account.name)
              .join(", ")}
            {holders.length > 6 ? ` and ${holders.length - 6} more` : ""}. Their assignments are kept — saving changes what the role grants them from now on.
          </Alert>
        ) : null}

        {role.isPlatformAdmin ? (
          <Alert tone="warning" icon={ShieldBan} title="Platform administration — no procurement authority">
            The {ADMIN_FORBIDDEN_PERMISSIONS.size} permissions reserved from platform administrators (docs/10 §4) cannot be added to this role, whatever is ticked below.
          </Alert>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Role name" htmlFor="role-name" required error={errors.name}>
            <Input id="role-name" value={name} invalid={Boolean(errors.name)} onChange={(event) => setName(event.target.value)} />
          </Field>
          <Field label="Code" htmlFor="role-code" hint="The code never changes, so assignments are preserved.">
            <Input id="role-code" value={role.code} readOnly disabled />
          </Field>
          <Field label="Usual scope" htmlFor="role-scope" required>
            <Select id="role-scope" value={scope} options={SCOPE_OPTIONS} onChange={(event) => setScope(event.target.value as ScopeType)} />
          </Field>
        </div>

        <Field label="Description" htmlFor="role-description" required error={errors.description}>
          <Textarea id="role-description" rows={2} value={description} invalid={Boolean(errors.description)} onChange={(event) => setDescription(event.target.value)} />
        </Field>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-slate-700">
              Permissions<span className="ml-0.5 text-red-600">*</span>
              <span className="ml-2 text-xs font-normal tabular-nums text-slate-500">
                {granted.length} of {PERMISSIONS.length} selected
                {added.length > 0 || removed.length > 0 ? ` · ${added.length} added, ${removed.length} removed against the seeded bundle` : ""}
              </span>
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Input aria-label="Search permissions" className="w-56 py-1.5" placeholder="Search permissions…" value={query} onChange={(event) => setQuery(event.target.value)} />
              {base ? (
                <Button size="xs" variant="ghost" icon={RotateCcw} onClick={restoreSeeded}>
                  Restore the seeded bundle
                </Button>
              ) : null}
            </div>
          </div>

          <div className="max-h-96 space-y-4 overflow-y-auto scroll-thin rounded-lg border border-slate-200 p-4">
            {groups.map((group) => {
              const codes = group.permissions.map((permission) => permission.code);
              const all = codes.every((code) => grantedSet.has(code));

              return (
                <section key={group.module}>
                  <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-slate-100 pb-1">
                    <h4 className="text-[13px] font-semibold text-slate-700">{MODULE_LABELS[group.module]}</h4>
                    <button
                      type="button"
                      onClick={() => setModule(group.module, !all)}
                      className="rounded text-xs font-medium text-slate-500 hover:text-slate-900 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-600"
                    >
                      {all ? "Clear module" : "Select module"}
                    </button>
                  </div>
                  <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                    {group.permissions.map((permission) => {
                      const forbidden = role.isPlatformAdmin && ADMIN_FORBIDDEN_PERMISSIONS.has(permission.code);

                      return (
                        <li key={permission.code} className={cn("flex items-start gap-2 py-0.5", forbidden ? "opacity-60" : undefined)}>
                          <Checkbox
                            checked={grantedSet.has(permission.code)}
                            disabled={forbidden}
                            onChange={() => toggle(permission.code)}
                            label={
                              <span className="flex flex-wrap items-center gap-1.5">
                                <span className="text-sm text-slate-800">{permission.label}</span>
                                <PermissionMarkers code={permission.code} />
                              </span>
                            }
                            description={<code className="text-[11px] text-slate-400">{permission.code}</code>}
                          />
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
            {groups.length === 0 ? <p className="text-sm text-slate-500">No permission matches “{query}”.</p> : null}
          </div>
          {errors.permissions ? <p className="text-xs font-medium text-red-600">{errors.permissions}</p> : null}
          {blocked.length > 0 ? (
            <p className="text-xs font-medium text-amber-700">
              Refused for this role: {blocked.slice(0, 3).map(permissionLabel).join(", ")}
              {blocked.length > 3 ? ` and ${blocked.length - 3} more` : ""}.
            </p>
          ) : null}
        </div>

        <Field label="Reason for the change" htmlFor="role-reason" required error={errors.reason} hint="Kept with the role’s history and in the audit trail.">
          <Textarea id="role-reason" rows={2} value={reason} invalid={Boolean(errors.reason)} placeholder="e.g. Budget Officers now record CAF cancellations." onChange={(event) => setReason(event.target.value)} />
        </Field>
      </div>
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={`Change what ${role.name} grants?`}
        confirmLabel="Save changes"
        stepUp
        message={<p>{added.length} added, {removed.length} removed. Everyone holding the role is affected at once. You cannot change a role you hold yourself.</p>}
        onConfirm={async () => {
          const outcome = await setRolePermissions(role.code, Array.from(new Set(granted)).sort(), reason.trim());

          if (!outcome.ok) return outcome.error;

          save(true);
        }}
      />
    </Modal>
  );
}

/** Edits an existing role bundle (identity.role.manage). */
export function RoleEditModal({ role, accounts, open, onClose }: { role: RoleDef | null; accounts: UserAccount[]; open: boolean; onClose: () => void }) {
  return open && role ? <Body role={role} accounts={accounts} onClose={onClose} /> : null;
}
