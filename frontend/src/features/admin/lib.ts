import type { Crumb } from "@/components/ui/page-header";
import { routes } from "@/config/routes";
import { formatLabel, formatMoney } from "@/lib/format";
import { isValidAmount } from "@/lib/decimal";
import { ADMIN_FORBIDDEN_PERMISSIONS, MODULE_LABELS, PERMISSIONS_BY_CODE, type ModuleCode, type PermissionDef } from "@/mock/access/permission-catalog";
import { roleByCode, type RoleDef } from "@/mock/access/roles";
import { DEMO_TODAY, toDate } from "@/mock/clock";
import { MOCK_MODULES, RECORD_SOURCES } from "@/mock/modules";
import type { NumberingScheme, Policy, PolicyRule, PolicyValidation, PolicyVersion, ReferenceItem, RoleAssignment, UserAccount } from "@/mock/modules/admin/types";
import type { AuditEvent, Tone } from "@/mock/types";

/* ------------------------------------------------------------------ */
/* Navigation                                                          */
/* ------------------------------------------------------------------ */

export function adminCrumbs(...items: Crumb[]): Crumb[] {
  return [{ label: "Administration", href: "/admin" }, ...items];
}

export const ADMIN_AREAS = [
  { href: routes.adminUsers, label: "Users", description: "Staff accounts, role assignments and sign-in activity.", anyPermission: ["identity.user.view"] },
  { href: routes.adminRoles, label: "Roles & Permissions", description: "Role bundles, the role × module matrix and the permission catalogue.", anyPermission: ["identity.role.view", "identity.permission.view"] },
  { href: routes.adminSignatories, label: "Signatories", description: "Who signs as each position on the printed forms, from the office orders.", anyPermission: ["identity.user.view", "identity.role.assign"] },
  { href: routes.adminOffices, label: "Offices", description: "Office hierarchy, heads and who can see which records.", anyPermission: ["identity.office.view"] },
  { href: routes.adminModules, label: "Modules", description: "Which modules are switched on.", anyPermission: ["admin.module.view"] },
  { href: routes.adminSettings, label: "BRHMC settings", description: "Choices the law leaves to BRHMC: signatures, security forms, signing order, supplier rating.", anyPermission: ["policy.policy.view"] },
  { href: routes.adminPolicies, label: "Policies & Rules", description: "Effective-dated legal policy versions and their rules.", anyPermission: ["policy.policy.view"] },
  { href: routes.adminReferenceData, label: "Reference Data", description: "Controlled lists, numbering schemes and the holiday calendar.", anyPermission: ["policy.reference.manage", "policy.numbering.manage", "policy.calendar.manage"] },
  { href: routes.adminAudit, label: "Audit Trail", description: "Append-only record of every material action.", anyPermission: ["audit.trail.view"] },
  { href: routes.adminNotifications, label: "Notification Log", description: "In-app and email delivery status and failures.", anyPermission: ["notification.delivery.view"] },
  { href: routes.adminWorkflows, label: "Workflows", description: "Every workflow’s states, transitions and controls.", anyPermission: ["workflow.definition.view"] },
];

/* ------------------------------------------------------------------ */
/* Roles, assignments and permissions                                  */
/* ------------------------------------------------------------------ */

export type AssignmentState = "active" | "scheduled" | "ended";

export const ASSIGNMENT_STATE_META: Record<AssignmentState, { label: string; tone: Tone }> = {
  active: { label: "Active", tone: "success" },
  scheduled: { label: "Scheduled", tone: "info" },
  ended: { label: "Ended", tone: "neutral" },
};

export function assignmentState(assignment: RoleAssignment, today = DEMO_TODAY): AssignmentState {
  if (assignment.endedAt) return "ended";
  if (assignment.effectiveTo && assignment.effectiveTo < today) return "ended";
  if (assignment.effectiveFrom > today) return "scheduled";

  return "active";
}

/** Roles whose assignment applies today. */
export function currentRoleCodes(account: UserAccount): string[] {
  return Array.from(new Set(account.roleAssignments.filter((item) => assignmentState(item) === "active").map((item) => item.roleCode)));
}

