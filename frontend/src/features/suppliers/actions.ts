import { routes } from "@/config/routes";
import { formatDateTime } from "@/lib/format";
import { addNotification, addRecord, newId, nowIso, updateRecord, type Actor } from "@/mock/actions";
import { requirementLabel } from "@/mock/modules/suppliers/rules";
import type {
  BidSubmissionRecord,
  Clarification,
  SupplierDocument,
  SupplierFileType,
  SupplierNotice,
  SupplierParticipation,
  SupplierProfile,
} from "@/mock/modules/suppliers/types";
import { getMockState } from "@/mock/store";
import type { HistoryEntry } from "@/mock/types";
import { sha256Hex } from "./hash";

/**
 * Writes for the Suppliers module. Call from event handlers only (they read
 * the real clock). Every write goes through addRecord/updateRecord so it is
 * recorded in the audit trail and, for workflow records, in the history.
 */

function collection<T>(name: string): T[] {
  return (getMockState().collections[name] ?? []) as unknown as T[];
}

export function findProfile(profileId: string): SupplierProfile | undefined {
  return collection<SupplierProfile>("suppliers").find((profile) => profile.id === profileId);
}

export interface NewDocumentInput {
  requirement: string;
  fileName: string;
  fileType: SupplierFileType;
  sizeKb: number;
  referenceNo: string;
  issuedAt: string;
  expiresAt: string | null;
  /** The picked file, uploaded to the backend in connected mode. */
  file?: File;
}

/** Adds a new version for review. Approved versions are never overwritten (docs/07 §9). */
export async function uploadDocumentVersion(profileId: string, input: NewDocumentInput, actor: Actor, via: "portal" | "staff"): Promise<SupplierDocument | null> {
  const profile = findProfile(profileId);

  if (!profile) {
    return null;
  }

  const at = nowIso();
  const version = Math.max(0, ...profile.documents.filter((document) => document.requirement === input.requirement).map((document) => document.version)) + 1;
  const sha256 = await sha256Hex(`${profileId}|${input.requirement}|${version}|${input.fileName}|${input.sizeKb}|${input.referenceNo}|${at}`);
  const document: SupplierDocument = { id: newId("sdoc"), ...input, version, uploadedAt: at, uploadedBy: actor.name, uploadedVia: via, sha256, validation: "pending" };
  const label = requirementLabel(input.requirement);

  updateRecord<SupplierProfile>(
    "suppliers",
    profileId,
    (record) => ({ documents: [...record.documents, document] }),
    actor,
    `Uploaded ${label} (v${version}) for ${profile.number}`,
    {
      historyAction: via === "staff" ? `Uploaded ${label} (v${version}) on behalf of the supplier` : `Uploaded a new version of ${label} (v${version})`,
      auditAction: "suppliers.document.upload",
    },
  );

  if (via === "portal" && ["approved", "suspended", "under_review", "pending"].includes(profile.status)) {
    addNotification({
      title: "Supplier document uploaded for validation",
      body: `${profile.name} uploaded ${label} (v${version}).`,
      href: `${routes.supplier(profileId)}?tab=documents`,
      tone: "info",
      module: "suppliers",
      recipientRoleCodes: ["bac_secretariat"],
    });
  }

  return document;
}

export function validateDocument(profileId: string, documentId: string, outcome: "valid" | "needs_correction", actor: Actor, note?: string): void {
  const profile = findProfile(profileId);
  const target = profile?.documents.find((document) => document.id === documentId);

  if (!profile || !target) {
    return;
  }

  const at = nowIso();
  const label = `${requirementLabel(target.requirement)} (v${target.version})`;
  const summary = outcome === "valid" ? `Validated ${label} — valid` : `Flagged ${label} for correction`;

  updateRecord<SupplierProfile>(
    "suppliers",
    profileId,
    (record) => ({
      documents: record.documents.map((document) =>
        document.id === documentId ? { ...document, validation: outcome, validatedAt: at, validatedBy: actor.name, validationNote: note?.trim() ? note.trim() : undefined } : document,
      ),
    }),
    actor,
    summary,
    { historyAction: summary, reason: outcome === "needs_correction" ? note : undefined, auditAction: "suppliers.document.validate" },
  );
}

