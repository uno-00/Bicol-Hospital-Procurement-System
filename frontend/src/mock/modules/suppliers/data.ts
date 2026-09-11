import { routes } from "@/config/routes";
import { toDate } from "@/mock/clock";
import { SUPPLIER_ACCOUNTS, SUPPLIERS } from "@/mock/directory";
import { historyEntry } from "@/mock/seed-helpers";
import { SPINE_BY_KEY, type SpineProject } from "@/mock/spine";
import type { AuditEvent, HistoryEntry, NotificationItem } from "@/mock/types";
import { seedHash } from "./hash";
import type {
  BeneficialOwner,
  Clarification,
  DocumentValidation,
  ParticipationStatus,
  PerformanceRating,
  SupplierDocument,
  SupplierNotice,
  SupplierParticipation,
  SupplierProfile,
} from "./types";

/**
 * Sample data for the Suppliers module. Every company, person, TIN, permit
 * and certificate number is fictional. The ten directory suppliers are
 * enriched consistently with their directory status; three further
 * registrations (not in the shared directory) cover the remaining statuses.
 */

const DAY_MS = 86_400_000;
const MANILA_DATE = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" });

function plusDays(value: string, days: number, time = "10:15"): string {
  return `${MANILA_DATE.format(new Date(toDate(value.slice(0, 10)).getTime() + days * DAY_MS))}T${time}:00+08:00`;
}

function spine(key: string): SpineProject {
  const project = SPINE_BY_KEY.get(key);

  if (!project) {
    throw new Error(`Unknown SPINE project ${key}`);
  }

  return project;
}

const SECRETARIAT = "Carmela De Guzman";

type Identity = Pick<
  SupplierProfile,
  "id" | "name" | "tradeName" | "tin" | "address" | "city" | "province" | "category" | "lineOfBusiness" | "philgepsRef" | "contactName" | "contactPosition" | "email" | "phone" | "registeredAt"
>;

function directoryIdentity(id: string): Identity {
  const base = SUPPLIERS.find((supplier) => supplier.id === id);

  if (!base) {
    throw new Error(`Unknown directory supplier ${id}`);
  }

  return {
    id: base.id,
    name: base.name,
    tradeName: base.tradeName,
    tin: base.tin,
    address: base.address,
    city: base.city,
    province: base.province,
    category: base.category,
    lineOfBusiness: base.lineOfBusiness,
    philgepsRef: base.philgepsRef,
    contactName: base.contactName,
    contactPosition: base.contactPosition,
    email: base.email,
    phone: base.phone,
    registeredAt: base.registeredAt,
  };
}

function accountOf(supplierId: string): { id: string; name: string } {
  const account = SUPPLIER_ACCOUNTS.find((candidate) => candidate.supplierId === supplierId);

  return account ? { id: account.id, name: account.name } : { id: `${supplierId}-rep`, name: "Supplier representative" };
}

function bySupplier(id: string, at: string, supplierId: string, action: string, options: { code?: string; from?: string; to?: string; reason?: string; note?: string; actorName?: string } = {}): HistoryEntry {
  const account = accountOf(supplierId);

  return historyEntry(id, at, account.id, action, { ...options, actorName: options.actorName ?? account.name, actorRole: "Supplier representative" });
}

const FILE_LABEL: Record<string, string> = {
  philgeps: "PhilGEPS-Certificate",
  sec_dti: "Business-Registration",
  mayors_permit: "Mayors-Permit",
  bir_cor: "BIR-Form-2303",
  tax_clearance: "Tax-Clearance",
  afs: "Audited-Financial-Statements",
  omnibus: "Omnibus-Sworn-Statement",
  fda_lto: "FDA-License-to-Operate",
  product_reg: "FDA-Product-Registrations",
};

type DocSeed = {
  req: string;
  ref: string;
  issued: string;
  expires?: string | null;
  uploaded: string;
  by: string;
  v?: number;
  validation?: DocumentValidation;
  validatedAt?: string;
  validatedBy?: string;
  note?: string;
  via?: "portal" | "staff";
};

function docs(supplierId: string, prefix: string, seeds: DocSeed[]): SupplierDocument[] {
  return seeds.map((seed, index) => {
    const version = seed.v ?? 1;
    const validation = seed.validation ?? "valid";

    return {
      id: `${supplierId}-doc-${seed.req}-v${version}`,
      requirement: seed.req,
      version,
      fileName: `${prefix}-${FILE_LABEL[seed.req] ?? seed.req}${version > 1 ? `-v${version}` : ""}.pdf`,
      fileType: "pdf",
      sizeKb: 180 + ((index * 137 + version * 61 + prefix.length * 29) % 1400),
      referenceNo: seed.ref,
      issuedAt: seed.issued,
      expiresAt: seed.expires ?? null,
      uploadedAt: seed.uploaded,
      uploadedBy: seed.by,
      uploadedVia: seed.via ?? "portal",
      sha256: seedHash(`${supplierId}:${seed.req}:${version}:${seed.ref}`),
      validation,
      validatedAt: validation === "pending" ? undefined : (seed.validatedAt ?? plusDays(seed.uploaded, 2)),
      validatedBy: validation === "pending" ? undefined : (seed.validatedBy ?? SECRETARIAT),
      validationNote: seed.note,
    };
  });
}

type ProfileSeed = Omit<SupplierProfile, "officeId" | "createdAt" | "updatedAt">;

function finish(seed: ProfileSeed): SupplierProfile {
  const stamps = [...seed.history.map((entry) => entry.at), ...seed.documents.flatMap((document) => [document.uploadedAt, document.validatedAt ?? document.uploadedAt])].sort();

  return {
    ...seed,
    officeId: null,
    createdAt: seed.history[0]?.at ?? seed.submittedAt,
    updatedAt: stamps[stamps.length - 1] ?? seed.submittedAt,
  };
}

function owner(id: string, name: string, percent: string, control: BeneficialOwner["control"], position: string, tinTail: string, relationship = "None declared"): BeneficialOwner {
  return { id, name, nationality: "Filipino", ownershipPercent: percent, control, position, tinMasked: `•••-•••-${tinTail}`, relationshipToBrhmc: relationship };
}

function rating(seed: Omit<PerformanceRating, "overall">): PerformanceRating {
  const overall = Math.round(((seed.quality + seed.timeliness + seed.compliance + seed.responsiveness) / 4) * 10) / 10;

  return { ...seed, overall };
}

function standardApproval(key: string, supplierId: string, submitted: string, reviewed: string, approved: string, number: string): HistoryEntry[] {
  return [
    bySupplier(`his-${key}-01`, submitted, supplierId, "Registration submitted through the supplier portal", { code: "submit", to: "pending" }),
    historyEntry(`his-${key}-02`, reviewed, "u-deguzman", "Start review", { code: "start_review", from: "pending", to: "under_review" }),
    historyEntry(`his-${key}-03`, approved, "u-deguzman", "Approve registration", { code: "approve", from: "under_review", to: "approved", note: `All required documents validated. Registered as ${number}.` }),
  ];
}

/* ------------------------------------------------------------------------ */
/* Supplier profiles                                                         */
/* ------------------------------------------------------------------------ */

const MAYON = finish({
  ...directoryIdentity("sup-mayon"),
  status: "approved",
  number: "SR-2021-0009",
  organizationType: "Corporation",
  secDtiNo: "SEC Reg. No. CS201402817",
  yearEstablished: 2014,
  website: "www.mayonmedical.example",
  submittedAt: "2021-03-08T10:20:00+08:00",
  reviewStartedAt: "2021-03-10T09:05:00+08:00",
  approvedAt: "2021-03-15T15:30:00+08:00",
  profileVersion: 6,
  inDirectory: true,
  documents: docs("sup-mayon", "MayonMedical", [
    { req: "philgeps", ref: "PG-2014-0038127 — Platinum", issued: "2026-02-10", expires: "2027-02-09", uploaded: "2026-02-11T09:12:00+08:00", by: "Ricardo Llanes" },
    { req: "sec_dti", ref: "SEC Reg. No. CS201402817", issued: "2014-03-03", uploaded: "2021-03-08T10:05:00+08:00", by: "Ricardo Llanes", validatedAt: "2021-03-12T14:00:00+08:00" },
    { req: "mayors_permit", ref: "BP-LGZ-2025-003961", issued: "2025-01-17", expires: "2025-12-31", uploaded: "2025-01-20T08:40:00+08:00", by: "Ricardo Llanes", validatedAt: "2025-01-22T10:00:00+08:00" },
    { req: "mayors_permit", v: 2, ref: "BP-LGZ-2026-004518", issued: "2026-01-18", expires: "2026-12-31", uploaded: "2026-01-20T08:55:00+08:00", by: "Ricardo Llanes", validatedAt: "2026-01-22T11:00:00+08:00" },
    { req: "bir_cor", ref: "RDO 067 · TIN 008-412-775-000", issued: "2014-03-20", uploaded: "2021-03-08T10:07:00+08:00", by: "Ricardo Llanes", validatedAt: "2021-03-12T14:05:00+08:00" },
    { req: "tax_clearance", ref: "TC-2025-067-11824", issued: "2025-09-29", expires: "2026-09-28", uploaded: "2025-09-30T13:30:00+08:00", by: "Ricardo Llanes", validatedAt: "2025-10-02T09:40:00+08:00" },
    { req: "afs", ref: "FY 2025 AFS · eFPS ref. 2026-04-14-88410", issued: "2026-04-14", expires: "2027-04-15", uploaded: "2026-04-16T16:10:00+08:00", by: "Ricardo Llanes" },
    { req: "omnibus", ref: "Doc. No. 214, Page 43, Book XII, Series of 2026", issued: "2026-02-15", expires: "2027-02-14", uploaded: "2026-02-16T10:25:00+08:00", by: "Ricardo Llanes" },
    { req: "fda_lto", ref: "CDRRHR-RDI-LTO-2024-11873", issued: "2024-06-03", expires: "2027-06-02", uploaded: "2024-06-05T09:00:00+08:00", by: "Ricardo Llanes" },
  ]),
  beneficialOwners: [
    owner("bo-mayon-1", "Teodoro M. Ramirez", "52.00", "Direct shareholding", "President and Chairman", "418-000"),
    owner("bo-mayon-2", "Ma. Cristina R. Ong", "30.00", "Direct shareholding", "Treasurer", "927-000"),
  ],
  beneficialOwnershipDeclaredAt: "2026-09-07T14:22:00+08:00",
  performance: [
    rating({
      id: "perf-mayon-1",
      contractNo: "CTR-2025-012",
      projectTitle: "Patient Monitors, 8 Units (Critical Care)",
      period: "Mar–Jun 2025",
      quality: 4.4,
      timeliness: 3.9,
      compliance: 4.3,
      responsiveness: 4.2,
      ratedBy: "Leonora Bañez, RN",
      ratedAt: "2025-07-10T10:00:00+08:00",
      remarks: "Units delivered complete; installation of two units slipped by four days. Responsive after-sales support.",
    }),
  ],
  history: [
    ...standardApproval("sup-mayon", "sup-mayon", "2021-03-08T10:20:00+08:00", "2021-03-10T09:05:00+08:00", "2021-03-15T15:30:00+08:00", "SR-2021-0009"),
    historyEntry("his-sup-mayon-04", "2026-01-22T11:00:00+08:00", "u-deguzman", "Validated Mayor's permit (v2) — valid"),
    bySupplier("his-sup-mayon-05", "2026-09-07T14:22:00+08:00", "sup-mayon", "Beneficial ownership declaration updated", { note: "Annual update of the beneficial ownership declaration." }),
  ],
});

const ISAROG = finish({
  ...directoryIdentity("sup-isarog"),
  status: "approved",
  number: "SR-2020-0019",
  organizationType: "Sole proprietorship",
  secDtiNo: "DTI BN No. 3302187",
  yearEstablished: 2016,
  submittedAt: "2020-07-28T10:00:00+08:00",
  reviewStartedAt: "2020-07-30T09:20:00+08:00",
  approvedAt: "2020-08-04T14:10:00+08:00",
  profileVersion: 4,
  inDirectory: true,
  documents: docs("sup-isarog", "IsarogBiomedical", [
    { req: "philgeps", ref: "PG-2016-0051902 — Platinum", issued: "2025-10-06", expires: "2026-10-05", uploaded: "2025-10-07T11:20:00+08:00", by: "Maricel Obien" },
    { req: "sec_dti", ref: "DTI BN No. 3302187", issued: "2023-06-12", expires: "2028-06-12", uploaded: "2023-06-15T09:30:00+08:00", by: "Maricel Obien" },
    { req: "mayors_permit", ref: "BP-NGA-2026-01937", issued: "2026-01-20", expires: "2026-12-31", uploaded: "2026-01-23T14:05:00+08:00", by: "Maricel Obien" },
    { req: "bir_cor", ref: "RDO 064 · TIN 231-908-114-000", issued: "2016-02-18", uploaded: "2020-07-28T09:50:00+08:00", by: "Maricel Obien" },
    { req: "tax_clearance", ref: "TC-2026-064-00417", issued: "2026-02-02", expires: "2027-02-01", uploaded: "2026-02-04T08:45:00+08:00", by: "Maricel Obien" },
    { req: "afs", ref: "FY 2025 AFS · BIR RDO 064 stamped 14 Apr 2026", issued: "2026-04-14", expires: "2027-04-15", uploaded: "2026-04-17T15:00:00+08:00", by: "Maricel Obien" },
    { req: "omnibus", ref: "Doc. No. 88, Page 18, Book IV, Series of 2026", issued: "2026-01-25", expires: "2027-01-24", uploaded: "2026-01-26T10:10:00+08:00", by: "Maricel Obien" },
    { req: "fda_lto", ref: "CDRRHR-RDI-LTO-2023-07752", issued: "2023-11-14", expires: "2026-11-13", uploaded: "2023-11-20T09:15:00+08:00", by: "Maricel Obien" },
  ]),
  beneficialOwners: [owner("bo-isarog-1", "Maricel Obien", "100.00", "Proprietor", "Proprietor", "114-000")],
  beneficialOwnershipDeclaredAt: "2026-01-26T10:10:00+08:00",
  performance: [
    rating({
      id: "perf-isarog-1",
      contractNo: "CTR-2025-027",
      projectTitle: "Personal Protective Equipment (Q3 2025)",
      period: "Jul–Sep 2025",
      quality: 4.2,
      timeliness: 3.1,
      compliance: 4.0,
      responsiveness: 3.9,
      ratedBy: "Grace Umali, RN",
      ratedAt: "2025-10-06T11:00:00+08:00",
      remarks: "N95 respirators delivered six days late; all other items on time and within specifications.",
    }),
  ],
  history: standardApproval("sup-isarog", "sup-isarog", "2020-07-28T10:00:00+08:00", "2020-07-30T09:20:00+08:00", "2020-08-04T14:10:00+08:00", "SR-2020-0019"),
});

