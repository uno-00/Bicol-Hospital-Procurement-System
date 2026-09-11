import { Building2, UserCheck } from "lucide-react";
import { routes } from "@/config/routes";
import type { NavSection } from "./types";

/** Owned by the Suppliers module. */
export const suppliersNav: NavSection = {
  id: "suppliers",
  label: "Suppliers",
  order: 60,
  items: [
    { href: routes.suppliers, label: "Supplier Registry", icon: Building2, anyPermission: ["supplier.record.view"] },
    { href: routes.supplierRegistrations, label: "Registration Reviews", icon: UserCheck, anyPermission: ["supplier.registration.review"] },
  ],
};
