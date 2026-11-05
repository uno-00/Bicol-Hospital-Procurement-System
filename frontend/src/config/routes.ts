/**
 * Every screen's URL in one place so modules link to each other consistently.
 * Opportunity pages (portal and public) use the procurement activity id.
 */
export const routes = {
  home: "/",
  login: "/login",
  dashboard: "/dashboard",
  workQueue: "/work-queue",
  notifications: "/notifications",
  accountPassword: "/account/password",
  staffForgotPassword: "/forgot-password",
  search: (query: string) => `/search?q=${encodeURIComponent(query)}`,

  budgetCalls: "/planning/budget-calls",
  budgetCall: (id: string) => `/planning/budget-calls/${id}`,
  proposals: "/planning/proposals",
  newProposal: "/planning/proposals/new",
  proposal: (id: string) => `/planning/proposals/${id}`,
  proposalPrint: (id: string) => `/planning/proposals/${id}/print`,
  indicativePpmp: "/planning/ppmp",
  indicativePpmpDetail: (id: string) => `/planning/ppmp/${id}`,
  indicativePpmpPrint: (id: string) => `/planning/ppmp/${id}/print`,
  bp202: "/planning/bp202",
  ranking: "/planning/ranking",
  rankingRound: (id: string) => `/planning/ranking/${id}`,
  indicativeApp: "/planning/app",
  indicativeAppDetail: (id: string) => `/planning/app/${id}`,
  indicativeAppPrint: (id: string) => `/planning/app/${id}/print`,
  dbmPackages: "/planning/dbm-packages",

  funds: "/budget/funds",
  fund: (id: string) => `/budget/funds/${id}`,
  allocations: "/budget/allocations",
  ledger: "/budget/ledger",
  finalPpmp: "/budget/final-ppmp",
  finalPpmpDetail: (id: string) => `/budget/final-ppmp/${id}`,
  finalPpmpPrint: (id: string) => `/budget/final-ppmp/${id}/print`,
  finalApp: "/budget/final-app",
  finalAppDetail: (id: string) => `/budget/final-app/${id}`,
  finalAppPrint: (id: string) => `/budget/final-app/${id}/print`,
  cafs: "/budget/cafs",
  caf: (id: string) => `/budget/cafs/${id}`,
  cafPrint: (id: string) => `/budget/cafs/${id}/print`,

  purchaseRequests: "/procurement/purchase-requests",
  newPurchaseRequest: "/procurement/purchase-requests/new",
  purchaseRequest: (id: string) => `/procurement/purchase-requests/${id}`,
  activities: "/procurement/activities",
  activity: (id: string) => `/procurement/activities/${id}`,
  procurementCalendar: "/procurement/calendar",

  bidOpenings: "/bidding/openings",
  bidOpening: (activityId: string) => `/bidding/openings/${activityId}`,
  evaluations: "/bidding/evaluations",
  evaluation: (activityId: string) => `/bidding/evaluations/${activityId}`,
  protests: "/bidding/protests",

  awards: "/award",
  award: (id: string) => `/award/${id}`,
  contracts: "/contracts",
  contract: (id: string) => `/contracts/${id}`,

  suppliers: "/suppliers",
  supplier: (id: string) => `/suppliers/${id}`,
  supplierRegistrations: "/suppliers/registrations",

  bacCommittees: "/bac/committees",
  bacMeetings: "/bac/meetings",
  bacResolutions: "/bac/resolutions",
  bacResolution: (id: string) => `/bac/resolutions/${id}`,
  myca: "/myca",
  mycaRequest: (id: string) => `/myca/${id}`,

  reports: "/reports",
  report: (slug: string) => `/reports/${slug}`,
  reportHistory: "/reports/history",

  adminUsers: "/admin/users",
  adminUser: (id: string) => `/admin/users/${id}`,
  adminRoles: "/admin/roles",
  adminOffices: "/admin/offices",
  adminModules: "/admin/modules",
  adminSignatories: "/admin/signatories",
  adminSettings: "/admin/settings",
  adminPolicies: "/admin/policies",
  adminReferenceData: "/admin/reference-data",
  adminAudit: "/admin/audit-trail",
  adminNotifications: "/admin/notifications",
  adminWorkflows: "/admin/workflows",

  portal: "/portal",
  portalLogin: "/portal/login",
  portalRegister: "/portal/register",
  portalVerifyEmail: "/portal/verify-email",
  portalForgotPassword: "/portal/forgot-password",
  portalResetPassword: "/portal/reset-password",
  portalProfile: "/portal/profile",
  portalDocuments: "/portal/documents",
  portalOpportunities: "/portal/opportunities",
  portalOpportunity: (activityId: string) => `/portal/opportunities/${activityId}`,
  portalSubmit: (activityId: string) => `/portal/opportunities/${activityId}/submit`,
  portalSubmissions: "/portal/submissions",
  portalNotices: "/portal/notices",

  publicOpportunities: "/opportunities",
  publicOpportunity: (activityId: string) => `/opportunities/${activityId}`,
} as const;

/** Backslashes and control characters let "/\\evil.example" or "/\t/evil" resolve to another site. */
function hasUnsafeCharacters(path: string): boolean {
  for (const character of path) {
    const code = character.charCodeAt(0);

    if (character === "\\" || code < 0x20 || code === 0x7f) {
      return true;
    }
  }

  return false;
}

const INTERNAL_BASE = "http://internal.invalid";

/** Only follow same-origin relative paths (never javascript: or external URLs). Returns the normalised path. */
export function safeInternalPath(path: string | null | undefined, fallback = "/dashboard"): string {
  if (!path || !path.startsWith("/") || path.startsWith("//") || hasUnsafeCharacters(path)) {
    return fallback;
  }

  // Dot segments ("/.//evil", "/%2e//evil") only turn into "//evil" once resolved, so resolve first.
  let url: URL;

  try {
    url = new URL(path, INTERNAL_BASE);
  } catch {
    return fallback;
  }

  if (url.origin !== INTERNAL_BASE || url.pathname.startsWith("//")) {
    return fallback;
  }

  return `${url.pathname}${url.search}${url.hash}`;
}
