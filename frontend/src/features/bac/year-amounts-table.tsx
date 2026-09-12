import { TriangleAlert } from "lucide-react";
import { TH_CLASS, THEAD_CLASS } from "@/components/ui/data-table";
import { cn } from "@/lib/cn";
import { compareAmounts, percentOf } from "@/lib/decimal";
import { formatMoney, formatPercent } from "@/lib/format";
import { sumYearAmounts } from "@/mock/modules/bac/selectors";
import type { YearAmount } from "@/mock/modules/bac/types";

/** Amount per fiscal year with share and total, optionally beside the amounts requested. */
export function YearAmountsTable({ rows, total, requested, amountLabel = "Amount" }: { rows: YearAmount[]; total: string; requested?: YearAmount[]; amountLabel?: string }) {
  const sum = sumYearAmounts(rows);
  const mismatch = compareAmounts(sum, total) !== 0;

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="min-w-full text-sm">
          <thead className={THEAD_CLASS}>
            <tr>
              <th scope="col" className={cn(TH_CLASS, "text-left")}>
                Fiscal year
              </th>
              {requested ? (
                <th scope="col" className={cn(TH_CLASS, "text-right")}>
                  Requested
                </th>
              ) : null}
              <th scope="col" className={cn(TH_CLASS, "text-right")}>
                {amountLabel}
              </th>
              <th scope="col" className={cn(TH_CLASS, "text-right")}>
                Share
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => (
              <tr key={row.fiscalYear}>
                <td className="px-4 py-2.5 font-medium text-slate-900">FY {row.fiscalYear}</td>
                {requested ? <td className="px-4 py-2.5 text-right tabular-nums text-slate-500">{formatMoney(requested.find((item) => item.fiscalYear === row.fiscalYear)?.amount ?? "0")}</td> : null}
                <td className="px-4 py-2.5 text-right tabular-nums text-slate-900">{formatMoney(row.amount)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums text-slate-500">{formatPercent(percentOf(row.amount, sum))}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-slate-200 bg-slate-50/70">
            <tr>
              <th scope="row" className="px-4 py-2.5 text-left text-sm font-semibold text-slate-900">
                Total
              </th>
              {requested ? <td className="px-4 py-2.5 text-right font-medium tabular-nums text-slate-500">{formatMoney(sumYearAmounts(requested))}</td> : null}
              <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-slate-900">{formatMoney(sum)}</td>
              <td className="px-4 py-2.5 text-right tabular-nums text-slate-500">100%</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {mismatch ? (
        <p className="flex items-center gap-1.5 text-xs font-medium text-amber-700">
          <TriangleAlert className="size-3.5" aria-hidden />
          The yearly amounts add up to {formatMoney(sum)}, not the total of {formatMoney(total)}.
        </p>
      ) : null}
    </div>
  );
}
