import { routes } from "@/config/routes";
import { DEMO_TODAY } from "@/mock/clock";
import { SUPPLIER_DOCUMENT_SNAPSHOT, STAGE_ENTERED, type SupplierDocumentFact } from "@/mock/modules/reports/facts";
import type { MockState } from "@/mock/store";
import { SPINE, STAGES, type ActivityStage, type SpineProject } from "@/mock/spine";
import type { DocumentStatus } from "@/mock/types";

/**
 * Defensive readers for other modules' collections. Reports never write to
 * procurement records; they read the owning module's data when it exists and
 * fall back to the shared SPINE storyline when a collection is empty.
 */

type Loose = Record<string, unknown>;

function list(state: MockState, name: string): Loose[] {
  const records = state.collections[name];

  return Array.isArray(records) ? (records as unknown as Loose[]) : [];
}

function text(record: Loose, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = record[key];

    if (typeof value === "string" && value.trim() !== "") {
      return value;
    }
  }

  return undefined;
}

function isStage(value: unknown): value is ActivityStage {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(STAGES, value);
}

function isAmount(value: unknown): value is string {
  return typeof value === "string" && /^\d{1,13}(\.\d{1,2})?$/.test(value);
}

export interface ProjectView {
  key: string;
  title: string;
  officeId: string;
  fiscalYear: number;
  category: string;
  abc: string;
  modeLabel?: string;
  stage: ActivityStage;
  /** Date the project entered its current stage (YYYY-MM-DD). */
  stageEnteredAt: string | null;
  reference: string;
  href: string;
  spine?: SpineProject;
  /** True when the stage came from the Procurement module's live activity record. */
  live: boolean;
}

const STAGE_DATE_KEY: Partial<Record<ActivityStage, keyof SpineProject["keyDates"]>> = {
  submitted: "prSubmitted",
  returned: "prSubmitted",
  caf_pending: "prApproved",
  caf_issued: "cafIssued",
  method_pending: "cafIssued",
  method_approved: "modeApproved",
  preparation: "modeApproved",
  posted: "posted",
  receiving: "posted",
  opened: "opening",
  evaluating: "opening",
  post_qualifying: "opening",
  noa_issued: "noa",
  contracted: "signed",
  ntp_issued: "ntp",
  closed: "closed",
  failed: "bidDeadline",
};

function spineStageEntered(project: SpineProject): string | null {
  const override = STAGE_ENTERED[project.key];

  if (override) {
    return override;
  }

  const key = STAGE_DATE_KEY[project.stage];
  const value = key ? project.keyDates[key] : undefined;

  return value ? value.slice(0, 10) : null;
}

/**
 * Every procurement project the reports know about: the SPINE projects (with
 * their live stage when the Procurement module has moved them on) plus any
 * additional activity records that follow the shared shape.
 */
export function projectViews(state: MockState): ProjectView[] {
  const activities = list(state, "procurementActivities");
  const byId = new Map(activities.map((record) => [String(record.id), record]));
  const spineActivityIds = new Set(SPINE.map((project) => project.activityId).filter(Boolean));

  const views: ProjectView[] = SPINE.map((project) => {
    const activity = project.activityId ? byId.get(project.activityId) : undefined;
    const liveStage = activity && isStage(activity.status) ? activity.status : undefined;
    const moved = liveStage !== undefined && liveStage !== project.stage;
    const stage = liveStage ?? project.stage;
    const updated = activity ? text(activity, "updatedAt") : undefined;

    return {
      key: project.key,
      title: project.title,
      officeId: project.officeId,
      fiscalYear: project.fiscalYear,
      category: project.category,
      abc: project.abc,
      modeLabel: project.modeLabel,
      stage,
      stageEnteredAt: moved ? (updated ?? DEMO_TODAY).slice(0, 10) : spineStageEntered(project),
      reference: project.activityRef ?? project.prNo,
      href: project.activityId ? routes.activity(project.activityId) : routes.purchaseRequest(project.prId),
      spine: project,
      live: moved,
    };
  });

  for (const activity of activities) {
    const id = String(activity.id);
    const title = text(activity, "title");
    const officeId = text(activity, "officeId");
    const reference = text(activity, "referenceNo", "reference", "number");

    if (spineActivityIds.has(id) || !title || !officeId || !reference || !isStage(activity.status) || !isAmount(activity.abc)) {
      continue;
    }

    const fiscalYear = typeof activity.fiscalYear === "number" ? activity.fiscalYear : reference.includes("2027") ? 2027 : 2026;

    views.push({
      key: id,
      title,
      officeId,
      fiscalYear,
      category: text(activity, "category") ?? "Goods and services",
      abc: activity.abc,
      modeLabel: text(activity, "modeLabel"),
      stage: activity.status,
      stageEnteredAt: (text(activity, "updatedAt", "createdAt") ?? DEMO_TODAY).slice(0, 10),
      reference,
      href: routes.activity(id),
      live: true,
    });
  }

  return views;
}

