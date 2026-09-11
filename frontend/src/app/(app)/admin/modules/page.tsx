"use client";

import { RequirePermission } from "@/components/access/guards";
import { ModulesView } from "@/features/admin/modules/modules-view";

export default function AdminModulesPage() {
  return (
    <RequirePermission anyOf={["admin.module.view"]}>
      <ModulesView />
    </RequirePermission>
  );
}
