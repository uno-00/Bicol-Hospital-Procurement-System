export const API_BASE = "/api/v1";

/**
 * When "api", Phase 1 (Budget Call to DBM package) reads and writes through
 * the Laravel backend instead of the in-browser sample data. Other modules
 * still use the sample data. Set NEXT_PUBLIC_PLANNING_SOURCE=api in
 * .env.local and run the backend (see docs/status/PHASE-1-BACKEND-STATUS.md).
 */
export const PLANNING_FROM_API = process.env.NEXT_PUBLIC_PLANNING_SOURCE === "api";

/** The Phase 1 collections served by the backend when PLANNING_FROM_API is on. */
export const PLANNING_API_COLLECTIONS = ["budgetCalls", "proposals", "indicativePpmps", "bp202Packages", "rankingRounds", "indicativeApps", "dbmPackages"] as const;

/**
 * When "api", Phase 2 (funds, allocations, Final PPMP, Final APP) reads and
 * writes through the backend. Set NEXT_PUBLIC_BUDGET_SOURCE=api together
 * with NEXT_PUBLIC_PLANNING_SOURCE=api; Phase 2 builds on Phase 1 records.
 */
export const BUDGET_FROM_API = process.env.NEXT_PUBLIC_BUDGET_SOURCE === "api";

/** The Phase 2 collections served by the backend when BUDGET_FROM_API is on, with the CAFs and the PR and CAF ledger entries. */
export const BUDGET_API_COLLECTIONS = ["funds", "allocations", "finalPpmps", "finalApps", "ledgerEntries", "cafs"] as const;


/**
 * When "api", Phases 3 to 6 read and write through the backend: Purchase
 * Requests, procurement activities, suppliers, bidding, award, contract,
 * contract implementation, BAC and MYCA, and the supplier portal (its own
 * supplier session). CAFs and the ledger come with NEXT_PUBLIC_BUDGET_SOURCE=api.
 * Set it together with the Phase 1 and 2 flags.
 */
export const PROCUREMENT_FROM_API = process.env.NEXT_PUBLIC_PROCUREMENT_SOURCE === "api";

/**
 * The Phase 3 collections served by the backend when PROCUREMENT_FROM_API is on.
 * `supplierRequirements` is the configured required-document list (questions A9).
 */
export const PROCUREMENT_API_COLLECTIONS = [
  "purchaseRequests",
  "procurementActivities",
  "procurementModes",
  "suppliers",
  "supplierParticipations",
  "supplierRequirements",
  "bidSubmissions",
  "bidOpenings",
  "bidEvaluations",
  "postQualifications",
  "bidProtests",
  "awards",
  "contracts",
  "bacCommittees",
  "twgAssignments",
  "activityAssignments",
  "bacMeetings",
  "bacResolutions",
  "mycaRequests",
  "supplierNotices",
  "reportRuns",
] as const;

/** True when any phase runs on the backend. */
export const BACKEND_ON = PLANNING_FROM_API || BUDGET_FROM_API || PROCUREMENT_FROM_API;
