import type { ScopeType } from "@/mock/types";

/**
 * Where role edits are read from. The store registers its reader here when it
 * loads, so the role catalogue never imports the store — the store's seed data
 * imports the role catalogue, and a direct import would be a cycle that fails
 * at module evaluation. Until a reader is registered, no role is edited.
 */
export interface RoleEdit {
  roleCode: string;
  name: string;
  description: string;
  scope: ScopeType;
  permissions: string[];
  updatedAt: string;
  updatedByName: string;
  reason: string;
}

let reader: (() => RoleEdit[]) | null = null;

export function registerRoleEditReader(read: () => RoleEdit[]): void {
  reader = read;
}

export function currentRoleEdits(): RoleEdit[] {
  return reader ? reader() : [];
}
