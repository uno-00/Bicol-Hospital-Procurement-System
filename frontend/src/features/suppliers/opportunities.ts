"use client";

import { useMemo } from "react";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { DEMO_NOW, daysFromToday, toDate } from "@/mock/clock";
import { supplierName } from "@/mock/directory";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { usePortalBackend } from "@/lib/api/portal-sync";
import { useCollection } from "@/mock/hooks";
import { opportunityDetailFor, PUBLISHED_OPPORTUNITY_KEYS, type BidBulletin, type OpportunityDetail, type PublishedClarification } from "@/mock/modules/suppliers/opportunities";
import { biddingDocumentsFee } from "@/mock/modules/suppliers/rules";
import type { BidSubmissionRecord, SupplierParticipation } from "@/mock/modules/suppliers/types";
import { SPINE, STAGES, type ActivityStage, type SpineProject } from "@/mock/spine";
import type { DocumentRef, DocumentStatus, Tone } from "@/mock/types";

/**
 * Opportunities shown in the supplier portal and on the public page. The live
 * activity comes from the Procurement module's procurementActivities collection
 * (read defensively — it may be absent or partial); SPINE and the published
 * opportunity details fill anything the activity record does not carry.
 */

export type OpportunityPhase = "open" | "on_hold" | "closed" | "awarded" | "failed";

export interface Opportunity {
  key: string;
  /** The SPINE project, for FY 2026 activities on the traceability spine. */
  project?: SpineProject;
  detail: OpportunityDetail;
  activityId: string;
  reference: string;
  title: string;
  category: string;
  abc: string;
  modeLabel: string;
  negotiated: boolean;
  stage: ActivityStage;
  postedAt?: string;
  preBidAt?: string;
  deadline?: string;
  openingAt?: string;
  statusLabel: string;
  statusTone: Tone;
  phase: OpportunityPhase;
  /** Suppliers may join (obtain the bidding documents): posted or receiving, before the deadline. */
  joinable: boolean;
  /** Sealed bid intake is open: receiving, before the deadline. */
  acceptingBids: boolean;
  deadlinePassed: boolean;
  docsFee: string;
  resultSummary?: string;
  /** Reason recorded when the activity was suspended or cancelled. */
  holdReason?: string;
  /** Published documents only: Invitation to Bid, bidding documents, bid bulletins. */
  documents: DocumentRef[];
  /** PhilGEPS reference of the posting, as recorded by staff. */
  philgepsRef?: string;
}

/** Stages in which the opportunity is published and suppliers may still join. */
const JOINABLE_STAGES: ActivityStage[] = ["posted", "receiving"];

/** Stages of an activity that has been published at some point. */
const PUBLIC_STAGES = new Set<ActivityStage>([
  "posted",
  "receiving",
  "opened",
  "evaluating",
  "post_qualifying",
  "recommended",
  "hope_approved",
  "noa_issued",
  "contracted",
  "ntp_issued",
  "closed",
  "failed",
  "suspended",
  "cancelled",
]);

/** Closed activities posted within this many days stay listed as "recently closed". */
const RECENT_WINDOW_DAYS = 120;

const PUBLIC_DOCUMENT_KINDS = new Set(["Invitation to Bid", "Bidding documents", "Request for Quotation", "Bid bulletin"]);

const DOCUMENT_STATUSES = new Set<DocumentStatus>(["approved", "pending_review", "draft", "superseded", "quarantined", "rejected"]);

const FILE_TYPES = new Set<DocumentRef["fileType"]>(["pdf", "docx", "xlsx", "jpg", "png"]);

function isStage(value: unknown): value is ActivityStage {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(STAGES, value);
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

function records(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value) ? value.filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null) : [];
}

function present<T>(value: T | null): value is T {
  return value !== null;
}

/** True when the timestamp is at or before the system clock. */
export function isPastDemoNow(value: string | undefined): boolean {
  return value ? toDate(value).getTime() <= DEMO_NOW.getTime() : false;
}

/* ------------------------------------------------------------------------ */
/* Live activity (Procurement module)                                        */
/* ------------------------------------------------------------------------ */

