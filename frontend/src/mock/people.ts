import type { DemoUser, Office, ScopeType } from "@/mock/types";

/**
 * Fictional office hierarchy and demo staff (decision register item 10 / C4:
 * the real structure is still to be provided by BRHMC). Every name is fictional.
 */
export const OFFICES: Office[] = [
  { id: "off-brhmc", code: "BRHMC", name: "Bicol Regional Hospital and Medical Center", shortName: "BRHMC", type: "agency", parentId: null },
  { id: "off-omcc", code: "OMCC", name: "Office of the Medical Center Chief", shortName: "OMCC", type: "office", parentId: "off-brhmc", headName: "Dr. Victoria Lim" },
  { id: "off-planning", code: "PLAN", name: "Planning Unit", shortName: "Planning", type: "unit", parentId: "off-omcc", headName: "Liza Mercado" },
  { id: "off-bacsec", code: "BACSEC", name: "BAC Secretariat", shortName: "BAC Secretariat", type: "unit", parentId: "off-omcc", headName: "Carmela De Guzman" },
  { id: "off-bac", code: "BAC", name: "Bids and Awards Committee", shortName: "BAC", type: "committee", parentId: "off-omcc", headName: "Dr. Eduardo Bautista" },
  { id: "off-legal", code: "LEGAL", name: "Legal Unit", shortName: "Legal", type: "unit", parentId: "off-omcc", headName: "Atty. Benjamin Cruz" },
  { id: "off-medsvc", code: "MS", name: "Medical Service", shortName: "Medical Service", type: "service", parentId: "off-brhmc", headName: "Dr. Ramon Castillo" },
  { id: "off-path", code: "PATH", name: "Department of Pathology and Laboratory Medicine", shortName: "Pathology", type: "department", parentId: "off-medsvc", headName: "Dr. Andrea Villanueva" },
  { id: "off-rad", code: "RAD", name: "Department of Radiology", shortName: "Radiology", type: "department", parentId: "off-medsvc", headName: "Dr. Joel Morales" },
  { id: "off-surg", code: "SURG", name: "Department of Surgery", shortName: "Surgery", type: "department", parentId: "off-medsvc", headName: "Dr. Samuel Ong" },
  { id: "off-im", code: "IM", name: "Department of Internal Medicine", shortName: "Internal Medicine", type: "department", parentId: "off-medsvc", headName: "Dr. Felicidad Arce" },
  { id: "off-pharm", code: "PHARM", name: "Pharmacy Section", shortName: "Pharmacy", type: "section", parentId: "off-medsvc", headName: "Rowena Tolentino, RPh" },
  { id: "off-nursing", code: "NS", name: "Nursing Service", shortName: "Nursing Service", type: "service", parentId: "off-brhmc", headName: "Leonora Bañez, RN" },
  { id: "off-hopss", code: "HOPSS", name: "Hospital Operations and Patient Support Service", shortName: "HOPSS", type: "service", parentId: "off-brhmc", headName: "Arnel Pascual" },
  { id: "off-procurement", code: "PROC", name: "Procurement Unit", shortName: "Procurement", type: "unit", parentId: "off-hopss", headName: "Rhea Salvador" },
  { id: "off-supply", code: "SUPPLY", name: "Supply and Property Management Unit", shortName: "Supply & Property", type: "unit", parentId: "off-hopss", headName: "Rolando Mendoza" },
  { id: "off-engg", code: "EFMS", name: "Engineering and Facilities Management Section", shortName: "Engineering", type: "section", parentId: "off-hopss", headName: "Engr. Dante Robles" },
  { id: "off-it", code: "ITS", name: "Information Technology Section", shortName: "IT Section", type: "section", parentId: "off-hopss", headName: "Paolo Lagman" },
  { id: "off-finance", code: "FS", name: "Finance Service", shortName: "Finance", type: "service", parentId: "off-brhmc", headName: "Marites Fajardo, CPA" },
  { id: "off-budget", code: "BUDGET", name: "Budget Section", shortName: "Budget", type: "section", parentId: "off-finance", headName: "Joselito Ramos" },
  { id: "off-accounting", code: "ACCTG", name: "Accounting Section", shortName: "Accounting", type: "section", parentId: "off-finance", headName: "Teresita Aquino, CPA" },
  { id: "off-coa", code: "COA", name: "COA Audit Team (Resident)", shortName: "COA", type: "office", parentId: "off-brhmc", headName: "Gloria Tan" },
];

