import { DEMO_TODAY } from "@/mock/clock";
import { defineWorkflow } from "@/mock/workflow";
import type { PolicyDraft, UserAccount } from "./types";

/**
 * Staff account lifecycle. Account status is never edited directly: it moves
 * only through these actions, each recorded in the account history and the
 * audit trail (docs/07 §4.1 — account changes are auditable).
 */
export const userAccountWorkflow = defineWorkflow<UserAccount>({
  id: "admin.userAccount",
  name: "Staff account lifecycle",
  entityLabel: "User account",
  collection: "userAccounts",
  states: {
    invited: { label: "Invitation sent", tone: "info", description: "The account exists but the person has not completed first sign-in." },
    active: { label: "Active", tone: "success", description: "The person can sign in and act within their roles and office scope." },
    locked: { label: "Locked", tone: "warning", description: "Sign-in is blocked — repeated failed attempts or a security hold — until an administrator unlocks it." },
    disabled: { label: "Disabled", tone: "danger", description: "The person can no longer sign in. Their records, approvals and history are kept permanently; role assignments stop applying." },
  },
  actions: [
    {
      code: "lock",
      label: "Lock account",
      from: ["active"],
      to: "locked",
      permission: "identity.user.disable",
      variant: "secondary",
      requiresReason: true,
      reasonLabel: "Reason for the security hold",
      confirmTitle: "Lock this account?",
      confirmMessage: "The person is signed out and cannot sign in until an administrator unlocks the account. Work assigned to them stays where it is.",
      successMessage: "Account locked",
      patch: (_record, context) => ({ lockedAt: context.at, lockReason: context.reason }),
    },
    {
      code: "unlock",
      label: "Unlock account",
      from: ["locked"],
      to: "active",
      permission: "identity.user.update",
      requiresReason: true,
      reasonLabel: "How was the person’s identity confirmed?",
      confirmTitle: "Unlock this account?",
      confirmMessage: "Only unlock after confirming the request came from the account holder (in person or through their division head).",
      successMessage: "Account unlocked",
      patch: () => ({ lockedAt: undefined, lockReason: undefined }),
    },
    {
      code: "disable",
      label: "Disable account",
      from: ["invited", "active", "locked"],
      to: "disabled",
      permission: "identity.user.disable",
      variant: "danger",
      requiresReason: true,
      reasonLabel: "Reason (retirement, transfer, separation, security)",
      confirmTitle: "Disable this account?",
      confirmMessage: "The person will no longer be able to sign in. Nothing they recorded is deleted, and their role assignments stay on record but stop applying.",
      successMessage: "Account disabled",
      patch: (_record, context) => ({ disabledAt: context.at, disabledReason: context.reason }),
    },
    {
      code: "reactivate",
      label: "Re-enable account",
      from: ["disabled"],
      to: "active",
      permission: "identity.user.update",
      requiresReason: true,
      reasonLabel: "Reason and supporting HR reference",
      confirmTitle: "Re-enable this account?",
      confirmMessage: "Role assignments that are still within their effective dates apply again. Review them before confirming.",
      successMessage: "Account re-enabled",
      patch: () => ({ disabledAt: undefined, disabledReason: undefined }),
    },
  ],
});

/** Business gate for activating a policy draft. Returns why activation is blocked, or null. */
export function policyDraftBlocker(draft: PolicyDraft): string | null {
  if (draft.legalSource.trim() === "") {
    return "Enter the legal source before activating. A version pending validation keeps the wording “To be confirmed by BRHMC and Legal”.";
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.effectiveFrom)) {
    return "Set the effective date before activating.";
  }

  if (draft.effectiveFrom < DEMO_TODAY) {
    return "The effective date is in the past. A policy version never takes effect retroactively — choose today or a later date.";
  }

  if (draft.rules.length === 0) {
    return "The draft has no rules.";
  }

  const empty = draft.rules.find((rule) => rule.value.trim() === "");

  if (empty) {
    return `The rule “${empty.label}” has no value yet.`;
  }

  if (draft.validation === "validated" && !draft.validationEvidence?.trim()) {
    return "A version marked as validated needs the validation evidence (for example, a Legal opinion reference).";
  }

  return null;
}

/**
 * Policy version activation (docs/workarounds: replace a version pending
 * validation by a new version; the old version is superseded, never overwritten).
 */
export const policyDraftWorkflow = defineWorkflow<PolicyDraft>({
  id: "admin.policyVersion",
  name: "Policy version activation",
  entityLabel: "Policy draft version",
  collection: "policyDrafts",
  states: {
    draft: { label: "Draft", tone: "neutral", description: "Prepared but not in force. Rules and details can still be edited." },
    activated: { label: "Activated", tone: "success", terminal: true, description: "Became a policy version from its effective date. The previous version is kept as superseded." },
    discarded: { label: "Discarded", tone: "neutral", terminal: true, description: "Withdrawn without taking effect. Kept on record with the reason." },
  },
  actions: [
    {
      code: "activate",
      label: "Activate version",
      from: ["draft"],
      to: "activated",
      permission: "policy.version.activate",
      guard: policyDraftBlocker,
      confirmTitle: "Activate this policy version?",
      confirmMessage:
        "The version in force is superseded from the new effective date — it is kept, never overwritten. Records already in progress keep the rules that applied when they were decided.",
      successMessage: "Policy version activated",
      patch: (_draft, context) => ({ activatedAt: context.at }),
    },
    {
      code: "discard",
      label: "Discard draft",
      from: ["draft"],
      to: "discarded",
      permission: "policy.policy.manage",
      variant: "secondary",
      requiresReason: true,
      confirmTitle: "Discard this draft?",
      confirmMessage: "The draft never takes effect. It stays on record with your reason.",
      successMessage: "Draft discarded",
      patch: (_draft, context) => ({ discardedReason: context.reason }),
    },
  ],
});

/** Every workflow the Administration module defines (for the workflow catalogue). */
export const ADMIN_WORKFLOWS = [
  { workflow: userAccountWorkflow, moduleLabel: "Administration", entityLabel: "User account" },
  { workflow: policyDraftWorkflow, moduleLabel: "Administration", entityLabel: "Policy draft version" },
];
