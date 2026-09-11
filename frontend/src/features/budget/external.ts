import type { Caf } from "@/mock/modules/budget/types";

/**
 * The fields the Budget module reads from other modules' collections. They
 * are read defensively (the collections may be empty) and never written,
 * except for the shared procurement activity stage.
 */
export type PurchaseRequestLite = {
  id: string;
  status: string;
  number: string;
  title: string;
  officeId: string;
  fiscalYear?: number;
  total: string;
  ppmpItemId?: string;
  appItemId?: string;
  fundSource?: string;
  requestedByName?: string;
  projectKey?: string;
  approvedAt?: string;
  cafId?: string;
  cafNo?: string;
};

export type ActivityLite = {
  id: string;
  status: string;
  referenceNo?: string;
  prIds?: string[];
  projectKey?: string;
  cafNo?: string;
  cancelReason?: string;
};

/** Approved Purchase Requests with no CAF yet — the Budget Section's intake. */
export function prsAwaitingCaf(prs: PurchaseRequestLite[], cafs: Caf[]): PurchaseRequestLite[] {
  const withCaf = new Set(cafs.map((caf) => caf.prId));

  return prs
    .filter((pr) => pr.status === "approved" && !pr.cafNo && !pr.cafId && !withCaf.has(pr.id))
    .sort((a, b) => (a.approvedAt ?? "").localeCompare(b.approvedAt ?? ""));
}

/** The procurement activity that a CAF funds, if the Procurement module has opened one. */
export function activityForCaf(activities: ActivityLite[], caf: Caf): ActivityLite | undefined {
  return activities.find((activity) => (activity.prIds ?? []).includes(caf.prId) || (caf.projectKey !== undefined && activity.projectKey === caf.projectKey));
}

/** A procurement that ended without an award, so its commitment can be released. */
export function activityEnded(activity: ActivityLite | undefined): boolean {
  return activity?.status === "failed" || activity?.status === "cancelled";
}