/** Roles active now or scheduled to start — used for duplicate and conflict checks. */
export function heldRoleCodes(account: UserAccount): string[] {
  return Array.from(new Set(account.roleAssignments.filter((item) => assignmentState(item) !== "ended").map((item) => item.roleCode)));
}

export function rolesOf(codes: string[]): RoleDef[] {
  return codes.map((code) => roleByCode(code)).filter((role): role is RoleDef => role !== undefined);
}

/** What the account can do today. A disabled account holds nothing. */
export function effectivePermissions(account: UserAccount): string[] {
  if (account.status === "disabled") {
    return [];
  }

  return Array.from(new Set(rolesOf(currentRoleCodes(account)).flatMap((role) => role.permissions)));
}

export interface PlatformConflict {
  adminRoles: RoleDef[];
  conflicts: Array<{ role: RoleDef; permissions: string[] }>;
}

/**
 * docs/10 §4: a platform administrator can never hold procurement authority.
 * Returns the conflicting roles and permissions when the combination would
 * give a platform-administrator any of the excluded permissions.
 */
export function platformConflict(roleCodes: string[]): PlatformConflict | null {
  const roles = rolesOf(Array.from(new Set(roleCodes)));
  const adminRoles = roles.filter((role) => role.isPlatformAdmin);

  if (adminRoles.length === 0) {
    return null;
  }

  const conflicts = roles
    .filter((role) => !role.isPlatformAdmin)
    .map((role) => ({ role, permissions: role.permissions.filter((code) => ADMIN_FORBIDDEN_PERMISSIONS.has(code)) }))
    .filter((entry) => entry.permissions.length > 0);

  return conflicts.length > 0 ? { adminRoles, conflicts } : null;
}

export interface PermissionGroup {
  module: ModuleCode;
  label: string;
  permissions: PermissionDef[];
}

const MODULE_ORDER = Object.keys(MODULE_LABELS) as ModuleCode[];

export function groupPermissions(codes: string[]): PermissionGroup[] {
  const defs = codes.map((code) => PERMISSIONS_BY_CODE.get(code)).filter((def): def is PermissionDef => def !== undefined);

  return MODULE_ORDER.map((module) => ({ module, label: MODULE_LABELS[module], permissions: defs.filter((def) => def.module === module) })).filter(
    (group) => group.permissions.length > 0,
  );
}

export function accountsHoldingRole(accounts: UserAccount[], roleCode: string): UserAccount[] {
  return accounts.filter((account) => account.status !== "disabled" && currentRoleCodes(account).includes(roleCode));
}

/* ------------------------------------------------------------------ */
/* Policies                                                            */
/* ------------------------------------------------------------------ */

export const VALIDATION_META: Record<PolicyValidation, { label: string; tone: Tone; description: string }> = {
  mock: { label: "Pending validation", tone: "neutral", description: "No confirmed legal source yet — the value awaits confirmation by BRHMC and Legal." },
  pending: { label: "Under legal review", tone: "info", description: "A legal source has been cited and is awaiting confirmation by Legal." },
  validated: { label: "Validated", tone: "success", description: "The source has been confirmed and the evidence recorded." },
};

export const VERSION_STATUS_META: Record<PolicyVersion["status"], { label: string; tone: Tone }> = {
  active: { label: "In force", tone: "success" },
  scheduled: { label: "Scheduled", tone: "info" },
  superseded: { label: "Superseded", tone: "neutral" },
};

export function versionInForce(policy: Policy): PolicyVersion | undefined {
  return policy.versions.find((version) => version.status === "active");
}

export function scheduledVersion(policy: Policy): PolicyVersion | undefined {
  return policy.versions.find((version) => version.status === "scheduled");
}

export function latestVersion(policy: Policy): PolicyVersion | undefined {
  return [...policy.versions].sort((a, b) => b.version - a.version)[0];
}

/** Validation state shown for the policy: the version in force, or the latest one for retired policies. */
export function policyValidation(policy: Policy): PolicyValidation {
  return (versionInForce(policy) ?? latestVersion(policy))?.validation ?? "mock";
}

