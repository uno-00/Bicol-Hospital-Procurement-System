"use client";

import { RequirePermission } from "@/components/access/guards";
import { WorkflowsView } from "@/features/admin/workflows/workflows-view";

export default function AdminWorkflowsPage() {
  return (
    <RequirePermission anyOf={["workflow.definition.view"]}>
      <WorkflowsView />
    </RequirePermission>
  );
}
