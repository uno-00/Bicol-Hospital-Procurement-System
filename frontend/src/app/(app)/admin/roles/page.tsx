"use client";

import { RequirePermission } from "@/components/access/guards";
import { RolesView } from "@/features/admin/roles/roles-view";

export default function AdminRolesPage() {
  return (
    <RequirePermission anyOf={["identity.role.view", "identity.permission.view"]}>
      <RolesView />
    </RequirePermission>
  );
}
