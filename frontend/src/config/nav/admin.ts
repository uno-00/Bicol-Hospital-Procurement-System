import { Database, FileClock, GitBranch, MailCheck, Network, PenLine, ScrollText, ShieldCheck, SlidersHorizontal, ToggleRight, UserCog } from "lucide-react";
import { routes } from "@/config/routes";
import type { NavSection } from "./types";

/** Owned by the Administration module. */
export const adminNav: NavSection = {
  id: "admin",
  label: "Administration",
  order: 90,
  items: [
    { href: routes.adminUsers, label: "Users", icon: UserCog, anyPermission: ["identity.user.view"] },
    { href: routes.adminRoles, label: "Roles & Permissions", icon: ShieldCheck, anyPermission: ["identity.role.view", "identity.permission.view"] },
    { href: routes.adminSignatories, label: "Signatories", icon: PenLine, anyPermission: ["identity.user.view", "identity.role.assign"] },
    { href: routes.adminOffices, label: "Offices", icon: Network, anyPermission: ["identity.office.view"] },
    { href: routes.adminModules, label: "Modules", icon: ToggleRight, anyPermission: ["admin.module.view"] },
    { href: routes.adminSettings, label: "BRHMC settings", icon: SlidersHorizontal, anyPermission: ["policy.policy.view"] },
    { href: routes.adminPolicies, label: "Policies & Rules", icon: ScrollText, anyPermission: ["policy.policy.view"] },
    { href: routes.adminReferenceData, label: "Reference Data", icon: Database, anyPermission: ["policy.reference.manage", "policy.numbering.manage", "policy.calendar.manage"] },
    { href: routes.adminAudit, label: "Audit Trail", icon: FileClock, anyPermission: ["audit.trail.view"] },
    { href: routes.adminNotifications, label: "Notification Log", icon: MailCheck, anyPermission: ["notification.delivery.view"] },
    { href: routes.adminWorkflows, label: "Workflows", icon: GitBranch, anyPermission: ["workflow.definition.view"] },
  ],
};
