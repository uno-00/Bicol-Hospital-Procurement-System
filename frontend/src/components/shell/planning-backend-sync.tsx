"use client";

import { useEffect } from "react";
import { BACKEND_ON } from "@/config/env";
import { refreshPlanning, reportPlanningError, usePlanningBackend, usePlanningSyncStatus } from "@/lib/api/planning-sync";
import { useNotificationsBackend } from "@/lib/api/notifications-sync";
import { useDirectoryBackend } from "@/lib/api/directory-sync";
import { loadServerPermissions, useSession } from "@/mock/session";

/**
 * Keeps the Phase 1 screens loaded from the backend, and says so plainly
 * when the backend cannot be reached or refuses a save. Renders nothing
 * otherwise.
 */
export function PlanningBackendSync() {
  const { user, can } = useSession();
  const status = usePlanningSyncStatus();

  // Refresh what the server allows this account, e.g. after a role change.
  useEffect(() => {
    if (user?.id) {
      void loadServerPermissions(user.id);
    }
  }, [user?.id]);

  usePlanningBackend(user?.id);
  // Only people with an inbox load it; the server refuses the others.
  useNotificationsBackend(can("notification.own.view") ? user?.id : undefined);
  useDirectoryBackend(user?.id);

  if (!BACKEND_ON || (!status.error && !status.actionError)) {
    return null;
  }

  return (
    <div className="mb-4 space-y-2">
      {status.error ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span>Planning records could not be loaded: {status.error}</span>
          <button type="button" onClick={() => void refreshPlanning()} className="font-medium underline underline-offset-4">
            Try again
          </button>
        </div>
      ) : null}
      {status.actionError ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span>Your last change was not saved: {status.actionError}</span>
          <button type="button" onClick={() => reportPlanningError(null)} className="font-medium underline underline-offset-4">
            Dismiss
          </button>
        </div>
      ) : null}
    </div>
  );
}