const BICOLDX = finish({
  ...directoryIdentity("sup-bicoldx"),
  status: "approved",
  number: "SR-2019-0027",
  organizationType: "Corporation",
  secDtiNo: "SEC Reg. No. CS200911452",
  yearEstablished: 2009,
  website: "www.bicoldx.example",
  submittedAt: "2019-11-12T09:30:00+08:00",
  reviewStartedAt: "2019-11-14T10:00:00+08:00",
  approvedAt: "2019-11-20T15:00:00+08:00",
  profileVersion: 7,
  inDirectory: true,
  documents: docs("sup-bicoldx", "BicolDx", [
    { req: "philgeps", ref: "PG-2013-0027455 — Platinum", issued: "2026-01-14", expires: "2027-01-13", uploaded: "2026-01-15T10:40:00+08:00", by: "Jerome Sy" },
    { req: "sec_dti", ref: "SEC Reg. No. CS200911452", issued: "2009-06-18", uploaded: "2019-11-12T09:00:00+08:00", by: "Jerome Sy" },
    { req: "mayors_permit", ref: "BP-NGA-2026-00211", issued: "2026-01-09", expires: "2026-12-31", uploaded: "2026-01-12T08:30:00+08:00", by: "Jerome Sy" },
    { req: "bir_cor", ref: "RDO 064 · TIN 455-120-639-000", issued: "2009-07-02", uploaded: "2019-11-12T09:05:00+08:00", by: "Jerome Sy" },
    { req: "tax_clearance", ref: "TC-2026-064-00733", issued: "2026-03-10", expires: "2027-03-09", uploaded: "2026-03-11T13:20:00+08:00", by: "Jerome Sy" },
    { req: "afs", ref: "FY 2025 AFS · eFPS ref. 2026-04-10-55102", issued: "2026-04-10", expires: "2027-04-15", uploaded: "2026-04-13T10:00:00+08:00", by: "Jerome Sy" },
    { req: "omnibus", ref: "Doc. No. 132, Page 27, Book VIII, Series of 2026", issued: "2026-01-20", expires: "2027-01-19", uploaded: "2026-01-21T09:45:00+08:00", by: "Jerome Sy" },
    { req: "fda_lto", ref: "CDRRHR-RDI-LTO-2025-03318", issued: "2025-03-01", expires: "2028-02-29", uploaded: "2025-03-04T11:00:00+08:00", by: "Jerome Sy" },
    { req: "product_reg", ref: "CMDN and CPR list — 14 registered analyzers and reagents", issued: "2025-05-15", expires: "2027-05-14", uploaded: "2025-05-19T14:30:00+08:00", by: "Jerome Sy" },
  ]),
  beneficialOwners: [
    owner("bo-bicoldx-1", "Winston L. Sy", "60.00", "Direct shareholding", "President", "205-000"),
    owner("bo-bicoldx-2", "Evelyn T. Sy", "25.00", "Direct shareholding", "Corporate Secretary", "771-000"),
  ],
  beneficialOwnershipDeclaredAt: "2026-01-21T09:45:00+08:00",
  performance: [
    rating({
      id: "perf-bicoldx-1",
      contractNo: "CTR-2026-002",
      contractId: "ctr-2026-002",
      projectTitle: "Clinical Chemistry Reagents and Consumables (January–June 2026)",
      period: "Jan–Jun 2026",
      quality: 4.8,
      timeliness: 4.5,
      compliance: 4.7,
      responsiveness: 4.4,
      ratedBy: "Dr. Andrea Villanueva",
      ratedAt: "2026-07-28T10:30:00+08:00",
      remarks: "All scheduled deliveries accepted; reagent lots arrived with at least 12 months of shelf life. Close-out completed on 31 Jul 2026.",
    }),
    rating({
      id: "perf-bicoldx-2",
      contractNo: "CTR-2025-006",
      projectTitle: "Clinical Chemistry Reagents (July–December 2025)",
      period: "Jul–Dec 2025",
      quality: 4.6,
      timeliness: 4.2,
      compliance: 4.5,
      responsiveness: 4.3,
      ratedBy: "Dr. Andrea Villanueva",
      ratedAt: "2026-01-20T09:00:00+08:00",
      remarks: "One partial delivery completed two days late. Analyzer downtime resolved within the agreed response time.",
    }),
  ],
  history: standardApproval("sup-bicoldx", "sup-bicoldx", "2019-11-12T09:30:00+08:00", "2019-11-14T10:00:00+08:00", "2019-11-20T15:00:00+08:00", "SR-2019-0027"),
});

const PACIFIC = finish({
  ...directoryIdentity("sup-pacific"),
  status: "approved",
  number: "SR-2018-0011",
  organizationType: "Corporation",
  secDtiNo: "SEC Reg. No. CS199812004",
  yearEstablished: 1998,
  website: "www.pacifichealth.example",
  submittedAt: "2018-06-01T10:30:00+08:00",
  reviewStartedAt: "2018-06-05T09:00:00+08:00",
  approvedAt: "2018-06-11T16:00:00+08:00",
  profileVersion: 9,
  inDirectory: true,
  documents: docs("sup-pacific", "PacificHealthcare", [
    { req: "philgeps", ref: "PG-2011-0019833 — Platinum", issued: "2026-03-02", expires: "2027-03-01", uploaded: "2026-03-03T09:20:00+08:00", by: "Angela Dimaculangan" },
    { req: "sec_dti", ref: "SEC Reg. No. CS199812004", issued: "1998-08-21", uploaded: "2018-06-01T10:00:00+08:00", by: "Angela Dimaculangan" },
    { req: "mayors_permit", ref: "BP-PSG-2026-118231", issued: "2026-01-19", expires: "2026-12-31", uploaded: "2026-01-21T15:10:00+08:00", by: "Angela Dimaculangan" },
    { req: "bir_cor", ref: "RDO 043 · TIN 007-883-210-000", issued: "1998-09-10", uploaded: "2018-06-01T10:05:00+08:00", by: "Angela Dimaculangan" },
    { req: "tax_clearance", ref: "TC-2026-043-02291", issued: "2026-01-30", expires: "2027-01-29", uploaded: "2026-02-02T09:00:00+08:00", by: "Angela Dimaculangan" },
    { req: "afs", ref: "FY 2025 AFS · eFPS ref. 2026-04-08-31277", issued: "2026-04-08", expires: "2027-04-15", uploaded: "2026-04-10T11:30:00+08:00", by: "Angela Dimaculangan" },
    { req: "omnibus", ref: "Doc. No. 402, Page 81, Book XXI, Series of 2026", issued: "2026-02-05", expires: "2027-02-04", uploaded: "2026-02-06T10:00:00+08:00", by: "Angela Dimaculangan" },
    { req: "fda_lto", ref: "CDRRHR-RDI-LTO-2024-02291", issued: "2024-02-12", expires: "2027-02-11", uploaded: "2024-02-15T14:00:00+08:00", by: "Angela Dimaculangan" },
  ]),
  beneficialOwners: [
    owner("bo-pacific-1", "Gregorio A. Santiago", "45.00", "Direct shareholding", "President", "336-000"),
    owner("bo-pacific-2", "Leticia M. Santiago", "40.00", "Indirect shareholding", "Chairperson, Santiago Holdings, Inc.", "508-000"),
  ],
  beneficialOwnershipDeclaredAt: "2026-02-06T10:00:00+08:00",
  performance: [
    rating({
      id: "perf-pacific-1",
      contractNo: "CTR-2025-031",
      projectTitle: "Orthopedic Surgical Instrument Sets",
      period: "Aug–Oct 2025",
      quality: 4.7,
      timeliness: 4.4,
      compliance: 4.6,
      responsiveness: 4.3,
      ratedBy: "Dr. Samuel Ong",
      ratedAt: "2025-11-12T14:00:00+08:00",
      remarks: "Instruments passed inspection on first delivery. Training for the central sterile supply staff delivered as scheduled.",
    }),
  ],
  history: standardApproval("sup-pacific", "sup-pacific", "2018-06-01T10:30:00+08:00", "2018-06-05T09:00:00+08:00", "2018-06-11T16:00:00+08:00", "SR-2018-0011"),
});

const ALBAYOX = finish({
  ...directoryIdentity("sup-albayox"),
  status: "approved",
  number: "SR-2017-0003",
  organizationType: "Corporation",
  secDtiNo: "SEC Reg. No. CS200415522",
  yearEstablished: 2004,
  submittedAt: "2017-08-24T10:30:00+08:00",
  reviewStartedAt: "2017-08-28T09:00:00+08:00",
  approvedAt: "2017-09-01T15:00:00+08:00",
  profileVersion: 11,
  inDirectory: true,
  documents: docs("sup-albayox", "AlbayOx", [
    { req: "philgeps", ref: "PG-2012-0022016 — Platinum", issued: "2026-01-05", expires: "2027-01-04", uploaded: "2026-01-06T09:00:00+08:00", by: "Rodel Magdaraog" },
    { req: "sec_dti", ref: "SEC Reg. No. CS200415522", issued: "2004-08-09", uploaded: "2017-08-24T10:00:00+08:00", by: "Rodel Magdaraog" },
    { req: "mayors_permit", ref: "BP-DRG-2026-00087", issued: "2026-01-12", expires: "2026-12-31", uploaded: "2026-01-14T08:50:00+08:00", by: "Rodel Magdaraog" },
    { req: "bir_cor", ref: "RDO 067 · TIN 302-557-491-000", issued: "2004-09-01", uploaded: "2017-08-24T10:05:00+08:00", by: "Rodel Magdaraog" },
    { req: "tax_clearance", ref: "TC-2026-067-01408", issued: "2026-02-18", expires: "2027-02-17", uploaded: "2026-02-19T13:00:00+08:00", by: "Rodel Magdaraog" },
    { req: "afs", ref: "FY 2025 AFS · eFPS ref. 2026-04-11-60415", issued: "2026-04-11", expires: "2027-04-15", uploaded: "2026-04-14T09:30:00+08:00", by: "Rodel Magdaraog" },
    { req: "omnibus", ref: "Doc. No. 57, Page 12, Book IX, Series of 2026", issued: "2026-01-15", expires: "2027-01-14", uploaded: "2026-01-16T10:15:00+08:00", by: "Rodel Magdaraog" },
    { req: "fda_lto", ref: "CDRR-RDI-LTO-2023-01145 (medical gas manufacturer and distributor)", issued: "2023-09-27", expires: "2026-09-26", uploaded: "2023-10-02T09:00:00+08:00", by: "Rodel Magdaraog" },
    { req: "product_reg", ref: "FDA CPR DR-XY38210 — Medical Oxygen USP", issued: "2020-02-28", expires: "2025-02-28", uploaded: "2020-03-05T10:00:00+08:00", by: "Rodel Magdaraog" },
    { req: "product_reg", v: 2, ref: "FDA CPR DR-XY49811 — Medical Oxygen USP", issued: "2025-03-18", expires: "2030-03-17", uploaded: "2025-03-20T14:40:00+08:00", by: "Rodel Magdaraog", validatedAt: "2025-03-24T10:30:00+08:00" },
  ]),
  beneficialOwners: [
    owner("bo-albayox-1", "Rodolfo B. Magdaraog", "51.00", "Direct shareholding", "President", "612-000"),
    owner("bo-albayox-2", "Imelda C. Magdaraog", "29.00", "Direct shareholding", "Treasurer", "613-000"),
  ],
  beneficialOwnershipDeclaredAt: "2026-01-16T10:15:00+08:00",
  performance: [
    rating({
      id: "perf-albayox-1",
      contractNo: "CTR-2026-003",
      contractId: "ctr-2026-003",
      projectTitle: "Supply and Delivery of Medical Oxygen (Liquid and Cylinders), 12 Months",
      period: "Feb–Aug 2026 (interim)",
      quality: 4.6,
      timeliness: 4.0,
      compliance: 4.4,
      responsiveness: 4.3,
      ratedBy: "Grace Umali, RN",
      ratedAt: "2026-09-01T09:00:00+08:00",
      remarks: "Seven of twelve monthly deliveries accepted. One cylinder delivery arrived a day late during Typhoon Signal No. 2 in July.",
      interim: true,
    }),
    rating({
      id: "perf-albayox-2",
      contractNo: "CTR-2025-008",
      projectTitle: "Medical Oxygen Supply, 12 Months (FY 2025)",
      period: "Jan–Dec 2025",
      quality: 4.4,
      timeliness: 3.9,
      compliance: 4.0,
      responsiveness: 4.1,
      ratedBy: "Grace Umali, RN",
      ratedAt: "2026-01-12T10:00:00+08:00",
      remarks: "Supply was continuous. Product registration lapsed for three weeks in March 2025 until renewed.",
    }),
  ],
  history: [
    ...standardApproval("sup-albayox", "sup-albayox", "2017-08-24T10:30:00+08:00", "2017-08-28T09:00:00+08:00", "2017-09-01T15:00:00+08:00", "SR-2017-0003"),
    historyEntry("his-sup-albayox-04", "2025-03-03T15:00:00+08:00", "u-deguzman", "Suspend supplier", {
      code: "suspend",
      from: "approved",
      to: "suspended",
      reason: "FDA Certificate of Product Registration for medical oxygen expired on 28 Feb 2025; no renewed certificate on file.",
    }),
    bySupplier("his-sup-albayox-05", "2025-03-20T14:40:00+08:00", "sup-albayox", "Uploaded a new version of FDA product registration (v2)"),
    historyEntry("his-sup-albayox-06", "2025-03-24T10:45:00+08:00", "u-deguzman", "Reinstate supplier", {
      code: "reinstate",
      from: "suspended",
      to: "approved",
      reason: "Renewed CPR DR-XY49811 (valid until 17 Mar 2030) validated on 24 Mar 2025.",
    }),
  ],
});

