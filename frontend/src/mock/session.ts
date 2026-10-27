"use client";

import { useMemo, useSyncExternalStore } from "react";
import { API_BASE, BACKEND_ON } from "@/config/env";
import { roleByCode, rolesVersion, type RoleDef } from "@/mock/access/roles";
import { useMockState } from "@/mock/hooks";
import { officeById, USERS_BY_ID } from "@/mock/people";
import { SESSION_COOKIE_NAME, SESSION_STORAGE_KEY } from "@/mock/session-constants";
import type { DemoUser, Office } from "@/mock/types";

/**
 * Prototype staff sign-in. Picks one of the fictional demo accounts; there is
 * no real authentication in the mock-up. The production app uses the Laravel
 * session (internal guard) and the server enforces every permission.
 */
export interface SessionUser extends DemoUser {
  office: Office;
  roles: RoleDef[];
  primaryRole: RoleDef;
  permissions: string[];
  isPlatformAdmin: boolean;
}

export type SessionStatus = "loading" | "signed_out" | "signed_in";

export interface SessionValue {
  status: SessionStatus;
  user: SessionUser | null;
  can: (permission: string) => boolean;
  canAny: (permissions: string[]) => boolean;
}

const SERVER = "__server__";
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

let cachedUserId: string | null | undefined;
const listeners = new Set<() => void>();
const sessionCache = new Map<string, SessionUser>();

/*
 * With the backend on, the server decides what each account may do. Its list (GET /auth/me) replaces
 * the role bundles below, so a button shows exactly when the server would accept the action. Kept in
 * local storage so a reload does not flash the wrong buttons before the server answers.
 */
const SERVER_PERMISSIONS_KEY = "bpms.session.server-permissions.v1";

let serverGrants: { userId: string; permissions: string[] } | null | undefined;
let serverGrantsVersion = 0;

function readServerGrants(): { userId: string; permissions: string[] } | null {
  if (serverGrants === undefined) {
    try {
      const stored = window.localStorage.getItem(SERVER_PERMISSIONS_KEY);
      serverGrants = stored ? (JSON.parse(stored) as { userId: string; permissions: string[] }) : null;
    } catch {
      serverGrants = null;
    }
  }

  return serverGrants;
}

function writeServerGrants(grants: { userId: string; permissions: string[] } | null): void {
  serverGrants = grants;
  serverGrantsVersion += 1;

  try {
    if (grants) {
      window.localStorage.setItem(SERVER_PERMISSIONS_KEY, JSON.stringify(grants));
    } else {
      window.localStorage.removeItem(SERVER_PERMISSIONS_KEY);
    }
  } catch {
    // Ignore unavailable storage.
  }

  listeners.forEach((listener) => listener());
}

/** Reads the signed-in account's permissions from the server; does nothing when the backend is off. */
export async function loadServerPermissions(userId: string): Promise<void> {
  if (!BACKEND_ON) {
    return;
  }

  try {
    const response = await fetch(`${API_BASE}/auth/me`, { credentials: "include", headers: { Accept: "application/json" } });

    if (!response.ok) {
      return;
    }

    const body = (await response.json()) as { data?: { permissions?: unknown } };
    const permissions = Array.isArray(body.data?.permissions) ? body.data.permissions.filter((code): code is string => typeof code === "string") : null;

    if (permissions) {
      writeServerGrants({ userId, permissions });
    }
  } catch {
    // Keep what is known; the server still refuses anything not allowed.
  }
}

function readCookie(name: string): string | null {
  const prefix = `${name}=`;

  for (const part of document.cookie.split(";")) {
    const trimmed = part.trim();

    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }

  return null;
}

