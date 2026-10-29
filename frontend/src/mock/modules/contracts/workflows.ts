import { PROCUREMENT_FROM_API } from "@/config/env";
import { compareAmounts } from "@/lib/decimal";
import { formatMoney } from "@/lib/format";
import { supplierById } from "@/mock/directory";
import { SPINE } from "@/mock/spine";
import { getMockState } from "@/mock/store";
import type { DocumentRef } from "@/mock/types";
import { defineWorkflow, type WorkflowActionDef } from "@/mock/workflow";
import { CLOSEOUT_MANUAL } from "./config";
import { allSignaturesDone, closeoutBlockers, counterpartSignaturesDone, latestConflictCheck, milestoneProgress, milestoneTotal, nextNumber, securityValidated } from "./logic";
import type { Award, Contract } from "./types";

/**
 * Award decision (docs/diagrams/03: BAC resolution → conflict check → HoPE
 * approval → NOA) and contract lifecycle (draft → legal review → signature
 * ladder → NTP → implementation → completion → close-out). Guards read other
 * modules' collections defensively; they may be empty in the mock-up.
 */

const RESOLVED_PROTEST = new Set(["resolved", "dismissed", "withdrawn", "denied", "granted", "closed", "decided"]);

function collection(name: string): Array<Record<string, unknown>> {
  return (getMockState().collections[name] ?? []) as Array<Record<string, unknown>>;
}

/** Protest/MR gate (FR-BID-009): an unresolved protest suspends downstream steps. */
export function protestBlocker(activityId: string, ownFlag?: "none" | "pending" | "resolved"): string | null {
  if (ownFlag === "pending") {
    return "An unresolved protest or motion for reconsideration suspends this step until the BAC resolves it.";
  }

  const pending = collection("bidProtests").some(
    (protest) => protest.activityId === activityId && typeof protest.status === "string" && !RESOLVED_PROTEST.has(protest.status),
  );

  if (pending) {
    return "An unresolved protest is recorded against this procurement. Downstream steps stay suspended until it is resolved.";
  }

  const activity = collection("procurementActivities").find((record) => record.id === activityId);

  if (activity?.status === "suspended") {
    return "The procurement activity is suspended. Resume it through the protest resolution first.";
  }

  return null;
}

/** Eligibility at the moment of decision: the Suppliers module may have suspended the company since the recommendation. */
export function supplierBlocker(supplierId: string): string | null {
  const live = collection("suppliers").find((record) => record.id === supplierId);
  const status = (typeof live?.status === "string" ? live.status : undefined) ?? supplierById(supplierId)?.status;

  if (status === "suspended" || status === "blacklisted") {
    return `The recommended supplier is currently ${status}. A suspended or blacklisted supplier cannot receive an award.`;
  }

  return null;
}

export function awardGateBlocker(award: Award): string | null {
  const protest = protestBlocker(award.activityId, award.protest.status);

  if (protest) return protest;

  if (!award.bacResolutionNo) {
    return "The BAC resolution recommending award must be recorded first.";
  }

  const check = latestConflictCheck(award);

  if (!check) {
    return "The Legal Unit must record the conflict-of-interest and beneficial-ownership check before the award can be decided.";
  }

  if (check.conclusion === "conflict_found") {
    return "The latest conflict-of-interest check found an issue. It must be resolved and a new check recorded before approval.";
  }

  const supplier = supplierBlocker(award.supplierId);

  if (supplier) return supplier;

  if (compareAmounts(award.amount, award.abc) > 0) {
    return "The recommended amount exceeds the Approved Budget for the Contract.";
  }

  return null;
}

function nextNoaNumber(): string {
  const existing = [...collection("awards").map((record) => record.noaNo as string | undefined), ...SPINE.map((project) => project.noaNo)];

  return nextNumber("NOA-2026-", existing);
}

function nextNtpNumber(): string {
  const existing = collection("contracts").map((record) => (record.ntp as { number?: string } | null)?.number);

  return nextNumber("NTP-2026-", existing);
}

