import { BookOpenCheck, CalendarRange, ClipboardList, FileSpreadsheet, FileText, ListOrdered, Send } from "lucide-react";
import { routes } from "@/config/routes";
import type { NavSection } from "./types";

/** Owned by the Planning module. */
export const planningNav: NavSection = {
  id: "planning",
  label: "Planning",
  order: 10,
  items: [
    { href: routes.budgetCalls, label: "Budget Calls", icon: CalendarRange, anyPermission: ["planning.budget_call.view"] },
    { href: routes.proposals, label: "Project Proposals", icon: FileText, anyPermission: ["planning.proposal.view"] },
    { href: routes.indicativePpmp, label: "Indicative PPMP", icon: ClipboardList, anyPermission: ["planning.ppmp.view"] },
    { href: routes.bp202, label: "BP202 / WFP", icon: FileSpreadsheet, anyPermission: ["planning.bp202.view", "planning.bp202.generate", "planning.ppmp.consolidate", "planning.dbm_package.prepare", "planning.app.approve"] },
    { href: routes.ranking, label: "Ranking & Selection", icon: ListOrdered, anyPermission: ["planning.ranking.view", "planning.selection.view"] },
    { href: routes.indicativeApp, label: "Indicative APP", icon: BookOpenCheck, anyPermission: ["planning.app.view"] },
    { href: routes.dbmPackages, label: "DBM Submission", icon: Send, anyPermission: ["planning.dbm_package.prepare", "planning.dbm_package.record_submission", "planning.app.approve"] },
  ],
};
