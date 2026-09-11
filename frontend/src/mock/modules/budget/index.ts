import { routes } from "@/config/routes";
import { defineSource, type MockModule } from "@/mock/module-types";
import { officeName } from "@/mock/people";
import { BUDGET_AUDIT, BUDGET_NOTIFICATIONS } from "./data";
import { CAFS, LEDGER_ENTRIES } from "./data-cafs";
import { ALLOCATIONS, FUNDS } from "./data-funds";
import { FINAL_APPS, FINAL_PPMPS } from "./data-plans";
import { allocationHref } from "./links";
import type { Allocation, Caf, FinalApp, FinalPpmp, Fund } from "./types";
import { allocationQueueWorkflow, cafQueueWorkflow, finalAppWorkflow, finalPpmpWorkflow, fundWorkflow } from "./workflows";

/**
 * Budget & Final APP: funds/GAA, allocations, reservation ledger, Final PPMP/WFP, Final APP, CAF.
 * Workflows are exposed through getters: the workflow guards read the store,
 * and the store loads this module, so nothing here touches a workflow while
 * modules are still being loaded. Allocations and CAFs register their work
 * queue view (without "Open revision" / "Supersede CAF", which are available on
 * the record pages) so the queue lists only records waiting on someone.
 */
export const budgetModule: MockModule = {
  id: "budget",
  label: "Budget",
  seed: {
    collections: {
      funds: FUNDS,
      allocations: ALLOCATIONS,
      ledgerEntries: LEDGER_ENTRIES,
      finalPpmps: FINAL_PPMPS,
      finalApps: FINAL_APPS,
      cafs: CAFS,
    },
    notifications: BUDGET_NOTIFICATIONS,
    audit: BUDGET_AUDIT,
  },
  sources: [
    defineSource<Fund>({
      collection: "funds",
      entityLabel: "Fund / GAA",
      moduleLabel: "Budget",
      viewPermission: "budget.fund.view",
      get workflow() {
        return fundWorkflow;
      },
      title: (record) => record.title,
      reference: (record) => record.number,
      href: (record) => routes.fund(record.id),
      searchText: (record) => `${record.source} ${record.classification} ${record.legalBasis} ${record.allotmentRef} FY ${record.fiscalYear}`,
    }),
    defineSource<Allocation>({
      collection: "allocations",
      entityLabel: "Division allocation",
      moduleLabel: "Budget",
      viewPermission: "budget.allocation.view",
      get workflow() {
        return allocationQueueWorkflow;
      },
      title: (record) => record.title,
      reference: (record) => record.number,
      href: (record) => allocationHref(record.id),
      searchText: (record) => `${officeName(record.officeId)} ${record.purpose} ${record.kind}`,
    }),
    defineSource<FinalPpmp>({
      collection: "finalPpmps",
      entityLabel: "Final PPMP",
      moduleLabel: "Budget",
      viewPermission: "planning.ppmp.view",
      get workflow() {
        return finalPpmpWorkflow;
      },
      title: (record) => record.title,
      reference: (record) => record.number,
      href: (record) => routes.finalPpmpDetail(record.id),
      searchText: (record) => `${officeName(record.officeId)} ${record.revisionNote ?? ""} ${record.items.map((entry) => `${entry.id} ${entry.description}`).join(" ")}`,
    }),
    defineSource<FinalApp>({
      collection: "finalApps",
      entityLabel: "Final APP",
      moduleLabel: "Budget",
      viewPermission: "planning.app.view",
      get workflow() {
        return finalAppWorkflow;
      },
      title: (record) => `${record.title} — version ${record.version}`,
      reference: (record) => record.number,
      href: (record) => routes.finalAppDetail(record.id),
      searchText: (record) => `${record.revisionNote ?? ""} ${record.items.map((entry) => `${entry.id} ${entry.ppmpItemId}`).join(" ")}`,
    }),
    defineSource<Caf>({
      collection: "cafs",
      entityLabel: "CAF",
      moduleLabel: "Budget",
      viewPermission: "budget.caf.view",
      get workflow() {
        return cafQueueWorkflow;
      },
      title: (record) => record.title,
      reference: (record) => record.number ?? `CAF for ${record.prNo} (not yet numbered)`,
      href: (record) => routes.caf(record.id),
      searchText: (record) => `${record.prNo} ${officeName(record.officeId)} ${record.objectOfExpenditure} ${record.ppmpItemId ?? ""} ${record.appItemId ?? ""}`,
    }),
  ],
};