const TABACO = finish({
  ...directoryIdentity("sup-tabaco"),
  status: "approved",
  number: "SR-2020-0006",
  organizationType: "Partnership",
  secDtiNo: "SEC Reg. No. A201503318",
  yearEstablished: 2015,
  submittedAt: "2020-02-10T09:30:00+08:00",
  reviewStartedAt: "2020-02-12T10:00:00+08:00",
  approvedAt: "2020-02-17T14:30:00+08:00",
  profileVersion: 5,
  inDirectory: true,
  documents: docs("sup-tabaco", "TMEC", [
    { req: "philgeps", ref: "PG-2015-0044780 — Platinum", issued: "2026-02-20", expires: "2027-02-19", uploaded: "2026-02-23T10:30:00+08:00", by: "Engr. Victor Balmadrid" },
    { req: "sec_dti", ref: "SEC Reg. No. A201503318 (partnership)", issued: "2015-03-30", uploaded: "2020-02-10T09:00:00+08:00", by: "Engr. Victor Balmadrid" },
    { req: "mayors_permit", ref: "BP-TBC-2026-00642", issued: "2026-01-21", expires: "2026-12-31", uploaded: "2026-01-26T08:40:00+08:00", by: "Engr. Victor Balmadrid" },
    { req: "bir_cor", ref: "RDO 068 · TIN 187-640-332-000", issued: "2015-04-14", uploaded: "2020-02-10T09:05:00+08:00", by: "Engr. Victor Balmadrid" },
    { req: "tax_clearance", ref: "TC-2026-068-00516", issued: "2026-03-03", expires: "2027-03-02", uploaded: "2026-03-05T14:00:00+08:00", by: "Engr. Victor Balmadrid" },
    { req: "afs", ref: "FY 2025 AFS · BIR RDO 068 stamped 13 Apr 2026", issued: "2026-04-13", expires: "2027-04-15", uploaded: "2026-04-15T11:20:00+08:00", by: "Engr. Victor Balmadrid" },
    { req: "omnibus", ref: "Doc. No. 311, Page 63, Book VII, Series of 2025", issued: "2025-10-03", expires: "2026-10-02", uploaded: "2025-10-06T09:40:00+08:00", by: "Engr. Victor Balmadrid" },
    { req: "fda_lto", ref: "CDRRHR-RRD-LTO-2024-00931 (radiation device service provider)", issued: "2024-08-15", expires: "2027-08-14", uploaded: "2024-08-19T10:00:00+08:00", by: "Engr. Victor Balmadrid" },
  ]),
  beneficialOwners: [
    owner("bo-tabaco-1", "Engr. Victor Balmadrid", "60.00", "Partner", "Managing Partner and Service Director", "332-000"),
    owner("bo-tabaco-2", "Rosalinda P. Balmadrid", "40.00", "Partner", "Partner", "894-000"),
  ],
  beneficialOwnershipDeclaredAt: "2026-02-23T10:30:00+08:00",
  performance: [
    rating({
      id: "perf-tabaco-1",
      contractNo: "CTR-2025-019",
      projectTitle: "CT and MRI Preventive Maintenance (FY 2025)",
      period: "Jan–Dec 2025",
      quality: 4.3,
      timeliness: 3.8,
      compliance: 4.1,
      responsiveness: 3.8,
      ratedBy: "Dr. Joel Morales",
      ratedAt: "2026-01-15T15:00:00+08:00",
      remarks: "Quarterly maintenance completed. Two corrective service calls exceeded the 24-hour response time.",
    }),
  ],
  history: standardApproval("sup-tabaco", "sup-tabaco", "2020-02-10T09:30:00+08:00", "2020-02-12T10:00:00+08:00", "2020-02-17T14:30:00+08:00", "SR-2020-0006"),
});

const LEGAZPILINEN = finish({
  ...directoryIdentity("sup-legazpilinen"),
  status: "approved",
  number: "SR-2022-0004",
  organizationType: "Corporation",
  secDtiNo: "SEC Reg. No. CS201800913",
  yearEstablished: 2018,
  submittedAt: "2022-01-17T10:30:00+08:00",
  reviewStartedAt: "2022-01-19T09:10:00+08:00",
  approvedAt: "2022-01-24T15:20:00+08:00",
  profileVersion: 4,
  inDirectory: true,
  documents: docs("sup-legazpilinen", "LHLGarments", [
    { req: "philgeps", ref: "PG-2018-0063342 — Platinum", issued: "2026-01-26", expires: "2027-01-25", uploaded: "2026-01-27T09:00:00+08:00", by: "Luzviminda Ranola" },
    { req: "sec_dti", ref: "SEC Reg. No. CS201800913", issued: "2018-02-12", uploaded: "2022-01-17T10:00:00+08:00", by: "Luzviminda Ranola" },
    { req: "mayors_permit", ref: "BP-LGZ-2026-000312 (conditional permit)", issued: "2026-01-15", expires: "2026-06-30", uploaded: "2026-01-16T10:30:00+08:00", by: "Luzviminda Ranola", validatedAt: "2026-01-19T09:00:00+08:00" },
    { req: "mayors_permit", v: 2, ref: "BP-LGZ-2026-007721", issued: "2026-08-18", expires: "2026-12-31", uploaded: "2026-08-20T11:05:00+08:00", by: "Luzviminda Ranola", validatedAt: "2026-08-22T09:30:00+08:00" },
    { req: "bir_cor", ref: "RDO 067 · TIN 412-078-925-000", issued: "2018-03-01", uploaded: "2022-01-17T10:05:00+08:00", by: "Luzviminda Ranola" },
    { req: "tax_clearance", ref: "TC-2026-067-00929", issued: "2026-02-11", expires: "2027-02-10", uploaded: "2026-02-12T13:10:00+08:00", by: "Luzviminda Ranola" },
    { req: "afs", ref: "FY 2025 AFS · eFPS ref. 2026-04-14-70228", issued: "2026-04-14", expires: "2027-04-15", uploaded: "2026-04-16T10:00:00+08:00", by: "Luzviminda Ranola" },
    { req: "omnibus", ref: "Doc. No. 45, Page 9, Book II, Series of 2026", issued: "2026-02-01", expires: "2027-01-31", uploaded: "2026-02-03T09:20:00+08:00", by: "Luzviminda Ranola" },
  ]),
  beneficialOwners: [
    owner("bo-lhl-1", "Luzviminda Ranola", "70.00", "Direct shareholding", "President and General Manager", "925-000"),
    owner("bo-lhl-2", "Arturo D. Ranola", "30.00", "Direct shareholding", "Treasurer", "926-000"),
  ],
  beneficialOwnershipDeclaredAt: "2026-02-03T09:20:00+08:00",
  performance: [
    rating({
      id: "perf-lhl-1",
      contractNo: "CTR-2024-015",
      projectTitle: "Hospital Linen and Patient Gowns (FY 2024)",
      period: "Apr–Jun 2024",
      quality: 4.1,
      timeliness: 4.2,
      compliance: 3.9,
      responsiveness: 4.0,
      ratedBy: "Grace Umali, RN",
      ratedAt: "2024-07-08T10:00:00+08:00",
      remarks: "One lot of draw sheets replaced for colour mismatch within five days.",
    }),
  ],
  history: [
    ...standardApproval("sup-legazpilinen", "sup-legazpilinen", "2022-01-17T10:30:00+08:00", "2022-01-19T09:10:00+08:00", "2022-01-24T15:20:00+08:00", "SR-2022-0004"),
    historyEntry("his-sup-legazpilinen-04", "2026-07-01T09:00:00+08:00", "u-deguzman", "Expired document noted", {
      note: "The conditional Mayor's permit on file expired on 30 Jun 2026. The supplier was reminded through the portal to upload the renewed permit.",
    }),
    bySupplier("his-sup-legazpilinen-05", "2026-08-20T11:05:00+08:00", "sup-legazpilinen", "Uploaded a new version of Mayor's permit (v2)"),
    historyEntry("his-sup-legazpilinen-06", "2026-08-22T09:30:00+08:00", "u-deguzman", "Validated Mayor's permit (v2) — valid"),
  ],
});

const CARAMOAN = finish({
  ...directoryIdentity("sup-caramoan"),
  status: "pending",
  number: "SR-2026-0029",
  organizationType: "Sole proprietorship",
  secDtiNo: "DTI BN No. 4417702",
  yearEstablished: 2026,
  submittedAt: "2026-09-02T14:12:00+08:00",
  profileVersion: 1,
  inDirectory: true,
  documents: docs("sup-caramoan", "CaramoanSurgical", [
    { req: "philgeps", ref: "PG-2026-0102218 — Platinum", issued: "2026-08-25", expires: "2027-08-24", uploaded: "2026-09-02T13:40:00+08:00", by: "Nilo Tuazon", validation: "pending" },
    { req: "sec_dti", ref: "DTI BN No. 4417702", issued: "2026-05-18", expires: "2031-05-18", uploaded: "2026-09-02T13:43:00+08:00", by: "Nilo Tuazon", validation: "pending" },
    { req: "mayors_permit", ref: "BP-IRG-2026-01188", issued: "2026-06-01", expires: "2026-12-31", uploaded: "2026-09-02T13:47:00+08:00", by: "Nilo Tuazon", validation: "pending" },
    { req: "bir_cor", ref: "RDO 066 · TIN 509-331-608-000", issued: "2026-06-08", uploaded: "2026-09-02T13:50:00+08:00", by: "Nilo Tuazon", validation: "pending" },
    { req: "tax_clearance", ref: "TC-2026-066-03519", issued: "2026-08-20", expires: "2027-08-19", uploaded: "2026-09-02T13:54:00+08:00", by: "Nilo Tuazon", validation: "pending" },
    { req: "afs", ref: "Audited opening balance sheet as of 31 May 2026", issued: "2026-07-15", expires: "2027-04-15", uploaded: "2026-09-02T13:58:00+08:00", by: "Nilo Tuazon", validation: "pending" },
    { req: "omnibus", ref: "Doc. No. 512, Page 103, Book III, Series of 2026", issued: "2026-08-28", expires: "2027-08-27", uploaded: "2026-09-02T14:02:00+08:00", by: "Nilo Tuazon", validation: "pending" },
    { req: "fda_lto", ref: "CDRRHR-RDI-LTO-2026-05530 (initial license)", issued: "2026-07-10", expires: "2027-07-09", uploaded: "2026-09-02T14:05:00+08:00", by: "Nilo Tuazon", validation: "pending" },
  ]),
  beneficialOwners: [owner("bo-caramoan-1", "Nilo Tuazon", "100.00", "Proprietor", "Owner", "608-000")],
  beneficialOwnershipDeclaredAt: "2026-09-02T14:08:00+08:00",
  performance: [],
  history: [bySupplier("his-sup-caramoan-01", "2026-09-02T14:12:00+08:00", "sup-caramoan", "Registration submitted through the supplier portal", { code: "submit", to: "pending" })],
});

const VIRAC_RETURN_REASON =
  "Please correct the following before resubmitting: (1) the BIR tax clearance expired on 31 Aug 2026 — upload a current clearance for bidding purposes; (2) the audited financial statements lack the BIR or eFPS filing stamp and the independent auditor's signed report; (3) the omnibus sworn statement is not notarised.";