export interface LiveActivity {
  id: string;
  status?: ActivityStage;
  referenceNo?: string;
  title?: string;
  abc?: string;
  category?: string;
  modeCode?: string;
  modeLabel?: string;
  description?: string;
  deliveryPeriod?: string;
  postedAt?: string;
  bidDeadline?: string;
  openingAt?: string;
  preBidAt?: string;
  philgepsRef?: string;
  suspendReason?: string;
  cancelReason?: string;
  bulletins: BidBulletin[];
  clarifications: PublishedClarification[];
  documents: DocumentRef[];
}

function toBulletin(raw: Record<string, unknown>, index: number): BidBulletin | null {
  const issuedAt = text(raw.issuedAt);
  const subject = text(raw.subject);

  if (!issuedAt || !subject) {
    return null;
  }

  const sequence = typeof raw.sequence === "number" ? raw.sequence : index + 1;
  const changes = (text(raw.content) ?? "")
    .split("\n")
    .map((line) => line.replace(/^\s*\d+[.)]\s*/, "").trim())
    .filter(Boolean);
  const from = text(raw.previousDeadline);
  const to = text(raw.newDeadline);
  const reason = text(raw.deadlineReason);

  return {
    id: text(raw.id) ?? `bulletin-${sequence}`,
    number: `Bid Bulletin No. ${sequence}`,
    reference: text(raw.number),
    issuedAt,
    title: subject,
    summary: raw.material === true ? `Material amendment.${reason ? ` ${reason}` : ""}` : "Supplemental bulletin. The deadline is unchanged.",
    changes,
    deadlineChange: from && to ? { from, to } : undefined,
  };
}

/** Answered clarifications are published to every prospective bidder — without the name of whoever asked. */
function toPublishedClarification(raw: Record<string, unknown>): PublishedClarification | null {
  const question = text(raw.question);
  const answer = text(raw.answer);

  if (raw.status !== "answered" || !question || !answer) {
    return null;
  }

  return { id: text(raw.id) ?? question.slice(0, 32), question, answer, bulletinRef: text(raw.bulletinNumber), answeredAt: text(raw.answeredAt) };
}

function toPublicDocument(raw: Record<string, unknown>): DocumentRef | null {
  const id = text(raw.id);
  const name = text(raw.name);
  const kind = text(raw.kind);
  const uploadedAt = text(raw.uploadedAt);
  const status = (text(raw.status) ?? "approved") as DocumentStatus;
  const fileType = (text(raw.fileType) ?? "pdf") as DocumentRef["fileType"];

  if (!id || !name || !kind || !uploadedAt || !PUBLIC_DOCUMENT_KINDS.has(kind) || status !== "approved" || !DOCUMENT_STATUSES.has(status) || !FILE_TYPES.has(fileType)) {
    return null;
  }

  return {
    id,
    name,
    kind,
    fileType,
    sizeKb: typeof raw.sizeKb === "number" ? raw.sizeKb : 0,
    version: typeof raw.version === "number" ? raw.version : 1,
    status,
    uploadedAt,
    uploadedBy: "BAC Secretariat",
  };
}

function readLive(raw: Record<string, unknown>): LiveActivity | null {
  const id = text(raw.id);

  if (!id) {
    return null;
  }

  const prebid = records(raw.calendar).find((event) => event.type === "prebid" && event.status !== "cancelled");
  const postings = records(raw.postings);

  return {
    id,
    status: isStage(raw.status) ? raw.status : undefined,
    referenceNo: text(raw.referenceNo),
    title: text(raw.title),
    abc: text(raw.abc),
    category: text(raw.category),
    modeCode: text(raw.modeCode),
    modeLabel: text(raw.modeLabel),
    description: text(raw.description),
    deliveryPeriod: text(raw.deliveryPeriod),
    postedAt: text(raw.postedAt) ?? text(postings[0]?.postedOn),
    bidDeadline: text(raw.bidDeadline),
    openingAt: text(raw.openingAt),
    preBidAt: text(prebid?.plannedAt),
    philgepsRef: text(raw.philgepsRef),
    suspendReason: text(raw.suspendReason),
    cancelReason: text(raw.cancelReason),
    bulletins: records(raw.bulletins)
      .map(toBulletin)
      .filter(present)
      .sort((a, b) => a.issuedAt.localeCompare(b.issuedAt)),
    clarifications: records(raw.clarifications).map(toPublishedClarification).filter(present),
    documents: records(raw.documents).map(toPublicDocument).filter(present),
  };
}