function writeCookie(userId: string | null): void {
  if (userId) {
    document.cookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(userId)}; path=/; max-age=${COOKIE_MAX_AGE_SECONDS}; samesite=lax`;
    return;
  }

  document.cookie = `${SESSION_COOKIE_NAME}=; path=/; max-age=0; samesite=lax`;
}

function readUserId(): string {
  if (cachedUserId === undefined) {
    try {
      cachedUserId = window.localStorage.getItem(SESSION_STORAGE_KEY);

      if (!cachedUserId) {
        const fromCookie = readCookie(SESSION_COOKIE_NAME);

        if (fromCookie) {
          cachedUserId = fromCookie;
          window.localStorage.setItem(SESSION_STORAGE_KEY, fromCookie);
        }
      }
    } catch {
      cachedUserId = null;
    }
  }

  return cachedUserId ?? "";
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  const onStorage = (event: StorageEvent) => {
    if (event.key === SESSION_STORAGE_KEY) {
      cachedUserId = event.newValue;
      listener();
    }
  };

  window.addEventListener("storage", onStorage);

  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function writeUserId(userId: string | null): void {
  cachedUserId = userId;

  try {
    if (userId) {
      window.localStorage.setItem(SESSION_STORAGE_KEY, userId);
    } else {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore unavailable storage.
  }

  try {
    writeCookie(userId);
  } catch {
    // Ignore unavailable cookies.
  }

  listeners.forEach((listener) => listener());
}

export function signInAs(userId: string): void {
  writeUserId(userId);
}

export function signOut(): void {
  if (BACKEND_ON && typeof window !== "undefined") {
    // End the backend session as well; the screen signs out either way.
    void fetch(`${API_BASE}/auth/logout`, { method: "POST", credentials: "include", headers: { Accept: "application/json" } }).catch(() => undefined);
  }

  writeUserId(null);

  if (BACKEND_ON) {
    writeServerGrants(null);
  }
}

export function buildSessionUser(userId: string): SessionUser | null {
  // Keyed on the role edits in force: editing a role must change what the
  // people who hold it can do, without them signing in again.
  const grants = BACKEND_ON ? readServerGrants() : null;
  const fromServer = grants && grants.userId === userId ? grants.permissions : null;
  const key = `${userId}|${rolesVersion()}|${fromServer ? serverGrantsVersion : "roles"}`;
  const cached = sessionCache.get(key);

  if (cached) {
    return cached;
  }

  const user = USERS_BY_ID.get(userId);
  const office = officeById(user?.officeId);

  if (!user || !office || user.status !== "active") {
    return null;
  }

  const roles = user.roleCodes.map((code) => roleByCode(code)).filter((role): role is RoleDef => role !== undefined);
  const session: SessionUser = {
    ...user,
    office,
    roles,
    primaryRole: roles[0],
    permissions: fromServer ?? Array.from(new Set(roles.flatMap((role) => role.permissions))),
    isPlatformAdmin: roles.some((role) => role.isPlatformAdmin),
  };

  sessionCache.set(key, session);

  return session;
}

export function useSession(): SessionValue {
  const userId = useSyncExternalStore(subscribe, readUserId, () => SERVER);
  const grantsVersion = useSyncExternalStore(subscribe, () => serverGrantsVersion, () => 0);
  // Re-read when a role bundle is edited in Administration.
  const roleEdits = useMockState().collections.roleOverrides;

  return useMemo(() => {
    if (userId === SERVER) {
      return { status: "loading", user: null, can: () => false, canAny: () => false };
    }

    const user = userId ? buildSessionUser(userId) : null;
    const granted = new Set(user?.permissions ?? []);

    return {
      status: user ? "signed_in" : "signed_out",
      user,
      can: (permission: string) => granted.has(permission),
      canAny: (permissions: string[]) => permissions.length === 0 || permissions.some((permission) => granted.has(permission)),
    };
    // Also re-read when the server's permission list arrives.
  }, [userId, roleEdits, grantsVersion]);
}

/** Actor context for workflow checks and audit entries. */
export function actorOf(user: SessionUser) {
  return {
    id: user.id,
    name: user.name,
    officeId: user.officeId,
    scope: user.scope,
    permissions: user.permissions,
    isPlatformAdmin: user.isPlatformAdmin,
    roleName: user.primaryRole.name,
  };
}
