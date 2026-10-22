"use client";

import { useEffect } from "react";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { apiFetch, apiGet } from "@/lib/api/client";
import { setMockState } from "@/mock/store";
import type { NotificationItem, Tone } from "@/mock/types";

/**
 * Staff notifications in connected mode: the signed-in user's own inbox from
 * the backend (notification.own.view), shown by the bell and the
 * notifications page. Read marks are sent back to the backend.
 */

type Row = Record<string, unknown>;

/** How often the inbox is reloaded while a page is open. */
const REFRESH_MS = 60_000;

const MODULES: Record<string, string> = {
  budget_call: "planning",
  project_proposal: "planning",
  indicative_ppmp: "planning",
  app_version: "planning",
  caf: "budget",
  fund: "budget",
  allocation: "budget",
  final_ppmp: "budget",
  final_app: "budget",
  purchase_request: "procurement",
  procurement_activity: "procurement",
  bid_opening: "bidding",
  bid_evaluation: "bidding",
  post_qualification: "bidding",
  bid_protest: "bidding",
  award: "award",
  contract: "contracts",
  supplier: "suppliers",
  bac_resolution: "bac",
  bac_meeting: "bac",
  myca_request: "myca",
};

function toneOf(eventType: string): Tone {
  if (/reject|cancel|fail|blacklist/.test(eventType)) return "danger";
  if (/return|overdue|deadline|suspend/.test(eventType)) return "warning";
  if (/approve|issued|award|accept|complete/.test(eventType)) return "success";

  return "info";
}

function mapNotification(row: Row, userId: string): NotificationItem {
  const eventType = String(row.event_type ?? "");

  return {
    id: String(row.id),
    at: String(row.created_at),
    title: String(row.title ?? ""),
    body: String(row.body ?? ""),
    href: typeof row.action_path === "string" && row.action_path.startsWith("/") ? row.action_path : undefined,
    tone: toneOf(eventType),
    module: MODULES[String(row.entity_type)] ?? eventType.split(".")[1] ?? "platform",
    recipientUserIds: [userId],
    readBy: row.read_at ? [userId] : [],
  };
}

let currentUserId: string | null = null;

export async function refreshNotifications(): Promise<void> {
  const userId = currentUserId;

  if (!PROCUREMENT_FROM_API || !userId) {
    return;
  }

  try {
    const rows = await apiGet<Row[]>("/notifications?per_page=100");
    const items = (Array.isArray(rows) ? rows : []).map((row) => mapNotification(row, userId));

    setMockState((current) => ({ ...current, notifications: items.sort((a, b) => b.at.localeCompare(a.at)) }));
  } catch {
    // Keep what is shown; the next refresh tries again.
  }
}

/** Loads the signed-in user's inbox and keeps it current while the app is open. */
export function useNotificationsBackend(userId: string | undefined): void {
  useEffect(() => {
    if (!PROCUREMENT_FROM_API || !userId) {
      return;
    }

    currentUserId = userId;
    void refreshNotifications();
    const timer = window.setInterval(() => void refreshNotifications(), REFRESH_MS);
    const onFocus = () => void refreshNotifications();
    window.addEventListener("focus", onFocus);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [userId]);
}

/** Sends read marks to the backend; the screen has already marked them locally. */
export function sendNotificationsRead(ids: string[]): void {
  if (!PROCUREMENT_FROM_API) {
    return;
  }

  void Promise.all(ids.map((id) => apiFetch(`/notifications/${id}/read`, { method: "PATCH" }).catch(() => undefined))).then(() => refreshNotifications());
}
