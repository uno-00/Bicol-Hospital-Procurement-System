import { sendNotificationsRead } from "@/lib/api/notifications-sync";
import { getMockState, resetMockState, setMockState } from "@/mock/store";
import type { AnyRecord, AuditEvent, HistoryEntry, MockRecord, NotificationItem, Tone } from "@/mock/types";
import { evaluateActions, stateMeta, type ActorContext, type WorkflowDef } from "@/mock/workflow";

/**
 * Mutations of the sample-data store. Every change is recorded in the audit
 * trail; workflow changes also append to the record's history. Call these from
 * event handlers only (they read the real clock).
 */

export interface Actor {
  id: string;
  name: string;
  roleName?: string;
}

let sequence = 0;

export function newId(prefix: string): string {
  sequence += 1;

  return `${prefix}-${Date.now().toString(36)}${sequence.toString(36)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

function auditEvent(actor: Actor, action: string, entityType: string, entityId: string, summary: string, extra: Partial<AuditEvent> = {}): AuditEvent {
  return {
    id: newId("aud"),
    at: nowIso(),
    actorId: actor.id,
    actorName: actor.name,
    action,
    entityType,
    entityId,
    summary,
    ipAddress: "10.20.4.17",
    ...extra,
  };
}

export function addRecord<T extends AnyRecord>(collection: string, record: T, actor: Actor, summary: string): T {
  setMockState((state) => ({
    ...state,
    collections: { ...state.collections, [collection]: [record, ...(state.collections[collection] ?? [])] },
    audit: [auditEvent(actor, `${collection}.created`, collection, record.id, summary), ...state.audit],
  }));

  return record;
}

export interface UpdateOptions {
  /** Append a history entry with this action label (workflow records only). */
  historyAction?: string;
  reason?: string;
  auditAction?: string;
}

export function updateRecord<T extends AnyRecord>(
  collection: string,
  id: string,
  patch: Partial<T> | ((record: T) => Partial<T>),
  actor: Actor,
  summary: string,
  options: UpdateOptions = {},
): void {
  setMockState((state) => {
    const list = state.collections[collection] ?? [];
    const at = nowIso();

    const nextList = list.map((item) => {
      if (item.id !== id) {
        return item;
      }

      const record = item as T;
      const changes = typeof patch === "function" ? patch(record) : patch;
      const next: AnyRecord = { ...record, ...changes, updatedAt: at };

      if (options.historyAction && Array.isArray((record as unknown as MockRecord).history)) {
        const entry: HistoryEntry = {
          id: newId("his"),
          at,
          actorId: actor.id,
          actorName: actor.name,
          actorRole: actor.roleName,
          action: options.historyAction,
          reason: options.reason,
        };

        next.history = [...(record as unknown as MockRecord).history, entry];
      }

      return next;
    });

    return {
      ...state,
      collections: { ...state.collections, [collection]: nextList },
      audit: [
        auditEvent(actor, options.auditAction ?? `${collection}.updated`, collection, id, summary, { reason: options.reason }),
        ...state.audit,
      ],
    };
  });
}

export type TransitionResult = { ok: true; toStatus: string; message: string } | { ok: false; reasons: string[] };

export function runTransition<R extends MockRecord>(
  definition: WorkflowDef<R>,
  recordId: string,
  actionCode: string,
  actor: ActorContext & { roleName?: string },
  reason?: string,
): TransitionResult {
  const record = (getMockState().collections[definition.collection] ?? []).find((item) => item.id === recordId) as R | undefined;

  if (!record) {
    return { ok: false, reasons: ["The record could not be found."] };
  }

  const availability = evaluateActions(definition, record, actor).find((candidate) => candidate.action.code === actionCode);

  if (!availability) {
    return { ok: false, reasons: ["This action is not available from the record's current status."] };
  }

  if (!availability.permitted) {
    return { ok: false, reasons: availability.reasons };
  }

  const action = availability.action;
  const trimmedReason = reason?.trim() ?? "";

  if (action.requiresReason && trimmedReason === "") {
    return { ok: false, reasons: ["A reason is required for this action."] };
  }

  const at = nowIso();
  const entry: HistoryEntry = {
    id: newId("his"),
    at,
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.roleName,
    action: action.label,
    actionCode: action.code,
    fromStatus: record.status,
    toStatus: action.to,
    reason: trimmedReason || undefined,
  };

  const extra = action.patch?.(record, { actorId: actor.id, actorName: actor.name, at, reason: trimmedReason || undefined }) ?? {};
  const next = { ...record, ...extra, status: action.to, updatedAt: at, history: [...record.history, entry] };
  const label = (next as unknown as { title?: string; number?: string }).number ?? (next as unknown as { title?: string }).title ?? recordId;

  setMockState((state) => ({
    ...state,
    collections: {
      ...state.collections,
      [definition.collection]: (state.collections[definition.collection] ?? []).map((item) =>
        item.id === recordId ? (next as unknown as AnyRecord) : item,
      ),
    },
    audit: [
      auditEvent(actor, `${definition.id}.${action.code}`, definition.collection, recordId, `${action.label}: ${label}`, {
        entityLabel: label,
        officeId: record.officeId ?? null,
        reason: trimmedReason || undefined,
      }),
      ...state.audit,
    ],
    notifications: action.notify
      ? [
          {
            id: newId("ntf"),
            at,
            title: action.notify.title,
            body: action.notify.body ?? `${actor.name} — ${action.label}: ${label}`,
            tone: "brand",
            module: definition.id.split(".")[0],
            recipientRoleCodes: action.notify.roleCodes,
            readBy: [],
          },
          ...state.notifications,
        ]
      : state.notifications,
  }));

  return { ok: true, toStatus: action.to, message: action.successMessage ?? `Done. Status: ${stateMeta(definition, action.to).label}.` };
}

export function addNotification(notification: Omit<NotificationItem, "id" | "at" | "readBy"> & { tone?: Tone }): void {
  setMockState((state) => ({
    ...state,
    notifications: [{ ...notification, id: newId("ntf"), at: nowIso(), readBy: [], tone: notification.tone ?? "info" }, ...state.notifications],
  }));
}

export function recordAudit(actor: Actor, action: string, entityType: string, entityId: string, summary: string): void {
  setMockState((state) => ({ ...state, audit: [auditEvent(actor, action, entityType, entityId, summary), ...state.audit] }));
}

export function markNotificationRead(notificationId: string, userId: string): void {
  sendNotificationsRead([notificationId]);
  setMockState((state) => ({
    ...state,
    notifications: state.notifications.map((item) =>
      item.id === notificationId && !item.readBy.includes(userId) ? { ...item, readBy: [...item.readBy, userId] } : item,
    ),
  }));
}

export function markNotificationsRead(notificationIds: string[], userId: string): void {
  const ids = new Set(notificationIds);
  sendNotificationsRead(notificationIds);

  setMockState((state) => ({
    ...state,
    notifications: state.notifications.map((item) =>
      ids.has(item.id) && !item.readBy.includes(userId) ? { ...item, readBy: [...item.readBy, userId] } : item,
    ),
  }));
}

export function resetSampleData(): void {
  resetMockState();
}
