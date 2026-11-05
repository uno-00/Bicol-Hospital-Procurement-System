"use client";

import { useEffect } from "react";
import { BACKEND_ON } from "@/config/env";
import { apiGet, apiPatch, apiPost, apiPut, errorMessage } from "@/lib/api/client";
import { officeCodeOf, officeIdOf, userIdOf } from "@/lib/api/planning-sync";
import type { AccountStatus, RoleAssignment, UserAccount } from "@/mock/modules/admin/types";
import { registerServerRoles } from "@/mock/access/roles";
import { registerServerOffices } from "@/mock/people";
import { setMockState } from "@/mock/store";
import type { ScopeType } from "@/mock/types";

/**
 * Administration → Users in connected mode: the staff accounts inside the
 * administrator's office scope, with their role assignments, from the backend
 * (GET /admin/identity/workspace). Every change is sent to the backend, which
 * checks the permission, office scope and separation rules and writes the
 * audit trail; the list is reloaded afterwards.
 */

export const IDENTITY_FROM_API = BACKEND_ON;

type Row = Record<string, unknown>;

/** The backend's single platform administrator role is the screens' System Administrator. */
const API_ADMIN_ROLE = "platform_administrator";

export function roleCodeFromApi(code: string): string {
  return code === API_ADMIN_ROLE ? "system_admin" : code;
}

export function roleCodeToApi(code: string): string {
  return code === "system_admin" || code === "super_admin" ? API_ADMIN_ROLE : code;
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");

function mapAssignment(row: Row): RoleAssignment {
  return {
    id: text(row.id),
    roleCode: roleCodeFromApi(text(row.roleCode)),
    effectiveFrom: text(row.effectiveFrom),
    effectiveTo: typeof row.effectiveTo === "string" ? row.effectiveTo : null,
    basis: text(row.basis),
    assignedById: userIdOf(row.assignedById),
    assignedByName: text(row.assignedByName),
    assignedAt: text(row.assignedAt),
    ...(row.endedAt ? { endedAt: text(row.endedAt), endedById: userIdOf(row.endedById), endedByName: text(row.endedByName), endReason: text(row.endReason) } : {}),
  };
}

function mapAccount(row: Row): UserAccount & { recordVersion: number; apiId: string } {
  const status = text(row.status) as AccountStatus;

  return {
    id: userIdOf(row.email),
    apiId: text(row.email),
    status,
    officeId: officeIdOf(row.officeCode) ?? "",
    number: text(row.number),
    name: text(row.name),
    position: text(row.position),
    email: text(row.email),
    phone: text(row.phone),
    scope: text(row.scope) as ScopeType,
    roleAssignments: (Array.isArray(row.roleAssignments) ? (row.roleAssignments as Row[]) : []).map(mapAssignment),
    signIns: [],
    lastSignInAt: null,
    ...(status === "locked" ? { lockedAt: text(row.statusChangedAt), lockReason: text(row.statusReason) } : {}),
    ...(status === "disabled" ? { disabledAt: text(row.statusChangedAt), disabledReason: text(row.statusReason) } : {}),
    isDemoAccount: false,
    history: [],
    createdAt: text(row.createdAt),
    updatedAt: text(row.updatedAt),
    recordVersion: Number(row.recordVersion ?? 1),
  };
}

/** Numeric account ids the backend routes take, by email, from the last load. */
const accountKeys = new Map<string, number>();

export async function refreshIdentity(): Promise<void> {
  if (!IDENTITY_FROM_API) {
    return;
  }

  const workspace = await apiGet<{ users: Row[]; offices?: Row[]; roles?: Row[] }>("/admin/identity/workspace");
  registerServerRoles(
    (workspace.roles ?? [])
      .filter((row) => text(row.code) !== API_ADMIN_ROLE)
      .map((row) => ({ code: text(row.code), name: text(row.name), isPlatformAdmin: row.isPlatformAdmin === true, permissions: Array.isArray(row.permissions) ? (row.permissions as string[]) : [] })),
  );
  registerServerOffices((workspace.offices ?? []).map((row) => ({ code: text(row.code), name: text(row.name), type: text(row.type), parentCode: typeof row.parentCode === "string" ? row.parentCode : null })));
  workspace.users.forEach((row) => accountKeys.set(text(row.email), Number(row.key)));
  const accounts = workspace.users.map(mapAccount);
  setMockState((current) => ({ ...current, collections: { ...current.collections, userAccounts: accounts as unknown as typeof current.collections.userAccounts } }));
}

/** Loads the accounts when an Administration → Users screen opens. */
export function useIdentityBackend(): void {
  useEffect(() => {
    if (IDENTITY_FROM_API) {
      void refreshIdentity().catch(() => undefined);
    }
  }, []);
}

export type IdentityResult<T = undefined> = { ok: true; value: T } | { ok: false; error: string };

async function run<T>(action: () => Promise<T>): Promise<IdentityResult<T>> {
  try {
    const value = await action();
    await refreshIdentity();

    return { ok: true, value };
  } catch (error) {
    await refreshIdentity().catch(() => undefined);

    return { ok: false, error: errorMessage(error) };
  }
}

/** The backend's numeric id of an account, from the last load. */
async function idOf(email: string): Promise<number> {
  const key = accountKeys.get(email);

  if (key === undefined) {
    throw new Error("This account was not found on the server. Reload the page.");
  }

  return key;
}

type Versioned = UserAccount & { recordVersion?: number };

export interface AccountInput {
  name: string;
  email: string;
  officeId: string;
  scope: ScopeType;
  number: string;
  position: string;
  phone: string;
}

/** Creates the account; the one-time password comes back once, to hand to the person. */
export function createAccount(input: AccountInput): Promise<IdentityResult<{ email: string; temporaryPassword: string }>> {
  return run(async () => {
    const created = await apiPost<{ id: string; temporary_password: string }>("/admin/users", {
      name: input.name,
      email: input.email,
      office_code: officeCodeOf(input.officeId),
      scope: input.scope,
      employee_number: input.number || null,
      position: input.position || null,
      phone: input.phone || null,
    });

    return { email: created.id, temporaryPassword: created.temporary_password };
  });
}

export function updateAccount(account: UserAccount, patch: Partial<AccountInput>): Promise<IdentityResult> {
  return run(async () => {
    await apiPatch(
      `/admin/users/${await idOf(account.email)}`,
      {
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.officeId !== undefined ? { office_code: officeCodeOf(patch.officeId) } : {}),
        ...(patch.scope !== undefined ? { scope: patch.scope } : {}),
        ...(patch.number !== undefined ? { employee_number: patch.number || null } : {}),
        ...(patch.position !== undefined ? { position: patch.position || null } : {}),
        ...(patch.phone !== undefined ? { phone: patch.phone || null } : {}),
      },
      (account as Versioned).recordVersion,
    );

    return undefined;
  });
}

