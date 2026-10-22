import { BUDGET_API_COLLECTIONS, BUDGET_FROM_API, PLANNING_API_COLLECTIONS, PLANNING_FROM_API, PROCUREMENT_API_COLLECTIONS, PROCUREMENT_FROM_API } from "@/config/env";
import { registerRoleEditReader, type RoleEdit } from "@/mock/access/role-edit-source";
import { registerCollectionReader } from "@/mock/loaded-collections";
import { timestampFromToday } from "@/mock/clock";
import { MOCK_MODULES } from "@/mock/modules";
import type { AnyRecord, AuditEvent, NotificationItem } from "@/mock/types";

/**
 * In-browser sample-data store. Every module's seed data is loaded here and
 * changes made while clicking through the mock-up (approvals, new records) are
 * kept in localStorage until "Reset sample data". Nothing leaves the browser.
 */
export interface MockState {
  collections: Record<string, AnyRecord[]>;
  notifications: NotificationItem[];
  audit: AuditEvent[];
}

const STORAGE_KEY = PLANNING_FROM_API || BUDGET_FROM_API || PROCUREMENT_FROM_API ? `bpms.state.api.${PLANNING_FROM_API ? "p1" : ""}${BUDGET_FROM_API ? "p2" : ""}${PROCUREMENT_FROM_API ? "p3" : ""}.v1` : "bpms.mockup.state.v1";

let current: MockState | null = null;
let serverSnapshot: MockState | null = null;

// Role edits are read from the loaded state only — never from a seed still being built.
registerRoleEditReader(() => (current?.collections.roleOverrides ?? []) as unknown as RoleEdit[]);
registerCollectionReader((name) => current?.collections[name] ?? []);
let seedSignature: string | null = null;
const listeners = new Set<() => void>();

const WELCOME: NotificationItem = {
  id: "ntf-welcome",
  at: timestampFromToday(0, "07:00"),
  title: "Welcome to BPMS",
  body: "Your dashboard shows the records waiting for you. Updates about records you are involved in will appear here.",
  href: "/dashboard",
  tone: "brand",
  module: "platform",
  readBy: [],
};

function buildSeed(): MockState {
  const collections: Record<string, AnyRecord[]> = {};
  const notifications: NotificationItem[] = [WELCOME];
  const audit: AuditEvent[] = [];

  for (const mockModule of MOCK_MODULES) {
    for (const [name, records] of Object.entries(mockModule.seed.collections ?? {})) {
      collections[name] = [...(collections[name] ?? []), ...(records as AnyRecord[])];
    }

    notifications.push(...(mockModule.seed.notifications ?? []));
    audit.push(...(mockModule.seed.audit ?? []));
  }

  // Phase 1 comes from the backend in API mode; start those collections empty.
  if (PLANNING_FROM_API) {
    for (const name of PLANNING_API_COLLECTIONS) {
      collections[name] = [];
    }
  }

  if (BUDGET_FROM_API) {
    for (const name of BUDGET_API_COLLECTIONS) {
      collections[name] = [];
    }
  }

  if (PROCUREMENT_FROM_API) {
    for (const name of PROCUREMENT_API_COLLECTIONS) {
      collections[name] = [];
    }

    // With every phase on the backend, notifications are the user's own inbox (lib/api/notifications-sync.ts).
    notifications.length = 0;
  }

  notifications.sort((a, b) => b.at.localeCompare(a.at));
  audit.sort((a, b) => b.at.localeCompare(a.at));

  // Deep copy so mutations never touch module constants.
  return JSON.parse(JSON.stringify({ collections, notifications, audit })) as MockState;
}

/** Changes whenever any module's seed data changes, so stale saved state is discarded. */
function signatureOf(state: MockState): string {
  const text = JSON.stringify(state);
  let hash = 5381;

  for (let index = 0; index < text.length; index += 1) {
    hash = ((hash << 5) + hash + text.charCodeAt(index)) | 0;
  }

  return `${text.length}:${hash}`;
}

function freshSeed(): MockState {
  const seed = buildSeed();
  seedSignature = signatureOf(seed);

  return seed;
}

function readStorage(): MockState | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);

    if (!raw) {
      return null;
    }

    const saved = JSON.parse(raw) as { signature?: string; state?: MockState };

    return saved.signature === seedSignature && saved.state ? saved.state : null;
  } catch {
    return null;
  }
}

function writeStorage(state: MockState): void {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ signature: seedSignature, state }));
  } catch {
    // Storage full or unavailable — the session continues in memory.
  }
}

export function getMockState(): MockState {
  if (current === null) {
    const seed = freshSeed();
    current = readStorage() ?? seed;
  }

  return current;
}

/**
 * The loaded state, or null while the seed is still being built. Modules read
 * through this so that reading never triggers seeding — a seed that seeded
 * itself would never finish.
 */
export function peekMockState(): MockState | null {
  return current;
}

export function getServerMockState(): MockState {
  serverSnapshot ??= buildSeed();

  return serverSnapshot;
}

export function subscribeMockState(listener: () => void): () => void {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

export function setMockState(updater: (state: MockState) => MockState): void {
  current = updater(getMockState());
  writeStorage(current);
  listeners.forEach((listener) => listener());
}

export function resetMockState(): void {
  current = freshSeed();
  writeStorage(current);
  listeners.forEach((listener) => listener());
}