const UNIT_WORDS: Partial<Record<PolicyRule["unit"], [string, string]>> = {
  calendar_days: ["calendar day", "calendar days"],
  working_days: ["working day", "working days"],
  months: ["month", "months"],
  minutes: ["minute", "minutes"],
  hours: ["hour", "hours"],
};

export function formatRuleValue(rule: Pick<PolicyRule, "value" | "unit">): string {
  const value = rule.value.trim();

  if (value === "") {
    return "—";
  }

  if (rule.unit === "peso") {
    return isValidAmount(value) ? formatMoney(value) : value;
  }

  if (rule.unit === "percent") {
    return /^\d+(\.\d+)?$/.test(value) ? `${value}%` : value;
  }

  const words = UNIT_WORDS[rule.unit];

  if (words && /^\d+$/.test(value)) {
    return `${value} ${value === "1" ? words[0] : words[1]}`;
  }

  return value;
}

/** Inline validation for a rule value typed by the administrator. */
export function ruleValueError(rule: Pick<PolicyRule, "unit">, value: string): string | null {
  const text = value.trim();

  if (text === "") {
    return "Enter a value.";
  }

  switch (rule.unit) {
    case "peso":
      return isValidAmount(text) ? null : "Enter an amount such as 2000000.00.";
    case "percent":
      return /^\d{1,3}(\.\d{1,2})?$/.test(text) && Number(text) <= 100 ? null : "Enter a percentage from 0 to 100.";
    case "count":
    case "calendar_days":
    case "working_days":
    case "months":
    case "minutes":
    case "hours":
      return /^\d{1,4}$/.test(text) ? null : "Enter a whole number.";
    case "boolean":
      return text === "Yes" || text === "No" ? null : "Enter Yes or No.";
    default:
      return text.length > 200 ? "Keep the value under 200 characters." : null;
  }
}

/* ------------------------------------------------------------------ */
/* Reference data                                                      */
/* ------------------------------------------------------------------ */

export type ItemState = "active" | "scheduled" | "ended";

export const ITEM_STATE_META: Record<ItemState, { label: string; tone: Tone }> = {
  active: { label: "Active", tone: "success" },
  scheduled: { label: "Starts later", tone: "info" },
  ended: { label: "Ended", tone: "neutral" },
};

export function referenceItemState(item: ReferenceItem, today = DEMO_TODAY): ItemState {
  if (item.endedAt) return "ended";
  if (item.effectiveTo && item.effectiveTo < today) return "ended";
  if (item.effectiveFrom > today) return "scheduled";

  return "active";
}

export const TEMPLATE_TOKENS = ["{prefix}", "{fiscal_year}", "{agency}", "{mode_code}", "{office_code}", "{sequence}", "{sequence:N}"];

/** Renders a number from a scheme's format template (mirrors backend NumberGenerator). */
export function renderSchemeNumber(template: string, prefix: string, sequence: number, fiscalYear: string, tokens: Record<string, string> = {}): string {
  const replaced = template
    .replaceAll("{prefix}", prefix)
    .replaceAll("{fiscal_year}", fiscalYear)
    .replaceAll("{agency}", tokens.agency ?? "BRHMC")
    .replaceAll("{mode_code}", tokens.mode_code ?? "CB")
    .replaceAll("{office_code}", tokens.office_code ?? "PROC");

  return replaced.replace(/\{sequence(?::(\d+))?\}/g, (_match, width?: string) => String(sequence).padStart(width ? Number(width) : 1, "0"));
}

export interface NumberPreview {
  scopeKey: string;
  last: string | null;
  next: string;
}

