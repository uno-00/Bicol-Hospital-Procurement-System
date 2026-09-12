import { routes } from "@/config/routes";
import { compareAmounts, subtractAmounts, sumAmounts } from "@/lib/decimal";
import { DROPPED_2026, INDICATIVE_2026 } from "@/mock/modules/reports/facts";
import { officeName } from "@/mock/people";
import { SPINE } from "@/mock/spine";
import type { Tone } from "@/mock/types";
import { divisionOf } from "../scope";
import { chartValue, inScope, type ReportContext } from "./context";

export type ChangeType = "unchanged" | "increased" | "decreased" | "added" | "dropped";

export const CHANGE_TYPES: Record<ChangeType, { label: string; tone: Tone }> = {
  unchanged: { label: "Unchanged", tone: "neutral" },
  increased: { label: "Increased", tone: "neutral" },
  decreased: { label: "Decreased", tone: "neutral" },
  added: { label: "Added at Final PPMP", tone: "neutral" },
  dropped: { label: "Dropped", tone: "neutral" },
};

export interface VarianceRow {
  key: string;
  appRef: string;
  ppmpRef: string;
  title: string;
  officeId: string;
  officeLabel: string;
  divisionLabel: string;
  indicative: string | null;
  finalPpmp: string | null;
  finalApp: string | null;
  change: string;
  changeType: ChangeType;
  reconciled: boolean;
  note: string;
  href?: string;
}

export interface VarianceResult {
  available: boolean;
  unavailableReason?: string;
  rows: VarianceRow[];
  totals: { indicative: string; finalPpmp: string; finalApp: string; net: string; counts: Record<ChangeType, number>; reconciled: number; finalItems: number };
  byDivision: Array<{ division: string; indicative: number; final: number }>;
}

const EMPTY_COUNTS: Record<ChangeType, number> = { unchanged: 0, increased: 0, decreased: 0, added: 0, dropped: 0 };

export function computeVariance(context: ReportContext): VarianceResult {
  if (context.filters.fiscalYear !== 2026) {
    return {
      available: false,
      unavailableReason:
        "The Final APP 2027 has not been generated. GAA 2027 is not yet enacted, so there is no final plan to compare with the approved Indicative APP 2027.",
      rows: [],
      totals: { indicative: "0.00", finalPpmp: "0.00", finalApp: "0.00", net: "0.00", counts: { ...EMPTY_COUNTS }, reconciled: 0, finalItems: 0 },
      byDivision: [],
    };
  }

  const planned: VarianceRow[] = SPINE.filter((project) => project.fiscalYear === 2026).map((project) => {
    const indicative = INDICATIVE_2026[project.key]?.amount ?? null;
    const finalAmount = project.abc;
    const comparison = indicative === null ? null : compareAmounts(finalAmount, indicative);
    const changeType: ChangeType = comparison === null ? "added" : comparison > 0 ? "increased" : comparison < 0 ? "decreased" : "unchanged";

    return {
      key: project.key,
      appRef: project.appItemId.toUpperCase(),
      ppmpRef: project.ppmpItemId.toUpperCase(),
      title: project.title,
      officeId: project.officeId,
      officeLabel: officeName(project.officeId, true),
      divisionLabel: officeName(divisionOf(project.officeId), true),
      indicative,
      finalPpmp: finalAmount,
      finalApp: finalAmount,
      change: subtractAmounts(finalAmount, indicative ?? "0"),
      changeType,
      reconciled: true,
      note: INDICATIVE_2026[project.key]?.note ?? "",
      href: routes.proposal(project.proposalId),
    };
  });

  const dropped: VarianceRow[] = DROPPED_2026.map((item) => ({
    key: item.ref,
    appRef: "—",
    ppmpRef: item.ref,
    title: item.title,
    officeId: item.officeId,
    officeLabel: officeName(item.officeId, true),
    divisionLabel: officeName(divisionOf(item.officeId), true),
    indicative: item.amount,
    finalPpmp: null,
    finalApp: null,
    change: subtractAmounts("0", item.amount),
    changeType: "dropped",
    reconciled: true,
    note: item.note,
  }));

  const rows = [...planned, ...dropped].filter((row) => inScope(context, row.officeId));
  const counts = { ...EMPTY_COUNTS };

  for (const row of rows) {
    counts[row.changeType] += 1;
  }

  const indicativeTotal = sumAmounts(rows.map((row) => row.indicative));
  const finalApp = sumAmounts(rows.map((row) => row.finalApp));
  const divisions = Array.from(new Set(rows.map((row) => row.divisionLabel)));

  return {
    available: true,
    rows,
    totals: {
      indicative: indicativeTotal,
      finalPpmp: sumAmounts(rows.map((row) => row.finalPpmp)),
      finalApp,
      net: subtractAmounts(finalApp, indicativeTotal),
      counts,
      reconciled: rows.filter((row) => row.finalApp !== null && row.reconciled).length,
      finalItems: rows.filter((row) => row.finalApp !== null).length,
    },
    byDivision: divisions.map((division) => {
      const inDivision = rows.filter((row) => row.divisionLabel === division);

      return {
        division,
        indicative: chartValue(sumAmounts(inDivision.map((row) => row.indicative))),
        final: chartValue(sumAmounts(inDivision.map((row) => row.finalApp))),
      };
    }),
  };
}