export function addSupplierNotice(input: Omit<SupplierNotice, "id" | "sentAt" | "readBy">, actor: Actor): void {
  addRecord<SupplierNotice>("supplierNotices", { ...input, id: newId("snot"), sentAt: nowIso(), readBy: [] }, actor, `Supplier notice sent: ${input.title}`);
}

export function markNoticesRead(noticeIds: string[], supplierId: string, actor: Actor): void {
  for (const noticeId of noticeIds) {
    updateRecord<SupplierNotice>(
      "supplierNotices",
      noticeId,
      (record) => ({ readBy: record.readBy.includes(supplierId) ? record.readBy : [...record.readBy, supplierId] }),
      actor,
      "Notice acknowledged by the supplier",
      { auditAction: "supplierNotices.acknowledged" },
    );
  }
}

function historyOf(actor: Actor, action: string, extra: Partial<HistoryEntry> = {}): HistoryEntry {
  return { id: newId("his"), at: nowIso(), actorId: actor.id, actorName: actor.name, actorRole: actor.roleName, action, ...extra };
}

export function joinOpportunity(input: { supplierId: string; supplierName: string; activityId: string; activityRef: string; activityTitle: string; projectKey: string; negotiated: boolean; actor: Actor }): SupplierParticipation {
  const at = nowIso();
  const record: SupplierParticipation = {
    id: newId("spart"),
    status: "joined",
    officeId: null,
    history: [
      historyOf(input.actor, "Joined the opportunity", {
        actionCode: "join",
        toStatus: "joined",
        note: input.negotiated ? "Request for Quotation received through the supplier portal." : "Bidding documents fee to be recorded by the BAC Secretariat on payment at the BRHMC Cashier.",
      }),
    ],
    createdAt: at,
    updatedAt: at,
    supplierId: input.supplierId,
    activityId: input.activityId,
    activityRef: input.activityRef,
    projectKey: input.projectKey,
    joinedAt: at,
    joinedBy: input.actor.name,
    clarifications: [],
  };

  addRecord<SupplierParticipation>("supplierParticipations", record, input.actor, `Joined ${input.activityRef}`);

  addSupplierNotice(
    {
      kind: "participation",
      audience: "supplier",
      supplierId: input.supplierId,
      activityId: input.activityId,
      reference: input.activityRef,
      title: `You joined ${input.activityRef}`,
      body: input.negotiated
        ? `You can now submit a quotation for ${input.activityTitle}. Bid bulletins and answers to clarifications for this opportunity will appear in your notices.`
        : `You can now submit a sealed bid for ${input.activityTitle}. Pay the bidding documents fee at the BRHMC Cashier; the BAC Secretariat records the official receipt. Bid bulletins will appear in your notices.`,
      tone: "info",
    },
    input.actor,
  );

  addNotification({
    title: `Supplier joined ${input.activityRef}`,
    body: `${input.supplierName} joined ${input.activityTitle}.${input.negotiated ? "" : " Record the bidding documents fee once paid at the Cashier."}`,
    href: routes.activity(input.activityId),
    tone: "info",
    module: "suppliers",
    recipientRoleCodes: ["bac_secretariat"],
  });

  return record;
}

