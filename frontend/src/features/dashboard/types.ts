import type { ComponentType } from "react";

/**
 * A dashboard card contributed by a module. Shown to users holding any of the
 * permissions, ordered by `order` (at most four per user). Lists go in the wide
 * "main" column; calendars, charts and small summaries in the "side" column.
 */
export interface DashboardWidget {
  id: string;
  title: string;
  anyPermission: string[];
  column: "main" | "side";
  order: number;
  Component: ComponentType;
}
