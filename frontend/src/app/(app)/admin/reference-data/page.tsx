"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { RequirePermission } from "@/components/access/guards";
import { PageSkeleton } from "@/components/ui/feedback";
import { ReferenceDataView } from "@/features/admin/reference/reference-view";

function ReferenceDataContent() {
  const searchParams = useSearchParams();

  // A new link (e.g. from global search) opens the requested tab, list, scheme or month afresh.
  return <ReferenceDataView key={searchParams.toString()} />;
}

export default function AdminReferenceDataPage() {
  return (
    <RequirePermission anyOf={["policy.reference.manage", "policy.numbering.manage", "policy.calendar.manage"]}>
      <Suspense fallback={<PageSkeleton />}>
        <ReferenceDataContent />
      </Suspense>
    </RequirePermission>
  );
}