export const USERS: DemoUser[] = [
  { id: "u-lim", name: "Dr. Victoria Lim", email: "v.lim@bpms.local", title: "Medical Center Chief", officeId: "off-omcc", roleCodes: ["hope"], scope: "agency_wide", phone: "+63 917 555 0101", employeeNo: "BRHMC-2008-0017", status: "active", lastSignInAt: "2026-09-11T07:52:00+08:00" },
  { id: "u-villanueva", name: "Dr. Andrea Villanueva", email: "a.villanueva@bpms.local", title: "Pathologist II", officeId: "off-path", roleCodes: ["end_user"], scope: "own_office", phone: "+63 917 555 0142", employeeNo: "BRHMC-2015-0412", status: "active", lastSignInAt: "2026-09-11T08:05:00+08:00" },
  { id: "u-morales", name: "Dr. Joel Morales", email: "j.morales@bpms.local", title: "Radiologist III", officeId: "off-rad", roleCodes: ["end_user"], scope: "own_office", phone: "+63 917 555 0158", employeeNo: "BRHMC-2012-0275", status: "active", lastSignInAt: "2026-09-10T16:40:00+08:00" },
  { id: "u-umali", name: "Grace Umali, RN", email: "g.umali@bpms.local", title: "Nurse Supervisor IV", officeId: "off-nursing", roleCodes: ["end_user"], scope: "own_office", phone: "+63 917 555 0163", employeeNo: "BRHMC-2010-0198", status: "active", lastSignInAt: "2026-09-11T06:58:00+08:00" },
  { id: "u-castillo", name: "Dr. Ramon Castillo", email: "r.castillo@bpms.local", title: "Chief of Medical Professional Staff", officeId: "off-medsvc", roleCodes: ["division_head"], scope: "own_and_descendants", phone: "+63 917 555 0120", employeeNo: "BRHMC-2006-0044", status: "active", lastSignInAt: "2026-09-11T08:31:00+08:00" },
  { id: "u-banez", name: "Leonora Bañez, RN", email: "l.banez@bpms.local", title: "Chief Nurse", officeId: "off-nursing", roleCodes: ["division_head"], scope: "own_and_descendants", phone: "+63 917 555 0127", employeeNo: "BRHMC-2005-0031", status: "active", lastSignInAt: "2026-09-10T17:12:00+08:00" },
  { id: "u-mercado", name: "Liza Mercado", email: "l.mercado@bpms.local", title: "Planning Officer III", officeId: "off-planning", roleCodes: ["planning_officer"], scope: "agency_wide", phone: "+63 917 555 0133", employeeNo: "BRHMC-2014-0366", status: "active", lastSignInAt: "2026-09-11T08:12:00+08:00" },
  { id: "u-ramos", name: "Joselito Ramos", email: "j.ramos@bpms.local", title: "Budget Officer IV", officeId: "off-budget", roleCodes: ["budget_officer"], scope: "agency_wide", phone: "+63 917 555 0139", employeeNo: "BRHMC-2009-0152", status: "active", lastSignInAt: "2026-09-11T07:45:00+08:00" },
  { id: "u-deguzman", name: "Carmela De Guzman", email: "c.deguzman@bpms.local", title: "Head, BAC Secretariat", officeId: "off-bacsec", roleCodes: ["bac_secretariat"], scope: "agency_wide", phone: "+63 917 555 0145", employeeNo: "BRHMC-2013-0321", status: "active", lastSignInAt: "2026-09-11T07:30:00+08:00" },
  { id: "u-bautista", name: "Dr. Eduardo Bautista", email: "e.bautista@bpms.local", title: "BAC Chairperson", officeId: "off-bac", roleCodes: ["bac_chair"], scope: "agency_wide", phone: "+63 917 555 0151", employeeNo: "BRHMC-2007-0063", status: "active", lastSignInAt: "2026-09-10T15:05:00+08:00" },
  { id: "u-navarro", name: "Engr. Patricia Navarro", email: "p.navarro@bpms.local", title: "BAC Vice-Chairperson", officeId: "off-bac", roleCodes: ["bac_member"], scope: "agency_wide", phone: "+63 917 555 0156", employeeNo: "BRHMC-2011-0240", status: "active", lastSignInAt: "2026-09-09T14:22:00+08:00" },
  { id: "u-reyes", name: "Mark Anthony Reyes", email: "m.reyes@bpms.local", title: "Biomedical Engineer II (TWG)", officeId: "off-engg", roleCodes: ["twg_evaluator"], scope: "assigned", phone: "+63 917 555 0161", employeeNo: "BRHMC-2017-0503", status: "active", lastSignInAt: "2026-09-11T08:48:00+08:00" },
  { id: "u-salvador", name: "Rhea Salvador", email: "r.salvador@bpms.local", title: "Procurement Officer", officeId: "off-procurement", roleCodes: ["procurement_officer"], scope: "agency_wide", phone: "+63 917 555 0167", employeeNo: "BRHMC-2016-0455", status: "active", lastSignInAt: "2026-09-11T07:40:00+08:00" },
  { id: "u-cruz", name: "Atty. Benjamin Cruz", email: "b.cruz@bpms.local", title: "Attorney III", officeId: "off-legal", roleCodes: ["legal_officer"], scope: "agency_wide", phone: "+63 917 555 0172", employeeNo: "BRHMC-2012-0288", status: "active", lastSignInAt: "2026-09-10T11:18:00+08:00" },
  { id: "u-aquino", name: "Teresita Aquino, CPA", email: "t.aquino@bpms.local", title: "Accountant III", officeId: "off-accounting", roleCodes: ["accountant"], scope: "agency_wide", phone: "+63 917 555 0178", employeeNo: "BRHMC-2010-0206", status: "active", lastSignInAt: "2026-09-11T08:02:00+08:00" },
  { id: "u-mendoza", name: "Rolando Mendoza", email: "r.mendoza@bpms.local", title: "Supply Officer III (Inspection)", officeId: "off-supply", roleCodes: ["inspection_officer"], scope: "assigned", phone: "+63 917 555 0184", employeeNo: "BRHMC-2008-0120", status: "active", lastSignInAt: "2026-09-11T06:45:00+08:00" },
  { id: "u-tan", name: "Gloria Tan", email: "g.tan@bpms.local", title: "State Auditor III (COA)", officeId: "off-coa", roleCodes: ["auditor"], scope: "agency_wide", phone: "+63 917 555 0189", employeeNo: "COA-R5-2014-0077", status: "active", lastSignInAt: "2026-09-08T09:15:00+08:00" },
  { id: "u-villareal", name: "Nestor Villareal", email: "n.villareal@bpms.local", title: "Observer (Civil Society Organization)", officeId: "off-bac", roleCodes: ["observer"], scope: "assigned", phone: "+63 917 555 0193", employeeNo: "OBS-2026-004", status: "active", lastSignInAt: "2026-09-03T09:55:00+08:00" },
  { id: "u-dizon", name: "Kevin Dizon", email: "k.dizon@bpms.local", title: "Information Systems Analyst III (System Administrator)", officeId: "off-it", roleCodes: ["system_admin"], scope: "agency_wide", phone: "+63 917 555 0197", employeeNo: "BRHMC-2018-0561", status: "active", lastSignInAt: "2026-09-11T07:05:00+08:00" },
  { id: "u-solano", name: "Ma. Cristina Solano", email: "c.solano@bpms.local", title: "Super Administrator", officeId: "off-it", roleCodes: ["super_admin"], scope: "agency_wide", phone: "+63 917 555 0211", employeeNo: "BRHMC-2019-0611", status: "active", lastSignInAt: "2026-09-11T07:18:00+08:00" },
];

