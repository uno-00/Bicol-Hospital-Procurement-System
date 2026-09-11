import { routes } from "@/config/routes";
import { formatLabel } from "@/lib/format";
import { daysFromToday, toDate } from "@/mock/clock";
import { RECORD_SOURCES } from "@/mock/modules";
import { officeName, userById } from "@/mock/people";
import { roleName } from "@/mock/access/roles";
import { SPINE, type SpineProject } from "@/mock/spine";
import type { MockRecord } from "@/mock/types";
import { withinRange } from "../scope";
import { inScope, type ReportContext } from "./context";

export type AuditSource = "audit" | "workflow" | "milestone";

export const AUDIT_SOURCES: Record<AuditSource, string> = {
  audit: "Audit trail",
  workflow: "Workflow history",
  milestone: "Procurement milestone",
};

export interface AuditRow {
  id: string;
  at: string;
  source: AuditSource;
  module: string;
  actorName: string;
  actorRole: string;
  action: string;
  actionLabel: string;
  entityLabel: string;
  officeId: string | null;
  officeLabel: string;
  summary: string;
  reason: string;
  ipAddress: string;
  href?: string;
}

export interface AuditResult {
  rows: AuditRow[];
  totals: { events: number; decisions: number; actors: number; withReason: number };
  volume: Array<{ period: string; events: number }>;
  byModule: Array<{ module: string; events: number }>;
}

interface Milestone {
  key: keyof SpineProject["keyDates"];
  code: string;
  module: string;
  actorId?: string;
  label: (project: SpineProject) => string;
  recordId: (project: SpineProject) => string | undefined;
  entity: (project: SpineProject) => string | undefined;
  href: (project: SpineProject) => string | undefined;
}

const MILESTONES: Milestone[] = [
  { key: "prSubmitted", code: "procurement.pr.submit", module: "Procurement", label: () => "Purchase request submitted", recordId: (p) => p.prId, entity: (p) => p.prNo, href: (p) => routes.purchaseRequest(p.prId) },
  { key: "prApproved", code: "procurement.pr.approve", module: "Procurement", actorId: "u-salvador", label: () => "Purchase request approved for procurement", recordId: (p) => p.prId, entity: (p) => p.prNo, href: (p) => routes.purchaseRequest(p.prId) },
  { key: "cafIssued", code: "budget.caf.issue", module: "Budget", actorId: "u-ramos", label: (p) => `CAF ${p.cafNo ?? ""} issued and amount locked`, recordId: (p) => p.cafId, entity: (p) => p.cafNo, href: (p) => (p.cafId ? routes.caf(p.cafId) : undefined) },
  { key: "modeApproved", code: "procurement.mode.approve", module: "Procurement", actorId: "u-bautista", label: (p) => `Procurement mode approved — ${p.modeLabel ?? "as recommended"}`, recordId: (p) => p.activityId, entity: (p) => p.activityRef, href: (p) => (p.activityId ? routes.activity(p.activityId) : undefined) },
  { key: "posted", code: "procurement.posting.publish", module: "Procurement", actorId: "u-deguzman", label: () => "Opportunity posted — PhilGEPS reference recorded by staff (not transmitted)", recordId: (p) => p.activityId, entity: (p) => p.activityRef, href: (p) => (p.activityId ? routes.activity(p.activityId) : undefined) },
  { key: "opening", code: "bidding.opening.execute", module: "Bidding", actorId: "u-bautista", label: () => "Authorised bid opening executed", recordId: (p) => p.activityId, entity: (p) => p.activityRef, href: (p) => (p.activityId ? routes.bidOpening(p.activityId) : undefined) },
  { key: "noa", code: "award.noa.issue", module: "Award & Contracts", actorId: "u-lim", label: (p) => `Notice of Award ${p.noaNo ?? ""} issued`, recordId: (p) => p.awardId, entity: (p) => p.noaNo, href: (p) => (p.awardId ? routes.award(p.awardId) : undefined) },
  { key: "signed", code: "contract.sign", module: "Award & Contracts", actorId: "u-lim", label: (p) => `Contract ${p.contractNo ?? ""} signed`, recordId: (p) => p.contractId, entity: (p) => p.contractNo, href: (p) => (p.contractId ? routes.contract(p.contractId) : undefined) },
  { key: "ntp", code: "contract.ntp.issue", module: "Award & Contracts", actorId: "u-lim", label: () => "Notice to Proceed issued", recordId: (p) => p.contractId, entity: (p) => p.contractNo, href: (p) => (p.contractId ? routes.contract(p.contractId) : undefined) },
  { key: "closed", code: "contract.closeout.record", module: "Award & Contracts", actorId: "u-salvador", label: () => "Contract close-out recorded", recordId: (p) => p.contractId, entity: (p) => p.contractNo, href: (p) => (p.contractId ? routes.contract(p.contractId) : undefined) },
];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function roleOf(actorId: string | undefined, fallback = ""): string {
  const user = userById(actorId);

  return user ? roleName(user.roleCodes[0]) : fallback;
}

