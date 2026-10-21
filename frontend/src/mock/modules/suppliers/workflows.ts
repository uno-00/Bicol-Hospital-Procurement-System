import { PROCUREMENT_FROM_API } from "@/config/env";
import { defineWorkflow, type WorkflowStateDef } from "@/mock/workflow";
import { approvalBlocker, BLACKLIST_PERIOD_DAYS, liftBlacklistBlocker, reinstatementBlocker, resubmitBlocker } from "./rules";
import type { ParticipationStatus, SupplierParticipation, SupplierProfile } from "./types";

/**
 * Two workflows act on the same supplier record (docs/diagrams/04):
 * registration review by the BAC Secretariat, and the account-level
 * eligibility standing (suspension, blacklisting, reinstatement).
 */

export const SUPPLIER_STATES: Record<string, WorkflowStateDef> = {
  registering: { label: "Registering", tone: "neutral", description: "The supplier account exists and the registration has not been submitted yet." },
  pending: { label: "Pending review", tone: "info", description: "Registration submitted. Waiting for the BAC Secretariat to start the review." },
  under_review: { label: "Under review", tone: "info", description: "The BAC Secretariat is checking the company details and validating each required document." },
  returned: { label: "Returned for correction", tone: "warning", description: "Sent back with reasons. The supplier corrects the flagged items and resubmits from the portal." },
  rejected: { label: "Rejected", tone: "danger", terminal: true, description: "Registration refused with a recorded reason. The company may apply again with a new registration." },
  approved: { label: "Approved", tone: "success", description: "Registered and in good standing. Each opportunity still applies its own eligibility check." },
  suspended: { label: "Suspended", tone: "danger", description: "Cannot join opportunities or submit bids until reinstated by the BAC Secretariat." },
  blacklisted: { label: "Blacklisted", tone: "danger", description: "Barred from BRHMC procurement for the blacklisting period." },
};

function plusDays(timestamp: string, days: number): string {
  const target = new Date(Date.parse(timestamp) + days * 86_400_000);

  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(target);
}

export const supplierRegistrationWorkflow = defineWorkflow<SupplierProfile>({
  id: "suppliers.registration",
  name: "Supplier registration review",
  entityLabel: "Supplier registration",
  collection: "suppliers",
  states: SUPPLIER_STATES,
  actions: [
    {
      code: "start_review",
      label: "Start review",
      from: ["pending"],
      to: "under_review",
      permission: "supplier.registration.review",
      confirmTitle: "Start reviewing this registration?",
      confirmMessage: "The supplier will see that the review has started. Validate each document on the Documents tab, then approve, return or reject the registration.",
      successMessage: "Review started. Validate each document, then decide on the registration.",
      patch: (_record, context) => ({ reviewStartedAt: context.at }),
    },
    {
      code: "approve",
      label: "Approve registration",
      from: ["under_review"],
      to: "approved",
      permission: "supplier.registration.approve",
      confirmTitle: "Approve this supplier registration?",
      confirmMessage:
        "The company becomes an approved supplier and may join opportunities and submit bids. Approval is not automatic eligibility for any procurement — each opportunity still applies its own eligibility check.",
      successMessage: "Registration approved. The supplier has been notified in the portal.",
      guard: approvalBlocker,
      patch: (_record, context) => ({ approvedAt: context.at, returnReason: undefined, decisionReason: undefined }),
      notify: { roleCodes: ["bac_chair", "procurement_officer"], title: "Supplier registration approved" },
    },
    {
      code: "return",
      label: "Return for correction",
      from: ["under_review"],
      to: "returned",
      permission: "supplier.registration.return",
      variant: "secondary",
      requiresReason: true,
      reasonLabel: "Items the supplier must correct",
      confirmTitle: "Return the registration for correction?",
      confirmMessage: "List every item to correct. The supplier sees your reasons in the portal and resubmits. Previous document versions stay on record.",
      successMessage: "Registration returned. The supplier has been notified.",
      patch: (_record, context) => ({ returnReason: context.reason, returnedAt: context.at }),
    },
    {
      code: "reject",
      label: "Reject registration",
      from: ["under_review"],
      to: "rejected",
      permission: "supplier.registration.reject",
      variant: "danger",
      requiresReason: true,
      reasonLabel: "Grounds for rejection",
      confirmTitle: "Reject this registration?",
      confirmMessage: "Rejection closes this registration. The company may apply again with a new registration.",
      successMessage: "Registration rejected and the reason recorded.",
      patch: (_record, context) => ({ decisionReason: context.reason, rejectedAt: context.at }),
    },
    {
      code: "resubmit",
      label: "Resubmit registration",
      from: ["returned"],
      to: "pending",
      permission: "portal.profile.manage",
      confirmTitle: "Resubmit your registration?",
      confirmMessage: "Your corrected registration goes back to the BAC Secretariat for review. You can still update documents while it waits.",
      successMessage: "Registration resubmitted to the BAC Secretariat.",
      guard: resubmitBlocker,
      patch: (_record, context) => ({ resubmittedAt: context.at }),
      notify: { roleCodes: ["bac_secretariat"], title: "Supplier registration resubmitted" },
    },
  ],
});

