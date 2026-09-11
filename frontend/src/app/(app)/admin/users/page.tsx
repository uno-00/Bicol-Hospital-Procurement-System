"use client";

import { RequirePermission } from "@/components/access/guards";
import { UsersList } from "@/features/admin/users/users-list";

export default function AdminUsersPage() {
  return (
    <RequirePermission anyOf={["identity.user.view"]}>
      <UsersList />
    </RequirePermission>
  );
}
