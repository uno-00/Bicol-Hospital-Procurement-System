import { BarChart3, History } from "lucide-react";
import { routes } from "@/config/routes";
import type { NavSection } from "./types";

/** Owned by the Reports module. */
export const reportsNav: NavSection = {
  id: "reports",
  label: "Reports",
  order: 80,
  items: [
    { href: routes.reports, label: "Reports & Analytics", icon: BarChart3, anyPermission: ["report.catalog.view"] },
    { href: routes.reportHistory, label: "Report Run History", icon: History, anyPermission: ["report.run_history.view"] },
  ],
};
