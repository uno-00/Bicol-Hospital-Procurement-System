import { dateFromToday, timestampFromToday } from "@/mock/clock";
import { OFFICES, USERS } from "@/mock/people";
import { historyEntry } from "@/mock/seed-helpers";
import type { OfficeType } from "@/mock/types";
import type { HeadRole, OfficeHead, RoleOverride } from "./types";

/**
 * Head of Division and Head of Unit designations. A division head is recorded
 * for a service or office; a unit head for the departments, sections, units
 * and committees under it. Only one designation of each kind is active per
 * office — recording a new one ends the earlier one, it is never deleted.
 */
export const HEAD_ROLE_LABELS: Record<HeadRole, string> = {
  head_of_division: "Head of Division",
  head_of_unit: "Head of Unit",
};

/** The designation an office takes, from its place in the hierarchy. */
export function headRoleFor(type: OfficeType): HeadRole | null {
  if (type === "agency") return null;
  if (type === "service" || type === "office") return "head_of_division";

  return "head_of_unit";
}

const SEEDED_AT = timestampFromToday(-240, "08:30");
const SEEDED_FROM = dateFromToday(-240);

/**
 * Seeded from the head recorded against each office: where that person holds a
 * BPMS account the designation is linked to it, so the person can be changed
 * from the Offices screen. Offices whose head has no account keep the recorded
 * name only until a designation is made.
 */
export const OFFICE_HEADS: OfficeHead[] = OFFICES.flatMap((office) => {
  const headRole = headRoleFor(office.type);
  const user = office.headName ? USERS.find((candidate) => candidate.name === office.headName) : undefined;

  if (!headRole || !user) {
    return [];
  }

  const id = `oh-${office.code.toLowerCase()}`;

  return [
    {
      id,
      status: "active" as const,
      officeId: office.id,
      headRole,
      userId: user.id,
      userName: user.name,
      position: user.title,
      effectiveFrom: SEEDED_FROM,
      effectiveTo: null,
      basis: "Office Order on the designation of heads of offices",
      assignedById: "u-dizon",
      assignedByName: "Kevin Dizon",
      history: [historyEntry(`${id}-h1`, SEEDED_AT, "u-dizon", `${HEAD_ROLE_LABELS[headRole]} designated — ${user.name}`, { code: "assign", to: "active" })],
      createdAt: SEEDED_AT,
      updatedAt: SEEDED_AT,
    },
  ];
});

/** No role bundle has been edited in the sample data; edits are recorded here. */
export const ROLE_OVERRIDES: RoleOverride[] = [];