export function numberPreview(scheme: Pick<NumberingScheme, "formatTemplate" | "prefix" | "resetPeriod" | "counters" | "sampleTokens">, scopeKey?: string): NumberPreview {
  const fallbackKey = scheme.resetPeriod === "fiscal_year" ? DEMO_TODAY.slice(0, 4) : (scheme.counters[0]?.scopeKey ?? "global");
  const key = scopeKey ?? scheme.counters.find((counter) => counter.scopeKey === DEMO_TODAY.slice(0, 4))?.scopeKey ?? scheme.counters[0]?.scopeKey ?? fallbackKey;
  const counter = scheme.counters.find((item) => item.scopeKey === key);
  const current = counter?.currentValue ?? 0;
  const fiscalYear = scheme.resetPeriod === "fiscal_year" ? key : DEMO_TODAY.slice(0, 4);

  return {
    scopeKey: key,
    last: current > 0 ? renderSchemeNumber(scheme.formatTemplate, scheme.prefix, current, fiscalYear, scheme.sampleTokens) : null,
    next: renderSchemeNumber(scheme.formatTemplate, scheme.prefix, current + 1, fiscalYear, scheme.sampleTokens),
  };
}

export function templateError(template: string, resetPeriod: NumberingScheme["resetPeriod"]): string | null {
  const text = template.trim();

  if (text === "") return "Enter a format.";
  if (text.length > 48) return "Keep the format under 48 characters.";
  if (!/\{sequence(?::\d)?\}/.test(text)) return "The format must contain {sequence} or {sequence:N} (N = digits, 1–9).";

  const unknown = (text.match(/\{[^}]*\}/g) ?? []).filter((token) => !/^\{(prefix|fiscal_year|agency|mode_code|office_code|sequence(:\d)?)\}$/.test(token));

  if (unknown.length > 0) return `Unknown token ${unknown[0]}. Use ${TEMPLATE_TOKENS.join(", ")}.`;
  if (resetPeriod === "fiscal_year" && !text.includes("{fiscal_year}")) {
    return "This sequence restarts every fiscal year, so the format must include {fiscal_year} — otherwise numbers would repeat.";
  }

  return null;
}

/* ------------------------------------------------------------------ */
/* Dates and calendar (pure arithmetic — safe during render)           */
/* ------------------------------------------------------------------ */

export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** month is 0–11 */
export function daysInMonth(year: number, month: number): number {
  return [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month];
}

/** 0 = Sunday. month is 0–11 (Sakamoto's method). */
export function weekdayOf(year: number, month: number, day: number): number {
  const offsets = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4];
  const y = month < 2 ? year - 1 : year;

  return (y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) + offsets[month] + day) % 7;
}

export function isoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);

  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month - 1);
}

/** Adds whole days to a YYYY-MM-DD date. */
export function shiftDate(value: string, days: number): string {
  const [year, month, day] = value.split("-").map(Number);
  let y = year;
  let m = month - 1;
  let d = day + days;

  while (d > daysInMonth(y, m)) {
    d -= daysInMonth(y, m);
    m += 1;

    if (m > 11) {
      m = 0;
      y += 1;
    }
  }

  while (d < 1) {
    m -= 1;

    if (m < 0) {
      m = 11;
      y -= 1;
    }

    d += daysInMonth(y, m);
  }

  return isoDate(y, m, d);
}

const MANILA_DATE = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" });

/** Calendar date in Manila for an ISO timestamp (seed data uses +08:00, live events use UTC). */
export function manilaDate(value: string): string {
  return value.length === 10 ? value : MANILA_DATE.format(toDate(value));
}

/* ------------------------------------------------------------------ */
/* Audit                                                               */
/* ------------------------------------------------------------------ */

const COLLECTION_MODULES: Record<string, string> = {
  userAccounts: "Identity & Access",
  routes: "Identity & Access",
  sessions: "Identity & Access",
  policies: "Policy & Reference Data",
  policyDrafts: "Policy & Reference Data",
  referenceLists: "Policy & Reference Data",
  numberingSchemes: "Policy & Reference Data",
  holidays: "Policy & Reference Data",
  moduleSwitches: "Platform Administration",
  notificationDeliveries: "Notifications",
  auditChain: "Audit",
  auditExports: "Audit",
};

const SOURCE_MODULES = new Map(RECORD_SOURCES.map((source) => [source.collection, source.moduleLabel]));

export function auditModuleOf(event: Pick<AuditEvent, "entityType" | "action">): string {
  const byCollection = COLLECTION_MODULES[event.entityType] ?? SOURCE_MODULES.get(event.entityType);

  if (byCollection) {
    return byCollection;
  }

  const prefix = event.action.split(".")[0] as ModuleCode;

  return MODULE_LABELS[prefix] ?? formatLabel(event.entityType);
}

