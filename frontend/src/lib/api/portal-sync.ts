"use client";

import { useEffect, useSyncExternalStore } from "react";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { ApiError, apiFetch, apiGet, apiPatch, apiPost, apiUpload, errorMessage } from "@/lib/api/client";
import { mapSupplier } from "@/lib/api/planning-sync";
import { getMockState, setMockState } from "@/mock/store";
import type { AnyRecord } from "@/mock/types";

/**
 * The supplier portal in connected mode: the supplier's own session (the
 * backend's supplier guard, separate from staff), its records, and the
 * published opportunities. Public pages load the opportunities without a
 * session. Records go into the screens' store collections.
 */

type Row = Record<string, unknown>;

export interface PortalAccount {
  id: string;
  email: string;
  supplierId: string;
}

interface PortalState {
  /** undefined until the session has been checked with the backend. */
  account: PortalAccount | null | undefined;
  loading: boolean;
  error: string | null;
}

let state: PortalState = { account: undefined, loading: false, error: null };
const listeners = new Set<() => void>();
let checking: Promise<void> | null = null;

function setState(next: Partial<PortalState>): void {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

export function usePortalState(): PortalState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);

      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
}

const list = (value: unknown): Row[] => (Array.isArray(value) ? (value as Row[]) : []);

function accountOf(payload: unknown): PortalAccount | null {
  const account = (payload as { account?: Row } | null)?.account;

  return account ? { id: String(account.id), email: String(account.email), supplierId: String(account.supplier_id) } : null;
}

/** The supplier profile endpoint sends database field names; the shared supplier mapping reads the workspace shape. */
function profileRow(profile: Row): Row {
  const versions: Record<string, number> = {};

  return {
    id: String(profile.id),
    number: profile.business_number,
    legalName: profile.legal_name,
    tradeName: profile.trade_name,
    tin: profile.tin,
    organizationType: profile.organization_type,
    category: profile.category,
    lineOfBusiness: profile.line_of_business,
    secDtiNo: profile.sec_dti_no,
    yearEstablished: profile.year_established,
    address: profile.address,
    city: profile.city,
    province: profile.province,
    website: profile.website,
    philgepsRef: profile.philgeps_reference,
    contactName: profile.contact_name,
    contactPosition: profile.contact_position,
    contactEmail: profile.contact_email,
    contactPhone: profile.contact_phone,
    status: profile.status,
    eligibilityStatus: profile.eligibility_status,
    reviewNote: profile.review_note,
    submittedAt: profile.submitted_at,
    recordVersion: profile.record_version,
    beneficialOwners: profile.beneficial_owners ?? [],
    beneficialOwnershipDeclaredAt: profile.beneficial_ownership_declared_at ?? undefined,
    createdAt: profile.created_at,
    updatedAt: profile.updated_at,
    history: [],
    documents: list(profile.documents).map((document) => {
      const type = String(document.document_type);
      versions[type] = (versions[type] ?? 0) + 1;

      return {
        id: document.id,
        type,
        version: versions[type],
        referenceNo: document.reference_no,
        issuedOn: document.issued_on ? String(document.issued_on).slice(0, 10) : null,
        validUntil: document.valid_until ? String(document.valid_until).slice(0, 10) : null,
        validation: document.validation,
        scanResult: document.scan_result,
        fileName: document.original_filename,
        uploadedAt: document.created_at,
      };
    }),
    ratings: [],
  };
}

/** A published opportunity → the "live activity" record the opportunity screens read. */
function opportunityRow(row: Row): Row {
  return {
    id: row.id,
    status: row.status,
    referenceNo: row.reference,
    title: row.title,
    abc: row.abc,
    category: row.category,
    modeLabel: row.mode,
    description: row.description,
    deliveryPeriod: row.delivery_period,
    postedAt: row.posted_at,
    bidDeadline: row.bid_deadline,
    openingAt: row.opening_at,
    philgepsRef: row.philgeps_reference,
    bulletins: list(row.bulletins).map((bulletin, index) => ({
      id: `${row.id}-bulletin-${index + 1}`,
      sequence: index + 1,
      number: bulletin.number,
      subject: bulletin.subject,
      content: bulletin.content,
      material: bulletin.material,
      newDeadline: bulletin.new_deadline,
      issuedAt: bulletin.issued_at,
    })),
    clarifications: list(row.clarifications).map((item, index) => ({ id: `${row.id}-clar-${index + 1}`, question: item.question, answer: item.answer, status: "answered", answeredAt: item.answered_at })),
    documents: [],
  };
}

