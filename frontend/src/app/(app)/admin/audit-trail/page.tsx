"use client";

import { RequirePermission } from "@/components/access/guards";
import { AuditView } from "@/features/admin/audit/audit-view";

export default function AdminAuditTrailPage() {
  return (
    <RequirePermission anyOf={["audit.trail.view"]}>
      <AuditView />
    </RequirePermission>
  );
}
