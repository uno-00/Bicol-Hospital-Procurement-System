"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import { FullPageLoader, RequirePermission } from "@/components/access/guards";
import { UserDetail } from "@/features/admin/users/user-detail";

function UserDetailContent() {
  const { id } = useParams<{ id: string }>();

  // Keyed by id so tabs and dialogs reset when moving between accounts.
  return <UserDetail key={id} id={decodeURIComponent(id)} />;
}

export default function AdminUserPage() {
  return (
    <RequirePermission anyOf={["identity.user.view"]}>
      <Suspense fallback={<FullPageLoader />}>
        <UserDetailContent />
      </Suspense>
    </RequirePermission>
  );
}