export function askClarification(participation: SupplierParticipation, section: string, question: string, actor: Actor, supplierName: string): void {
  const clarification: Clarification = {
    id: newId("clar"),
    section: section.trim(),
    question: question.trim(),
    askedAt: nowIso(),
    askedBy: actor.name,
    status: "pending",
  };

  updateRecord<SupplierParticipation>(
    "supplierParticipations",
    participation.id,
    (record) => ({ clarifications: [...record.clarifications, clarification] }),
    actor,
    `Clarification requested on ${participation.activityRef}`,
    { historyAction: "Asked a clarification", auditAction: "supplierParticipations.clarification_requested" },
  );

  addNotification({
    title: `Clarification request received — ${participation.activityRef}`,
    body: `${supplierName}: “${clarification.question.length > 140 ? `${clarification.question.slice(0, 137)}…` : clarification.question}”`,
    href: routes.activity(participation.activityId),
    tone: "info",
    module: "suppliers",
    recipientRoleCodes: ["bac_secretariat"],
  });

  addSupplierNotice(
    {
      kind: "clarification",
      audience: "supplier",
      supplierId: participation.supplierId,
      activityId: participation.activityId,
      reference: participation.activityRef,
      title: "Clarification request sent",
      body: `Your question on ${clarification.section} (${participation.activityRef}) was sent to the BAC Secretariat. Answers are published to every prospective bidder without your company's name.`,
      tone: "info",
    },
    actor,
  );
}

export interface SealedBidInput {
  supplierId: string;
  supplierName: string;
  activityId: string;
  activityRef: string;
  participationId: string;
  documents: Array<{ slot: string; name: string; sizeKb: number }>;
  bidSecurity: { form: string; amount: string } | null;
  /** Hashed together with a one-time nonce to make the receipt tamper-evident. Never stored. */
  sealedPayload: string;
  actor: Actor;
}

export interface SealedBidReceipt {
  submissionId: string;
  receiptNo: string;
  receiptHash: string;
  submittedAt: string;
  documentsCount: number;
  bidSecurity: { form: string; amount: string } | null;
  activityId: string;
  activityRef: string;
  supplierName: string;
}

/** Receipt numbers follow the Bidding module: RCPT-<year>-<activity no.>-<sequence>, e.g. RCPT-2026-015-0006. */
function receiptPrefix(activityId: string): string {
  return `RCPT-${activityId.replace(/^act-/, "")}-`;
}

function sequenceOf(receiptNo: string | undefined, prefix: string): number {
  if (!receiptNo?.startsWith(prefix)) {
    return 0;
  }

  const sequence = Number(receiptNo.slice(prefix.length));

  return Number.isInteger(sequence) ? sequence : 0;
}

/**
 * Records a sealed bid in the Bidding module's bidSubmissions collection. Only
 * metadata is stored — the amount entered in the wizard never leaves the form.
 */