/** Deterministic 64-character hex fingerprint, used where no real digest is available. */
export function pseudoHash(text: string): string {
  let output = "";

  for (let round = 0; round < 8; round += 1) {
    let hash = (0x811c9dc5 ^ Math.imul(round + 1, 0x9e3779b1)) >>> 0;

    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }

    output += hash.toString(16).padStart(8, "0");
  }

  return output;
}

/** Canonical serialisation of an audit event: fixed key order, no whitespace. */
export function canonicalEvent(event: AuditEvent): string {
  return JSON.stringify([event.id, event.at, event.actorId, event.action, event.entityType, event.entityId, event.summary, event.reason ?? null]);
}

async function sha256Hex(text: string): Promise<string> {
  const subtle = typeof crypto !== "undefined" ? crypto.subtle : undefined;

  if (!subtle) {
    return pseudoHash(text);
  }

  const digest = await subtle.digest("SHA-256", new TextEncoder().encode(text));

  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export interface ChainBreak {
  eventId: string;
  kind: "missing" | "altered";
  at: string;
  summary: string;
}

export interface ChainResult {
  count: number;
  firstAt: string | null;
  lastAt: string | null;
  headHash: string;
  algorithm: string;
  /** Events covered by the last checkpoint, and the time of its newest event. */
  checkpointCount: number;
  checkpointAt: string | null;
  /** Events recorded after the checkpoint. */
  sinceCheckpoint: number;
  breaks: ChainBreak[];
}

function byTimeThenId(a: AuditEvent, b: AuditEvent): number {
  return toDate(a.at).getTime() - toDate(b.at).getTime() || a.id.localeCompare(b.id);
}

/**
 * Verifies the audit log. Recomputes the SHA-256 chain over every event,
 * oldest first, and compares the log with its last checkpoint — the events
 * the platform was loaded with. A checkpointed event that has disappeared, or
 * whose canonical payload no longer matches, is reported as a break (so an
 * edited or truncated saved log is detected). Call from event handlers only.
 */
export async function verifyAuditChain(events: AuditEvent[]): Promise<ChainResult> {
  const ordered = [...events].sort(byTimeThenId);
  let previous = "0".repeat(64);

  for (const event of ordered) {
    previous = await sha256Hex(`${previous}|${canonicalEvent(event)}`);
  }

  const checkpoint = MOCK_MODULES.flatMap((module) => module.seed.audit ?? []).sort(byTimeThenId);
  const remaining = new Map<string, number>();
  const ids = new Set(events.map((event) => event.id));

  for (const event of events) {
    const key = canonicalEvent(event);

    remaining.set(key, (remaining.get(key) ?? 0) + 1);
  }

  const breaks: ChainBreak[] = [];
  let matched = 0;

  for (const event of checkpoint) {
    const key = canonicalEvent(event);
    const left = remaining.get(key) ?? 0;

    if (left > 0) {
      remaining.set(key, left - 1);
      matched += 1;
    } else {
      breaks.push({ eventId: event.id, kind: ids.has(event.id) ? "altered" : "missing", at: event.at, summary: event.summary });
    }
  }

  return {
    count: ordered.length,
    firstAt: ordered[0]?.at ?? null,
    lastAt: ordered[ordered.length - 1]?.at ?? null,
    headHash: previous,
    algorithm: typeof crypto !== "undefined" && crypto.subtle ? "SHA-256" : "Fallback fingerprint (SHA-256 unavailable)",
    checkpointCount: checkpoint.length,
    checkpointAt: checkpoint[checkpoint.length - 1]?.at ?? null,
    sinceCheckpoint: Math.max(0, events.length - matched),
    breaks,
  };
}

/* ------------------------------------------------------------------ */
/* CSV export                                                          */
/* ------------------------------------------------------------------ */

function csvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

export function toCsv(rows: string[][]): string {
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}

/** Starts a real browser download. Call from event handlers only. */
export function downloadText(filename: string, content: string, mime = "text/csv;charset=utf-8"): void {
  const blob = new Blob([`﻿${content}`], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