const VIRAC = finish({
  ...directoryIdentity("sup-virac"),
  status: "returned",
  number: "SR-2026-0026",
  organizationType: "Sole proprietorship",
  secDtiNo: "DTI BN No. 4390215",
  yearEstablished: 2025,
  submittedAt: "2026-08-19T10:30:00+08:00",
  reviewStartedAt: "2026-08-26T09:15:00+08:00",
  returnReason: VIRAC_RETURN_REASON,
  returnedAt: "2026-09-04T16:20:00+08:00",
  profileVersion: 2,
  inDirectory: true,
  documents: docs("sup-virac", "VOIT", [
    { req: "philgeps", ref: "PG-2026-0098841 — Platinum", issued: "2026-08-12", expires: "2027-08-11", uploaded: "2026-08-19T10:10:00+08:00", by: "Charmaine Tabios", validatedAt: "2026-09-03T10:00:00+08:00" },
    { req: "sec_dti", ref: "DTI BN No. 4390215", issued: "2025-11-03", expires: "2030-11-03", uploaded: "2026-08-19T10:12:00+08:00", by: "Charmaine Tabios", validatedAt: "2026-09-03T10:05:00+08:00" },
    { req: "mayors_permit", ref: "BP-VRC-2026-00455", issued: "2026-02-02", expires: "2026-12-31", uploaded: "2026-08-19T10:15:00+08:00", by: "Charmaine Tabios", validatedAt: "2026-09-03T10:10:00+08:00" },
    { req: "bir_cor", ref: "RDO 069 · TIN 620-114-857-000", issued: "2025-11-20", uploaded: "2026-08-19T10:18:00+08:00", by: "Charmaine Tabios", validatedAt: "2026-09-03T10:15:00+08:00" },
    {
      req: "tax_clearance",
      ref: "TC-2025-069-00982",
      issued: "2025-09-01",
      expires: "2026-08-31",
      uploaded: "2026-08-19T10:21:00+08:00",
      by: "Charmaine Tabios",
      validation: "needs_correction",
      validatedAt: "2026-09-03T10:30:00+08:00",
      note: "Expired on 31 Aug 2026. Upload a current BIR tax clearance for bidding purposes.",
    },
    {
      req: "afs",
      ref: "FY 2025 financial statements",
      issued: "2026-05-30",
      expires: "2027-04-15",
      uploaded: "2026-08-19T10:24:00+08:00",
      by: "Charmaine Tabios",
      validation: "needs_correction",
      validatedAt: "2026-09-03T10:40:00+08:00",
      note: "The statements lack the BIR or eFPS filing stamp and the independent auditor's signed report.",
    },
    {
      req: "omnibus",
      ref: "Omnibus sworn statement dated 15 Aug 2026 (not notarised)",
      issued: "2026-08-15",
      expires: "2027-08-14",
      uploaded: "2026-08-19T10:27:00+08:00",
      by: "Charmaine Tabios",
      validation: "needs_correction",
      validatedAt: "2026-09-03T10:45:00+08:00",
      note: "Not notarised — the notarial acknowledgement page is missing.",
    },
  ]),
  beneficialOwners: [owner("bo-virac-1", "Ramil S. Tabios", "100.00", "Proprietor", "Proprietor", "857-000")],
  beneficialOwnershipDeclaredAt: "2026-08-19T10:28:00+08:00",
  performance: [],
  history: [
    bySupplier("his-sup-virac-01", "2026-08-19T10:30:00+08:00", "sup-virac", "Registration submitted through the supplier portal", { code: "submit", to: "pending" }),
    historyEntry("his-sup-virac-02", "2026-08-26T09:15:00+08:00", "u-deguzman", "Start review", { code: "start_review", from: "pending", to: "under_review" }),
    historyEntry("his-sup-virac-03", "2026-09-03T10:30:00+08:00", "u-deguzman", "Flagged tax clearance for correction", { reason: "Expired on 31 Aug 2026. Upload a current BIR tax clearance for bidding purposes." }),
    historyEntry("his-sup-virac-04", "2026-09-03T10:40:00+08:00", "u-deguzman", "Flagged audited financial statements for correction", {
      reason: "The statements lack the BIR or eFPS filing stamp and the independent auditor's signed report.",
    }),
    historyEntry("his-sup-virac-05", "2026-09-03T10:45:00+08:00", "u-deguzman", "Flagged omnibus sworn statement for correction", { reason: "Not notarised — the notarial acknowledgement page is missing." }),
    historyEntry("his-sup-virac-06", "2026-09-04T16:20:00+08:00", "u-deguzman", "Return for correction", { code: "return", from: "under_review", to: "returned", reason: VIRAC_RETURN_REASON }),
  ],
});

const BULUSAN_SUSPENSION_REASON =
  "Mayor's permit BP-SRG-2026-00318 expired on 30 Jun 2026 and no renewed permit was submitted within the 14-day notice period. Suspended until a renewed permit is submitted and validated.";

const BULUSAN = finish({
  ...directoryIdentity("sup-bulusan"),
  status: "suspended",
  number: "SR-2019-0014",
  organizationType: "Sole proprietorship",
  secDtiNo: "DTI BN No. 2011554",
  yearEstablished: 2012,
  submittedAt: "2019-04-29T11:00:00+08:00",
  reviewStartedAt: "2019-05-02T09:30:00+08:00",
  approvedAt: "2019-05-06T15:00:00+08:00",
  suspendedAt: "2026-07-15T16:00:00+08:00",
  decisionReason: BULUSAN_SUSPENSION_REASON,
  profileVersion: 8,
  inDirectory: true,
  documents: docs("sup-bulusan", "BulusanPharma", [
    { req: "philgeps", ref: "PG-2017-0057760 — Platinum", issued: "2026-03-16", expires: "2027-03-15", uploaded: "2026-03-17T10:00:00+08:00", by: "Edwin Gamboa" },
    { req: "sec_dti", ref: "DTI BN No. 2011554", issued: "2024-04-22", expires: "2029-04-22", uploaded: "2024-04-25T09:00:00+08:00", by: "Edwin Gamboa" },
    { req: "mayors_permit", ref: "BP-SRG-2025-00271", issued: "2025-01-24", expires: "2025-12-31", uploaded: "2025-01-27T09:30:00+08:00", by: "Edwin Gamboa", validatedAt: "2025-01-29T10:00:00+08:00" },
    {
      req: "mayors_permit",
      v: 2,
      ref: "BP-SRG-2026-00318 (conditional — pending fire safety inspection certificate)",
      issued: "2026-01-28",
      expires: "2026-06-30",
      uploaded: "2026-01-30T10:00:00+08:00",
      by: "Edwin Gamboa",
      validatedAt: "2026-02-02T09:30:00+08:00",
      note: "Conditional permit valid only until 30 Jun 2026.",
    },
    { req: "bir_cor", ref: "RDO 071 · TIN 733-205-146-000", issued: "2012-05-10", uploaded: "2019-04-29T10:40:00+08:00", by: "Edwin Gamboa" },
    { req: "tax_clearance", ref: "TC-2026-071-00388", issued: "2026-02-09", expires: "2027-02-08", uploaded: "2026-02-10T14:00:00+08:00", by: "Edwin Gamboa" },
    { req: "afs", ref: "FY 2025 AFS · BIR RDO 071 stamped 15 Apr 2026", issued: "2026-04-15", expires: "2027-04-15", uploaded: "2026-04-17T09:10:00+08:00", by: "Edwin Gamboa" },
    { req: "omnibus", ref: "Doc. No. 76, Page 16, Book V, Series of 2026", issued: "2026-02-12", expires: "2027-02-11", uploaded: "2026-02-13T10:20:00+08:00", by: "Edwin Gamboa" },
    { req: "fda_lto", ref: "CDRR-RDI-LTO-2025-04471 (drug distributor)", issued: "2025-01-20", expires: "2027-01-19", uploaded: "2025-01-22T09:00:00+08:00", by: "Edwin Gamboa" },
    { req: "product_reg", ref: "CPR list — 23 registered pharmaceutical products", issued: "2025-06-02", expires: "2027-06-01", uploaded: "2025-06-04T11:30:00+08:00", by: "Edwin Gamboa" },
  ]),
  beneficialOwners: [owner("bo-bulusan-1", "Edwin Gamboa", "100.00", "Proprietor", "Proprietor and Managing Director", "146-000")],
  beneficialOwnershipDeclaredAt: "2026-02-13T10:20:00+08:00",
  performance: [
    rating({
      id: "perf-bulusan-1",
      contractNo: "CTR-2025-022",
      projectTitle: "Antimicrobials and Intravenous Fluids (Q2 2025)",
      period: "Apr–Jun 2025",
      quality: 4.4,
      timeliness: 3.9,
      compliance: 4.0,
      responsiveness: 4.1,
      ratedBy: "Rowena Tolentino, RPh",
      ratedAt: "2025-07-15T10:00:00+08:00",
      remarks: "Cold-chain requirements met. One back-order of ceftriaxone filled after eight days.",
    }),
  ],
  history: [
    ...standardApproval("sup-bulusan", "sup-bulusan", "2019-04-29T11:00:00+08:00", "2019-05-02T09:30:00+08:00", "2019-05-06T15:00:00+08:00", "SR-2019-0014"),
    historyEntry("his-sup-bulusan-04", "2026-07-01T09:00:00+08:00", "u-deguzman", "Expiry notice sent to the supplier", {
      note: "Mayor's permit expired on 30 Jun 2026. The supplier was given 14 days (period pending validation) to submit a renewed permit.",
    }),
    historyEntry("his-sup-bulusan-05", "2026-07-15T16:00:00+08:00", "u-deguzman", "Suspend supplier", { code: "suspend", from: "approved", to: "suspended", reason: BULUSAN_SUSPENSION_REASON }),
  ],
});

const NAGAFURN = finish({
  id: "sup-nagafurn",
  name: "Naga Hospital Furniture and Fixtures, Inc.",
  tradeName: "NHF Inc.",
  tin: "604-219-773-000",
  address: "Zone 5, Barangay Del Rosario",
  city: "Naga City",
  province: "Camarines Sur",
  category: "Hospital Furniture & Fixtures",
  lineOfBusiness: "Hospital beds, overbed tables, bedside cabinets and fixtures",
  philgepsRef: "PG-2026-0100937",
  contactName: "Rogelio Pañares",
  contactPosition: "Marketing Manager",
  email: "bids@nhfinc.example",
  phone: "+63 54 555 0143",
  registeredAt: "2026-08-27",
  status: "under_review",
  number: "SR-2026-0028",
  organizationType: "Corporation",
  secDtiNo: "SEC Reg. No. CS201907735",
  yearEstablished: 2019,
  website: "www.nhfinc.example",
  submittedAt: "2026-08-27T15:40:00+08:00",
  reviewStartedAt: "2026-09-09T09:30:00+08:00",
  profileVersion: 1,
  inDirectory: false,
  documents: docs("sup-nagafurn", "NHF", [
    { req: "philgeps", ref: "PG-2026-0100937 — Platinum", issued: "2026-08-20", expires: "2027-08-19", uploaded: "2026-08-27T15:10:00+08:00", by: "Rogelio Pañares", validatedAt: "2026-09-09T10:10:00+08:00" },
    { req: "sec_dti", ref: "SEC Reg. No. CS201907735", issued: "2019-07-22", uploaded: "2026-08-27T15:14:00+08:00", by: "Rogelio Pañares", validatedAt: "2026-09-09T10:20:00+08:00" },
    { req: "mayors_permit", ref: "BP-NGA-2026-02215", issued: "2026-02-10", expires: "2026-12-31", uploaded: "2026-08-27T15:18:00+08:00", by: "Rogelio Pañares", validatedAt: "2026-09-09T10:35:00+08:00" },
    { req: "bir_cor", ref: "RDO 064 · TIN 604-219-773-000", issued: "2019-08-15", uploaded: "2026-08-27T15:22:00+08:00", by: "Rogelio Pañares", validatedAt: "2026-09-10T14:05:00+08:00" },
    { req: "tax_clearance", ref: "TC-2026-064-01982", issued: "2026-06-05", expires: "2027-06-04", uploaded: "2026-08-27T15:26:00+08:00", by: "Rogelio Pañares", validation: "pending" },
    { req: "afs", ref: "FY 2025 AFS · eFPS ref. 2026-04-15-92216", issued: "2026-04-15", expires: "2027-04-15", uploaded: "2026-08-27T15:31:00+08:00", by: "Rogelio Pañares", validation: "pending" },
    { req: "omnibus", ref: "Doc. No. 233, Page 47, Book X, Series of 2026", issued: "2026-08-24", expires: "2027-08-23", uploaded: "2026-08-27T15:35:00+08:00", by: "Rogelio Pañares", validation: "pending" },
  ]),
  beneficialOwners: [
    owner("bo-nhf-1", "Hernando C. Abad", "65.00", "Direct shareholding", "President", "773-000"),
    owner("bo-nhf-2", "Clarissa Abad-Lim", "35.00", "Direct shareholding", "Treasurer", "774-000"),
  ],
  beneficialOwnershipDeclaredAt: "2026-08-27T15:38:00+08:00",
  performance: [],
  history: [
    historyEntry("his-sup-nagafurn-01", "2026-08-27T15:40:00+08:00", "sup-nagafurn-rep", "Registration submitted through the supplier portal", {
      code: "submit",
      to: "pending",
      actorName: "Rogelio Pañares",
      actorRole: "Supplier representative",
    }),
    historyEntry("his-sup-nagafurn-02", "2026-09-09T09:30:00+08:00", "u-deguzman", "Start review", { code: "start_review", from: "pending", to: "under_review" }),
    historyEntry("his-sup-nagafurn-03", "2026-09-10T14:05:00+08:00", "u-deguzman", "Validated four documents — valid", { note: "PhilGEPS certificate, SEC registration, Mayor's permit and BIR registration validated." }),
  ],
});

const LIGAO_REJECTION_REASON =
  "The TIN on the BIR Certificate of Registration does not match the TIN declared in the application and on the PhilGEPS record, and the tax clearance could not be verified with the issuing BIR Revenue District Office. The company may apply again with corrected, verifiable documents.";

