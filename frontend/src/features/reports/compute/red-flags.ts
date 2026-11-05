import { routes } from "@/config/routes";
import { formatDate } from "@/lib/format";
import { DEMO_TODAY, daysFromToday, manilaDate } from "@/mock/clock";
import { SUPPLIERS_BY_ID } from "@/mock/directory";
import { DELIVERY_SCHEDULES, RED_FLAG_RULES, RED_FLAG_THRESHOLDS, type FlagSeverity, type RedFlagRule, type RedFlagRuleCode } from "@/mock/modules/reports/facts";
import { canSeeOffice, officeName } from "@/mock/people";
import { STAGES, type ActivityStage } from "@/mock/spine";
import { matchesOffice, overlapsRange } from "../scope";
import { openProtests, participantCount, participantIds, projectViews, supplierDocuments, type ProjectView } from "../sources";
import type { ReportContext } from "./context";
import { addMonths, daysBetween, shiftDate } from "./dates";

export interface RedFlag {
  id: string;
  rule: RedFlagRuleCode;
  ruleTitle: string;
  severity: FlagSeverity;
  status: "open" | "resolved";
  title: string;
  detail: string;
  reference: string;
  officeId: string | null;
  officeLabel: string;
  /** Offices whose records the flag relates to (supplier flags relate to several). */
  relatedOfficeIds: string[];
  fiscalYear: number | null;
  triggeredAt: string;
  resolvedAt: string | null;
  daysOpen: number;
  responsible: string;
  href: string;
}

export interface RedFlagResult {
  flags: RedFlag[];
  rules: Array<RedFlagRule & { open: number; resolved: number }>;
  totals: { open: number; high: number; resolved: number; rulesWithOpen: number };
  byRule: Array<{ rule: string; open: number; resolved: number }>;
  byOffice: Array<{ office: string; open: number }>;
  documentSource: "register" | "snapshot";
}

const RULES = new Map(RED_FLAG_RULES.map((rule) => [rule.code, rule]));
const BEFORE_POSTING: ActivityStage[] = ["caf_issued", "method_pending", "method_approved", "preparation"];
const PAST_RECEIVING: ActivityStage[] = ["opened", "evaluating", "post_qualifying", "recommended", "hope_approved", "noa_issued", "contracted", "ntp_issued", "closed", "failed"];

function flag(rule: RedFlagRuleCode, input: Omit<RedFlag, "rule" | "ruleTitle" | "daysOpen" | "responsible" | "officeLabel" | "severity"> & { severity?: FlagSeverity }): RedFlag {
  const definition = RULES.get(rule) as RedFlagRule;
  const end = input.resolvedAt ?? DEMO_TODAY;

  return {
    ...input,
    rule,
    ruleTitle: definition.title,
    severity: input.severity ?? definition.severity,
    officeLabel: input.officeId ? officeName(input.officeId, true) : "Supplier register",
    daysOpen: Math.max(0, daysBetween(input.triggeredAt, end)),
    responsible: definition.responsible,
  };
}

function projectFlag(project: ProjectView) {
  return {
    reference: project.reference,
    officeId: project.officeId,
    relatedOfficeIds: [project.officeId],
    fiscalYear: project.fiscalYear,
    href: project.href,
  };
}