export const OFFICES_BY_ID = new Map(OFFICES.map((office) => [office.id, office]));

export const USERS_BY_ID = new Map(USERS.map((user) => [user.id, user]));

/**
 * Adds accounts the server knows but the built-in directory does not (people an administrator
 * created), keyed by email, so people pickers and names show them. Existing entries are kept.
 * Returns how many were added.
 */
export function registerDirectoryUsers(users: DemoUser[]): number {
  let added = 0;

  for (const user of users) {
    if (USERS.some((known) => known.email.toLowerCase() === user.email.toLowerCase())) {
      continue;
    }

    USERS.push(user);
    USERS_BY_ID.set(user.id, user);
    added += 1;
  }

  return added;
}

/**
 * Makes the office tree match the server's active offices (Administration → Offices in connected
 * mode): renames and moves known offices, adds new ones (their id is their code) and drops offices
 * the server deactivated. Nothing changes when the server sends no offices.
 */
export function registerServerOffices(rows: Array<{ code: string; name: string; type: string; parentCode: string | null }>): void {
  if (rows.length === 0) {
    return;
  }

  const idOfCode = (code: string | null) => (code === null ? null : (OFFICES.find((office) => office.code === code)?.id ?? code));

  for (const row of rows) {
    const known = OFFICES.find((office) => office.code === row.code);
    const type = row.type as Office["type"];

    if (known) {
      known.name = row.name;
      known.type = type;
    } else {
      const added: Office = { id: row.code, code: row.code, name: row.name, shortName: row.name, type, parentId: null };
      OFFICES.push(added);
      OFFICES_BY_ID.set(added.id, added);
    }
  }

  for (const row of rows) {
    const office = OFFICES.find((candidate) => candidate.code === row.code);

    if (office) {
      office.parentId = idOfCode(row.parentCode);
    }
  }

  const active = new Set(rows.map((row) => row.code));

  for (let index = OFFICES.length - 1; index >= 0; index -= 1) {
    if (!active.has(OFFICES[index].code)) {
      OFFICES_BY_ID.delete(OFFICES[index].id);
      OFFICES.splice(index, 1);
    }
  }
}

