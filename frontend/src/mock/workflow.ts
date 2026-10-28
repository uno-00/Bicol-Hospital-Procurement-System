import { formatLabel } from "@/lib/format";
import { ADMIN_FORBIDDEN_PERMISSIONS, STEP_UP_PERMISSIONS, permissionLabel } from "@/mock/access/permission-catalog";
import { canSeeOffice } from "@/mock/people";
import type { MockRecord, ScopeType, Tone } from "@/mock/types";

/**
 * A small workflow engine for the mock-up. It mirrors the backend rules: an
 * action is only offered from the right status, to a holder of the permission,
 * inside the office scope, never to a platform administrator for procurement
 * decisions, and never to someone segregation of duties excludes.
 */

export interface WorkflowStateDef {
  label: string;
  tone: Tone;
  description?: string;
  terminal?: boolean;
}

export interface TransitionContext {
  actorId: string;
  actorName: string;
  at: string;
  reason?: string;
}

export interface WorkflowActionDef<R extends MockRecord = MockRecord> {
  code: string;
  label: string;
  from: string[];
  to: string;
  permission: string;
  variant?: "primary" | "secondary" | "danger";
  requiresReason?: boolean;
  reasonLabel?: string;
  confirmTitle?: string;
  confirmMessage?: string;
  successMessage?: string;
  /** Segregation of duties: refuse if this actor performed any of these action codes on the record. */
  forbidSameActorAs?: string[];
  /** True when the server records the reason as a gate override, which asks for step-up like workflow.gate.override. */
  overridesGate?: boolean;
  /** True when only an agency-wide user may take the action on this record, e.g. consolidating the agency-wide PPMP. */
  agencyWideOnly?: (record: R) => boolean;
  /** A business gate. Return a message to block the action, or null to allow it. */
  guard?: (record: R) => string | null;
  /** Extra fields to set on the record when the action runs. */
  patch?: (record: R, context: TransitionContext) => Partial<R>;
  /** Notify holders of these roles after the action. */
  notify?: { roleCodes: string[]; title: string; body?: string };
}

export interface WorkflowDef<R extends MockRecord = MockRecord> {
  id: string;
  name: string;
  entityLabel: string;
  collection: string;
  states: Record<string, WorkflowStateDef>;
  actions: WorkflowActionDef<R>[];
}

export interface ActorContext {
  id: string;
  name: string;
  officeId: string;
  scope: ScopeType;
  permissions: string[];
  isPlatformAdmin: boolean;
}

/** Why an action is not available: who you are (permission, admin, scope) or what state the record is in (sod, gate). */
export type BlockReason = "permission" | "admin" | "scope" | "sod" | "gate";

export interface ActionAvailability<R extends MockRecord = MockRecord> {
  action: WorkflowActionDef<R>;
  permitted: boolean;
  reasons: string[];
  /** The kind of each blocker in `reasons` (same order). Empty when permitted. */
  blockedBy: BlockReason[];
  stepUp: boolean;
}

/**
 * True when the action is blocked only by who the actor is (missing permission,
 * platform-admin rule or office scope). Such actions are hidden rather than listed:
 * this person can never take them here. Gate and segregation-of-duties blocks stay
 * visible because they explain what the record is waiting on.
 */
export function isOutOfReach<R extends MockRecord>(availability: ActionAvailability<R>): boolean {
  return availability.blockedBy.some((kind) => kind === "permission" || kind === "admin" || kind === "scope");
}

export function defineWorkflow<R extends MockRecord>(definition: WorkflowDef<R>): WorkflowDef<R> {
  return definition;
}

export function stateMeta<R extends MockRecord>(definition: WorkflowDef<R>, status: string): WorkflowStateDef {
  return definition.states[status] ?? { label: formatLabel(status), tone: "neutral" };
}

export function actionLabel<R extends MockRecord>(definition: WorkflowDef<R>, code: string): string {
  return definition.actions.find((action) => action.code === code)?.label ?? formatLabel(code);
}

export function evaluateActions<R extends MockRecord>(
  definition: WorkflowDef<R>,
  record: R,
  actor: ActorContext,
): ActionAvailability<R>[] {
  return definition.actions
    .filter((action) => action.from.includes(record.status))
    .map((action) => {
      const reasons: string[] = [];
      const blockedBy: BlockReason[] = [];

      if (!actor.permissions.includes(action.permission)) {
        reasons.push(`Requires the permission “${permissionLabel(action.permission)}”.`);
        blockedBy.push("permission");
      } else if (actor.isPlatformAdmin && ADMIN_FORBIDDEN_PERMISSIONS.has(action.permission)) {
        reasons.push("Platform administrators cannot exercise procurement authority.");
        blockedBy.push("admin");
      }

      if (!canSeeOffice(actor, record.officeId)) {
        reasons.push("This record is outside your office scope.");
        blockedBy.push("scope");
      } else if (action.agencyWideOnly?.(record) && actor.scope !== "agency_wide") {
        reasons.push("Only an agency-wide user can take this action on an agency-wide record.");
        blockedBy.push("scope");
      }

      for (const prior of action.forbidSameActorAs ?? []) {
        const conflict = record.history.some((entry) => entry.actionCode === prior && entry.actorId === actor.id);

        if (conflict) {
          reasons.push(`Segregation of duties: you already performed “${actionLabel(definition, prior)}” on this record.`);
          blockedBy.push("sod");
          break;
        }
      }

      const blocked = action.guard?.(record);

      if (blocked) {
        reasons.push(blocked);
        blockedBy.push("gate");
      }

      return {
        action,
        permitted: reasons.length === 0,
        reasons,
        blockedBy,
        stepUp: STEP_UP_PERMISSIONS.has(action.permission) || (action.overridesGate === true && STEP_UP_PERMISSIONS.has("workflow.gate.override")),
      };
    });
}

/** True when the actor holds the permission of at least one action available from the record's status. */
export function canActOn<R extends MockRecord>(definition: WorkflowDef<R>, record: R, actor: ActorContext): boolean {
  return evaluateActions(definition, record, actor).some((availability) => availability.permitted);
}
