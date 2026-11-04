"use client";

import { useEffect } from "react";
import { BACKEND_ON } from "@/config/env";
import { apiGet } from "@/lib/api/client";
import { OFFICES, registerDirectoryUsers } from "@/mock/people";
import { setMockState } from "@/mock/store";
import type { DemoUser, ScopeType } from "@/mock/types";

/**
 * The staff directory from the server (GET /directory): every active account, so people an
 * administrator created appear in people pickers and names across the screens. Accounts already
 * in the built-in directory are left as they are.
 */

type Row = Record<string, unknown>;

export async function refreshDirectory(): Promise<void> {
  if (!BACKEND_ON) {
    return;
  }

  const rows = await apiGet<Row[]>("/directory");
  const users: DemoUser[] = [];

  for (const row of Array.isArray(rows) ? rows : []) {
    const office = OFFICES.find((candidate) => candidate.code === row.officeCode);

    if (typeof row.email !== "string" || !office) {
      continue;
    }

    users.push({
      id: row.email,
      name: String(row.name ?? row.email),
      email: row.email,
      title: String(row.position ?? ""),
      officeId: office.id,
      roleCodes: (Array.isArray(row.roleCodes) ? (row.roleCodes as string[]) : []).map((code) => (code === "platform_administrator" ? "system_admin" : code)),
      scope: (row.scope as ScopeType) ?? "own_office",
      phone: "",
      employeeNo: "",
      status: "active",
      lastSignInAt: "",
    });
  }

  if (registerDirectoryUsers(users) > 0) {
    // Re-render the screens so pickers pick up the new names.
    setMockState((current) => ({ ...current }));
  }
}

/** Loads the directory once a person is signed in. */
export function useDirectoryBackend(userId: string | undefined): void {
  useEffect(() => {
    if (BACKEND_ON && userId) {
      void refreshDirectory().catch(() => undefined);
    }
  }, [userId]);
}