export const supplierEligibilityWorkflow = defineWorkflow<SupplierProfile>({
  id: "suppliers.eligibility",
  name: "Supplier eligibility standing",
  entityLabel: "Supplier eligibility",
  collection: "suppliers",
  states: SUPPLIER_STATES,
  actions: [
    {
      code: "suspend",
      label: "Suspend supplier",
      from: ["approved"],
      to: "suspended",
      permission: "supplier.eligibility.manage",
      variant: "danger",
      requiresReason: true,
      reasonLabel: "Grounds for suspension",
      confirmTitle: "Suspend this supplier?",
      confirmMessage: "The supplier cannot join opportunities or submit bids while suspended. Bids already submitted are handled by the BAC under the bidding rules.",
      successMessage: "Supplier suspended and the reason recorded.",
      patch: (_record, context) => ({ suspendedAt: context.at, decisionReason: context.reason }),
      notify: { roleCodes: ["bac_chair", "procurement_officer", "hope"], title: "Supplier suspended" },
    },
    {
      code: "blacklist",
      label: "Record blacklisting",
      from: ["approved", "suspended"],
      to: "blacklisted",
      permission: "supplier.eligibility.manage",
      variant: "danger",
      requiresReason: true,
      reasonLabel: "Grounds, BAC resolution and HoPE approval reference",
      confirmTitle: "Record the blacklisting of this supplier?",
      // Connected mode sets no period: the blacklisting procedure and its length are open (questions A10).
      confirmMessage: PROCUREMENT_FROM_API
        ? "Record a blacklisting decided by the Head of Procuring Entity on the BAC's recommendation. No period is set by the system; the procedure is still to be confirmed by BRHMC (A10)."
        : `Record a blacklisting decided by the Head of Procuring Entity on the BAC's recommendation. The period is set to ${BLACKLIST_PERIOD_DAYS} days — pending validation by BRHMC (A10).`,
      successMessage: "Blacklisting recorded. The supplier is barred from participating.",
      patch: (_record, context) => ({ blacklistedAt: context.at, decisionReason: context.reason, blacklistUntil: PROCUREMENT_FROM_API ? undefined : plusDays(context.at, BLACKLIST_PERIOD_DAYS) }),
      notify: { roleCodes: ["bac_chair", "procurement_officer", "hope", "legal_officer"], title: "Supplier blacklisted" },
    },
    {
      code: "reinstate",
      label: "Reinstate supplier",
      from: ["suspended"],
      to: "approved",
      permission: "supplier.eligibility.manage",
      requiresReason: true,
      reasonLabel: "Basis for reinstatement",
      confirmTitle: "Reinstate this supplier?",
      confirmMessage: "The supplier regains full portal access and may join opportunities again.",
      successMessage: "Supplier reinstated.",
      guard: reinstatementBlocker,
      patch: () => ({ suspendedAt: undefined, decisionReason: undefined }),
      notify: { roleCodes: ["bac_chair", "procurement_officer"], title: "Supplier reinstated" },
    },
    {
      code: "lift_blacklist",
      label: "Lift blacklisting",
      from: ["blacklisted"],
      to: "approved",
      permission: "supplier.eligibility.manage",
      requiresReason: true,
      reasonLabel: "Basis for lifting the blacklisting",
      confirmTitle: "Lift the blacklisting?",
      successMessage: "Blacklisting lifted. The supplier is back in good standing.",
      guard: liftBlacklistBlocker,
      patch: () => ({ blacklistedAt: undefined, blacklistUntil: undefined, decisionReason: undefined }),
      notify: { roleCodes: ["bac_chair", "procurement_officer", "hope"], title: "Supplier blacklisting lifted" },
    },
  ],
});

/** Procurement-specific participation (docs/05 supplier_participations). */
export const PARTICIPATION_STATES: Record<ParticipationStatus, WorkflowStateDef> = {
  joined: { label: "Joined", tone: "info", description: "The supplier obtained the bidding documents and may submit a sealed bid before the deadline." },
  submitted: { label: "Bid submitted — sealed", tone: "info", description: "A sealed bid was received with a receipt. Its contents stay unreadable until the authorised opening." },
  opened: { label: "Bid opened", tone: "info", description: "The bid was opened at the authorised opening and is being evaluated." },
  awarded: { label: "Awarded", tone: "success", terminal: true, description: "A Notice of Award was issued to the supplier." },
  not_awarded: { label: "Not awarded", tone: "neutral", terminal: true, description: "The contract was awarded to another bidder." },
  disqualified: { label: "Disqualified", tone: "danger", terminal: true, description: "Disqualified at evaluation or post-qualification, with the reason recorded." },
  withdrawn: { label: "Withdrawn", tone: "neutral", terminal: true, description: "The supplier withdrew from the opportunity before the deadline." },
  lapsed: { label: "No bid submitted", tone: "neutral", terminal: true, description: "The deadline passed without a bid from the supplier." },
};

/**
 * Participation status is driven by the supplier (join, submit, withdraw) and
 * by the opening and evaluation — there are no staff actions on the record.
 */
export const supplierParticipationWorkflow = defineWorkflow<SupplierParticipation>({
  id: "suppliers.participation",
  name: "Supplier participation",
  entityLabel: "Supplier participation",
  collection: "supplierParticipations",
  states: PARTICIPATION_STATES,
  actions: [],
});

/**
 * Registration actions staff can take (the resubmit step belongs to the supplier in the portal).
 * In connected mode a submitted registration is already under review, so there is no "start review" step.
 */
export const staffRegistrationWorkflow = {
  ...supplierRegistrationWorkflow,
  actions: supplierRegistrationWorkflow.actions.filter((action) => !action.permission.startsWith("portal.") && !(PROCUREMENT_FROM_API && action.code === "start_review")),
};

export const ELIGIBILITY_ACTION_CODES = new Set(supplierEligibilityWorkflow.actions.map((action) => action.code));