const NOTICE_KINDS: Record<string, string> = {
  registration_approved: "registration",
  registration_returned: "registration",
  registration_rejected: "registration",
  document_correction: "document",
  bids_opened: "opening",
  bid_bulletin: "bid_bulletin",
  notice_of_award: "noa",
  not_awarded: "award_result",
  failed: "participation",
  cancelled: "participation",
};

const NOTICE_TONES: Record<string, string> = { registration_approved: "success", notice_of_award: "success", registration_rejected: "danger", registration_returned: "warning", document_correction: "warning" };

/** Loads the published opportunities, and the signed-in supplier's own records. */
export async function refreshPortal(): Promise<void> {
  if (!PROCUREMENT_FROM_API) {
    return;
  }

  setState({ loading: true });

  try {
    const published = list((await apiGet<{ opportunities: Row[] }>("/public/opportunities?open_only=0")).opportunities);
    // The detail carries the bulletins and the answered clarifications (without who asked).
    const detailed = await Promise.all(published.map((row) => apiGet<Row>(`/public/opportunities/${String(row.id)}`).catch(() => row)));
    const collections: Record<string, Row[]> = { portalOpportunities: detailed.map(opportunityRow) };
    const account = state.account;

    if (account) {
      const [profile, participations, bids, notices] = await Promise.all([
        apiGet<Row>("/supplier/profile"),
        apiGet<{ participations: Row[] }>("/supplier/participations"),
        apiGet<{ receipts: Row[] }>("/supplier/bids"),
        apiGet<{ notices: Row[] }>("/supplier/notices"),
      ]);
      const receipts = list(bids.receipts);

      collections.suppliers = [{ ...mapSupplier(profileRow(profile)), biddingProblems: Array.isArray(profile.bidding_problems) ? profile.bidding_problems : [], emailVerified: profile.email_verified === true }];
      collections.supplierRequirements = list(profile.required_documents).map((item) => ({ ...item, id: item.code }));
      collections.bidSubmissions = receipts.map((receipt) => ({
        id: receipt.id,
        status: receipt.status,
        officeId: null,
        history: [],
        activityId: receipt.activity_id,
        supplierId: account.supplierId,
        submittedAt: receipt.submitted_at,
        receiptNo: receipt.receipt_number,
        receiptHash: receipt.package_hash,
        // The bid security is sealed with the bid; the receipt does not repeat it.
        bidSecurity: undefined,
        sealed: receipt.status === "submitted",
        documentsCount: Number(receipt.documents_count ?? 0),
        withdrawnAt: receipt.withdrawn_at ?? undefined,
        createdAt: receipt.submitted_at,
        updatedAt: receipt.withdrawn_at ?? receipt.submitted_at,
      }));
      collections.bidSubmissions = collections.bidSubmissions.map((submission) => {
        const joined = list(participations.participations).find((participation) => participation.activity_id === submission.activityId);

        return { ...submission, activityRef: joined?.reference ?? undefined };
      });
      collections.supplierParticipations = list(participations.participations).map((participation) => {
        const receipt = receipts.find((item) => item.activity_id === participation.activity_id && !item.withdrawn_at);

        return {
          id: `sp-${String(participation.activity_id)}`,
          // A withdrawn bid leaves the supplier a participant that may bid again before the deadline.
          status: participation.status === "withdrawn" ? "joined" : participation.status,
          officeId: null,
          history: [],
          supplierId: account.supplierId,
          activityId: participation.activity_id,
          activityRef: participation.reference,
          activityTitle: participation.title,
          projectKey: participation.activity_id,
          joinedAt: participation.joined_at,
          joinedBy: String(profile.contact_name ?? ""),
          submittedAt: receipt?.submitted_at ?? undefined,
          receiptNo: participation.receipt_number ?? undefined,
          receiptHash: receipt?.package_hash ?? undefined,
          submissionId: receipt?.id ?? undefined,
          clarifications: list(participation.clarifications).map((item) => {
            // Portal questions carry their section in the text ("Section VII, item 2: …").
            const [section, ...rest] = String(item.question).split(": ");

            return {
              id: item.id,
              section: rest.length > 0 ? section : "",
              question: rest.length > 0 ? rest.join(": ") : item.question,
              askedAt: item.asked_at,
              askedBy: String(profile.contact_name ?? ""),
              status: item.answered_at ? "answered" : "pending",
              answer: item.answer ?? undefined,
              answeredAt: item.answered_at ?? undefined,
            };
          }),
          createdAt: participation.joined_at,
          updatedAt: participation.joined_at,
        };
      });
      collections.supplierNotices = list(notices.notices).map((notice) => ({
        id: notice.id,
        kind: NOTICE_KINDS[String(notice.kind)] ?? "participation",
        audience: "supplier",
        supplierId: account.supplierId,
        activityId: notice.entity_type === "procurement_activity" ? notice.entity_id : undefined,
        title: notice.title,
        body: notice.body,
        // The procurement reference: from the participation when the notice is about an activity, else as quoted in the text.
        reference:
          list(participations.participations).find((participation) => notice.entity_type === "procurement_activity" && participation.activity_id === notice.entity_id)?.reference ??
          String(notice.body ?? notice.title ?? "").match(/\b[A-Z]{2,4}-\d{4}-\d{4}\b/)?.[0] ??
          undefined,
        sentAt: notice.created_at,
        tone: NOTICE_TONES[String(notice.kind)] ?? "info",
        readBy: notice.read_at ? [account.supplierId] : [],
        backendKind: notice.kind,
      }));
    }

    setMockState((current) => ({ ...current, collections: { ...current.collections, ...(collections as unknown as Record<string, AnyRecord[]>) } }));
    setState({ loading: false, error: null });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      setState({ account: null, loading: false, error: null });

      return;
    }

    setState({ loading: false, error: errorMessage(error) });
  }
}

