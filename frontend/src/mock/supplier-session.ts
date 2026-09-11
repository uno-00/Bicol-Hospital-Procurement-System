"use client";

import { useMemo, useSyncExternalStore } from "react";
import { SUPPLIER_ACCOUNTS_BY_ID, supplierById } from "@/mock/directory";
import type { SupplierAccountDemo, SupplierBase } from "@/mock/types";

/**
 * Prototype supplier-portal sign-in — a session separate from staff
 * (docs/07 §4.2). Supplier accounts carry portal.* capabilities that depend on
 * the company's registration status.
 */
export interface SupplierSessionUser extends SupplierAccountDemo {
  supplier: SupplierBase;
  permissions: string[];
}

export interface SupplierSessionValue {
  status: "loading" | "signed_out" | "signed_in";
  account: SupplierSessionUser | null;
  can: (permission: string) => boolean;
}

const STORAGE_KEY = "bpms.mockup.supplier-session.v1";
const SERVER = "__server__";

let cachedAccountId: string | null | undefined;
const listeners = new Set<() => void>();

const ALWAYS = ["portal.profile.manage", "portal.document.upload", "portal.document.view", "portal.opportunity.view", "portal.notice.view"];
const PARTICIPATION = ["portal.participation.join", "portal.bid.submit", "portal.bid.view_own_receipt", "portal.clarification.ask"];

export function portalPermissionsFor(status: SupplierBase["status"]): string[] {
  if (status === "approved") {
    return [...ALWAYS, ...PARTICIPATION];
  }

  if (status === "suspended" || status === "blacklisted") {
    return ["portal.document.view", "portal.opportunity.view", "portal.notice.view", "portal.bid.view_own_receipt"];
  }

  return ALWAYS;
}

function read(): string {
  if (cachedAccountId === undefined) {
    try {
      cachedAccountId = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      cachedAccountId = null;
    }
  }

  return cachedAccountId ?? "";
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

function write(accountId: string | null): void {
  cachedAccountId = accountId;

  try {
    if (accountId) {
      window.localStorage.setItem(STORAGE_KEY, accountId);
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignore unavailable storage.
  }

  listeners.forEach((listener) => listener());
}

export function supplierSignIn(accountId: string): void {
  write(accountId);
}

export function supplierSignOut(): void {
  write(null);
}

export function useSupplierSession(): SupplierSessionValue {
  const accountId = useSyncExternalStore(subscribe, read, () => SERVER);

  return useMemo(() => {
    if (accountId === SERVER) {
      return { status: "loading", account: null, can: () => false };
    }

    const base = accountId ? SUPPLIER_ACCOUNTS_BY_ID.get(accountId) : undefined;
    const supplier = supplierById(base?.supplierId);

    if (!base || !supplier) {
      return { status: "signed_out", account: null, can: () => false };
    }

    const permissions = portalPermissionsFor(supplier.status);
    const account: SupplierSessionUser = { ...base, supplier, permissions };

    return { status: "signed_in", account, can: (permission: string) => permissions.includes(permission) };
  }, [accountId]);
}