/** Live activity records by id, from the Procurement module (empty when that module has no data). */
export function useLiveActivities(): Map<string, LiveActivity> {
  usePortalBackend();
  // With the backend, the portal and the public pages read what is published (the same for everyone).
  const activities = useCollection<Record<string, unknown>>(PROCUREMENT_FROM_API ? "portalOpportunities" : "procurementActivities");

  return useMemo(() => {
    const live = new Map<string, LiveActivity>();

    for (const raw of activities) {
      if (raw && typeof raw === "object") {
        const activity = readLive(raw);

        if (activity) {
          live.set(activity.id, activity);
        }
      }
    }

    return live;
  }, [activities]);
}

/** Live stage per activity id from the Procurement module, when present. */
export function useActivityStages(): Map<string, ActivityStage> {
  const live = useLiveActivities();

  return useMemo(() => {
    const stages = new Map<string, ActivityStage>();

    live.forEach((activity) => {
      if (activity.status) {
        stages.set(activity.id, activity.status);
      }
    });

    return stages;
  }, [live]);
}

/* ------------------------------------------------------------------------ */
/* Opportunity                                                                */
/* ------------------------------------------------------------------------ */

function statusFor(stage: ActivityStage, deadlinePassed: boolean): { label: string; tone: Tone; phase: OpportunityPhase } {
  switch (stage) {
    case "posted":
      return deadlinePassed ? { label: "Closed — awaiting opening", tone: "info", phase: "closed" } : { label: "Open — bidding documents available", tone: "info", phase: "open" };
    case "receiving":
      return deadlinePassed ? { label: "Closed — awaiting opening", tone: "info", phase: "closed" } : { label: "Open — accepting bids", tone: "info", phase: "open" };
    case "opened":
    case "evaluating":
    case "post_qualifying":
      return { label: "Closed — under evaluation", tone: "info", phase: "closed" };
    case "recommended":
    case "hope_approved":
      return { label: "Closed — award under review", tone: "info", phase: "closed" };
    case "noa_issued":
    case "contracted":
    case "ntp_issued":
      return { label: "Awarded", tone: "success", phase: "awarded" };
    case "closed":
      return { label: "Completed", tone: "success", phase: "awarded" };
    case "failed":
      return { label: "Failed — no award", tone: "danger", phase: "failed" };
    case "cancelled":
      return { label: "Cancelled", tone: "danger", phase: "failed" };
    case "suspended":
      return { label: "Suspended — on hold", tone: "danger", phase: "on_hold" };
    default:
      return { label: "Not yet open", tone: "neutral", phase: "closed" };
  }
}

function resultFor(project: SpineProject | undefined, stage: ActivityStage, openingAt: string | undefined, holdReason: string | undefined): string | undefined {
  if (["noa_issued", "contracted", "ntp_issued", "closed"].includes(stage)) {
    return project?.supplierId
      ? `Awarded to ${supplierName(project.supplierId)} for ${formatMoney(project.contractAmount ?? project.abc)}${project.noaNo ? ` (${project.noaNo})` : ""}.`
      : "Awarded. The Notice of Award is posted by the BAC Secretariat.";
  }

  if (stage === "failed") {
    return "Declared a failed procurement. A new procurement will be announced.";
  }

  if (stage === "cancelled") {
    return holdReason ? `Cancelled. ${holdReason}` : "Cancelled by the Head of Procuring Entity.";
  }

  if (stage === "suspended") {
    return holdReason ?? "Suspended by the BAC. A bid bulletin will announce when proceedings resume.";
  }

  if (stage === "recommended" || stage === "hope_approved") {
    return "The BAC has recommended an award; it awaits the decision of the Head of Procuring Entity.";
  }

  if (["opened", "evaluating", "post_qualifying"].includes(stage)) {
    return openingAt ? `Bids opened on ${formatDate(openingAt)}. Evaluation is under way.` : "Evaluation is under way.";
  }

  return undefined;
}

interface OpportunityInput {
  key: string;
  project?: SpineProject;
  detail: OpportunityDetail;
  activityId: string;
  reference: string;
  title: string;
  category: string;
  abc: string;
  modeCode?: string;
  modeLabel?: string;
  stage: ActivityStage;
  postedAt?: string;
  deadline?: string;
  openingAt?: string;
  holdReason?: string;
  documents: DocumentRef[];
  philgepsRef?: string;
}