export async function submitSealedBid(input: SealedBidInput): Promise<SealedBidReceipt> {
  const submissions = collection<BidSubmissionRecord>("bidSubmissions");
  const participations = collection<SupplierParticipation>("supplierParticipations");
  const prefix = receiptPrefix(input.activityId);
  const used = [
    ...submissions.filter((submission) => submission.activityId === input.activityId).map((submission) => sequenceOf(submission.receiptNo, prefix)),
    ...participations.filter((participation) => participation.activityId === input.activityId).map((participation) => sequenceOf(participation.receiptNo, prefix)),
  ];
  const receiptNo = `${prefix}${String(Math.max(0, ...used) + 1).padStart(4, "0")}`;
  const submittedAt = nowIso();
  const submissionId = newId("bid");
  const receiptHash = await sha256Hex(
    JSON.stringify({
      activityId: input.activityId,
      supplierId: input.supplierId,
      receiptNo,
      submittedAt,
      documents: input.documents,
      bidSecurity: input.bidSecurity,
      sealed: input.sealedPayload,
      nonce: newId("nonce"),
    }),
  );

  const record: BidSubmissionRecord = {
    id: submissionId,
    status: "submitted",
    officeId: null,
    history: [historyOf(input.actor, "Sealed bid submitted through the supplier portal", { actionCode: "submit", toStatus: "submitted", note: `Receipt ${receiptNo}.` })],
    createdAt: submittedAt,
    updatedAt: submittedAt,
    activityId: input.activityId,
    activityRef: input.activityRef,
    supplierId: input.supplierId,
    submittedAt,
    receiptNo,
    receiptHash,
    bidSecurity: input.bidSecurity,
    sealed: true,
    documentsCount: input.documents.length,
  };

  addRecord<BidSubmissionRecord>("bidSubmissions", record, input.actor, `Sealed bid received: ${receiptNo}`);

  updateRecord<SupplierParticipation>(
    "supplierParticipations",
    input.participationId,
    { status: "submitted", submittedAt, receiptNo, receiptHash, submissionId },
    input.actor,
    `Sealed bid submitted: ${receiptNo}`,
    { historyAction: `Sealed bid submitted — receipt ${receiptNo}` },
  );

  addSupplierNotice(
    {
      kind: "receipt",
      audience: "supplier",
      supplierId: input.supplierId,
      activityId: input.activityId,
      reference: receiptNo,
      title: `Bid receipt ${receiptNo}`,
      body: `Your sealed bid for ${input.activityRef} was received on ${formatDateTime(submittedAt)}. Keep the receipt hash ${receiptHash.slice(0, 16)}… for your records.`,
      tone: "success",
    },
    input.actor,
  );

  addNotification({
    title: `Sealed bid received — ${input.activityRef}`,
    body: `${input.supplierName} submitted a sealed bid on ${formatDateTime(submittedAt)} (receipt ${receiptNo}). Contents stay sealed until the authorised opening.`,
    href: routes.bidOpening(input.activityId),
    tone: "info",
    module: "suppliers",
    recipientRoleCodes: ["bac_secretariat"],
  });

  return {
    submissionId,
    receiptNo,
    receiptHash,
    submittedAt,
    documentsCount: input.documents.length,
    bidSecurity: input.bidSecurity,
    activityId: input.activityId,
    activityRef: input.activityRef,
    supplierName: input.supplierName,
  };
}

/** A bidder may withdraw a sealed bid before the deadline; it is returned unopened. */
export function withdrawSealedBid(submission: BidSubmissionRecord, participation: SupplierParticipation | undefined, reason: string, actor: Actor, supplierName: string): void {
  updateRecord<BidSubmissionRecord>("bidSubmissions", submission.id, { status: "withdrawn", withdrawnAt: nowIso(), remarks: reason }, actor, `Sealed bid withdrawn: ${submission.receiptNo}`, {
    historyAction: "Bid withdrawn by the supplier before the deadline; returned unopened",
    reason,
  });

  addSupplierNotice(
    {
      kind: "participation",
      audience: "supplier",
      supplierId: submission.supplierId,
      activityId: submission.activityId,
      reference: submission.receiptNo,
      title: `Bid withdrawal recorded — ${submission.activityRef ?? submission.activityId}`,
      body: `Sealed bid ${submission.receiptNo} was withdrawn before the deadline and will be returned unopened. You may submit a new bid until the deadline.`,
      tone: "neutral",
    },
    actor,
  );

  if (participation) {
    updateRecord<SupplierParticipation>(
      "supplierParticipations",
      participation.id,
      { status: "joined", submissionId: undefined, submittedAt: undefined, receiptNo: undefined, receiptHash: undefined },
      actor,
      `Sealed bid withdrawn: ${submission.receiptNo}`,
      { historyAction: `Withdrew sealed bid ${submission.receiptNo}`, reason },
    );
  }

  addNotification({
    title: `Sealed bid withdrawn — ${submission.activityRef ?? submission.activityId}`,
    body: `${supplierName} withdrew sealed bid ${submission.receiptNo} before the deadline. It will be returned unopened.`,
    href: routes.bidOpening(submission.activityId),
    tone: "neutral",
    module: "suppliers",
    recipientRoleCodes: ["bac_secretariat"],
  });
}
