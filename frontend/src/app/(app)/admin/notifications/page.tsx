"use client";

import { Suspense } from "react";
import { RequirePermission } from "@/components/access/guards";
import { PageSkeleton } from "@/components/ui/feedback";
import { DeliveriesView } from "@/features/admin/notifications/deliveries-view";

export default function AdminNotificationLogPage() {
  return (
    <RequirePermission anyOf={["notification.delivery.view"]}>
      <Suspense fallback={<PageSkeleton />}>
        <DeliveriesView />
      </Suspense>
    </RequirePermission>
  );
}
