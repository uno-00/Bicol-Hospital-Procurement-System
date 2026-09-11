"use client";

import { RequirePermission } from "@/components/access/guards";
import { ADMIN_AREAS } from "@/features/admin/lib";
import { AdminHome } from "@/features/admin/overview/admin-home";

/** Anyone who may open at least one administration area may open the overview. */
const ADMIN_HOME_PERMISSIONS = Array.from(new Set(ADMIN_AREAS.flatMap((area) => area.anyPermission)));

export default function AdministrationPage() {
  return (
    <RequirePermission anyOf={ADMIN_HOME_PERMISSIONS}>
      <AdminHome />
    </RequirePermission>
  );
}
