import type { ComponentType } from "react";

/**
 * A dashboard card contributed by a module. Shown to users holding any of the
 * permissions, ordered by `order`, sized in a 6-column grid on large screens.
 */
export interface DashboardWidget {
  id: string;
  title: string;
  anyPermission: string[];
  size: "full" | "two-thirds" | "half" | "third";
  order: number;
  Component: ComponentType;
}