/** Checks the supplier session with the backend once, then loads the portal. */
export function usePortalBackend(): void {
  useEffect(() => {
    if (!PROCUREMENT_FROM_API) {
      return;
    }

    checking ??= (async () => {
      if (state.account === undefined) {
        try {
          setState({ account: accountOf(await apiGet<Row>("/supplier/auth/me")) });
        } catch {
          setState({ account: null });
        }
      }

      await refreshPortal();
    })().finally(() => {
      checking = null;
    });
  }, []);
}

/** Signs the supplier in on the backend. Returns an error message, or null when signed in. */
export async function portalSignIn(email: string, password: string): Promise<string | null> {
  try {
    const payload = await apiPost<Row>("/supplier/auth/login", { email, password });
    setState({ account: accountOf(payload) });
    await refreshPortal();

    return null;
  } catch (error) {
    return error instanceof ApiError && error.status === 422 ? "The email address or password is incorrect." : errorMessage(error);
  }
}

/* ---------------------------------------------------------------- Writes */

export type PortalResult<T = unknown> = { ok: true; value: T } | { ok: false; error: string; status?: number };

/** Runs a portal command, then reloads the portal so the screens show the backend's records. */
async function portalRun<T>(action: () => Promise<T>): Promise<PortalResult<T>> {
  try {
    const value = await action();
    await refreshPortal();

    return { ok: true, value };
  } catch (error) {
    await refreshPortal();

    return { ok: false, error: errorMessage(error), status: error instanceof ApiError ? error.status : undefined };
  }
}

const versionOfProfile = () => {
  const own = (getMockState().collections.suppliers ?? []).find((supplier) => supplier.id === state.account?.supplierId) as { recordVersion?: number } | undefined;

  return own?.recordVersion;
};

/** A new version of a registration document; the backend scans it before staff can open it. */
export function uploadPortalDocument(input: { type: string; file: File; referenceNo: string; issuedOn: string; validUntil: string | null }): Promise<PortalResult> {
  return portalRun(() =>
    apiUpload("/supplier/documents", { document_type: input.type, file: input.file, reference_no: input.referenceNo, issued_on: input.issuedOn || null, valid_until: input.validUntil }),
  );
}

