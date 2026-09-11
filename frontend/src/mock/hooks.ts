"use client";

import { useMemo, useSyncExternalStore } from "react";
import { getMockState, getServerMockState, subscribeMockState, type MockState } from "@/mock/store";
import type { AnyRecord, AuditEvent, NotificationItem } from "@/mock/types";

const EMPTY: AnyRecord[] = [];

export function useMockState(): MockState {
  return useSyncExternalStore(subscribeMockState, getMockState, getServerMockState);
}

/** All records of a collection (stable reference until the collection changes). */
export function useCollection<T>(name: string): T[] {
  const state = useMockState();

  return (state.collections[name] ?? EMPTY) as unknown as T[];
}

export function useRecord<T extends { id: string }>(name: string, id: string | null | undefined): T | undefined {
  const list = useCollection<T>(name);

  return useMemo(() => (id ? list.find((record) => record.id === id) : undefined), [list, id]);
}

export function useAuditTrail(entityType?: string, entityId?: string): AuditEvent[] {
  const state = useMockState();

  return useMemo(
    () =>
      state.audit.filter(
        (event) => (entityType === undefined || event.entityType === entityType) && (entityId === undefined || event.entityId === entityId),
      ),
    [state.audit, entityType, entityId],
  );
}

/** Notifications addressed to the user directly or to any of their roles. */
export function useNotificationsFor(userId: string | undefined, roleCodes: string[]): NotificationItem[] {
  const state = useMockState();
  const roleKey = roleCodes.join("|");

  return useMemo(() => {
    if (!userId) {
      return [];
    }

    const roles = new Set(roleKey.split("|"));

    return state.notifications.filter((item) => {
      const direct = item.recipientUserIds?.includes(userId) ?? false;
      const byRole = item.recipientRoleCodes?.some((code) => roles.has(code)) ?? false;
      const broadcast = !item.recipientUserIds && !item.recipientRoleCodes;

      return direct || byRole || broadcast;
    });
  }, [state.notifications, userId, roleKey]);
}

const noopSubscribe = () => () => {};

/** False during server rendering and the first client render, true afterwards. */
export function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}
