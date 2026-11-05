"use client";

import { RequirePermission } from "@/components/access/guards";
import { SettingsView } from "@/features/admin/settings/settings-view";

export default function AdminSettingsPage() {
  return (
    <RequirePermission anyOf={["policy.policy.view", "policy.version.activate"]}>
      <SettingsView />
    </RequirePermission>
  );
}
