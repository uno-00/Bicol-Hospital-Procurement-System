import { routes } from "@/config/routes";
import { defineSource, type MockModule } from "@/mock/module-types";
import { officeName } from "@/mock/people";
import { appLabel, bp202Label, ppmpLabel, ppmpTitle } from "./logic";
import { BP202_PACKAGES, BUDGET_CALLS, DBM_PACKAGES, INDICATIVE_APPS, INDICATIVE_PPMPS, PLANNING_AUDIT, PLANNING_NOTIFICATIONS, PROPOSALS, RANKING_ROUNDS } from "./seed-plans";
import type { Bp202Package, BudgetCall, DbmPackage, IndicativeApp, IndicativePpmp, Proposal, RankingRound } from "./types";
import * as flows from "./workflows";

/**
 * Planning & Indicative APP (Phase 1): Budget Calls, project proposals,
 * Indicative PPMP, BP202/WFP, ranking and HoPE selection, Indicative APP and
 * the DBM submission package (tracked only).
 *
 * The workflows read the store in their guards, so they are referenced
 * through getters: the store imports this index, and the getters keep the
 * workflow module out of the store's initialisation.
 */
export const planningModule: MockModule = {
  id: "planning",
  label: "Planning",
  seed: {
    collections: {
      budgetCalls: BUDGET_CALLS,
      proposals: PROPOSALS,
      indicativePpmps: INDICATIVE_PPMPS,
      bp202Packages: BP202_PACKAGES,
      rankingRounds: RANKING_ROUNDS,
      indicativeApps: INDICATIVE_APPS,
      dbmPackages: DBM_PACKAGES,
    },
    notifications: PLANNING_NOTIFICATIONS,
    audit: PLANNING_AUDIT,
  },
  sources: [
    defineSource<Proposal>({
      collection: "proposals",
      entityLabel: "Project proposal",
      moduleLabel: "Planning",
      viewPermission: "planning.proposal.view",
      get workflow() {
        return flows.proposalWorkflow;
      },
      title: (record) => record.title,
      reference: (record) => record.number,
      href: (record) => routes.proposal(record.id),
      searchText: (record) => `${record.objective} ${record.proponentName} ${record.category} ${officeName(record.officeId)} FY ${record.fiscalYear}`,
    }),
    defineSource<BudgetCall>({
      collection: "budgetCalls",
      entityLabel: "Budget Call",
      moduleLabel: "Planning",
      viewPermission: "planning.budget_call.view",
      get workflow() {
        return flows.budgetCallWorkflow;
      },
      title: (record) => record.title,
      reference: (record) => record.number,
      href: (record) => routes.budgetCall(record.id),
      searchText: (record) => `FY ${record.fiscalYear} budget call ${record.instructions.join(" ")}`,
    }),
    defineSource<IndicativePpmp>({
      collection: "indicativePpmps",
      entityLabel: "Indicative PPMP",
      moduleLabel: "Planning",
      viewPermission: "planning.ppmp.view",
      get workflow() {
        return flows.ppmpWorkflow;
      },
      title: (record) => ppmpTitle(record),
      reference: (record) => ppmpLabel(record),
      href: (record) => routes.indicativePpmpDetail(record.id),
      searchText: (record) => `${record.number} PPMP ${record.lines.map((line) => `${line.proposalNo} ${line.description}`).join(" ")}`,
    }),
    defineSource<RankingRound>({
      collection: "rankingRounds",
      entityLabel: "Ranking round",
      moduleLabel: "Planning",
      viewPermission: "planning.ranking.view",
      get workflow() {
        return flows.rankingWorkflow;
      },
      title: (record) => record.title,
      reference: (record) => record.number,
      href: (record) => routes.rankingRound(record.id),
      searchText: (record) => `${record.purpose} FY ${record.fiscalYear} ranking selection ${record.entries.map((entry) => entry.proposalNo).join(" ")}`,
    }),
    defineSource<IndicativeApp>({
      collection: "indicativeApps",
      entityLabel: "Indicative APP",
      moduleLabel: "Planning",
      viewPermission: "planning.app.view",
      get workflow() {
        return flows.appWorkflow;
      },
      title: (record) => `${record.title} (version ${record.version})`,
      reference: (record) => appLabel(record),
      href: (record) => routes.indicativeAppDetail(record.id),
      searchText: (record) => `${record.number} APP ${record.items.map((item) => `${item.proposalNo} ${item.title}`).join(" ")}`,
    }),
    defineSource<DbmPackage>({
      collection: "dbmPackages",
      entityLabel: "DBM submission package",
      moduleLabel: "Planning",
      viewPermission: "planning.dbm_package.prepare",
      get workflow() {
        return flows.dbmWorkflow;
      },
      title: (record) => record.title,
      reference: (record) => record.number,
      href: (record) => `${routes.dbmPackages}?id=${record.id}`,
      searchText: (record) => `FY ${record.fiscalYear} DBM ${record.submission?.externalRef ?? ""}`,
    }),
    defineSource<Bp202Package>({
      collection: "bp202Packages",
      entityLabel: "BP202 / WFP",
      moduleLabel: "Planning",
      viewPermission: "planning.bp202.generate",
      title: (record) => `BP202 and Work and Financial Plan FY ${record.fiscalYear}`,
      reference: (record) => bp202Label(record),
      href: (record) => `${routes.bp202}?fy=${record.fiscalYear}`,
      searchText: (record) => `${record.number} BP202 WFP ${record.sourcePpmpNumber}`,
    }),
  ],
};