export const awardWorkflow = defineWorkflow<Award>({
  id: "award.decision",
  name: "Award decision and Notice of Award",
  entityLabel: "Award",
  collection: "awards",
  states: {
    recommended: { label: "Recommended — awaiting HoPE", tone: "info", description: "The BAC resolution recommends award. The HoPE approves or declines; the system only checks the gates." },
    approved: { label: "Approved — NOA pending", tone: "info", description: "The HoPE approved the award. The Notice of Award is issued next." },
    declined: { label: "Not approved", tone: "danger", terminal: true, description: "The HoPE did not approve the award. The BAC follows the applicable alternative outcome; the decision and reason are preserved." },
    noa_issued: { label: "NOA issued", tone: "success", terminal: true, description: "Notice of Award issued. Performance security and contract preparation follow." },
  },
  actions: [
    {
      code: "approve",
      label: "Approve award",
      from: ["recommended"],
      to: "approved",
      permission: "award.decision.approve",
      confirmTitle: "Approve this award?",
      confirmMessage: "You are approving award to the recommended bidder at the calculated amount shown. Your approval is recorded with your name and the time.",
      successMessage: "Award approved. The Notice of Award can now be issued.",
      forbidSameActorAs: ["prepare"],
      guard: awardGateBlocker,
      patch: (_record, context) => ({ approvedAt: context.at, approvedByName: context.actorName }),
      notify: { roleCodes: ["bac_secretariat", "procurement_officer"], title: "Award approved by the HoPE" },
    },
    {
      code: "decline",
      label: "Decline award",
      from: ["recommended"],
      to: "declined",
      permission: "award.decision.decline",
      variant: "danger",
      requiresReason: true,
      reasonLabel: "Reason the award is not approved",
      confirmTitle: "Decline this award recommendation?",
      confirmMessage: "The BAC will be notified and must follow the applicable alternative outcome. The recommendation and your reason are preserved.",
      successMessage: "Award recorded as not approved. The BAC has been notified.",
      forbidSameActorAs: ["prepare"],
      patch: (_record, context) => ({ declinedAt: context.at, declinedByName: context.actorName, declineReason: context.reason }),
      notify: { roleCodes: ["bac_secretariat", "bac_chair"], title: "Award recommendation not approved" },
    },
    {
      code: "issue_noa",
      label: "Issue Notice of Award",
      from: ["approved"],
      to: "noa_issued",
      permission: "award.noa.issue",
      confirmTitle: "Issue the Notice of Award?",
      confirmMessage: PROCUREMENT_FROM_API
        ? "A numbered Notice of Award is generated for the winning bidder. The EPA check is not defined yet (decision register item 1), so the Notice passes it only by your recorded confirmation. Sending it to the supplier is done by staff."
        : "A numbered Notice of Award is generated for the winning bidder. Sending it to the supplier is done by staff and recorded separately.",
      requiresReason: PROCUREMENT_FROM_API,
      reasonLabel: PROCUREMENT_FROM_API ? "EPA confirmation (recorded as the override reason)" : undefined,
      overridesGate: PROCUREMENT_FROM_API,
      successMessage: "Notice of Award issued.",
      guard: (record) => protestBlocker(record.activityId, record.protest.status) ?? supplierBlocker(record.supplierId),
      patch: (_record, context) => ({ noaNo: nextNoaNumber(), noaIssuedAt: context.at, noaIssuedByName: context.actorName }),
      notify: { roleCodes: ["procurement_officer", "bac_secretariat"], title: "Notice of Award issued — prepare the contract" },
    },
  ],
});

function hasContractDraft(contract: Contract): boolean {
  return contract.documents.some((document) => document.kind === "Contract draft" && document.status !== "superseded");
}

/** The delivery or service schedule must price the whole contract before it goes to legal review. */
function milestoneTotalBlocker(contract: Contract): string | null {
  const total = milestoneTotal(contract);

  return compareAmounts(total, contract.amount) === 0
    ? null
    : `The milestone amounts (${formatMoney(total)}) must add up to the contract amount (${formatMoney(contract.amount)}).`;
}

/**
 * Connected mode: the backend has no separate legal-review state (the review is
 * recorded on the draft and moves it to signature), moves the contract to
 * implementing and completed by itself, and records the close-out from the
 * close-out panel. Those sample steps are dropped.
 */
