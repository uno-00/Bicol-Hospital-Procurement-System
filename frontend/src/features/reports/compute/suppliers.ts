import { CHART_COLORS } from "@/components/ui/tone";
import { routes } from "@/config/routes";
import { daysFromToday } from "@/mock/clock";
import { SUPPLIERS } from "@/mock/directory";
import type { SupplierBase, Tone } from "@/mock/types";
import { withinRange } from "../scope";
import { participantIds, supplierDocuments } from "../sources";
import { scopedProjects, type ReportContext } from "./context";
import { AWARDED_STAGES } from "./pipeline";

export type DocumentValidity = "valid" | "expiring" | "expired" | "pending" | "rejected";

export const DOCUMENT_VALIDITY: Record<DocumentValidity, { label: string; tone: Tone }> = {
  valid: { label: "Valid", tone: "success" },
  expiring: { label: "Expiring ≤30 days", tone: "warning" },
  expired: { label: "Expired", tone: "danger" },
  pending: { label: "Pending review", tone: "info" },
  rejected: { label: "Rejected", tone: "danger" },
};

export type ComplianceStatus = "compliant" | "expiring" | "non_compliant" | "incomplete" | "not_eligible";

export const COMPLIANCE_STATUS: Record<ComplianceStatus, { label: string; tone: Tone }> = {
  compliant: { label: "Compliant", tone: "success" },
  expiring: { label: "Expiring soon", tone: "warning" },
  non_compliant: { label: "Expired document", tone: "danger" },
  incomplete: { label: "Registration incomplete", tone: "info" },
  not_eligible: { label: "Not eligible", tone: "danger" },
};

export const REGISTRATION_STATUS: Record<SupplierBase["status"], { label: string; tone: Tone }> = {
  approved: { label: "Approved", tone: "success" },
  pending: { label: "Pending review", tone: "info" },
  returned: { label: "Returned", tone: "warning" },
  rejected: { label: "Rejected", tone: "danger" },
  suspended: { label: "Suspended", tone: "danger" },
  blacklisted: { label: "Blacklisted", tone: "danger" },
};

/** Expiry window for "expiring soon". Sample value — pending BRHMC confirmation. */
export const EXPIRY_WINDOW_DAYS = 30;

export interface SupplierDocumentRow {
  id: string;
  supplierId: string;
  supplierName: string;
  name: string;
  expiresAt: string | null;
  daysLeft: number | null;
  validity: DocumentValidity;
  href: string;
}

export interface SupplierRow {
  id: string;
  name: string;
  tradeName: string;
  category: string;
  city: string;
  registration: SupplierBase["status"];
  philgepsRef: string;
  counts: Record<DocumentValidity, number>;
  nearestExpiry: string | null;
  nearestDays: number | null;
  participations: number;
  awards: number;
  compliance: ComplianceStatus;
  href: string;
}

export interface SupplierComplianceResult {
  rows: SupplierRow[];
  documents: SupplierDocumentRow[];
  source: "register" | "snapshot";
  totals: { suppliers: number; approved: number; compliant: number; expiring: number; expired: number; pending: number; notEligible: number };
  validity: Array<{ name: string; value: number; color: string }>;
  participation: Array<{ supplier: string; bids: number }>;
}

export function validityOf(status: string, expiresAt: string | null | undefined): DocumentValidity {
  if (status === "rejected" || status === "quarantined") return "rejected";
  if (status === "pending_review" || status === "draft") return "pending";
  if (!expiresAt) return "valid";

  const days = daysFromToday(expiresAt);

  if (days < 0) return "expired";
  if (days <= EXPIRY_WINDOW_DAYS) return "expiring";

  return "valid";
}

function complianceOf(registration: SupplierBase["status"], counts: Record<DocumentValidity, number>): ComplianceStatus {
  if (registration === "suspended" || registration === "blacklisted") return "not_eligible";
  if (registration !== "approved") return "incomplete";
  if (counts.expired > 0) return "non_compliant";
  if (counts.expiring > 0) return "expiring";

  return "compliant";
}