/** Company details, sent with the profile's record version so a stale screen cannot overwrite a newer save. */
export function updatePortalProfile(fields: Record<string, string | number | null>): Promise<PortalResult> {
  return portalRun(() => apiPatch("/supplier/profile", fields, versionOfProfile()));
}

/** IRR Sec. 82: the full declaration replaces the one on file; earlier ones stay on record. */
export function declarePortalBeneficialOwners(owners: Array<{ name: string; nationality: string; ownershipPercent: string; control: string; position: string; tinMasked: string; relationshipToBrhmc: string }>): Promise<PortalResult> {
  return portalRun(() =>
    apiPost("/supplier/beneficial-ownership", {
      owners: owners.map((owner) => ({
        name: owner.name,
        nationality: owner.nationality,
        ownership_percent: Number(owner.ownershipPercent),
        control: owner.control,
        position: owner.position || null,
        tin_masked: owner.tinMasked || null,
        relationship_to_brhmc: owner.relationshipToBrhmc || null,
      })),
    }),
  );
}

export function submitPortalRegistration(): Promise<PortalResult> {
  return portalRun(() => apiPost("/supplier/registration/submit", {}));
}

export function resendVerificationEmail(): Promise<PortalResult> {
  return portalRun(() => apiPost("/supplier/email/resend", {}));
}

export function joinPortalOpportunity(activityId: string): Promise<PortalResult> {
  return portalRun(() => apiPost(`/supplier/opportunities/${activityId}/join`, {}));
}

export function askPortalClarification(activityId: string, question: string): Promise<PortalResult> {
  return portalRun(() => apiPost(`/supplier/opportunities/${activityId}/clarifications`, { question }));
}

export interface PortalBidReceipt {
  id: string;
  activity_id: string;
  receipt_number: string;
  submitted_at: string;
  package_hash: string;
  documents_count: number;
}

/** The sealed bid: the amount and files go to the backend's sealed custody; only the receipt comes back. */
export function submitPortalBid(activityId: string, input: { amount: string; securityForm: string | null; securityAmount: string | null; files: File[] }): Promise<PortalResult<PortalBidReceipt>> {
  const form = new FormData();
  form.append("amount", input.amount);

  if (input.securityForm) {
    form.append("bid_security_form", input.securityForm);
  }

  if (input.securityAmount) {
    form.append("bid_security_amount", input.securityAmount);
  }

  input.files.forEach((file) => form.append("files[]", file));

  return portalRun(() => apiFetch<PortalBidReceipt>(`/supplier/opportunities/${activityId}/bids`, { method: "POST", body: form }));
}

export function withdrawPortalBid(submissionId: string): Promise<PortalResult> {
  return portalRun(() => apiPost(`/supplier/bids/${submissionId}/withdraw`, {}));
}

export function markPortalNoticesRead(noticeIds: string[]): Promise<PortalResult> {
  return portalRun(async () => {
    for (const id of noticeIds) {
      await apiPost(`/supplier/notices/${id}/read`, {});
    }
  });
}

/* ------------------------------------------------- Account (no session) */

export async function registerSupplierAccount(fields: Record<string, string | number | null>): Promise<PortalResult<{ business_number: string }>> {
  try {
    return { ok: true, value: await apiPost<{ business_number: string }>("/supplier/register", fields) };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

export async function verifySupplierEmail(token: string): Promise<PortalResult> {
  try {
    return { ok: true, value: await apiPost("/supplier/email/verify", { token }) };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

export async function requestPasswordReset(email: string): Promise<PortalResult> {
  try {
    return { ok: true, value: await apiPost("/supplier/password/forgot", { email }) };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

export async function resetSupplierPassword(token: string, password: string): Promise<PortalResult> {
  try {
    return { ok: true, value: await apiPost("/supplier/password/reset", { token, password }) };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

export async function portalSignOut(): Promise<void> {
  try {
    await apiPost("/supplier/auth/logout", {});
  } catch {
    // An expired session is already signed out.
  } finally {
    setState({ account: null });
    setMockState((current) => ({ ...current, collections: { ...current.collections, suppliers: [], supplierParticipations: [], bidSubmissions: [], supplierNotices: [] } }));
  }
}
