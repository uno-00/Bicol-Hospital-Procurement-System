import { routes } from "@/config/routes";
import { supplierName } from "@/mock/directory";
import { defineSource, type MockModule } from "@/mock/module-types";
import { spineByActivity } from "@/mock/spine";
import { SUPPLIER_AUDIT, SUPPLIER_NOTICES, SUPPLIER_NOTIFICATIONS, SUPPLIER_PARTICIPATIONS, SUPPLIER_PROFILES } from "./data";
import type { SupplierParticipation, SupplierProfile } from "./types";
import { supplierParticipationWorkflow, supplierRegistrationWorkflow } from "./workflows";

/**
 * Suppliers & Portal: supplier registry, documents, eligibility, registrations,
 * portal participation and receipts. New sealed bids from the portal are added
 * to the Bidding module's bidSubmissions collection.
 */
export const suppliersModule: MockModule = {
  id: "suppliers",
  label: "Suppliers",
  seed: {
    collections: {
      suppliers: SUPPLIER_PROFILES,
      supplierParticipations: SUPPLIER_PARTICIPATIONS,
      supplierNotices: SUPPLIER_NOTICES,
    },
    notifications: SUPPLIER_NOTIFICATIONS,
    audit: SUPPLIER_AUDIT,
  },
  sources: [
    defineSource<SupplierProfile>({
      collection: "suppliers",
      entityLabel: "Supplier registration",
      moduleLabel: "Suppliers",
      viewPermission: "supplier.record.view",
      workflow: supplierRegistrationWorkflow,
      title: (record) => record.name,
      reference: (record) => record.number,
      href: (record) => routes.supplier(record.id),
      searchText: (record) => `${record.tradeName ?? ""} ${record.tin} ${record.philgepsRef} ${record.city} ${record.province} ${record.category} ${record.lineOfBusiness} ${record.contactName}`,
    }),
    defineSource<SupplierParticipation>({
      collection: "supplierParticipations",
      entityLabel: "Supplier participation",
      moduleLabel: "Suppliers",
      viewPermission: "supplier.participation.view",
      workflow: supplierParticipationWorkflow,
      title: (record) => `${supplierName(record.supplierId)} — ${spineByActivity(record.activityId)?.title ?? record.activityRef}`,
      reference: (record) => record.activityRef,
      href: (record) => `${routes.supplier(record.supplierId)}?tab=participation`,
      searchText: (record) => `${record.receiptNo ?? ""} ${record.outcome ?? ""}`,
    }),
  ],
};