function assemble(input: OpportunityInput): Opportunity {
  const deadlinePassed = isPastDemoNow(input.deadline);
  const status = statusFor(input.stage, deadlinePassed);
  const negotiated = input.modeCode === "small_value";

  return {
    key: input.key,
    project: input.project,
    detail: input.detail,
    activityId: input.activityId,
    reference: input.reference,
    title: input.title,
    category: input.category,
    abc: input.abc,
    modeLabel: input.modeLabel ?? "Competitive Bidding",
    negotiated,
    stage: input.stage,
    postedAt: input.postedAt,
    preBidAt: input.detail.preBid,
    deadline: input.deadline,
    openingAt: input.openingAt,
    statusLabel: status.label,
    statusTone: status.tone,
    phase: status.phase,
    joinable: JOINABLE_STAGES.includes(input.stage) && !deadlinePassed,
    acceptingBids: input.stage === "receiving" && !deadlinePassed,
    deadlinePassed,
    docsFee: biddingDocumentsFee(input.abc, negotiated),
    resultSummary: resultFor(input.project, input.stage, input.openingAt, input.holdReason),
    holdReason: input.holdReason,
    documents: input.documents,
    philgepsRef: input.philgepsRef,
  };
}

/** A SPINE project's opportunity, using the live activity record where it has the information. */
export function buildOpportunity(project: SpineProject, live?: LiveActivity): Opportunity | null {
  if (!project.activityId || !project.activityRef) {
    return null;
  }

  const stage = live?.status ?? project.stage;
  const published = opportunityDetailFor(project.key, project.title, { description: live?.description, deliveryPeriod: live?.deliveryPeriod });
  const detail: OpportunityDetail = {
    ...published,
    preBid: live?.preBidAt ?? published.preBid,
    bulletins: live && live.bulletins.length > 0 ? live.bulletins : published.bulletins,
    publishedClarifications: live && live.clarifications.length > 0 ? live.clarifications : published.publishedClarifications,
  };

  return assemble({
    key: project.key,
    project,
    detail,
    activityId: project.activityId,
    reference: project.activityRef,
    title: project.title,
    category: project.category,
    abc: project.abc,
    modeCode: project.modeCode,
    modeLabel: project.modeLabel,
    stage,
    postedAt: live?.postedAt ?? project.keyDates.posted,
    deadline: live?.bidDeadline ?? project.keyDates.bidDeadline ?? live?.openingAt ?? project.keyDates.opening,
    openingAt: live?.openingAt ?? project.keyDates.opening,
    holdReason: live?.suspendReason ?? live?.cancelReason,
    documents: live?.documents ?? [],
    philgepsRef: live?.philgepsRef,
  });
}

/** An activity outside the SPINE storyline, published by the Procurement module. */
function buildLiveOpportunity(live: LiveActivity): Opportunity | null {
  if (!live.status || !live.referenceNo || !live.title || !live.abc) {
    return null;
  }

  const published = PROCUREMENT_FROM_API ? publishedDetail(live) : opportunityDetailFor(live.id, live.title, { description: live.description, deliveryPeriod: live.deliveryPeriod });

  return assemble({
    key: live.id,
    detail: { ...published, preBid: live.preBidAt, bulletins: live.bulletins, publishedClarifications: live.clarifications },
    activityId: live.id,
    reference: live.referenceNo,
    title: live.title,
    category: live.category ?? "Goods and services",
    abc: live.abc,
    modeCode: live.modeCode,
    modeLabel: live.modeLabel,
    stage: live.status,
    postedAt: live.postedAt,
    deadline: live.bidDeadline ?? live.openingAt,
    openingAt: live.openingAt,
    holdReason: live.suspendReason ?? live.cancelReason,
    documents: live.documents,
    philgepsRef: live.philgepsRef,
  });
}

/** What the backend publishes; the rest is in the bidding documents, which BPMS does not hold as configuration. */
function publishedDetail(live: LiveActivity): OpportunityDetail {
  const stated = "As stated in the bidding documents";

  return {
    key: live.id,
    scope: live.description ?? live.title ?? "",
    deliveryPeriod: live.deliveryPeriod ?? stated,
    deliveryPlace: stated,
    lot: stated,
    eligibility: [],
    eligibilityDocs: [],
    technicalDocs: [],
    bulletins: [],
    publishedClarifications: [],
  };
}

function recentlyPosted(postedAt: string | undefined): boolean {
  return postedAt !== undefined && daysFromToday(postedAt) >= -RECENT_WINDOW_DAYS;
}

