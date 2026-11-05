"use client";

import { useEffect } from "react";
import { BACKEND_ON } from "@/config/env";
import { apiGet, apiPatch, apiPost, apiPut, errorMessage } from "@/lib/api/client";
import { userIdOf } from "@/lib/api/planning-sync";
import type { Holiday, ModuleSwitch, NotificationDelivery, Policy, PolicyCategory, PolicyVersion, ReferenceList } from "@/mock/modules/admin/types";
import { setMockState } from "@/mock/store";
import type { AuditEvent } from "@/mock/types";

/**
 * The Administration screens besides Users, in connected mode: legal policies with their versions and
 * rules, reference lists, the working-calendar holidays, module switches, the notification delivery log
 * and the latest audit events (GET /admin/platform/workspace). A part the viewer may not read comes back
 * null and keeps what is shown. Changes go to the server, which checks the permission and audits them.
 */

export const PLATFORM_FROM_API = BACKEND_ON;

type Row = Record<string, unknown>;

const text = (value: unknown): string => (typeof value === "string" ? value : "");
const rows = (value: unknown): Row[] => (Array.isArray(value) ? (value as Row[]) : []);

/** Modules the server never switches off (ModuleController::CORE). */
const CORE_MODULES = new Set(["identity", "admin", "audit", "workflow", "policy"]);

function categoryOf(code: string): PolicyCategory {
  if (code.startsWith("procurement.modes")) return "Procurement modes";
  if (code.startsWith("procurement.calendar") || code.includes("periods")) return "Timelines";
  if (code.startsWith("bidding.")) return "Bidding";
  if (code.startsWith("supplier.")) return "Suppliers";
  if (code.startsWith("planning.")) return "Planning";
  if (code.startsWith("budget.")) return "Budget";
  if (code.startsWith("contract.") || code.startsWith("award.")) return "Award & contract";

  return "Platform";
}

function valueText(value: unknown): string {
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean" ? String(value) : JSON.stringify(value);
}

function mapPolicy(row: Row): Policy {
  const code = text(row.code);
  const versions: PolicyVersion[] = rows(row.versions)
    .filter((version) => version.status !== "draft")
    .map((version) => ({
      id: text(version.id),
      version: Number(version.version),
      status: version.status === "active" ? "active" : "superseded",
      legalSource: text(version.legalSource),
      sectionReference: typeof version.sectionReference === "string" ? version.sectionReference : null,
      validation: text(version.legalSource).startsWith("IRR of RA") ? "validated" : "pending",
      effectiveFrom: text(version.effectiveFrom),
      effectiveTo: typeof version.effectiveTo === "string" ? version.effectiveTo : null,
      activatedById: userIdOf(version.activatedBy),
      activatedByName: text(version.activatedByName),
      activatedAt: text(version.activatedAt),
      changeNote: "",
      rules: rows(version.rules).map((rule) => ({ parameter: text(rule.parameter), label: text(rule.parameter).replace(/_/g, " "), value: valueText(rule.value), unit: "text" })),
    }));
  const latest = versions[0];

  return {
    id: code,
    status: row.status === "retired" ? "retired" : "in_force",
    officeId: null,
    code,
    title: text(row.title) || code,
    category: categoryOf(code),
    description: latest?.legalSource ? `Source: ${latest.legalSource}` : "",
    openDecision: null,
    ownerOfficeId: "off-bacsec",
    usedBy: [],
    versions,
    history: [],
    createdAt: latest?.activatedAt ?? "",
    updatedAt: latest?.activatedAt ?? "",
  };
}

