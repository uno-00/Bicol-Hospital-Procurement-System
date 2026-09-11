import { routes } from "@/config/routes";
import { supplierName } from "@/mock/directory";
import { defineSource, type MockModule } from "@/mock/module-types";
import { AWARDS, CONTRACT_AUDIT, CONTRACT_NOTIFICATIONS, CONTRACTS } from "./data";
import type { Award, Contract } from "./types";
import { awardWorkflow, contractWorkflow } from "./workflows";

/**
 * Award & Contracts: award decisions, NOA, contracts, signatures, performance
 * security, NTP, implementation, payment status, close-out and ratings.
 *
 * The workflows import the store (their guards read other modules' records),
 * and the store imports every module, so `workflow` is exposed through a
 * getter: it is only read at runtime, never while modules are initialising.
 */
export const contractsModule: MockModule = {
  id: "contracts",
  label: "Award & Contracts",
  seed: {
    collections: { awards: AWARDS, contracts: CONTRACTS },
    notifications: CONTRACT_NOTIFICATIONS,
    audit: CONTRACT_AUDIT,
  },
  sources: [
    defineSource<Award>({
      collection: "awards",
      entityLabel: "Award",
      moduleLabel: "Award & Contracts",
      viewPermission: "award.decision.view",
      get workflow() {
        return awardWorkflow;
      },
      title: (record) => record.title,
      reference: (record) => record.noaNo ?? record.number,
      href: (record) => routes.award(record.id),
      searchText: (record) => `${record.number} ${record.noaNo ?? ""} ${supplierName(record.supplierId)} ${record.bacResolutionNo} ${record.activityRef} ${record.prNo ?? ""}`,
    }),
    defineSource<Contract>({
      collection: "contracts",
      entityLabel: "Contract",
      moduleLabel: "Award & Contracts",
      viewPermission: "contract.record.view",
      get workflow() {
        return contractWorkflow;
      },
      title: (record) => record.title,
      reference: (record) => record.number,
      href: (record) => routes.contract(record.id),
      searchText: (record) =>
        [
          record.number,
          record.noaNo,
          record.ntp?.number ?? "",
          supplierName(record.supplierId),
          record.activityRef,
          ...record.deliveries.map((delivery) => `${delivery.drNo} ${delivery.inspection?.iarNo ?? ""}`),
          ...record.variations.map((variation) => variation.number),
          ...record.payments.map((payment) => `${payment.billingRef} ${payment.dvNo ?? ""} ${payment.paidRef ?? ""}`),
          ...record.performanceSecurity.map((security) => security.referenceNo),
        ].join(" "),
    }),
  ],
};