/** Evaluates the sample exception rules (decision register item 12) against current data. */
export function evaluateRedFlags(context: Pick<ReportContext, "state">): { flags: RedFlag[]; documentSource: "register" | "snapshot" } {
  const projects = projectViews(context.state);
  const flags: RedFlag[] = [];
  const t = RED_FLAG_THRESHOLDS;

  for (const project of projects) {
    const dates = project.spine?.keyDates ?? {};

    // Low participation near the bid deadline.
    if (dates.bidDeadline) {
      const left = daysFromToday(dates.bidDeadline);
      const participants = participantCount(context.state, project);

      if (participants < t.minimumParticipants && (project.stage === "posted" || project.stage === "receiving") && left >= 0 && left <= t.bidDeadlineWindowDays) {
        flags.push(flag("low_participation", { ...projectFlag(project), id: `rf-lp-${project.key}`, status: "open", title: project.title, detail: `Bid deadline ${formatDate(dates.bidDeadline)} (in ${left} day${left === 1 ? "" : "s"}) with ${participants} submission${participants === 1 ? "" : "s"} so far.`, triggeredAt: shiftDate(dates.bidDeadline, -t.bidDeadlineWindowDays), resolvedAt: null }));
      } else if (participants < t.minimumParticipants && left < 0 && PAST_RECEIVING.includes(project.stage)) {
        flags.push(flag("low_participation", { ...projectFlag(project), id: `rf-lp-${project.key}`, status: "resolved", title: project.title, detail: `Bid deadline ${formatDate(dates.bidDeadline)} closed with ${participants} submission${participants === 1 ? "" : "s"}.${project.stage === "failed" ? " The procurement was declared failed." : ""}`, triggeredAt: shiftDate(dates.bidDeadline, -t.bidDeadlineWindowDays), resolvedAt: manilaDate(dates.bidDeadline) }));
      }
    }

    // CAF issued but not posted.
    if (dates.cafIssued) {
      const waited = -daysFromToday(dates.cafIssued);

      if (BEFORE_POSTING.includes(project.stage) && waited > t.cafToPostingDays) {
        flags.push(flag("caf_not_posted", { ...projectFlag(project), id: `rf-caf-${project.key}`, status: "open", title: project.title, detail: `CAF ${project.spine?.cafNo ?? ""} issued ${formatDate(dates.cafIssued)} — ${waited} days without posting.`, triggeredAt: shiftDate(dates.cafIssued, t.cafToPostingDays + 1), resolvedAt: null }));
      } else if (dates.posted && daysBetween(dates.cafIssued, dates.posted) > t.cafToPostingDays) {
        flags.push(flag("caf_not_posted", { ...projectFlag(project), id: `rf-caf-${project.key}`, status: "resolved", title: project.title, detail: `Posted ${formatDate(dates.posted)}, ${daysBetween(dates.cafIssued, dates.posted)} days after CAF ${project.spine?.cafNo ?? ""} was issued.`, triggeredAt: shiftDate(dates.cafIssued, t.cafToPostingDays + 1), resolvedAt: dates.posted.slice(0, 10) }));
      }
    }

    // Failed procurement.
    if (project.stage === "failed") {
      flags.push(flag("failed_procurement", { ...projectFlag(project), id: `rf-fail-${project.key}`, status: "open", title: project.title, detail: project.spine?.note ?? STAGES.failed.description, triggeredAt: project.stageEnteredAt ?? DEMO_TODAY, resolvedAt: null }));
    }

    // Suspended activity (unresolved protest).
    if (project.stage === "suspended") {
      flags.push(flag("open_protest", { ...projectFlag(project), id: `rf-sus-${project.key}`, status: "open", title: project.title, detail: STAGES.suspended.description, triggeredAt: project.stageEnteredAt ?? DEMO_TODAY, resolvedAt: null }));
    }

    // Contract ending without close-out.
    if (dates.completion) {
      const left = daysFromToday(dates.completion);

      if (project.stage !== "closed" && project.stage === "ntp_issued" && left <= t.contractEndWindowDays) {
        flags.push(flag("contract_closeout", { ...projectFlag(project), id: `rf-end-${project.key}`, status: "open", title: project.title, detail: left < 0 ? `Completion date ${formatDate(dates.completion)} has passed; close-out not recorded.` : `Completion ${formatDate(dates.completion)} (in ${left} days); close-out not yet recorded.`, reference: project.spine?.contractNo ?? project.reference, href: project.spine?.contractId ? routes.contract(project.spine.contractId) : project.href, triggeredAt: shiftDate(dates.completion, -t.contractEndWindowDays), resolvedAt: null }));
      } else if (project.stage === "closed" && dates.closed) {
        flags.push(flag("contract_closeout", { ...projectFlag(project), id: `rf-end-${project.key}`, status: "resolved", title: project.title, detail: `Completed ${formatDate(dates.completion)}; close-out recorded ${formatDate(dates.closed)}.`, reference: project.spine?.contractNo ?? project.reference, href: project.spine?.contractId ? routes.contract(project.spine.contractId) : project.href, triggeredAt: shiftDate(dates.completion, -t.contractEndWindowDays), resolvedAt: dates.closed }));
      }
    }
  }

  // Unresolved protests recorded by the Bidding module.
  for (const protest of openProtests(context.state)) {
    const project = projects.find((candidate) => (candidate.spine?.activityId ?? candidate.key) === protest.activityId);

    if (project && !flags.some((item) => item.id === `rf-sus-${project.key}`)) {
      flags.push(flag("open_protest", { ...projectFlag(project), id: `rf-pro-${protest.id}`, status: "open", title: project.title, detail: `Protest ${protest.reference ?? ""} filed ${formatDate(protest.filedAt)}${protest.supplierId ? ` by ${SUPPLIERS_BY_ID.get(protest.supplierId)?.name ?? "a bidder"}` : ""} is unresolved.`, triggeredAt: protest.filedAt, resolvedAt: null }));
    }
  }

  // Overdue scheduled deliveries.
  for (const schedule of DELIVERY_SCHEDULES) {
    const project = projects.find((candidate) => candidate.key === schedule.projectKey);

    if (!project || project.stage !== "ntp_issued") {
      continue;
    }

    for (let index = schedule.accepted; index < schedule.total; index += 1) {
      const due = addMonths(schedule.firstDue, index);

      if (daysFromToday(due) >= 0) {
        break;
      }

      flags.push(flag("delivery_overdue", { ...projectFlag(project), id: `rf-del-${project.key}-${index + 1}`, status: "open", title: `${schedule.label} — delivery ${index + 1} of ${schedule.total}`, detail: `Due ${formatDate(due)}; no delivery recorded yet. ${schedule.accepted} of ${schedule.total} deliveries accepted to date.`, reference: project.spine?.contractNo ?? project.reference, href: project.spine?.contractId ? routes.contract(project.spine.contractId) : project.href, triggeredAt: shiftDate(due, 1), resolvedAt: null }));
    }
  }

  // Supplier documents expired or expiring.
  const { documents, source } = supplierDocuments(context.state);

  for (const document of documents) {
    const supplier = SUPPLIERS_BY_ID.get(document.supplierId);

    if (!supplier || supplier.status !== "approved" || document.status !== "approved" || !document.expiresAt) {
      continue;
    }

    const left = daysFromToday(document.expiresAt);

    if (left > t.documentExpiryWindowDays) {
      continue;
    }

    const related = projects.filter((project) => participantIds(context.state, project).includes(supplier.id) || project.spine?.supplierId === supplier.id);

    flags.push(
      flag("supplier_documents", {
        id: `rf-doc-${document.id}`,
        status: "open",
        severity: left < 0 ? "high" : "medium",
        title: `${document.name} — ${supplier.tradeName ?? supplier.name}`,
        detail: left < 0 ? `Expired on ${formatDate(document.expiresAt)}.` : `Expires on ${formatDate(document.expiresAt)} (in ${left} day${left === 1 ? "" : "s"}).`,
        reference: supplier.philgepsRef,
        officeId: null,
        relatedOfficeIds: Array.from(new Set(related.map((project) => project.officeId))),
        fiscalYear: null,
        href: routes.supplier(supplier.id),
        triggeredAt: shiftDate(document.expiresAt, -t.documentExpiryWindowDays),
        resolvedAt: null,
      }),
    );
  }

  return { flags, documentSource: source };
}

