import type { DashboardWidget } from "@/features/dashboard/types";
import { bacWidgets } from "./bac";
import { biddingWidgets } from "./bidding";
import { budgetWidgets } from "./budget";
import { contractsWidgets } from "./contracts";
import { planningWidgets } from "./planning";
import { procurementWidgets } from "./procurement";
import { reportsWidgets } from "./reports";
import { suppliersWidgets } from "./suppliers";

export const DASHBOARD_WIDGETS: DashboardWidget[] = [
  ...reportsWidgets,
  ...planningWidgets,
  ...budgetWidgets,
  ...procurementWidgets,
  ...biddingWidgets,
  ...contractsWidgets,
  ...suppliersWidgets,
  ...bacWidgets,
].sort((a, b) => a.order - b.order);