const LIGAO = finish({
  id: "sup-ligao",
  name: "Ligao Allied Medical Trading",
  tradeName: "Ligao Allied Medical",
  tin: "711-402-365-000",
  address: "Purok 2, Barangay Tuburan",
  city: "Ligao City",
  province: "Albay",
  category: "Medical & Surgical Supplies",
  lineOfBusiness: "Medical consumables and wound care products",
  philgepsRef: "PG-2026-0091176",
  contactName: "Jonathan Belmonte",
  contactPosition: "Owner",
  email: "ligaoallied@example.com",
  phone: "+63 52 555 0190",
  registeredAt: "2026-07-28",
  status: "rejected",
  number: "SR-2026-0021",
  organizationType: "Sole proprietorship",
  secDtiNo: "DTI BN No. 4288106",
  yearEstablished: 2025,
  submittedAt: "2026-07-28T09:50:00+08:00",
  reviewStartedAt: "2026-08-03T10:00:00+08:00",
  rejectedAt: "2026-08-14T15:30:00+08:00",
  decisionReason: LIGAO_REJECTION_REASON,
  profileVersion: 1,
  inDirectory: false,
  documents: docs("sup-ligao", "LigaoAllied", [
    { req: "philgeps", ref: "PG-2026-0091176 — Platinum", issued: "2026-07-10", expires: "2027-07-09", uploaded: "2026-07-28T09:20:00+08:00", by: "Jonathan Belmonte", validatedAt: "2026-08-05T10:00:00+08:00" },
    { req: "sec_dti", ref: "DTI BN No. 4288106", issued: "2025-09-15", expires: "2030-09-15", uploaded: "2026-07-28T09:23:00+08:00", by: "Jonathan Belmonte", validatedAt: "2026-08-05T10:05:00+08:00" },
    { req: "mayors_permit", ref: "BP-LGO-2026-00391", issued: "2026-03-02", expires: "2026-12-31", uploaded: "2026-07-28T09:26:00+08:00", by: "Jonathan Belmonte", validatedAt: "2026-08-05T10:10:00+08:00" },
    {
      req: "bir_cor",
      ref: "RDO 068 · TIN 711-402-356-000",
      issued: "2025-10-01",
      uploaded: "2026-07-28T09:30:00+08:00",
      by: "Jonathan Belmonte",
      validation: "needs_correction",
      validatedAt: "2026-08-10T11:00:00+08:00",
      note: "The TIN on Form 2303 (711-402-356-000) does not match the declared TIN (711-402-365-000) and the PhilGEPS record.",
    },
    {
      req: "tax_clearance",
      ref: "TC-2026-068-00705",
      issued: "2026-06-18",
      expires: "2027-06-17",
      uploaded: "2026-07-28T09:34:00+08:00",
      by: "Jonathan Belmonte",
      validation: "needs_correction",
      validatedAt: "2026-08-12T15:00:00+08:00",
      note: "Clearance number TC-2026-068-00705 could not be verified with BIR RDO 068.",
    },
    { req: "afs", ref: "FY 2025 AFS · BIR RDO 068 stamped 15 Apr 2026", issued: "2026-04-15", expires: "2027-04-15", uploaded: "2026-07-28T09:38:00+08:00", by: "Jonathan Belmonte", validatedAt: "2026-08-10T11:10:00+08:00" },
    { req: "omnibus", ref: "Doc. No. 301, Page 61, Book VI, Series of 2026", issued: "2026-07-20", expires: "2027-07-19", uploaded: "2026-07-28T09:42:00+08:00", by: "Jonathan Belmonte", validatedAt: "2026-08-10T11:15:00+08:00" },
    { req: "fda_lto", ref: "CDRRHR-RDI-LTO-2026-02204", issued: "2026-02-14", expires: "2027-02-13", uploaded: "2026-07-28T09:46:00+08:00", by: "Jonathan Belmonte", validatedAt: "2026-08-10T11:20:00+08:00" },
  ]),
  beneficialOwners: [owner("bo-ligao-1", "Jonathan Belmonte", "100.00", "Proprietor", "Owner", "365-000")],
  beneficialOwnershipDeclaredAt: "2026-07-28T09:48:00+08:00",
  performance: [],
  history: [
    historyEntry("his-sup-ligao-01", "2026-07-28T09:50:00+08:00", "sup-ligao-rep", "Registration submitted through the supplier portal", {
      code: "submit",
      to: "pending",
      actorName: "Jonathan Belmonte",
      actorRole: "Supplier representative",
    }),
    historyEntry("his-sup-ligao-02", "2026-08-03T10:00:00+08:00", "u-deguzman", "Start review", { code: "start_review", from: "pending", to: "under_review" }),
    historyEntry("his-sup-ligao-03", "2026-08-10T11:00:00+08:00", "u-deguzman", "Flagged BIR registration for correction", {
      reason: "The TIN on Form 2303 (711-402-356-000) does not match the declared TIN (711-402-365-000) and the PhilGEPS record.",
    }),
    historyEntry("his-sup-ligao-04", "2026-08-12T15:00:00+08:00", "u-deguzman", "Flagged tax clearance for correction", {
      reason: "Clearance number TC-2026-068-00705 could not be verified with BIR RDO 068.",
      note: "Verification requested from BIR RDO 068 on 11 Aug 2026; RDO replied that no such clearance was issued.",
    }),
    historyEntry("his-sup-ligao-05", "2026-08-14T15:30:00+08:00", "u-deguzman", "Reject registration", { code: "reject", from: "under_review", to: "rejected", reason: LIGAO_REJECTION_REASON }),
  ],
});

const MASBATE_BLACKLIST_REASON =
  "Blacklisted per BAC Resolution No. 2025-207, approved by the Head of Procuring Entity on 18 Nov 2025: contract CTR-2025-044 (patient monitors and infusion pumps) was terminated after the supplier delivered only 40% of the ordered units within the delivery period and did not respond to two notices to comply.";

const MASBATE = finish({
  id: "sup-masbate",
  name: "Masbate Integrated Hospital Supply Corp.",
  tradeName: "MIHS Corp.",
  tin: "815-330-472-000",
  address: "Quezon Street, Barangay Centro",
  city: "Masbate City",
  province: "Masbate",
  category: "Medical Equipment",
  lineOfBusiness: "Patient monitors, infusion pumps and hospital equipment",
  philgepsRef: "PG-2019-0071245",
  contactName: "Arnold Villacruz",
  contactPosition: "President",
  email: "sales@mihscorp.example",
  phone: "+63 56 555 0171",
  registeredAt: "2023-05-10",
  status: "blacklisted",
  number: "SR-2023-0012",
  organizationType: "Corporation",
  secDtiNo: "SEC Reg. No. CS201904418",
  yearEstablished: 2019,
  submittedAt: "2023-05-02T10:00:00+08:00",
  reviewStartedAt: "2023-05-04T09:00:00+08:00",
  approvedAt: "2023-05-10T14:00:00+08:00",
  blacklistedAt: "2025-11-20T15:00:00+08:00",
  blacklistUntil: "2026-11-19",
  decisionReason: MASBATE_BLACKLIST_REASON,
  profileVersion: 3,
  inDirectory: false,
  documents: docs("sup-masbate", "MIHS", [
    { req: "philgeps", ref: "PG-2019-0071245 — Platinum", issued: "2025-05-12", expires: "2026-05-11", uploaded: "2025-05-13T09:00:00+08:00", by: "Arnold Villacruz" },
    { req: "sec_dti", ref: "SEC Reg. No. CS201904418", issued: "2019-04-08", uploaded: "2023-05-02T09:30:00+08:00", by: "Arnold Villacruz" },
    { req: "mayors_permit", ref: "BP-MSB-2025-00612", issued: "2025-01-30", expires: "2025-12-31", uploaded: "2025-02-03T10:00:00+08:00", by: "Arnold Villacruz" },
    { req: "bir_cor", ref: "RDO 073 · TIN 815-330-472-000", issued: "2019-05-02", uploaded: "2023-05-02T09:35:00+08:00", by: "Arnold Villacruz" },
    { req: "tax_clearance", ref: "TC-2025-073-00144", issued: "2025-03-03", expires: "2026-03-02", uploaded: "2025-03-05T11:00:00+08:00", by: "Arnold Villacruz" },
    { req: "afs", ref: "FY 2024 AFS · BIR RDO 073 stamped 14 Apr 2025", issued: "2025-04-14", expires: "2026-04-15", uploaded: "2025-04-16T10:00:00+08:00", by: "Arnold Villacruz" },
    { req: "omnibus", ref: "Doc. No. 118, Page 24, Book II, Series of 2025", issued: "2025-02-20", expires: "2026-02-19", uploaded: "2025-02-21T09:00:00+08:00", by: "Arnold Villacruz" },
    { req: "fda_lto", ref: "CDRRHR-RDI-LTO-2023-09105", issued: "2023-04-10", expires: "2026-04-09", uploaded: "2023-05-02T09:40:00+08:00", by: "Arnold Villacruz" },
  ]),
  beneficialOwners: [
    owner("bo-mihs-1", "Arnold Villacruz", "70.00", "Direct shareholding", "President", "472-000"),
    owner("bo-mihs-2", "Marites G. Villacruz", "30.00", "Direct shareholding", "Treasurer", "473-000"),
  ],
  beneficialOwnershipDeclaredAt: "2025-02-21T09:00:00+08:00",
  performance: [
    rating({
      id: "perf-mihs-1",
      contractNo: "CTR-2025-044",
      projectTitle: "Patient Monitors and Infusion Pumps (Critical Care)",
      period: "May–Sep 2025 (terminated)",
      quality: 2.4,
      timeliness: 1.0,
      compliance: 1.5,
      responsiveness: 1.3,
      ratedBy: "Leonora Bañez, RN",
      ratedAt: "2025-09-18T10:00:00+08:00",
      remarks: "Delivered 40% of the ordered units by the end of the delivery period; contract terminated on 15 Sep 2025 after notices to comply went unanswered.",
    }),
  ],
  history: [
    historyEntry("his-sup-masbate-01", "2023-05-02T10:00:00+08:00", "sup-masbate-rep", "Registration submitted through the supplier portal", {
      code: "submit",
      to: "pending",
      actorName: "Arnold Villacruz",
      actorRole: "Supplier representative",
    }),
    historyEntry("his-sup-masbate-02", "2023-05-04T09:00:00+08:00", "u-deguzman", "Start review", { code: "start_review", from: "pending", to: "under_review" }),
    historyEntry("his-sup-masbate-03", "2023-05-10T14:00:00+08:00", "u-deguzman", "Approve registration", { code: "approve", from: "under_review", to: "approved", note: "All required documents validated. Registered as SR-2023-0012." }),
    historyEntry("his-sup-masbate-04", "2025-09-15T16:00:00+08:00", "u-salvador", "Contract termination recorded", { note: "Contract CTR-2025-044 terminated for failure to deliver within the delivery period." }),
    historyEntry("his-sup-masbate-05", "2025-11-20T15:00:00+08:00", "u-deguzman", "Record blacklisting", { code: "blacklist", from: "approved", to: "blacklisted", reason: MASBATE_BLACKLIST_REASON }),
  ],
});

export const SUPPLIER_PROFILES: SupplierProfile[] = [MAYON, ISAROG, BICOLDX, PACIFIC, ALBAYOX, TABACO, LEGAZPILINEN, CARAMOAN, VIRAC, BULUSAN, NAGAFURN, LIGAO, MASBATE];

/* ------------------------------------------------------------------------ */
/* Participations (SPINE bidders)                                            */
/* ------------------------------------------------------------------------ */

/** The matching sealed submission in the Bidding module's bidSubmissions (same id, receipt, hash and time). */
type BidRef = { id: string; receiptNo: string; hash: string; at: string };

type ParticipationSeed = {
  seq: number;
  key: string;
  supplierId: string;
  status: ParticipationStatus;
  joined: string;
  feeReceipt?: string;
  bid?: BidRef;
  outcome?: string;
  outcomeAt?: string;
  /** History label for the outcome, when it differs from the default for the status. */
  outcomeAction?: string;
  withdrawnAt?: string;
  withdrawReason?: string;
  clarifications?: Clarification[];
};

const OUTCOME_ACTION: Partial<Record<ParticipationStatus, string>> = {
  awarded: "Notice of Award issued",
  not_awarded: "Result recorded — not awarded",
  disqualified: "Post-qualification failed",
  lapsed: "Participation closed — no bid submitted",
};

function participation(seed: ParticipationSeed): SupplierParticipation {
  const project = spine(seed.key);
  const activityId = project.activityId ?? "";
  const activityRef = project.activityRef ?? "";
  const id = `spart-${String(seed.seq).padStart(3, "0")}`;
  const history: HistoryEntry[] = [
    bySupplier(`${id}-h1`, seed.joined, seed.supplierId, "Joined the opportunity", {
      note: seed.feeReceipt ? `Bidding documents fee recorded by the BAC Secretariat (OR No. ${seed.feeReceipt}).` : "Request for Quotation received.",
    }),
  ];
  if (seed.bid) {
    history.push(bySupplier(`${id}-h2`, seed.bid.at, seed.supplierId, "Sealed bid submitted", { note: `Receipt ${seed.bid.receiptNo}.` }));

    if (project.keyDates.opening && ["opened", "awarded", "not_awarded", "disqualified"].includes(seed.status)) {
      history.push(historyEntry(`${id}-h3`, project.keyDates.opening, "u-bautista", "Bid opened at the authorised opening", { note: "Opened in the presence of the BAC quorum and observers." }));
    }
  }

  if (seed.status === "withdrawn") {
    history.push(bySupplier(`${id}-h4`, seed.withdrawnAt ?? seed.joined, seed.supplierId, "Withdrew from the opportunity", { reason: seed.withdrawReason }));
  }

  const outcomeAction = seed.outcomeAction ?? OUTCOME_ACTION[seed.status];

  if (outcomeAction && seed.outcomeAt) {
    history.push(historyEntry(`${id}-h5`, seed.outcomeAt, "u-deguzman", outcomeAction, { note: seed.outcome }));
  }

  for (const question of seed.clarifications ?? []) {
    history.push(bySupplier(`${id}-q-${question.id}`, question.askedAt, seed.supplierId, "Asked a clarification", { note: question.section }));
  }

  history.sort((a, b) => a.at.localeCompare(b.at));

  return {
    id,
    status: seed.status,
    officeId: null,
    history,
    createdAt: seed.joined,
    updatedAt: history[history.length - 1]?.at ?? seed.joined,
    supplierId: seed.supplierId,
    activityId,
    activityRef,
    projectKey: seed.key,
    joinedAt: seed.joined,
    joinedBy: accountOf(seed.supplierId).name,
    docsFeeReceiptNo: seed.feeReceipt,
    submittedAt: seed.bid?.at,
    receiptNo: seed.bid?.receiptNo,
    receiptHash: seed.bid?.hash,
    submissionId: seed.bid?.id,
    outcome: seed.outcome,
    clarifications: seed.clarifications ?? [],
  };
}

