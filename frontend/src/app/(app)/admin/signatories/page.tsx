"use client";

import { RequirePermission } from "@/components/access/guards";
import { SignatoriesView } from "@/features/admin/signatories/signatories-view";

export default function AdminSignatoriesPage() {
  return (
    <RequirePermission anyOf={["identity.user.view", "identity.role.assign"]}>
      <SignatoriesView />
    </RequirePermission>
  );
}
