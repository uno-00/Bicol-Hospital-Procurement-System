import { routes } from "@/config/routes";
import { defineSource, type MockModule } from "@/mock/module-types";
import { officeName } from "@/mock/people";
import { PROCUREMENT_ACTIVITIES, PROCUREMENT_AUDIT, PROCUREMENT_NOTIFICATIONS, PURCHASE_REQUESTS } from "./data";
import type { ProcurementActivity, PurchaseRequest } from "./types";
import { activityWorkflow, prWorkflow } from "./workflows";

/**
 * Procurement Activity (Phase 3A): purchase requests, market study, TOR, mode
 * decision, Calendar of Activities, postings, bid bulletins and clarifications.
 * Later stages of an activity are recorded by Bidding, Award and Contracts.
 */
export const procurementModule: MockModule = {
  id: "procurement",
  label: "Procurement",
  seed: {
    collections: {
      purchaseRequests: PURCHASE_REQUESTS,
      procurementActivities: PROCUREMENT_ACTIVITIES,
    },
    notifications: PROCUREMENT_NOTIFICATIONS,
    audit: PROCUREMENT_AUDIT,
  },
  sources: [
    defineSource<PurchaseRequest>({
      collection: "purchaseRequests",
      entityLabel: "Purchase request",
      moduleLabel: "Procurement",
      viewPermission: "procurement.pr.view",
      workflow: prWorkflow,
      title: (record) => record.title,
      reference: (record) => record.number,
      href: (record) => routes.purchaseRequest(record.id),
      searchText: (record) =>
        [record.purpose, record.requestedByName, record.ppmpItemRef, record.category, officeName(record.officeId), record.cafNo ?? ""].join(" "),
    }),
    defineSource<ProcurementActivity>({
      collection: "procurementActivities",
      entityLabel: "Procurement activity",
      moduleLabel: "Procurement",
      viewPermission: "procurement.activity.view",
      workflow: activityWorkflow,
      title: (record) => record.title,
      reference: (record) => record.referenceNo,
      href: (record) => routes.activity(record.id),
      searchText: (record) =>
        [
          (record.prNos ?? []).join(" "),
          record.modeLabel ?? "",
          record.category,
          officeName(record.officeId),
          record.philgepsRef ?? "",
          (record.bulletins ?? []).map((bulletin) => bulletin.number).join(" "),
        ].join(" "),
    }),
  ],
};
