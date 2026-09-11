import { adminNav } from "./admin";
import { bacNav } from "./bac";
import { biddingNav } from "./bidding";
import { budgetNav } from "./budget";
import { contractsNav } from "./contracts";
import { overviewNav } from "./overview";
import { planningNav } from "./planning";
import { procurementNav } from "./procurement";
import { reportsNav } from "./reports";
import { suppliersNav } from "./suppliers";
import type { NavSection } from "./types";

export type { NavItem, NavSection } from "./types";

export const NAV_SECTIONS: NavSection[] = [
  overviewNav,
  planningNav,
  budgetNav,
  procurementNav,
  biddingNav,
  contractsNav,
  suppliersNav,
  bacNav,
  reportsNav,
  adminNav,
].sort((a, b) => a.order - b.order);

/** Sections and items the user may see (UX only — the server enforces access). */
export function visibleNav(canAny: (permissions: string[]) => boolean): NavSection[] {
  return NAV_SECTIONS.map((section) => ({ ...section, items: section.items.filter((item) => canAny(item.anyPermission)) })).filter(
    (section) => section.items.length > 0,
  );
}
