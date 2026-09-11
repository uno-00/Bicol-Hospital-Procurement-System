"use client";

import { Suspense } from "react";
import { RequirePermission } from "@/components/access/guards";
import { PageSkeleton } from "@/components/ui/feedback";
import { PoliciesView } from "@/features/admin/policies/policies-view";

export default function AdminPoliciesPage() {
  return (
    <RequirePermission anyOf={["policy.policy.view"]}>
      <Suspense fallback={<PageSkeleton />}>
        <PoliciesView />
      </Suspense>
    </RequirePermission>
  );
}
