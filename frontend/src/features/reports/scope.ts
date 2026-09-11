import { formatDate } from "@/lib/format";
import { SCOPE_LABELS } from "@/mock/access/roles";
import { canSeeOffice, descendantOfficeIds, OFFICES, officeById, officeChain, officeName } from "@/mock/people";
import type { ReportDefinition } from "@/mock/modules/reports/definitions";
import type { ReportFilters } from "@/mock/modules/reports/types";
import type { ScopeType } from "@/mock/types";

/** Fiscal years a report can be run for in the prototype. */
export const FISCAL_YEARS = [2026, 2027];

export const AGENCY_ID = "off-brhmc";

interface ScopedUser {
  officeId: string;
  scope: ScopeType;
}

export function defaultFilters(fiscalYear = 2026): ReportFilters {
  return { fiscalYear, officeId: "", dateFrom: `${fiscalYear}-01-01`, dateTo: `${fiscalYear}-12-31` };
}

/** Plain-language description of whose records the user can see. */
export function scopeLabel(user: ScopedUser): string {
  const office = officeById(user.officeId);

  switch (user.scope) {
    case "agency_wide":
      return "Agency-wide";
    case "own_and_descendants":
      return `${office?.shortName ?? "Own office"} and units below`;
    case "own_office":
      return office?.shortName ?? "Own office";
    case "assigned":
      return SCOPE_LABELS.assigned;
  }
}

/** Offices the user may filter by, in hierarchy order, indented by depth. */
export function officeOptions(user: ScopedUser): Array<{ value: string; label: string }> {
  const options: Array<{ value: string; label: string }> = [];

  function walk(parentId: string, depth: number) {
    for (const office of OFFICES) {
      if (office.parentId !== parentId) {
        continue;
      }

      if (canSeeOffice(user, office.id)) {
        options.push({ value: office.id, label: `${String.fromCharCode(0x2003, 0x2003).repeat(depth)}${office.name}` });
      }

      walk(office.id, depth + 1);
    }
  }

  walk(AGENCY_ID, 0);

  return options;
}

/** The service/office directly under the agency that an office rolls up to. */
export function divisionOf(officeId: string | null | undefined): string | null {
  if (!officeId) {
    return null;
  }

  const chain = officeChain(officeId);
  const division = chain.find((office) => office.parentId === AGENCY_ID);

  return division?.id ?? null;
}

/** True when the record's office is the filtered office or one of the units below it. */
export function matchesOffice(recordOfficeId: string | null | undefined, filterOfficeId: string): boolean {
  if (!filterOfficeId) {
    return true;
  }

  return recordOfficeId ? descendantOfficeIds(filterOfficeId).includes(recordOfficeId) : false;
}

/** Inclusive date-range test on the date part of an ISO date or timestamp. */
export function withinRange(value: string | null | undefined, from: string, to: string): boolean {
  if (!value) {
    return false;
  }

  const day = value.slice(0, 10);

  return day >= from && day <= to;
}

/** True when the interval [start, end] overlaps the filter range. */
export function overlapsRange(start: string, end: string, from: string, to: string): boolean {
  return start.slice(0, 10) <= to && end.slice(0, 10) >= from;
}

export function filterSummary(filters: ReportFilters, definition?: ReportDefinition): string {
  const parts = [`FY ${filters.fiscalYear}`, filters.officeId ? officeName(filters.officeId, true) : "All offices in scope"];

  if (!definition || definition.filters.dateRange) {
    parts.push(`${formatDate(filters.dateFrom)} – ${formatDate(filters.dateTo)}`);
  }

  return parts.join(" · ");
}

export function validateFilters(filters: ReportFilters): { dateFrom?: string; dateTo?: string } {
  const errors: { dateFrom?: string; dateTo?: string } = {};
  const start = `${filters.fiscalYear}-01-01`;
  const end = `${filters.fiscalYear}-12-31`;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(filters.dateFrom)) {
    errors.dateFrom = "Enter a start date.";
  } else if (filters.dateFrom < start || filters.dateFrom > end) {
    errors.dateFrom = `The start date must fall within FY ${filters.fiscalYear}.`;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(filters.dateTo)) {
    errors.dateTo = "Enter an end date.";
  } else if (filters.dateTo < start || filters.dateTo > end) {
    errors.dateTo = `The end date must fall within FY ${filters.fiscalYear}.`;
  } else if (!errors.dateFrom && filters.dateTo < filters.dateFrom) {
    errors.dateTo = "The end date must be on or after the start date.";
  }

  return errors;
}

/** Reads re-run filters from a URL (?fy=&office=&from=&to=), keeping only valid values. */
export function filtersFromQuery(params: { get: (key: string) => string | null }, user: ScopedUser): ReportFilters | null {
  const fy = Number(params.get("fy"));

  if (!FISCAL_YEARS.includes(fy)) {
    return null;
  }

  const base = defaultFilters(fy);
  const office = params.get("office") ?? "";
  const from = params.get("from") ?? base.dateFrom;
  const to = params.get("to") ?? base.dateTo;
  const candidate: ReportFilters = {
    fiscalYear: fy,
    officeId: office && officeById(office) && canSeeOffice(user, office) ? office : "",
    dateFrom: from,
    dateTo: to,
  };
  const errors = validateFilters(candidate);

  return errors.dateFrom || errors.dateTo ? { ...candidate, dateFrom: base.dateFrom, dateTo: base.dateTo } : candidate;
}

export function rerunHref(slug: string, filters: ReportFilters): string {
  const query = new URLSearchParams({ fy: String(filters.fiscalYear), from: filters.dateFrom, to: filters.dateTo });

  if (filters.officeId) {
    query.set("office", filters.officeId);
  }

  return `/reports/${slug}?${query.toString()}`;
}