/** Every published opportunity (open, on hold and recently closed), newest posting first. */
export function useOpportunities(): Opportunity[] {
  const live = useLiveActivities();

  return useMemo(() => {
    const result: Opportunity[] = [];
    const spineActivityIds = new Set<string>();

    for (const project of PROCUREMENT_FROM_API ? [] : SPINE) {
      if (!project.activityId) {
        continue;
      }

      spineActivityIds.add(project.activityId);

      const activity = live.get(project.activityId);
      const stage = activity?.status ?? project.stage;
      const posted = activity?.postedAt ?? project.keyDates.posted;
      const listed = PUBLISHED_OPPORTUNITY_KEYS.includes(project.key) || JOINABLE_STAGES.includes(stage) || (stage === "suspended" && posted !== undefined);

      if (!listed) {
        continue;
      }

      const opportunity = buildOpportunity(project, activity);

      if (opportunity) {
        result.push(opportunity);
      }
    }

    live.forEach((activity) => {
      if (spineActivityIds.has(activity.id) || !activity.status || !PUBLIC_STAGES.has(activity.status) || !activity.postedAt) {
        return;
      }

      if (!JOINABLE_STAGES.includes(activity.status) && activity.status !== "suspended" && !recentlyPosted(activity.postedAt)) {
        return;
      }

      const opportunity = buildLiveOpportunity(activity);

      if (opportunity) {
        result.push(opportunity);
      }
    });

    return result.sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? ""));
  }, [live]);
}

export function useOpportunity(activityId: string | undefined): Opportunity | undefined {
  const opportunities = useOpportunities();

  return useMemo(() => opportunities.find((opportunity) => opportunity.activityId === activityId), [opportunities, activityId]);
}

/** Open first (soonest deadline first), then on hold, then everything else by latest posting. */
export function compareOpportunities(a: Opportunity, b: Opportunity): number {
  const rank = (opportunity: Opportunity) => (opportunity.phase === "open" ? 0 : opportunity.phase === "on_hold" ? 1 : 2);
  const byRank = rank(a) - rank(b);

  if (byRank !== 0) {
    return byRank;
  }

  if (a.phase === "open") {
    return (a.deadline ?? "").localeCompare(b.deadline ?? "");
  }

  return (b.postedAt ?? "").localeCompare(a.postedAt ?? "");
}

/** Whole days until the deadline (negative once passed), or null without a deadline. */
export function daysToDeadline(opportunity: Opportunity): number | null {
  return opportunity.deadline ? daysFromToday(opportunity.deadline) : null;
}

/** Why sealed bid intake is not open for an opportunity that has not passed its deadline. */
export function intakeMessage(opportunity: Opportunity): string {
  if (opportunity.stage === "posted") {
    return opportunity.preBidAt
      ? `Sealed bid intake opens after the pre-bid conference on ${formatDateTime(opportunity.preBidAt)}. You can prepare your documents now.`
      : "Sealed bid intake for this opportunity has not opened yet. You can prepare your documents now.";
  }

  if (opportunity.stage === "suspended") {
    return "This procurement is suspended. Bid intake resumes only after a bid bulletin announces it.";
  }

  return `This procurement is no longer receiving bids (${opportunity.statusLabel.toLowerCase()}).`;
}

/* ------------------------------------------------------------------------ */
/* Supplier-specific lookups                                                  */
/* ------------------------------------------------------------------------ */

/** The supplier's latest submission for an activity that has not been withdrawn. */
export function activeSubmission(submissions: BidSubmissionRecord[], supplierId: string, activityId: string): BidSubmissionRecord | undefined {
  return submissions
    .filter((submission) => submission.supplierId === supplierId && submission.activityId === activityId && submission.status !== "withdrawn")
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))[0];
}

/** The supplier's most recent participation in an activity. */
export function participationFor(participations: SupplierParticipation[], supplierId: string, activityId: string): SupplierParticipation | undefined {
  return participations
    .filter((participation) => participation.supplierId === supplierId && participation.activityId === activityId)
    .sort((a, b) => b.joinedAt.localeCompare(a.joinedAt))[0];
}

/** Clarification requests close a set number of days before the deadline (period pending validation). */
export function clarificationCutoff(deadline: string | undefined, days: number): string | undefined {
  if (!deadline) {
    return undefined;
  }

  return new Date(toDate(deadline).getTime() - days * 86_400_000).toISOString();
}