function connectedContractActions(actions: WorkflowActionDef<Contract>[]): WorkflowActionDef<Contract>[] {
  if (!PROCUREMENT_FROM_API) {
    return actions;
  }

  return actions
    .filter((action) => !["submit_legal", "return_draft", "start_implementation", "record_completion", "close_out"].includes(action.code))
    .map((action) =>
      action.code === "clear_legal"
        ? { ...action, label: "Record legal review", from: ["draft"], requiresReason: true, reasonLabel: "Legal review remarks", forbidSameActorAs: undefined, patch: undefined }
        : action,
    );
}

export const contractWorkflow = defineWorkflow<Contract>({
  id: "contract.lifecycle",
  name: "Contract, NTP and implementation",
  entityLabel: "Contract",
  collection: "contracts",
  states: {
    draft: { label: "Draft", tone: "neutral", description: "The Procurement Unit is preparing the contract from the awarded bid and the Notice of Award." },
    legal_review: { label: "Legal review", tone: "info", description: "The Legal Unit is reviewing the contract before it goes to signature." },
    for_signature: { label: "For signature", tone: "info", description: "Cleared by Legal. Signatures are recorded in the configured order; the HoPE's signature completes the ladder." },
    signed: { label: "Signed — NTP pending", tone: "info", description: "All signatures recorded. The HoPE issues the Notice to Proceed once the performance security is validated." },
    ntp_issued: {
      label: "NTP issued",
      tone: "info",
      // The connected system has no NTP receipt step yet (BRHMC question 3.13); the first delivery starts implementation.
      description: PROCUREMENT_FROM_API
        ? "Notice to Proceed issued. Add the milestones and assign the inspector; implementation starts when the first delivery is recorded."
        : "Notice to Proceed issued. Implementation starts once the supplier's receipt of the NTP is recorded.",
    },
    implementing: { label: "Implementing", tone: "info", description: "Deliveries, inspections, acceptance decisions and payment status are recorded against the milestones." },
    completed: { label: "Completed", tone: "success", description: "Every deliverable accepted. Close-out evidence and the supplier rating are being completed." },
    closed: { label: "Closed", tone: "neutral", terminal: true, description: "Contract closed out. The record is read-only and kept for audit." },
  },
  actions: connectedContractActions([
    {
      code: "submit_legal",
      label: "Submit for legal review",
      from: ["draft"],
      to: "legal_review",
      permission: "contract.record.create",
      successMessage: "Contract submitted to the Legal Unit for review.",
      guard: (record) => {
        if (!hasContractDraft(record)) return "Attach the contract draft (document type “Contract draft”) first.";
        if (record.milestones.length === 0) return "Add the delivery or service schedule (milestones) first.";

        return milestoneTotalBlocker(record) ?? protestBlocker(record.activityId);
      },
      notify: { roleCodes: ["legal_officer"], title: "Contract submitted for legal review" },
    },
    {
      code: "return_draft",
      label: "Return for revision",
      from: ["legal_review"],
      to: "draft",
      permission: "contract.review.legal",
      variant: "secondary",
      requiresReason: true,
      reasonLabel: "Legal comments to address",
      successMessage: "Contract returned to the Procurement Unit with your comments.",
      notify: { roleCodes: ["procurement_officer"], title: "Contract returned by the Legal Unit" },
    },
    {
      code: "clear_legal",
      label: "Clear for signature",
      from: ["legal_review"],
      to: "for_signature",
      permission: "contract.review.legal",
      forbidSameActorAs: ["submit_legal"],
      confirmMessage: "You confirm the contract is consistent with the bidding documents, the winning bid and the Notice of Award.",
      successMessage: "Contract cleared for signature.",
      patch: (_record, context) => ({ legalReview: { clearedAt: context.at, clearedByName: context.actorName, notes: "Consistent with the bidding documents, the winning bid and the Notice of Award." } }),
      notify: { roleCodes: ["procurement_officer", "hope"], title: "Contract cleared for signature" },
    },
    {
      code: "sign_hope",
      label: "Sign as HoPE",
      from: ["for_signature"],
      to: "signed",
      permission: "contract.sign",
      confirmTitle: "Record your signature on this contract?",
      confirmMessage: "This is recorded as your in-system approval of the contract. It is not a digital signature; the printed contract carries the wet signatures.",
      successMessage: "Signature recorded. The contract is fully signed.",
      guard: (record) => (counterpartSignaturesDone(record) ? null : "The supplier's and the end-user head's signatures must be recorded first, in the configured order."),
      patch: (record, context) => ({
        signedAt: context.at,
        signatures: record.signatures.map((step) =>
          step.role === "hope" ? { ...step, signedAt: context.at, recordedAt: context.at, recordedByName: context.actorName, capture: "in_system" as const } : step,
        ),
        // Version 1 is the original signed contract; later variations add versions and never overwrite it.
        versions:
          record.versions.length > 0
            ? record.versions
            : [{ version: 1, basis: "Original signed contract", amount: record.amount, completionDate: record.completionDate, effectiveAt: context.at, recordedByName: context.actorName, current: true }],
      }),
      notify: { roleCodes: ["procurement_officer"], title: "Contract signed — Notice to Proceed pending" },
    },
    {
      code: "issue_ntp",
      label: "Issue Notice to Proceed",
      from: ["signed"],
      to: "ntp_issued",
      permission: "contract.ntp.issue",
      confirmTitle: "Issue the Notice to Proceed?",
      confirmMessage: "A numbered NTP is generated. The contract time starts when the supplier's receipt of the NTP is recorded.",
      successMessage: "Notice to Proceed issued.",
      guard: (record) => {
        if (!allSignaturesDone(record)) return "Every signature in the ladder must be recorded before the NTP.";
        if (!securityValidated(record)) return "The performance security must be received and validated before the NTP.";

        return protestBlocker(record.activityId);
      },
      patch: (record, context) => {
        const number = nextNtpNumber();
        const letter: DocumentRef = {
          id: `${record.id}-${number.toLowerCase()}`,
          name: `${number} — Notice to Proceed.pdf`,
          kind: "Notice to Proceed",
          fileType: "pdf",
          sizeKb: 148,
          version: 1,
          status: "approved",
          uploadedAt: context.at,
          uploadedBy: context.actorName,
        };

        return { ntp: { number, issuedAt: context.at, issuedByName: context.actorName, contractDays: record.contractDays }, documents: [...record.documents, letter] };
      },
      notify: { roleCodes: ["procurement_officer", "inspection_officer"], title: "Notice to Proceed issued" },
    },
    {
      code: "start_implementation",
      label: "Start implementation",
      from: ["ntp_issued"],
      to: "implementing",
      permission: "contract.milestone.manage",
      successMessage: "Implementation started. Deliveries can now be recorded.",
      guard: (record) => {
        if (!record.ntp?.receivedAt) return "Record the supplier's receipt of the NTP first — it starts the contract time.";
        if (record.milestones.length === 0) return "Add at least one milestone.";

        return null;
      },
      patch: (record) => ({ startDate: record.ntp?.receivedAt?.slice(0, 10) }),
    },
    {
      code: "record_completion",
      label: "Record completion",
      from: ["implementing"],
      to: "completed",
      permission: "contract.milestone.manage",
      confirmMessage: "Record that every deliverable under this contract has been delivered and accepted.",
      successMessage: "Contract recorded as completed.",
      guard: (record) => {
        const progress = milestoneProgress(record);

        return progress.total > 0 && progress.accepted === progress.total
          ? null
          : `Every milestone needs an accepted deliverable first (${progress.accepted} of ${progress.total} accepted).`;
      },
      patch: (_record, context) => ({ completedAt: context.at }),
      notify: { roleCodes: ["accountant", "procurement_officer"], title: "Contract completed — finalise payment status and close-out" },
    },
    {
      code: "close_out",
      label: "Record close-out",
      from: ["completed"],
      to: "closed",
      permission: "contract.closeout.record",
      confirmMessage: "Closing the contract makes it read-only. Required completion evidence has been checked.",
      successMessage: "Contract closed out.",
      guard: (record) => {
        const blockers = closeoutBlockers(record, CLOSEOUT_MANUAL.map((item) => item.code));

        return blockers.length === 0 ? null : `Close-out evidence incomplete: ${blockers.join("; ")}.`;
      },
      patch: (_record, context) => ({ closedAt: context.at }),
      notify: { roleCodes: ["procurement_officer", "bac_secretariat"], title: "Contract closed out" },
    },
  ]),
});