export function officeById(id: string | null | undefined): Office | undefined {
  return id ? OFFICES_BY_ID.get(id) : undefined;
}

export function officeName(id: string | null | undefined, short = false): string {
  const office = officeById(id);

  if (!office) {
    return "—";
  }

  return short ? office.shortName : office.name;
}

export function userById(id: string | null | undefined): DemoUser | undefined {
  return id ? USERS_BY_ID.get(id) : undefined;
}

export function userName(id: string | null | undefined): string {
  return userById(id)?.name ?? "—";
}

/** The office and every office beneath it. */
export function descendantOfficeIds(rootId: string): string[] {
  const result = [rootId];
  const queue = [rootId];

  while (queue.length > 0) {
    const current = queue.shift() as string;

    for (const office of OFFICES) {
      if (office.parentId === current) {
        result.push(office.id);
        queue.push(office.id);
      }
    }
  }

  return result;
}

/** Office followed by its ancestors up to the agency. */
export function officeChain(id: string): Office[] {
  const chain: Office[] = [];
  let current = officeById(id);

  while (current) {
    chain.push(current);
    current = officeById(current.parentId);
  }

  return chain;
}

/**
 * Office scope (docs/10 §2), enforced for every list and action in the mock-up.
 * "assigned" roles (TWG, inspection, observers) see agency records in the
 * mock-up; real assignment filtering belongs to the backend.
 */
export function canSeeOffice(
  actor: { officeId: string; scope: ScopeType },
  officeId: string | null | undefined,
): boolean {
  if (!officeId) {
    return true;
  }

  switch (actor.scope) {
    case "agency_wide":
    case "assigned":
      return true;
    case "own_office":
      return actor.officeId === officeId;
    case "own_and_descendants":
      return descendantOfficeIds(actor.officeId).includes(officeId);
  }
}
