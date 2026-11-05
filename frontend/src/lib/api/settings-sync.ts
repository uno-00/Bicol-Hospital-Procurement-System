"use client";

import { useEffect, useSyncExternalStore } from "react";
import { BACKEND_ON } from "@/config/env";
import { apiGet, apiPut, errorMessage } from "@/lib/api/client";

/**
 * The choices the law leaves to BRHMC (GET /settings): how approvals count as signatures, the
 * performance security forms accepted, the contract signing order and the supplier rating. Each has
 * the BRHMC instruction it rests on. Rules the IRR fixes are not settings.
 */

export interface BrhmcSetting {
  code: string;
  title: string;
  help: string;
  value: Record<string, unknown> | null;
  source: string | null;
  effectiveFrom: string | null;
}

let settings: BrhmcSetting[] = [];
let version = 0;
const listeners = new Set<() => void>();

export async function refreshSettings(): Promise<void> {
  if (!BACKEND_ON) {
    return;
  }

  const data = await apiGet<Array<Record<string, unknown>>>("/settings");
  settings = (data ?? []).map((row) => ({
    code: String(row.code),
    title: String(row.title ?? row.code),
    help: String(row.help ?? ""),
    value: row.value && typeof row.value === "object" ? (row.value as Record<string, unknown>) : null,
    source: typeof row.source === "string" ? row.source : null,
    effectiveFrom: typeof row.effectiveFrom === "string" ? row.effectiveFrom : null,
  }));
  version += 1;
  listeners.forEach((listener) => listener());
}

export function useBrhmcSettings(): BrhmcSetting[] {
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);

      return () => listeners.delete(listener);
    },
    () => version,
    () => 0,
  );

  useEffect(() => {
    if (BACKEND_ON && version === 0) {
      void refreshSettings().catch(() => undefined);
    }
  }, []);

  return settings;
}

/** "wet" (printed form signed on paper; the default) or "electronic". */
export function signatureMethod(): "wet" | "electronic" {
  return settings.find((row) => row.code === "platform.signature_method")?.value?.method === "electronic" ? "electronic" : "wet";
}

export type SettingResult = { ok: true } | { ok: false; error: string };

/** Step-up is confirmed by the dialog before this is called. */
export async function changeSetting(code: string, value: Record<string, unknown>, basis: string, effectiveFrom: string): Promise<SettingResult> {
  try {
    await apiPut(`/admin/settings/${code}`, { value, basis, effective_from: effectiveFrom });
    await refreshSettings();

    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}
