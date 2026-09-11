import type { MockModule } from "@/mock/module-types";
import { adminModule } from "./admin";
import { bacModule } from "./bac";
import { biddingModule } from "./bidding";
import { budgetModule } from "./budget";
import { contractsModule } from "./contracts";
import { planningModule } from "./planning";
import { procurementModule } from "./procurement";
import { reportsModule } from "./reports";
import { suppliersModule } from "./suppliers";

/** Every module's sample data and record sources, in lifecycle order. */
export const MOCK_MODULES: MockModule[] = [
  planningModule,
  budgetModule,
  procurementModule,
  biddingModule,
  contractsModule,
  suppliersModule,
  bacModule,
  reportsModule,
  adminModule,
];

export const RECORD_SOURCES = MOCK_MODULES.flatMap((module) => module.sources);