const SEVERITY_ORDER: Record<FlagSeverity, number> = { high: 0, medium: 1 };

export function sortFlags(flags: RedFlag[]): RedFlag[] {
  return [...flags].sort((a, b) => (a.status === b.status ? SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.triggeredAt.localeCompare(b.triggeredAt) : a.status === "open" ? -1 : 1));
}

/** Flags visible to the user: scope and office filter apply to the related offices. */
export function flagVisible(context: Pick<ReportContext, "user" | "filters">, item: RedFlag): boolean {
  if (item.officeId) {
    return canSeeOffice(context.user, item.officeId) && matchesOffice(item.officeId, context.filters.officeId);
  }

  return !context.filters.officeId || item.relatedOfficeIds.some((officeId) => matchesOffice(officeId, context.filters.officeId) && canSeeOffice(context.user, officeId));
}

export function computeRedFlags(context: ReportContext): RedFlagResult {
  const { flags: all, documentSource } = evaluateRedFlags(context);
  const flags = sortFlags(
    all.filter(
      (item) =>
        (item.fiscalYear === null || item.fiscalYear === context.filters.fiscalYear) &&
        flagVisible(context, item) &&
        overlapsRange(item.triggeredAt, item.resolvedAt ?? DEMO_TODAY, context.filters.dateFrom, context.filters.dateTo),
    ),
  );

  const rules = RED_FLAG_RULES.map((rule) => ({
    ...rule,
    open: flags.filter((item) => item.rule === rule.code && item.status === "open").length,
    resolved: flags.filter((item) => item.rule === rule.code && item.status === "resolved").length,
  }));

  const open = flags.filter((item) => item.status === "open");
  const offices = Array.from(new Set(open.map((item) => item.officeLabel)));

  return {
    flags,
    rules,
    totals: {
      open: open.length,
      high: open.filter((item) => item.severity === "high").length,
      resolved: flags.length - open.length,
      rulesWithOpen: rules.filter((rule) => rule.open > 0).length,
    },
    byRule: rules.map((rule) => ({ rule: rule.title, open: rule.open, resolved: rule.resolved })),
    byOffice: offices.map((office) => ({ office, open: open.filter((item) => item.officeLabel === office).length })).sort((a, b) => b.open - a.open),
    documentSource,
  };
}
