"use client";

import { useEffect, useSyncExternalStore } from "react";
import { BACKEND_ON } from "@/config/env";
import { apiGet, apiPost, errorMessage } from "@/lib/api/client";
import { userIdOf } from "@/lib/api/planning-sync";

/**
 * Who signs as each position on the printed forms (GET /signatories): the Chief Accountant on the CAF,
 * the Supply and/or Property Custodian on the IAR, the HoPE on the NOA and contract, the approving
 * official on Purchase Requests. Designations carry dates, so a form shows who held the position on
 * the form's date. Any signed-in person reads them; administrators record them from office orders.
 */

export interface Designation {
  id: string;
  position: string;
  positionLabel: string;
  userId: string;
  email: string;
  name: string;
  title: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  basis: string;
  endReason: string | null;
}

let positions: Record<string, string> = {};
let designations: Designation[] = [];
let version = 0;
const listeners = new Set<() => void>();

export async function refreshSignatories(): Promise<void> {
  if (!BACKEND_ON) {
    return;
  }

  const data = await apiGet<{ positions: Record<string, string>; designations: Array<Record<string, unknown>> }>("/signatories");
  positions = data.positions ?? {};
  designations = (data.designations ?? []).map((row) => ({
    id: String(row.id),
    position: String(row.position),
    positionLabel: String(row.positionLabel ?? row.position),
    userId: userIdOf(row.email),
    email: String(row.email ?? ""),
    name: String(row.name ?? ""),
    title: String(row.title ?? ""),
    effectiveFrom: String(row.effectiveFrom ?? ""),
    effectiveTo: typeof row.effectiveTo === "string" ? row.effectiveTo : null,
    basis: String(row.basis ?? ""),
    endReason: typeof row.endReason === "string" ? row.endReason : null,
  }));
  version += 1;
  listeners.forEach((listener) => listener());
}

/** Loads the designations once and re-renders when they change. */
export function useSignatories(): { positions: Record<string, string>; designations: Designation[] } {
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
      void refreshSignatories().catch(() => undefined);
    }
  }, []);

  return { positions, designations };
}

/** Who held a position on a date (YYYY-MM-DD; today when omitted). */
export function signatoryFor(position: string, date?: string | null): Designation | undefined {
  const day = (date ?? new Date().toISOString()).slice(0, 10);

  return designations.find((row) => row.position === position && row.effectiveFrom <= day && (row.effectiveTo === null || row.effectiveTo >= day));
}

export type SignatoryResult = { ok: true } | { ok: false; error: string };

async function run(action: () => Promise<unknown>): Promise<SignatoryResult> {
  try {
    await action();
    await refreshSignatories();

    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

/** Step-up is confirmed by the dialog before this is called. */
export function designateSignatory(input: { position: string; email: string; title: string; effectiveFrom: string; basis: string }): Promise<SignatoryResult> {
  return run(() => apiPost("/admin/signatories", { position: input.position, user_email: input.email, title: input.title || null, effective_from: input.effectiveFrom, basis: input.basis }));
}

export function endDesignation(id: string, reason: string): Promise<SignatoryResult> {
  return run(() => apiPost(`/admin/signatories/${id}/end`, { reason }));
}