export function changeAccountStatus(account: UserAccount, action: "lock" | "unlock" | "disable" | "reactivate", reason: string): Promise<IdentityResult> {
  return run(async () => {
    await apiPost(`/admin/users/${await idOf(account.email)}/status`, { action, reason }, (account as Versioned).recordVersion);

    return undefined;
  });
}

/** A new one-time password for the account, shown once; the person must change it at the next sign-in. */
export function resetAccountPassword(account: UserAccount): Promise<IdentityResult<string>> {
  return run(async () => (await apiPost<{ temporary_password: string }>(`/admin/users/${await idOf(account.email)}/password-reset`)).temporary_password);
}

/** Step-up is confirmed by the dialog before this is called. */
export function assignAccountRole(email: string, roleCode: string, effectiveFrom: string, effectiveTo: string | null, basis: string): Promise<IdentityResult> {
  return run(async () => {
    await apiPost(`/admin/users/${await idOf(email)}/roles`, { role_code: roleCodeToApi(roleCode), effective_from: effectiveFrom, effective_to: effectiveTo, basis });

    return undefined;
  });
}

/** Replaces what a role grants (identity.role.manage, password confirmed first). The server refuses forbidden permissions for administrator roles and a role the actor holds. */
export function setRolePermissions(roleCode: string, permissions: string[], reason: string): Promise<IdentityResult> {
  return run(async () => {
    await apiPut(`/admin/roles/${encodeURIComponent(roleCodeToApi(roleCode))}/permissions`, { permissions, reason });
    return undefined;
  });
}

export function createRole(code: string, name: string): Promise<IdentityResult> {
  return run(async () => {
    await apiPost("/admin/roles", { code, name });
    return undefined;
  });
}

export function createOffice(input: { code: string; name: string; type: string; parentCode: string | null }): Promise<IdentityResult> {
  return run(async () => {
    await apiPost("/admin/offices", { code: input.code, name: input.name, type: input.type, parent_code: input.parentCode });
    return undefined;
  });
}

export function updateOffice(officeCode: string, changes: { name?: string; type?: string; parent_code?: string | null; status?: "active" | "inactive" }, reason: string): Promise<IdentityResult> {
  return run(async () => {
    await apiPatch(`/admin/offices/${encodeURIComponent(officeCode)}`, { ...changes, reason });
    return undefined;
  });
}

export function endAccountRole(account: UserAccount, assignmentId: string, reason: string): Promise<IdentityResult> {
  return run(async () => {
    await apiPost(`/admin/users/${await idOf(account.email)}/roles/${assignmentId}/end`, { reason });

    return undefined;
  });
}
