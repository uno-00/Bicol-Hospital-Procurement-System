import { DEMO_TODAY } from "@/mock/clock";
import type { ReportFilters } from "@/mock/modules/reports/types";
import { canSeeOffice } from "@/mock/people";
import type { MockState } from "@/mock/store";
import type { ScopeType } from "@/mock/types";
import { matchesOffice, withinRange } from "../scope";
import { projectViews, type ProjectView } from "../sources";

/** Everything a report computation needs: data, the user's scope and the applied filters. */
export interface ReportContext {
  state: MockState;
  user: { officeId: string; scope: ScopeType };
  filters: ReportFilters;
}

/** Scope first (what the user may see), then the office filter — the server-side order (docs/diagrams/05). */
export function inScope(context: ReportContext, officeId: string | null | undefined): boolean {
  return canSeeOffice(context.user, officeId) && matchesOffice(officeId, context.filters.officeId);
}

/** Projects of the selected fiscal year within scope and office filter. */
export function scopedProjects(context: ReportContext): ProjectView[] {
  return projectViews(context.state).filter((project) => project.fiscalYear === context.filters.fiscalYear && inScope(context, project.officeId));
}

export function inDateFilter(context: ReportContext, value: string | null | undefined): boolean {
  return withinRange(value ?? DEMO_TODAY, context.filters.dateFrom, context.filters.dateTo);
}

/** Display-only conversion of a decimal string for charts. Totals always use src/lib/decimal.ts. */
export function chartValue(amount: string): number {
  return Number(amount);
}