export const SUPPLIER_PARTICIPATIONS: SupplierParticipation[] = [
  participation({ seq: 1, key: "reagents", supplierId: "sup-bicoldx", status: "awarded", joined: "2025-11-19T10:00:00+08:00", feeReceipt: "7702418", bid: { id: "bsub-2026-002-01", receiptNo: "RCPT-2026-002-0001", hash: "967a976ef6c9425126d38bcf1d8e96f8bf41ef7a81f8090d0ef3df74e5559cc0", at: "2025-12-05T09:12:44+08:00" }, outcomeAt: "2026-01-12T14:00:00+08:00", outcome: "Awarded — NOA-2026-002. Contract CTR-2026-002 completed and closed out on 31 Jul 2026." }),
  participation({ seq: 2, key: "reagents", supplierId: "sup-mayon", status: "not_awarded", joined: "2025-11-20T09:30:00+08:00", feeReceipt: "7702431", bid: { id: "bsub-2026-002-02", receiptNo: "RCPT-2026-002-0002", hash: "cb99ee0330ce8ad52ee2c06e94a18edfaac85a31400e440364ecb3f5c9ad8c10", at: "2025-12-08T14:47:19+08:00" }, outcomeAt: "2026-01-12T14:00:00+08:00", outcome: "Second-ranked bid. Not awarded." }),
  participation({ seq: 3, key: "oxygen", supplierId: "sup-albayox", status: "awarded", joined: "2025-11-25T11:10:00+08:00", feeReceipt: "7702566", bid: { id: "bsub-2026-001-01", receiptNo: "RCPT-2026-001-0001", hash: "0815a0a3b5d913f224b7489ce2e013bceb43903717bac3a51498cec4d2c5924c", at: "2025-12-11T10:05:27+08:00" }, outcomeAt: "2026-01-14T10:00:00+08:00", outcome: "Awarded — NOA-2026-001. Contract CTR-2026-003 under implementation since the Notice to Proceed on 2 Feb 2026." }),
  participation({ seq: 4, key: "oxygen", supplierId: "sup-isarog", status: "not_awarded", joined: "2025-11-26T14:00:00+08:00", feeReceipt: "7702581", bid: { id: "bsub-2026-001-02", receiptNo: "RCPT-2026-001-0002", hash: "cfedc150ac7bc0e4b32383b3d6d8400ef0c46267c47cbbfe4b888b185d5cec52", at: "2025-12-12T15:38:50+08:00" }, outcomeAt: "2026-01-14T10:00:00+08:00", outcome: "Non-responsive: the bid offered cylinder supply only, without the liquid oxygen tank on loan. Not awarded." }),
  participation({ seq: 5, key: "ctmaint", supplierId: "sup-tabaco", status: "awarded", joined: "2026-05-27T10:20:00+08:00", feeReceipt: "7719902", bid: { id: "bsub-2026-007-01", receiptNo: "RCPT-2026-007-0001", hash: "8d46ac0a37a2ee0f740ef35dae7ed671b4858835840deeece6d3f56da0f9992f", at: "2026-06-12T11:45:36+08:00" }, outcomeAt: "2026-08-10T15:00:00+08:00", outcome: "Awarded — NOA-2026-011. Contract CTR-2026-019 signed on 4 Sep 2026." }),
  participation({ seq: 6, key: "ctmaint", supplierId: "sup-mayon", status: "not_awarded", joined: "2026-05-28T09:00:00+08:00", feeReceipt: "7719915", bid: { id: "bsub-2026-007-02", receiptNo: "RCPT-2026-007-0002", hash: "30ba0bfd3523d8d9994d81315d21aec0f1912aff195587e0608ac5f0bb946692", at: "2026-06-15T16:20:09+08:00" }, outcomeAt: "2026-08-10T15:00:00+08:00", outcome: "Second-ranked bid. Not awarded." }),
  participation({ seq: 7, key: "surgical", supplierId: "sup-pacific", status: "awarded", joined: "2026-06-16T13:30:00+08:00", feeReceipt: "7724410", bid: { id: "bsub-2026-009-01", receiptNo: "RCPT-2026-009-0001", hash: "a23c6ce6902d3be2af7a61585c894c631930d893dfe5ec82ff7d196796ab0e1d", at: "2026-07-03T10:11:54+08:00" }, outcomeAt: "2026-09-02T11:00:00+08:00", outcome: "Awarded — NOA-2026-014 issued on 2 Sep 2026. Contract under legal review; performance security received." }),
  participation({ seq: 8, key: "surgical", supplierId: "sup-isarog", status: "not_awarded", joined: "2026-06-17T10:00:00+08:00", feeReceipt: "7724426", bid: { id: "bsub-2026-009-03", receiptNo: "RCPT-2026-009-0003", hash: "49f7c4ca08c2d75cc25be7d9015d6aafc98538083adf768b859c38fad89cc771", at: "2026-07-06T17:03:38+08:00" }, outcomeAt: "2026-09-03T09:00:00+08:00", outcome: "Responsive; ranked second. Not awarded." }),
  participation({ seq: 9, key: "surgical", supplierId: "sup-mayon", status: "not_awarded", joined: "2026-06-18T15:45:00+08:00", feeReceipt: "7724439", bid: { id: "bsub-2026-009-02", receiptNo: "RCPT-2026-009-0002", hash: "0d23740ee05a8502fc31200e7f254e9f8537c42981e3159b955543633c162606", at: "2026-07-06T14:26:03+08:00" }, outcomeAt: "2026-09-03T09:00:00+08:00", outcome: "Non-responsive: no mill certificate for the required AISI 410/420 steel grade. Protest PRT-2026-001 denied on 29 Jul 2026." }),
  participation({ seq: 10, key: "linen", supplierId: "sup-legazpilinen", status: "disqualified", joined: "2026-06-03T09:40:00+08:00", feeReceipt: "7721105", bid: { id: "bsub-2026-008-02", receiptNo: "RCPT-2026-008-0002", hash: "54ee691a6c7e12e94b9748de6743794e9a4e2414693b07dcc1dea5122b6d8274", at: "2026-06-22T09:15:47+08:00" }, outcomeAt: "2026-09-04T16:10:00+08:00", outcome: "Lowest calculated bid. Post-disqualified — the Mayor's permit expired on 30 Jun 2026, within the bid validity period. Motion for reconsideration MR-2026-004 pending." }),
  participation({ seq: 11, key: "linen", supplierId: "sup-isarog", status: "opened", joined: "2026-06-04T11:15:00+08:00", feeReceipt: "7721118", bid: { id: "bsub-2026-008-01", receiptNo: "RCPT-2026-008-0001", hash: "da1749a99eab41ae9fcce03e188734aad0062ee3a198aaa47ee4ffdb42a84c8c", at: "2026-06-19T13:30:12+08:00" }, outcome: "Second-lowest calculated bid. Under post-qualification — documents due 14 Sep 2026." }),
  participation({ seq: 12, key: "linen", supplierId: "sup-mayon", status: "opened", joined: "2026-06-05T09:10:00+08:00", feeReceipt: "7721127", bid: { id: "bsub-2026-008-03", receiptNo: "RCPT-2026-008-0003", hash: "d94282c0e253378c5dac43adcb7d662480f0b9fea67283bebb78360f950b40c4", at: "2026-06-22T16:52:29+08:00" }, outcome: "Third-lowest calculated bid." }),
  participation({ seq: 13, key: "ppe", supplierId: "sup-isarog", status: "opened", joined: "2026-08-18T10:30:00+08:00", bid: { id: "bsub-2026-031-01", receiptNo: "RCPT-2026-031-0001", hash: "21ab556a8b3d78e4ed2578f727a3a1fd5eb80d527038e4627a5003005b7fdaf2", at: "2026-08-24T09:40:15+08:00" }, outcome: "Lowest calculated quotation. Award recommended in BAC Resolution No. 2026-118 — awaiting HoPE approval." }),
  participation({ seq: 14, key: "ppe", supplierId: "sup-mayon", status: "opened", joined: "2026-08-18T14:00:00+08:00", bid: { id: "bsub-2026-031-02", receiptNo: "RCPT-2026-031-0002", hash: "720c982c5dc9eac546568de7abed343078b6392d737e2db5ecacd710e653d081", at: "2026-08-26T15:18:44+08:00" }, outcome: "Second-lowest quotation." }),
  participation({ seq: 15, key: "ppe", supplierId: "sup-pacific", status: "opened", joined: "2026-08-19T09:20:00+08:00", bid: { id: "bsub-2026-031-03", receiptNo: "RCPT-2026-031-0003", hash: "de3f63e4d575e4ce29a43054aef18013de3c8a2664f63a75b46cd20c75379b26", at: "2026-08-27T08:57:21+08:00" }, outcome: "Third-lowest quotation." }),
  participation({
    seq: 16,
    key: "hema",
    supplierId: "sup-mayon",
    status: "opened",
    joined: "2026-08-11T10:00:00+08:00",
    feeReceipt: "7730021",
    bid: { id: "bsub-2026-012-02", receiptNo: "RCPT-2026-012-0002", hash: "39386c24a8a7f5e56b8c45096692eb1541069601aaa05ea0700b5a83002e00df", at: "2026-09-01T11:04:33+08:00" },
    outcome: "Under technical evaluation.",
    clarifications: [
      {
        id: "clar-hema-1",
        section: "Section VII, item 9 — Reagent starter kit",
        question: "What monthly test volume should the three-month reagent starter kit be based on?",
        askedAt: "2026-08-21T11:30:00+08:00",
        askedBy: "Ricardo Llanes",
        status: "answered",
        answer: "1,800 tests per month, including controls and calibrators.",
        answeredAt: "2026-08-26T14:00:00+08:00",
        bulletinRef: "Bid Bulletin No. 1",
      },
    ],
  }),
  participation({ seq: 17, key: "hema", supplierId: "sup-bicoldx", status: "opened", joined: "2026-08-11T15:30:00+08:00", feeReceipt: "7730036", bid: { id: "bsub-2026-012-01", receiptNo: "RCPT-2026-012-0001", hash: "33164c95e6bea094c9f1a2c991794a5d0992d98fc6e3299ad0a1f0a199b484d6", at: "2026-08-27T15:22:10+08:00" }, outcome: "Passed the technical evaluation on every specification. Financial evaluation under way." }),
  participation({
    seq: 18,
    key: "hema",
    supplierId: "sup-tabaco",
    status: "disqualified",
    joined: "2026-08-13T09:00:00+08:00",
    feeReceipt: "7730052",
    bid: { id: "bsub-2026-012-03", receiptNo: "RCPT-2026-012-0003", hash: "6ae11ac06a8d951e5a1aa3c87fcb6c78c4478ff29558e1a81ed8ef74fd7cb2d9", at: "2026-09-02T17:41:05+08:00" },
    outcomeAt: "2026-09-08T11:20:00+08:00",
    outcomeAction: "Technical evaluation result — non-responsive",
    outcome: "Non-responsive: the offered analyzer is rated 60 samples per hour, below the 80 samples per hour minimum.",
  }),
  participation({
    seq: 19,
    key: "hema",
    supplierId: "sup-pacific",
    status: "withdrawn",
    joined: "2026-08-12T11:00:00+08:00",
    feeReceipt: "7730044",
    withdrawnAt: "2026-08-25T16:00:00+08:00",
    withdrawReason: "Unable to obtain the manufacturer's authorization for the offered analyzer before the deadline.",
  }),
  participation({ seq: 20, key: "icubeds", supplierId: "sup-mayon", status: "lapsed", joined: "2026-07-29T10:45:00+08:00", feeReceipt: "7727310", outcomeAt: "2026-08-18T10:00:00+08:00", outcome: "No bid submitted. The procurement was declared failed — no bids were received at the deadline." }),
  participation({
    seq: 21,
    key: "dr",
    supplierId: "sup-tabaco",
    status: "submitted",
    joined: "2026-08-31T09:30:00+08:00",
    feeReceipt: "7733108",
    bid: { id: "bsub-2026-015-01", receiptNo: "RCPT-2026-015-0001", hash: "2434b1c4a508817dc2bbb15fff8ee24dc8b0a0037b04cf1fa14d822ef73cd6f5", at: "2026-09-02T14:12:08+08:00" },
    clarifications: [
      {
        id: "clar-dr-1",
        section: "Section VII, item 3 — Detectors",
        question: "Section VII specifies 35 × 43 cm detectors, but chest imaging needs 43 × 43 cm. Which size will be evaluated?",
        askedAt: "2026-09-04T10:10:00+08:00",
        askedBy: "Engr. Victor Balmadrid",
        status: "answered",
        answer: "43 × 43 cm. The specification is amended by Bid Bulletin No. 1, and the deadline is extended to 22 September 2026.",
        answeredAt: "2026-09-08T15:00:00+08:00",
        bulletinRef: "BB-2026-015-01",
      },
    ],
  }),
  participation({
    seq: 22,
    key: "dr",
    supplierId: "sup-mayon",
    status: "submitted",
    joined: "2026-09-01T10:15:00+08:00",
    feeReceipt: "7733125",
    bid: { id: "bsub-2026-015-04", receiptNo: "RCPT-2026-015-0004", hash: "f9f9397e2c874f84fe715818d9d8ff43a62434dc0c54b9b59f3e094cf93df980", at: "2026-09-09T16:05:52+08:00" },
    clarifications: [
      {
        id: "clar-dr-2",
        section: "Section VI — Scope of delivery",
        question: "Is de-installation and disposal of the two existing CR units included in the scope?",
        askedAt: "2026-09-05T11:25:00+08:00",
        askedBy: "Ricardo Llanes",
        status: "answered",
        answer: "De-installation and hauling of the existing CR units to the hospital's property storage are included. Disposal follows government property rules and is not part of this contract.",
        answeredAt: "2026-09-08T15:05:00+08:00",
      },
      {
        id: "clar-dr-3",
        section: "Section II, ITB clause 18 — Bid security",
        question: "With the new deadline, must the bid security be valid from the new date?",
        askedAt: "2026-09-09T08:50:00+08:00",
        askedBy: "Ricardo Llanes",
        status: "answered",
        answer: "Yes. Bid securities must remain valid for 120 calendar days from the new deadline of 22 September 2026.",
        answeredAt: "2026-09-10T10:20:00+08:00",
      },
      {
        id: "clar-dr-4",
        section: "Bid Bulletin No. 1, item 3 — Site preparation",
        question: "Does the radiation shielding verification of X-ray Rooms 1 and 2 include any lead-lining works by the supplier, or only the survey and the certificate?",
        askedAt: "2026-09-10T16:05:00+08:00",
        askedBy: "Ricardo Llanes",
        status: "pending",
      },
    ],
  }),
  participation({
    seq: 23,
    key: "dr",
    supplierId: "sup-isarog",
    status: "withdrawn",
    joined: "2026-08-29T13:40:00+08:00",
    feeReceipt: "7733094",
    bid: { id: "bsub-2026-015-02", receiptNo: "RCPT-2026-015-0002", hash: "f38f0c7451c1951d25ccbcb5e036896a8dadf020f9825cfc7282a868a92dca05", at: "2026-09-04T10:20:41+08:00" },
    withdrawnAt: "2026-09-08T15:02:00+08:00",
    withdrawReason: "Letter of withdrawal dated 8 Sep 2026: the principal withdrew its distributor authorisation for the Bicol Region. The sealed bid was returned unopened.",
  }),
  participation({ seq: 24, key: "dr", supplierId: "sup-pacific", status: "submitted", joined: "2026-08-31T15:20:00+08:00", feeReceipt: "7733112", bid: { id: "bsub-2026-015-03", receiptNo: "RCPT-2026-015-0003", hash: "79522d0bcf5305227517b09a0cc487f034a077b9b24a20f89b350a01f310721c", at: "2026-09-07T09:48:17+08:00" } }),
  participation({ seq: 25, key: "dr", supplierId: "sup-bicoldx", status: "submitted", joined: "2026-09-01T09:05:00+08:00", feeReceipt: "7733119", bid: { id: "bsub-2026-015-05", receiptNo: "RCPT-2026-015-0005", hash: "5e200d1c5117b0659ccbef47102b16088518598f098321de745ae88fefa2fb8b", at: "2026-09-10T11:37:26+08:00" } }),
];