function mapList(row: Row): ReferenceList {
  const items = rows(row.items).map((item) => ({
    code: text(item.code),
    label: text(item.label),
    effectiveFrom: text(item.effectiveFrom),
    effectiveTo: typeof item.effectiveTo === "string" ? item.effectiveTo : null,
    meta: typeof item.legalSource === "string" ? { legalSource: item.legalSource } : undefined,
  }));
  const sources = [...new Set(items.map((item) => item.meta?.legalSource).filter((source): source is string => Boolean(source)))];

  return {
    id: text(row.code),
    status: "active",
    officeId: null,
    code: text(row.code),
    name: text(row.name),
    description: text(row.name),
    itemNoun: "item",
    metaColumns: [{ key: "legalSource", label: "Legal source" }],
    items,
    sourceNote: sources.join("; "),
    openDecision: null,
    history: [],
    createdAt: "",
    updatedAt: "",
  };
}

function mapHoliday(row: Row): Holiday {
  return {
    id: text(row.id),
    status: row.effectiveTo ? "withdrawn" : "active",
    officeId: null,
    date: text(row.date),
    name: text(row.name),
    type: "regular",
    source: "Recorded in BPMS",
    history: [],
    createdAt: text(row.createdAt),
    updatedAt: text(row.createdAt),
  };
}

function mapModule(row: Row): ModuleSwitch {
  const code = text(row.code);

  return {
    id: code,
    status: row.enabled ? "enabled" : "disabled",
    officeId: null,
    code,
    name: text(row.name),
    description: text(row.name),
    group: CORE_MODULES.has(code) ? "core" : "lifecycle",
    phase: "",
    locked: CORE_MODULES.has(code),
    lockedReason: CORE_MODULES.has(code) ? "Part of the platform; it cannot be switched off." : undefined,
    dependsOn: [],
    changedAt: text(row.updatedAt),
    changedByName: "",
    history: [],
    createdAt: text(row.updatedAt),
    updatedAt: text(row.updatedAt),
  };
}

function mapDelivery(row: Row): NotificationDelivery {
  const status = text(row.status);

  return {
    id: text(row.id),
    status: status === "delivered" || status === "sent" ? "delivered" : status === "failed" ? "failed" : "queued",
    officeId: null,
    eventType: text(row.eventType),
    subject: text(row.subject),
    moduleLabel: text(row.eventType).split(".")[1] ?? "",
    recipientName: text(row.recipientName) || "—",
    recipientUserId: row.recipient ? userIdOf(row.recipient) : undefined,
    address: text(row.recipient),
    channel: row.channel === "email" ? "email" : row.channel === "sms" ? "sms" : "in_app",
    queuedAt: text(row.createdAt),
    lastAttemptAt: typeof row.attemptedAt === "string" ? row.attemptedAt : null,
    attempts: [],
    error: typeof row.error === "string" ? row.error : undefined,
    providerReference: typeof row.providerReference === "string" ? row.providerReference : undefined,
    history: [],
    createdAt: text(row.createdAt),
    updatedAt: text(row.attemptedAt) || text(row.createdAt),
  };
}

function mapAudit(row: Row): AuditEvent {
  return {
    id: text(row.id),
    at: text(row.at),
    actorId: userIdOf(row.actorId),
    actorName: text(row.actorName),
    action: text(row.action),
    entityType: text(row.entityType),
    entityId: text(row.entityId),
    summary: `${text(row.action).replace(/[._]/g, " ")} — ${text(row.entityType)} ${text(row.entityId)}`,
    reason: typeof row.reason === "string" ? row.reason : undefined,
  };
}