/** Distinct suppliers with a non-withdrawn submission; falls back to the SPINE bidder list. */
export function participantCount(state: MockState, project: ProjectView): number {
  const activityId = project.spine?.activityId ?? project.key;
  const submissions = list(state, "bidSubmissions").filter((record) => record.activityId === activityId);

  if (submissions.length > 0) {
    return new Set(submissions.filter((record) => record.status !== "withdrawn").map((record) => String(record.supplierId))).size;
  }

  return project.spine?.bidderIds?.length ?? 0;
}

/** Suppliers who submitted a bid for the project (live submissions first, SPINE otherwise). */
export function participantIds(state: MockState, project: ProjectView): string[] {
  const activityId = project.spine?.activityId ?? project.key;
  const submissions = list(state, "bidSubmissions").filter((record) => record.activityId === activityId && record.status !== "withdrawn");

  if (submissions.length > 0) {
    return Array.from(new Set(submissions.map((record) => String(record.supplierId))));
  }

  return project.spine?.bidderIds ?? [];
}

const DOCUMENT_STATUSES: DocumentStatus[] = ["approved", "pending_review", "draft", "superseded", "quarantined", "rejected"];

function documentStatus(value: unknown): DocumentStatus {
  return typeof value === "string" && (DOCUMENT_STATUSES as string[]).includes(value) ? (value as DocumentStatus) : "approved";
}

/**
 * Supplier eligibility documents: from the Supplier Management register when
 * it is populated, otherwise the compliance snapshot used by this prototype.
 */
export function supplierDocuments(state: MockState): { documents: SupplierDocumentFact[]; source: "register" | "snapshot" } {
  const fromCollection = list(state, "supplierDocuments")
    .map((record, index): SupplierDocumentFact | null => {
      const supplierId = text(record, "supplierId");
      const name = text(record, "name", "title", "kind");

      return supplierId && name
        ? { id: text(record, "id") ?? `sdoc-live-${index}`, supplierId, name, expiresAt: text(record, "expiresAt", "validUntil"), status: documentStatus(record.status) }
        : null;
    })
    .filter((item): item is SupplierDocumentFact => item !== null)
    .filter((item) => item.status !== "superseded");

  if (fromCollection.length > 0) {
    return { documents: fromCollection, source: "register" };
  }

  const fromProfiles = list(state, "suppliers").flatMap((record) => {
    const documents = Array.isArray(record.documents) ? (record.documents as Loose[]) : [];
    const supplierId = text(record, "id");

    return supplierId
      ? documents
          .map((document, index): SupplierDocumentFact | null => {
            const name = text(document, "name", "kind");

            return name
              ? { id: text(document, "id") ?? `${supplierId}-doc-${index}`, supplierId, name, expiresAt: text(document, "expiresAt"), status: documentStatus(document.status) }
              : null;
          })
          .filter((item): item is SupplierDocumentFact => item !== null && item.status !== "superseded")
      : [];
  });

  if (fromProfiles.length > 0) {
    return { documents: fromProfiles, source: "register" };
  }

  return { documents: SUPPLIER_DOCUMENT_SNAPSHOT, source: "snapshot" };
}

const CLOSED_PROTEST = new Set(["resolved", "dismissed", "withdrawn", "closed", "denied", "granted", "decided"]);

/** Unresolved protests recorded by the Bidding module, if any. */
export function openProtests(state: MockState): Array<{ id: string; activityId: string; filedAt: string; supplierId?: string; reference?: string }> {
  return [...list(state, "bidProtests"), ...list(state, "protests")]
    .filter((record) => typeof record.activityId === "string" && typeof record.status === "string" && !CLOSED_PROTEST.has(record.status))
    .map((record) => ({
      id: String(record.id),
      activityId: String(record.activityId),
      filedAt: (text(record, "filedAt", "createdAt") ?? DEMO_TODAY).slice(0, 10),
      supplierId: text(record, "supplierId"),
      reference: text(record, "number", "referenceNo"),
    }));
}