/* ------------------------------------------------------------------------ */
/* Supplier notices (portal)                                                  */
/* ------------------------------------------------------------------------ */

function notice(seed: Omit<SupplierNotice, "readBy"> & { readBy?: string[] }): SupplierNotice {
  return { ...seed, readBy: seed.readBy ?? [] };
}

export const SUPPLIER_NOTICES: SupplierNotice[] = [
  notice({
    id: "snot-001",
    kind: "opportunity",
    audience: "all_registered",
    activityId: "act-2026-016",
    reference: "BRHMC-CB-2026-016",
    title: "Invitation to Bid: Type II Patient Transport Ambulance (1 Unit)",
    body: "BRHMC invites bids for one (1) Type II patient transport ambulance. ABC ₱4,200,000.00. Pre-bid conference on 17 Sep 2026, 9:00 AM. Deadline for bids: 30 Sep 2026, 10:00 AM.",
    sentAt: "2026-09-09T10:00:00+08:00",
    tone: "brand",
    readBy: ["sup-mayon", "sup-tabaco"],
  }),
  notice({
    id: "snot-002",
    kind: "opportunity",
    audience: "all_registered",
    activityId: "act-2026-015",
    reference: "BRHMC-CB-2026-015",
    title: "Invitation to Bid: Digital Radiography System Upgrade (2 Units)",
    body: "BRHMC invites bids for two (2) digital radiography systems. ABC ₱12,400,000.00. Pre-bid conference on 4 Sep 2026, 10:00 AM.",
    sentAt: "2026-08-28T10:00:00+08:00",
    tone: "brand",
    readBy: ["sup-mayon", "sup-tabaco", "sup-pacific", "sup-bicoldx"],
  }),
  notice({
    id: "snot-003",
    kind: "bid_bulletin",
    audience: "participants",
    activityId: "act-2026-015",
    reference: "Bid Bulletin No. 1",
    title: "Bid Bulletin No. 1 — BRHMC-CB-2026-015",
    body: "Detector size amended to 43 × 43 cm, a DICOM 3.0 conformance statement is required with the technical proposal, radiation shielding verification is added to site preparation, and the deadline for bids moves to 22 Sep 2026, 10:00 AM. Bids open at 10:30 AM.",
    sentAt: "2026-09-08T15:05:00+08:00",
    tone: "warning",
    readBy: ["sup-tabaco"],
  }),
  notice({
    id: "snot-004",
    kind: "clarification",
    audience: "supplier",
    supplierId: "sup-tabaco",
    activityId: "act-2026-015",
    reference: "Bid Bulletin No. 1",
    title: "Your clarification request was answered",
    body: "Your question on the detector size (BRHMC-CB-2026-015) was answered in Bid Bulletin No. 1: 43 × 43 cm wireless flat-panel detectors are required.",
    sentAt: "2026-09-08T15:10:00+08:00",
    tone: "info",
    readBy: ["sup-tabaco"],
  }),
  notice({
    id: "snot-005",
    kind: "clarification",
    audience: "supplier",
    supplierId: "sup-mayon",
    activityId: "act-2026-015",
    reference: "BRHMC-CB-2026-015",
    title: "Your clarification request was answered",
    body: "Your question on the de-installation of the existing CR units (BRHMC-CB-2026-015) was answered by the BAC Secretariat. The answer is published to every prospective bidder.",
    sentAt: "2026-09-08T15:10:00+08:00",
    tone: "info",
  }),
  notice({
    id: "snot-006",
    kind: "noa",
    audience: "supplier",
    supplierId: "sup-pacific",
    activityId: "act-2026-009",
    reference: "NOA-2026-014",
    title: "Notice of Award NOA-2026-014",
    body: "BRHMC awards BRHMC-CB-2026-009 (Replenishment of Major Surgical Instrument Sets) to Pacific Healthcare Distributors Co. for ₱2,087,400.00. Please coordinate with the Procurement Unit for the signing of the contract.",
    sentAt: "2026-09-02T11:00:00+08:00",
    tone: "success",
    readBy: ["sup-pacific"],
  }),
  notice({
    id: "snot-007",
    kind: "award_result",
    audience: "supplier",
    supplierId: "sup-isarog",
    activityId: "act-2026-009",
    reference: "BRHMC-CB-2026-009",
    title: "Result of BRHMC-CB-2026-009",
    body: "The contract for the Replenishment of Major Surgical Instrument Sets was awarded to another bidder. Thank you for participating.",
    sentAt: "2026-09-03T09:00:00+08:00",
    tone: "neutral",
  }),
  notice({
    id: "snot-008",
    kind: "award_result",
    audience: "supplier",
    supplierId: "sup-mayon",
    activityId: "act-2026-009",
    reference: "BRHMC-CB-2026-009",
    title: "Result of BRHMC-CB-2026-009",
    body: "The contract for the Replenishment of Major Surgical Instrument Sets was awarded to another bidder. Thank you for participating.",
    sentAt: "2026-09-03T09:00:00+08:00",
    tone: "neutral",
    readBy: ["sup-mayon"],
  }),
  notice({
    id: "snot-009",
    kind: "post_qualification",
    audience: "supplier",
    supplierId: "sup-legazpilinen",
    activityId: "act-2026-008",
    reference: "BRHMC-CB-2026-008",
    title: "Post-qualification result — BRHMC-CB-2026-008",
    body: "Your bid for Hospital Linen and Patient Gowns was post-disqualified: the Mayor's permit expired on 30 Jun 2026, within the bid validity period. You may file a motion for reconsideration within three (3) calendar days (period pending validation).",
    sentAt: "2026-09-04T16:30:00+08:00",
    tone: "danger",
    readBy: ["sup-legazpilinen"],
  }),
  notice({
    id: "snot-010",
    kind: "post_qualification",
    audience: "supplier",
    supplierId: "sup-isarog",
    activityId: "act-2026-008",
    reference: "BRHMC-CB-2026-008",
    title: "Your bid is under post-qualification",
    body: "Your bid for Hospital Linen and Patient Gowns is now under post-qualification. Submit the requested documents to the BAC Secretariat by 14 Sep 2026, 5:00 PM.",
    sentAt: "2026-09-07T09:05:00+08:00",
    tone: "info",
    readBy: ["sup-isarog"],
  }),
  notice({
    id: "snot-011",
    kind: "opening",
    audience: "participants",
    activityId: "act-2026-012",
    reference: "BRHMC-CB-2026-012",
    title: "Bids opened — BRHMC-CB-2026-012",
    body: "Three bids were opened on 3 Sep 2026 in the presence of the BAC and observers. Technical evaluation is under way.",
    sentAt: "2026-09-03T12:00:00+08:00",
    tone: "info",
    readBy: ["sup-bicoldx"],
  }),
  notice({
    id: "snot-012",
    kind: "bid_bulletin",
    audience: "participants",
    activityId: "act-2026-012",
    reference: "Bid Bulletin No. 1",
    title: "Bid Bulletin No. 1 — BRHMC-CB-2026-012",
    body: "The reagent starter kit covers three months based on 1,800 tests per month, including controls and calibrators. The deadline is unchanged.",
    sentAt: "2026-08-26T14:05:00+08:00",
    tone: "warning",
    readBy: ["sup-mayon", "sup-bicoldx", "sup-tabaco"],
  }),
  notice({
    id: "snot-013",
    kind: "opening",
    audience: "participants",
    activityId: "act-2026-031",
    reference: "BRHMC-SVP-2026-031",
    title: "Quotations opened — BRHMC-SVP-2026-031",
    body: "Three quotations for the Personal Protective Equipment (Q4 Replenishment) were opened on 27 Aug 2026. The BAC is evaluating the quotations.",
    sentAt: "2026-08-27T15:00:00+08:00",
    tone: "info",
    readBy: ["sup-isarog", "sup-pacific"],
  }),
  notice({
    id: "snot-014",
    kind: "participation",
    audience: "supplier",
    supplierId: "sup-mayon",
    activityId: "act-2026-010",
    reference: "BRHMC-CB-2026-010",
    title: "Procurement declared failed — BRHMC-CB-2026-010",
    body: "No bids were received at the deadline on 18 Aug 2026 for the ICU Beds with Pressure-Relief Mattresses. The BAC will announce the re-bidding.",
    sentAt: "2026-08-19T09:00:00+08:00",
    tone: "warning",
    readBy: ["sup-mayon"],
  }),
  notice({
    id: "snot-015",
    kind: "registration",
    audience: "supplier",
    supplierId: "sup-virac",
    reference: "SR-2026-0026",
    title: "Registration returned for correction",
    body: VIRAC_RETURN_REASON,
    sentAt: "2026-09-04T16:25:00+08:00",
    tone: "warning",
  }),
  notice({
    id: "snot-016",
    kind: "registration",
    audience: "supplier",
    supplierId: "sup-caramoan",
    reference: "SR-2026-0029",
    title: "Registration received",
    body: "Your registration SR-2026-0029 was received with 8 documents. The BAC Secretariat will validate each document; reviews usually take up to seven working days (target pending validation).",
    sentAt: "2026-09-02T14:12:00+08:00",
    tone: "info",
    readBy: ["sup-caramoan"],
  }),
  notice({
    id: "snot-017",
    kind: "eligibility",
    audience: "supplier",
    supplierId: "sup-bulusan",
    reference: "SR-2019-0014",
    title: "Account suspended",
    body: BULUSAN_SUSPENSION_REASON,
    sentAt: "2026-07-15T16:05:00+08:00",
    tone: "danger",
    readBy: ["sup-bulusan"],
  }),
  notice({
    id: "snot-018",
    kind: "document",
    audience: "supplier",
    supplierId: "sup-bulusan",
    title: "Mayor's permit expired",
    body: "Your Mayor's permit BP-SRG-2026-00318 expired on 30 Jun 2026. Submit a renewed permit within 14 days (period pending validation) to avoid suspension.",
    sentAt: "2026-07-01T09:00:00+08:00",
    tone: "warning",
    readBy: ["sup-bulusan"],
  }),
  notice({
    id: "snot-019",
    kind: "document",
    audience: "supplier",
    supplierId: "sup-mayon",
    title: "Tax clearance expires on 28 Sep 2026",
    body: "Upload your renewed BIR tax clearance before 28 Sep 2026 to keep joining opportunities and submitting bids without interruption.",
    sentAt: "2026-08-29T08:00:00+08:00",
    tone: "warning",
  }),
  notice({
    id: "snot-020",
    kind: "document",
    audience: "supplier",
    supplierId: "sup-isarog",
    title: "PhilGEPS certificate expires on 5 Oct 2026",
    body: "Renew your PhilGEPS Platinum membership and upload the new certificate before 5 Oct 2026.",
    sentAt: "2026-09-05T08:00:00+08:00",
    tone: "warning",
  }),
  notice({
    id: "snot-021",
    kind: "document",
    audience: "supplier",
    supplierId: "sup-albayox",
    title: "FDA License to Operate expires on 26 Sep 2026",
    body: "Upload your renewed FDA License to Operate before 26 Sep 2026. An expired license blocks participation in new opportunities.",
    sentAt: "2026-08-27T08:00:00+08:00",
    tone: "warning",
    readBy: ["sup-albayox"],
  }),
  notice({
    id: "snot-022",
    kind: "document",
    audience: "supplier",
    supplierId: "sup-tabaco",
    title: "Omnibus sworn statement expires on 2 Oct 2026",
    body: "Upload a newly notarised omnibus sworn statement before 2 Oct 2026.",
    sentAt: "2026-09-02T08:00:00+08:00",
    tone: "warning",
  }),
  notice({
    id: "snot-023",
    kind: "noa",
    audience: "supplier",
    supplierId: "sup-albayox",
    activityId: "act-2026-001",
    reference: "NOA-2026-001",
    title: "Notice of Award NOA-2026-001",
    body: "BRHMC awards BRHMC-CB-2026-001 (Supply and Delivery of Medical Oxygen, 12 Months) to Albay Oxygen and Industrial Gases, Inc. for ₱5,988,000.00.",
    sentAt: "2026-01-14T10:00:00+08:00",
    tone: "success",
    readBy: ["sup-albayox"],
  }),
  notice({
    id: "snot-024",
    kind: "participation",
    audience: "supplier",
    supplierId: "sup-bicoldx",
    activityId: "act-2026-002",
    reference: "CTR-2026-002",
    title: "Contract CTR-2026-002 closed out",
    body: "Final acceptance of the Clinical Chemistry Reagents and Consumables contract was completed. Your performance rating for this contract is 4.6 of 5.",
    sentAt: "2026-07-31T15:00:00+08:00",
    tone: "success",
    readBy: ["sup-bicoldx"],
  }),
  notice({
    id: "snot-025",
    kind: "document",
    audience: "supplier",
    supplierId: "sup-legazpilinen",
    title: "Mayor's permit validated",
    body: "Your renewed Mayor's permit BP-LGZ-2026-007721 was validated and is on file until 31 Dec 2026.",
    sentAt: "2026-08-22T09:35:00+08:00",
    tone: "success",
    readBy: ["sup-legazpilinen"],
  }),
  notice({
    id: "snot-026",
    kind: "noa",
    audience: "supplier",
    supplierId: "sup-tabaco",
    activityId: "act-2026-007",
    reference: "NOA-2026-011",
    title: "Notice of Award NOA-2026-011",
    body: "BRHMC awards BRHMC-CB-2026-007 (CT Scanner Preventive Maintenance and Repair Services, 12 Months) to Tabaco Medical Equipment Center for ₱1,398,000.00.",
    sentAt: "2026-08-10T15:00:00+08:00",
    tone: "success",
    readBy: ["sup-tabaco"],
  }),
  notice({
    id: "snot-027",
    kind: "clarification",
    audience: "supplier",
    supplierId: "sup-mayon",
    activityId: "act-2026-015",
    reference: "BRHMC-CB-2026-015",
    title: "Your clarification request was answered",
    body: "Your question on the validity of the bid security (BRHMC-CB-2026-015) was answered: bid securities must remain valid for 120 calendar days from the new deadline of 22 Sep 2026.",
    sentAt: "2026-09-10T10:25:00+08:00",
    tone: "info",
  }),
  notice({
    id: "snot-028",
    kind: "receipt",
    audience: "supplier",
    supplierId: "sup-tabaco",
    activityId: "act-2026-015",
    reference: "RCPT-2026-015-0001",
    title: "Bid receipt RCPT-2026-015-0001",
    body: "Your sealed bid for BRHMC-CB-2026-015 was received on 2 Sep 2026, 2:12 PM. Keep the receipt hash 2434b1c4a508817d… for your records.",
    sentAt: "2026-09-02T14:12:10+08:00",
    tone: "success",
    readBy: ["sup-tabaco"],
  }),
  notice({
    id: "snot-029",
    kind: "receipt",
    audience: "supplier",
    supplierId: "sup-mayon",
    activityId: "act-2026-015",
    reference: "RCPT-2026-015-0004",
    title: "Bid receipt RCPT-2026-015-0004",
    body: "Your sealed bid for BRHMC-CB-2026-015 was received on 9 Sep 2026, 4:05 PM. Keep the receipt hash f9f9397e2c874f84… for your records.",
    sentAt: "2026-09-09T16:05:55+08:00",
    tone: "success",
    readBy: ["sup-mayon"],
  }),
  notice({
    id: "snot-030",
    kind: "participation",
    audience: "supplier",
    supplierId: "sup-isarog",
    activityId: "act-2026-015",
    reference: "RCPT-2026-015-0002",
    title: "Bid withdrawal recorded — BRHMC-CB-2026-015",
    body: "Your letter of withdrawal dated 8 Sep 2026 was received. Sealed bid RCPT-2026-015-0002 is returned unopened.",
    sentAt: "2026-09-08T15:10:00+08:00",
    tone: "neutral",
    readBy: ["sup-isarog"],
  }),
  notice({
    id: "snot-031",
    kind: "receipt",
    audience: "supplier",
    supplierId: "sup-pacific",
    activityId: "act-2026-015",
    reference: "RCPT-2026-015-0003",
    title: "Bid receipt RCPT-2026-015-0003",
    body: "Your sealed bid for BRHMC-CB-2026-015 was received on 7 Sep 2026, 9:48 AM. Keep the receipt hash 79522d0bcf530522… for your records.",
    sentAt: "2026-09-07T09:48:20+08:00",
    tone: "success",
    readBy: ["sup-pacific"],
  }),
  notice({
    id: "snot-032",
    kind: "receipt",
    audience: "supplier",
    supplierId: "sup-bicoldx",
    activityId: "act-2026-015",
    reference: "RCPT-2026-015-0005",
    title: "Bid receipt RCPT-2026-015-0005",
    body: "Your sealed bid for BRHMC-CB-2026-015 was received on 10 Sep 2026, 11:37 AM. Keep the receipt hash 5e200d1c5117b065… for your records.",
    sentAt: "2026-09-10T11:37:30+08:00",
    tone: "success",
  }),
];

