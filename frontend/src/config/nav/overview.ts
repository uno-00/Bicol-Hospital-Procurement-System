import { Bell, LayoutDashboard, ListTodo } from "lucide-react";
import { routes } from "@/config/routes";
import type { NavSection } from "./types";

export const overviewNav: NavSection = {
  id: "overview",
  label: "Overview",
  order: 0,
  items: [
    { href: routes.dashboard, label: "Dashboard", icon: LayoutDashboard, anyPermission: ["dashboard.own.view"] },
    { href: routes.workQueue, label: "My work queue", icon: ListTodo, anyPermission: ["dashboard.own.view"] },
    { href: routes.notifications, label: "Notifications", icon: Bell, anyPermission: ["notification.own.view"] },
  ],
};
