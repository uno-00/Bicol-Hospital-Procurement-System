import { Briefcase, CalendarDays, ShoppingCart } from "lucide-react";
import { routes } from "@/config/routes";
import type { NavSection } from "./types";

/** Owned by the Procurement module. */
export const procurementNav: NavSection = {
  id: "procurement",
  label: "Procurement",
  order: 30,
  items: [
    { href: routes.purchaseRequests, label: "Purchase Requests", icon: ShoppingCart, anyPermission: ["procurement.pr.view"] },
    { href: routes.activities, label: "Procurement Activities", icon: Briefcase, anyPermission: ["procurement.activity.view"] },
    { href: routes.procurementCalendar, label: "Calendar of Activities", icon: CalendarDays, anyPermission: ["procurement.calendar.view"] },
  ],
};
