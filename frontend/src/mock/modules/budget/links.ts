import { routes } from "@/config/routes";

/** Allocations have no detail route; the allocations page opens a record in a side panel from the query string. */
export function allocationHref(id: string): string {
  return `${routes.allocations}?allocation=${encodeURIComponent(id)}`;
}