function moduleForCollection(collection: string): string {
  return RECORD_SOURCES.find((source) => source.collection === collection)?.moduleLabel ?? formatLabel(collection.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase());
}

/** Audit trail + workflow history + recorded milestone dates, newest first. */
export function computeAuditTrail(context: ReportContext): AuditRow[] {
  const { state, filters } = context;
  const rows: AuditRow[] = [];
  const inPeriod = (at: string) => withinRange(at, filters.dateFrom, filters.dateTo);
  const auditTimes = new Map<string, number[]>();

  for (const event of state.audit) {
    auditTimes.set(event.entityId, [...(auditTimes.get(event.entityId) ?? []), toDate(event.at).getTime()]);

    if (!inPeriod(event.at) || !inScope(context, event.officeId ?? null)) {
      continue;
    }

    rows.push({
      id: event.id,
      at: event.at,
      source: "audit",
      module: moduleForCollection(event.entityType),
      actorName: event.actorName,
      actorRole: roleOf(event.actorId),
      action: event.action,
      actionLabel: formatLabel(event.action.split(".").pop() ?? event.action),
      entityLabel: event.entityLabel ?? event.entityId,
      officeId: event.officeId ?? null,
      officeLabel: event.officeId ? officeName(event.officeId, true) : "Agency",
      summary: event.summary,
      reason: event.reason ?? "",
      ipAddress: event.ipAddress ?? "",
    });
  }

  const covered = new Set<string>();

  for (const source of RECORD_SOURCES) {
    if (source.collection === "reportRuns") {
      continue;
    }

    const records = (state.collections[source.collection] ?? []) as unknown as MockRecord[];

    for (const record of records) {
      if (!Array.isArray(record.history)) {
        continue;
      }

      if (record.history.length > 0) {
        covered.add(record.id);
      }

      for (const entry of record.history) {
        const time = toDate(entry.at).getTime();
        const duplicate = (auditTimes.get(record.id) ?? []).some((auditTime) => Math.abs(auditTime - time) < 5000);

        if (duplicate || !inPeriod(entry.at) || !inScope(context, record.officeId ?? null)) {
          continue;
        }

        const reference = source.reference?.(record);

        rows.push({
          id: `${source.collection}:${record.id}:${entry.id}`,
          at: entry.at,
          source: "workflow",
          module: source.moduleLabel,
          actorName: entry.actorName,
          actorRole: entry.actorRole ?? roleOf(entry.actorId),
          action: entry.actionCode ? `${source.workflow?.id ?? source.collection}.${entry.actionCode}` : "",
          actionLabel: entry.action,
          entityLabel: `${source.entityLabel}${reference ? ` ${reference}` : ""}`,
          officeId: record.officeId ?? null,
          officeLabel: record.officeId ? officeName(record.officeId, true) : "Agency",
          summary: `${entry.action}: ${source.title(record)}`,
          reason: entry.reason ?? "",
          ipAddress: "",
          href: source.href(record),
        });
      }
    }
  }

  for (const project of SPINE) {
    if (!inScope(context, project.officeId)) {
      continue;
    }

    for (const milestone of MILESTONES) {
      const date = project.keyDates[milestone.key];
      const recordId = milestone.recordId(project);

      if (!date || (recordId && covered.has(recordId)) || daysFromToday(date) > 0) {
        continue;
      }

      const at = date.length > 10 ? date : `${date}T10:00:00+08:00`;

      if (!inPeriod(at)) {
        continue;
      }

      const actorId = milestone.actorId ?? project.requestedById;
      const actorName = milestone.actorId ? (userById(milestone.actorId)?.name ?? "—") : project.requestedByName;

      rows.push({
        id: `ms-${project.key}-${milestone.key}`,
        at,
        source: "milestone",
        module: milestone.module,
        actorName,
        actorRole: roleOf(actorId, "End User / Proponent"),
        action: milestone.code,
        actionLabel: milestone.label(project),
        entityLabel: milestone.entity(project) ?? project.prNo,
        officeId: project.officeId,
        officeLabel: officeName(project.officeId, true),
        summary: `${milestone.label(project)}: ${project.title}`,
        reason: "",
        ipAddress: "",
        href: milestone.href(project),
      });
    }
  }

  return rows.sort((a, b) => b.at.localeCompare(a.at));
}

