"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { Segmented } from "@/components/ui/tabs";
import { TONE_DOT } from "@/components/ui/tone";
import { safeInternalPath } from "@/config/routes";
import { cn } from "@/lib/cn";
import { formatDateTime, formatLabel, formatRelative } from "@/lib/format";
import { markNotificationRead, markNotificationsRead } from "@/mock/actions";
import { useNotificationsFor } from "@/mock/hooks";
import { useSession } from "@/mock/session";

function NotificationsContent() {
  const router = useRouter();
  const { user } = useSession();
  const notifications = useNotificationsFor(user?.id, user?.roleCodes ?? []);
  const [filter, setFilter] = useState("all");

  if (!user) {
    return null;
  }

  const unread = notifications.filter((item) => !item.readBy.includes(user.id));
  const shown = filter === "unread" ? unread : notifications;

  return (
    <div>
      <PageHeader
        title="Notifications"
        description="Updates about records you are involved in and steps waiting for your role."
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Notifications" }]}
        actions={
          unread.length > 0 ? (
            <Button variant="secondary" icon={CheckCheck} onClick={() => markNotificationsRead(unread.map((item) => item.id), user.id)}>
              Mark all as read
            </Button>
          ) : undefined
        }
      />
      <div className="mb-4">
        <Segmented
          options={[
            { id: "all", label: `All (${notifications.length})` },
            { id: "unread", label: `Unread (${unread.length})` },
          ]}
          value={filter}
          onChange={setFilter}
        />
      </div>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
        {shown.length === 0 ? (
          <EmptyState icon={Bell} title={filter === "unread" ? "You're all caught up" : "No notifications yet"} description="New notifications appear here as records move through their workflow." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {shown.map((item) => {
              const isUnread = !item.readBy.includes(user.id);

              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      markNotificationRead(item.id, user.id);

                      if (item.href) {
                        router.push(safeInternalPath(item.href));
                      }
                    }}
                    className={cn("flex w-full gap-4 px-5 py-4 text-left hover:bg-slate-50", isUnread && "bg-brand-50/30")}
                  >
                    <span className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", isUnread ? TONE_DOT[item.tone] : "bg-slate-200")} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className={cn("text-sm", isUnread ? "font-semibold text-slate-900" : "font-medium text-slate-700")}>{item.title}</span>
                        <span className="text-xs text-slate-400" title={formatDateTime(item.at)}>
                          {formatRelative(item.at)}
                        </span>
                      </span>
                      <span className="mt-1 block text-sm text-slate-600">{item.body}</span>
                      <span className="mt-1.5 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-500">{formatLabel(item.module)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

export default function NotificationsPage() {
  return (
    <RequirePermission anyOf={["notification.own.view"]}>
      <NotificationsContent />
    </RequirePermission>
  );
}