export function computeSupplierCompliance(context: ReportContext): SupplierComplianceResult {
  const { documents, source } = supplierDocuments(context.state);
  const participation = new Map<string, number>();
  const awards = new Map<string, number>();

  for (const project of scopedProjects(context)) {
    const keyDate = project.spine?.keyDates.opening ?? project.spine?.keyDates.bidDeadline;

    if (keyDate && withinRange(keyDate, context.filters.dateFrom, context.filters.dateTo)) {
      for (const supplierId of participantIds(context.state, project)) {
        participation.set(supplierId, (participation.get(supplierId) ?? 0) + 1);
      }
    }

    const awardee = project.spine?.supplierId;

    if (awardee && AWARDED_STAGES.includes(project.stage)) {
      awards.set(awardee, (awards.get(awardee) ?? 0) + 1);
    }
  }

  const suppliers = context.filters.officeId ? SUPPLIERS.filter((supplier) => (participation.get(supplier.id) ?? 0) > 0) : SUPPLIERS;
  const included = new Set(suppliers.map((supplier) => supplier.id));

  const documentRows: SupplierDocumentRow[] = documents
    .filter((document) => included.has(document.supplierId))
    .map((document) => {
      const supplier = SUPPLIERS.find((item) => item.id === document.supplierId);

      return {
        id: document.id,
        supplierId: document.supplierId,
        supplierName: supplier?.name ?? document.supplierId,
        name: document.name,
        expiresAt: document.expiresAt ?? null,
        daysLeft: document.expiresAt ? daysFromToday(document.expiresAt) : null,
        validity: validityOf(document.status, document.expiresAt),
        href: routes.supplier(document.supplierId),
      };
    });

  const rows: SupplierRow[] = suppliers.map((supplier) => {
    const own = documentRows.filter((document) => document.supplierId === supplier.id);
    const counts: Record<DocumentValidity, number> = { valid: 0, expiring: 0, expired: 0, pending: 0, rejected: 0 };

    for (const document of own) {
      counts[document.validity] += 1;
    }

    const dated = own.filter((document) => document.expiresAt && document.validity !== "pending" && document.validity !== "rejected");
    const nearest = dated.sort((a, b) => (a.expiresAt ?? "").localeCompare(b.expiresAt ?? ""))[0];

    return {
      id: supplier.id,
      name: supplier.name,
      tradeName: supplier.tradeName ?? supplier.name,
      category: supplier.category,
      city: [supplier.city, supplier.province].filter(Boolean).join(", "),
      registration: supplier.status,
      philgepsRef: supplier.philgepsRef,
      counts,
      nearestExpiry: nearest?.expiresAt ?? null,
      nearestDays: nearest?.daysLeft ?? null,
      participations: participation.get(supplier.id) ?? 0,
      awards: awards.get(supplier.id) ?? 0,
      compliance: complianceOf(supplier.status, counts),
      href: routes.supplier(supplier.id),
    };
  });

  const count = (validity: DocumentValidity) => documentRows.filter((document) => document.validity === validity).length;

  return {
    rows,
    documents: documentRows,
    source,
    totals: {
      suppliers: rows.length,
      approved: rows.filter((row) => row.registration === "approved").length,
      compliant: rows.filter((row) => row.compliance === "compliant").length,
      expiring: count("expiring"),
      expired: count("expired"),
      pending: count("pending") + count("rejected"),
      notEligible: rows.filter((row) => row.compliance === "not_eligible").length,
    },
    validity: [
      { name: "Valid", value: count("valid"), color: CHART_COLORS.success },
      { name: "Expiring ≤30 days", value: count("expiring"), color: CHART_COLORS.warning },
      { name: "Expired", value: count("expired"), color: CHART_COLORS.danger },
      { name: "Pending or rejected", value: count("pending") + count("rejected"), color: CHART_COLORS.neutral },
    ],
    participation: rows
      .filter((row) => row.participations > 0)
      .sort((a, b) => b.participations - a.participations)
      .map((row) => ({ supplier: row.tradeName, bids: row.participations })),
  };
}
