import { BadgeCheck, BookCheck, ClipboardCheck, Landmark, PieChart, Wallet } from "lucide-react";
import { routes } from "@/config/routes";
import type { NavSection } from "./types";

/** Owned by the Budget module. */
export const budgetNav: NavSection = {
  id: "budget",
  label: "Budget",
  order: 20,
  items: [
    { href: routes.funds, label: "Funds & GAA", icon: Landmark, anyPermission: ["budget.fund.view"] },
    { href: routes.allocations, label: "Allocations", icon: PieChart, anyPermission: ["budget.allocation.view"] },
    { href: routes.ledger, label: "Balances & Ledger", icon: Wallet, anyPermission: ["budget.balance.view"] },
    {
      href: routes.finalPpmp,
      label: "Final PPMP / WFP",
      icon: ClipboardCheck,
      anyPermission: ["budget.final_ppmp.manage", "budget.final_ppmp.approve", "planning.ppmp.consolidate", "planning.app.generate", "planning.app.approve"],
    },
    { href: routes.finalApp, label: "Final APP", icon: BookCheck, anyPermission: ["planning.app.view"] },
    { href: routes.cafs, label: "CAF", icon: BadgeCheck, anyPermission: ["budget.caf.view"] },
  ],
};
