import type { SessionUser } from "@/mock/session";

/**
 * The "account type" a person acts as when uploading or reviewing a planning
 * document, taken from their primary role. A version uploaded by one account
 * type waits for the review of the other side of the planning cycle: what the
 * Planning Unit uploads is reviewed by Budget, and what Budget uploads is
 * reviewed by Planning.
 */
const ACCOUNT_TYPES: Record<string, string> = {
  planning_officer: "Planning Account",
  budget_officer: "Budget Account",
  division_head: "Division Head Account",
  end_user: "Proponent Account",
  hope: "HoPE Account",
  accountant: "Accounting Account",
};

export function accountTypeOf(user: Pick<SessionUser, "primaryRole">): string {
  return ACCOUNT_TYPES[user.primaryRole.code] ?? `${user.primaryRole.name} Account`;
}

/** Which account type must review a version uploaded by the given account type. */
export function reviewerAccountFor(uploaderAccountType: string): string {
  return uploaderAccountType === "Planning Account" ? "Budget Account" : "Planning Account";
}