export async function refreshPlatform(): Promise<void> {
  if (!PLATFORM_FROM_API) {
    return;
  }

  const data = await apiGet<Row>("/admin/platform/workspace");
  setMockState((current) => ({
    ...current,
    audit: Array.isArray(data.auditEvents) ? rows(data.auditEvents).map(mapAudit) : current.audit,
    collections: {
      ...current.collections,
      ...(Array.isArray(data.policies) ? { policies: rows(data.policies).map(mapPolicy) as unknown as typeof current.collections.policies, policyDrafts: [] } : {}),
      ...(Array.isArray(data.referenceLists) ? { referenceLists: rows(data.referenceLists).map(mapList) as unknown as typeof current.collections.referenceLists } : {}),
      ...(Array.isArray(data.holidays) ? { holidays: rows(data.holidays).map(mapHoliday) as unknown as typeof current.collections.holidays } : {}),
      ...(Array.isArray(data.modules) ? { moduleSwitches: rows(data.modules).map(mapModule) as unknown as typeof current.collections.moduleSwitches } : {}),
      ...(Array.isArray(data.deliveries) ? { notificationDeliveries: rows(data.deliveries).map(mapDelivery) as unknown as typeof current.collections.notificationDeliveries } : {}),
    },
  }));
}

/** Loads the Administration records when one of its screens opens. */
export function usePlatformBackend(): void {
  useEffect(() => {
    if (PLATFORM_FROM_API) {
      void refreshPlatform().catch(() => undefined);
    }
  }, []);
}

export type PlatformResult = { ok: true } | { ok: false; error: string };

async function run(action: () => Promise<unknown>): Promise<PlatformResult> {
  try {
    await action();
    await refreshPlatform();

    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

/** A holiday on the working calendar the IRR deadline checks use (Sec. 67.3). */
export function addHoliday(date: string, name: string): Promise<PlatformResult> {
  return run(() => apiPost("/calendars/brhmc.default/entries", { entry_date: date, entry_type: "holiday", name, effective_from: date }));
}

export function addReferenceItem(listCode: string, item: { code: string; label: string; effectiveFrom: string }): Promise<PlatformResult> {
  return run(() => apiPost(`/reference-lists/${encodeURIComponent(listCode)}/items`, { code: item.code, label: item.label, effective_from: item.effectiveFrom }));
}

/** Ends an item the day before today; it stays on record. Items from the IRR are refused by the server. */
export function endReferenceItem(listCode: string, itemCode: string, reason: string): Promise<PlatformResult> {
  return run(() => apiPost(`/reference-lists/${encodeURIComponent(listCode)}/items/${encodeURIComponent(itemCode)}/end`, { reason }));
}

/** The holiday no longer counts on its day; it stays on record. */
export function withdrawHoliday(id: string, reason: string): Promise<PlatformResult> {
  return run(() => apiPost(`/calendars/brhmc.default/entries/${encodeURIComponent(id)}/withdraw`, { reason }));
}

/** Rule text from the screens → the JSON value the server stores (numbers, true/false, lists, objects; text otherwise). */
function ruleValue(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/**
 * Sends a draft prepared on the Policies screen to the server: a new draft version with its legal
 * source, each rule, then activation from its effective date (password confirmed by the dialog).
 * The version in force is superseded, never overwritten.
 */
export function activatePolicyDraft(code: string, draft: { legalSource: string; sectionReference: string | null; effectiveFrom: string; rules: Array<{ parameter: string; value: string }> }): Promise<PlatformResult> {
  return run(async () => {
    const path = `/policies/${encodeURIComponent(code)}`;
    const created = await apiPost<{ version_number: number }>(`${path}/versions`, { legal_source: draft.legalSource, section_reference: draft.sectionReference });

    for (const rule of draft.rules) {
      await apiPut(`${path}/versions/${created.version_number}/rules`, { parameter: rule.parameter, value: ruleValue(rule.value) });
    }

    const policy = await apiGet<{ versions?: Array<{ version_number: number; record_version: number }> }>(path);
    const current = (policy.versions ?? []).find((version) => version.version_number === created.version_number);
    await apiPost(`${path}/versions/${created.version_number}/activate`, { effective_from: draft.effectiveFrom }, current?.record_version);
  });
}

export function toggleModule(code: string, enabled: boolean, reason: string): Promise<PlatformResult> {
  return run(() => apiPatch(`/admin/modules/${encodeURIComponent(code)}`, { enabled, reason }));
}