/* ------------------------------------------------------------------------ */
/* Staff notifications and audit events                                      */
/* ------------------------------------------------------------------------ */

export const SUPPLIER_NOTIFICATIONS: NotificationItem[] = [
  {
    id: "ntf-sup-001",
    at: "2026-09-02T14:12:00+08:00",
    title: "New supplier registration received",
    body: "Caramoan Surgical Instruments Enterprise (SR-2026-0029) submitted a registration with 8 documents for validation.",
    href: routes.supplier("sup-caramoan"),
    tone: "info",
    module: "suppliers",
    recipientRoleCodes: ["bac_secretariat"],
    readBy: [],
  },
  {
    id: "ntf-sup-002",
    at: "2026-09-11T06:00:00+08:00",
    title: "Supplier documents expiring within 30 days",
    body: "Four approved suppliers have documents expiring by 11 Oct 2026: Mayon Medical (tax clearance), AlbayOx (FDA License to Operate), TMEC (omnibus sworn statement) and Isarog Biomedical (PhilGEPS certificate).",
    href: routes.suppliers,
    tone: "warning",
    module: "suppliers",
    recipientRoleCodes: ["bac_secretariat"],
    readBy: [],
  },
  {
    id: "ntf-sup-003",
    at: "2026-09-10T14:05:00+08:00",
    title: "Registration review in progress",
    body: "Naga Hospital Furniture and Fixtures, Inc. (SR-2026-0028) — three documents still await validation.",
    href: routes.supplier("sup-nagafurn"),
    tone: "brand",
    module: "suppliers",
    recipientRoleCodes: ["bac_secretariat"],
    readBy: ["u-deguzman"],
  },
  {
    id: "ntf-sup-004",
    at: "2026-09-07T14:22:00+08:00",
    title: "Beneficial ownership declaration updated",
    body: "Mayon Medical Supplies Corporation updated its beneficial ownership declaration. Mayon is a bidder in BRHMC-CB-2026-012 and has joined BRHMC-CB-2026-015.",
    href: `${routes.supplier("sup-mayon")}?tab=ownership`,
    tone: "info",
    module: "suppliers",
    recipientRoleCodes: ["legal_officer"],
    readBy: [],
  },
  {
    id: "ntf-sup-005",
    at: "2026-07-15T16:05:00+08:00",
    title: "Supplier suspended: Bulusan Pharma Trading",
    body: "Suspended for an expired Mayor's permit. The supplier cannot join opportunities or submit bids until reinstated.",
    href: routes.supplier("sup-bulusan"),
    tone: "danger",
    module: "suppliers",
    recipientRoleCodes: ["bac_chair", "procurement_officer", "hope"],
    readBy: ["u-bautista", "u-salvador"],
  },
  {
    id: "ntf-sup-006",
    at: "2026-08-22T09:35:00+08:00",
    title: "Renewed business permit validated",
    body: "Legazpi Hospital Linens and Garments Co. — Mayor's permit BP-LGZ-2026-007721 validated (valid until 31 Dec 2026).",
    href: routes.supplier("sup-legazpilinen"),
    tone: "success",
    module: "suppliers",
    recipientRoleCodes: ["twg_evaluator", "bac_chair"],
    readBy: ["u-reyes"],
  },
  {
    id: "ntf-sup-007",
    at: "2026-09-10T16:05:00+08:00",
    title: "Clarification request received — BRHMC-CB-2026-015",
    body: "Mayon Medical Supplies Corporation asked whether room shielding for the digital radiography systems is part of the supplier's scope.",
    href: routes.activity("act-2026-015"),
    tone: "info",
    module: "suppliers",
    recipientRoleCodes: ["bac_secretariat"],
    readBy: [],
  },
];

function audit(id: string, at: string, actorId: string, actorName: string, action: string, entityId: string, entityLabel: string, summary: string, reason?: string): AuditEvent {
  return { id, at, actorId, actorName, action, entityType: "suppliers", entityId, entityLabel, officeId: null, summary, reason, ipAddress: "10.20.4.17" };
}

export const SUPPLIER_AUDIT: AuditEvent[] = [
  audit("aud-sup-001", "2026-09-04T16:20:00+08:00", "u-deguzman", SECRETARIAT, "suppliers.registration.return", "sup-virac", "SR-2026-0026", "Return for correction: SR-2026-0026", VIRAC_RETURN_REASON),
  audit("aud-sup-002", "2026-09-09T09:30:00+08:00", "u-deguzman", SECRETARIAT, "suppliers.registration.start_review", "sup-nagafurn", "SR-2026-0028", "Start review: SR-2026-0028"),
  audit("aud-sup-003", "2026-07-15T16:00:00+08:00", "u-deguzman", SECRETARIAT, "suppliers.eligibility.suspend", "sup-bulusan", "SR-2019-0014", "Suspend supplier: SR-2019-0014", BULUSAN_SUSPENSION_REASON),
  audit("aud-sup-004", "2026-08-14T15:30:00+08:00", "u-deguzman", SECRETARIAT, "suppliers.registration.reject", "sup-ligao", "SR-2026-0021", "Reject registration: SR-2026-0021", LIGAO_REJECTION_REASON),
  audit("aud-sup-005", "2025-11-20T15:00:00+08:00", "u-deguzman", SECRETARIAT, "suppliers.eligibility.blacklist", "sup-masbate", "SR-2023-0012", "Record blacklisting: SR-2023-0012", MASBATE_BLACKLIST_REASON),
  audit("aud-sup-006", "2026-08-22T09:30:00+08:00", "u-deguzman", SECRETARIAT, "suppliers.document.validate", "sup-legazpilinen", "SR-2022-0004", "Validated Mayor's permit (v2) — valid"),
  audit("aud-sup-007", "2026-09-03T10:30:00+08:00", "u-deguzman", SECRETARIAT, "suppliers.document.validate", "sup-virac", "SR-2026-0026", "Flagged tax clearance for correction", "Expired on 31 Aug 2026."),
  audit("aud-sup-008", "2026-09-07T14:22:00+08:00", "acct-mayon", "Ricardo Llanes", "suppliers.beneficial_ownership.update", "sup-mayon", "SR-2021-0009", "Beneficial ownership declaration updated by the supplier"),
];
