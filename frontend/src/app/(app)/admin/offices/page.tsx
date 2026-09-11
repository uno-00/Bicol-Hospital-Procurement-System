"use client";

import { RequirePermission } from "@/components/access/guards";
import { OfficesView } from "@/features/admin/offices/offices-view";

export default function AdminOfficesPage() {
  return (
    <RequirePermission anyOf={["identity.office.view"]}>
      <OfficesView />
    </RequirePermission>
  );
}