export function summariseAudit(rows: AuditRow[], filters: ReportContext["filters"]): AuditResult {
  const spanDays = Math.max(1, daysFromToday(filters.dateTo) - daysFromToday(filters.dateFrom) + 1);
  const buckets = new Map<string, number>();

  if (spanDays <= 62) {
    for (let offset = 0; offset < spanDays; offset += 7) {
      buckets.set(`w${Math.floor(offset / 7)}`, 0);
    }
  } else {
    const [fromYear, fromMonth] = filters.dateFrom.split("-").map(Number);
    const [toYear, toMonth] = filters.dateTo.split("-").map(Number);

    for (let index = fromYear * 12 + fromMonth - 1; index <= toYear * 12 + toMonth - 1; index += 1) {
      buckets.set(`m${index}`, 0);
    }
  }

  for (const row of rows) {
    const key =
      spanDays <= 62
        ? `w${Math.floor((daysFromToday(row.at) - daysFromToday(filters.dateFrom)) / 7)}`
        : `m${Number(row.at.slice(0, 4)) * 12 + Number(row.at.slice(5, 7)) - 1}`;

    buckets.set(key, (buckets.get(key) ?? 0) + 1);
  }

  const volume = Array.from(buckets.entries()).map(([key, events]) => {
    if (key.startsWith("w")) {
      const week = Number(key.slice(1));
      const start = toDate(filters.dateFrom).getTime() + week * 7 * 86_400_000;

      return { period: new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "short", timeZone: "Asia/Manila" }).format(new Date(start)), events };
    }

    return { period: MONTHS[Number(key.slice(1)) % 12], events };
  });

  const modules = new Map<string, number>();

  for (const row of rows) {
    modules.set(row.module, (modules.get(row.module) ?? 0) + 1);
  }

  const sorted = Array.from(modules.entries()).sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, 6).map(([module, events]) => ({ module, events }));
  const rest = sorted.slice(6).reduce((total, [, events]) => total + events, 0);

  return {
    rows,
    totals: {
      events: rows.length,
      decisions: rows.filter((row) => row.source !== "audit").length,
      actors: new Set(rows.map((row) => row.actorName)).size,
      withReason: rows.filter((row) => row.reason !== "").length,
    },
    volume,
    byModule: rest > 0 ? [...top, { module: "Other", events: rest }] : top,
  };
}
