"use client";

import { CheckCircle2, Circle, CircleDashed } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { DescriptionList } from "@/components/ui/data-display";
import { cn } from "@/lib/cn";
import { compareAmounts, percentOf, sumAmounts } from "@/lib/decimal";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { toDate } from "@/mock/clock";
import { supplierName } from "@/mock/directory";
import {
  fundLabel,
  HGDG_ELEMENTS,
  HGDG_MAX_SCORE,
  hgdgBand,
  hgdgScore,
  MIN_QUOTATIONS,
  QUARTER_LABELS,
  QUARTERS,
  QUOTATION_VALIDITY_DAYS,
  quotationStats,
  type CompletenessItem,
  type CompletenessKey,
} from "@/mock/modules/planning/logic";
import type { HgdgSection, MarketScopingSection, Proposal, TorSection, WfpSection, YearAmount } from "@/mock/modules/planning/types";
import { PendingValidation } from "./ui";

const DAY_MS = 86_400_000;

export function sectionState(item: Pick<CompletenessItem, "complete" | "started">): { label: string; tone: "success" | "warning" | "neutral" } {
  if (item.complete) return { label: "Complete", tone: "success" };
  if (item.started) return { label: "In progress", tone: "warning" };

  return { label: "Not started", tone: "neutral" };
}

/** Section completeness list; clicking an item can jump to its tab. */
export function CompletenessChecklist({ items, onSelect }: { items: CompletenessItem[]; onSelect?: (key: CompletenessKey) => void }) {
  return (
    <ul className="space-y-1">
      {items.map((item) => {
        const Icon = item.complete ? CheckCircle2 : item.started ? CircleDashed : Circle;
        const content = (
          <>
            <Icon className={cn("mt-0.5 size-4 shrink-0", item.complete ? "text-emerald-600" : item.started ? "text-amber-500" : "text-slate-300")} aria-hidden />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-slate-800">{item.label}</span>
              <span className={cn("block text-xs", item.complete ? "text-slate-500" : "text-amber-800")}>{item.hint}</span>
            </span>
          </>
        );

        return (
          <li key={item.key}>
            {onSelect ? (
              <button type="button" onClick={() => onSelect(item.key)} className="flex w-full items-start gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-slate-50">
                {content}
              </button>
            ) : (
              <div className="flex items-start gap-2.5 px-2 py-1.5">{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function LineItemsTable({ proposal }: { proposal: Pick<Proposal, "lineItems" | "estimatedAmount"> }) {
  return (
    <div className="overflow-x-auto scroll-thin rounded-lg border border-slate-200">
      <table className="min-w-full divide-y divide-slate-100 text-sm">
        <thead className="bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th scope="col" className="px-3 py-2 text-left">#</th>
            <th scope="col" className="px-3 py-2 text-left">Description</th>
            <th scope="col" className="px-3 py-2 text-right">Quantity</th>
            <th scope="col" className="px-3 py-2 text-right">Unit cost</th>
            <th scope="col" className="px-3 py-2 text-right">Amount</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {proposal.lineItems.map((line, index) => (
            <tr key={line.id}>
              <td className="px-3 py-2.5 tabular-nums text-slate-400">{index + 1}</td>
              <td className="px-3 py-2.5 text-slate-800">{line.description}</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-slate-700">
                {formatNumber(line.quantity)} {line.unit}
              </td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-slate-700">{formatMoney(line.unitCost)}</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right font-medium tabular-nums text-slate-900">{formatMoney(line.amount)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="bg-slate-50/60">
          <tr>
            <td colSpan={4} className="px-3 py-2.5 text-right text-sm font-medium text-slate-600">
              Estimated cost
            </td>
            <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums text-slate-900">{formatMoney(proposal.estimatedAmount)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export function YearAmountsList({ yearAmounts, fiscalYear, total }: { yearAmounts: YearAmount[]; fiscalYear: number; total: string }) {
  return (
    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
      {yearAmounts.map((year) => (
        <li key={year.fiscalYear} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
          <span className="text-slate-700">
            FY {year.fiscalYear}
            {year.fiscalYear === fiscalYear ? <span className="ml-2 text-xs text-slate-500">this Budget Call</span> : null}
          </span>
          <span className="flex items-center gap-3">
            <span className="hidden text-xs text-slate-500 sm:inline">{percentOf(year.amount, total).toFixed(0)}%</span>
            <span className="font-medium tabular-nums text-slate-900">{formatMoney(year.amount)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function HgdgView({ section }: { section: HgdgSection }) {
  const score = hgdgScore(section.scores);
  const band = hgdgBand(score);

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Gender issue or concern</p>
        <p className="mt-1 text-sm text-slate-800">{section.genderIssue || <span className="text-slate-400">Not described yet.</span>}</p>
      </div>
      <ol className="divide-y divide-slate-100 rounded-lg border border-slate-200">
        {HGDG_ELEMENTS.map((element, index) => {
          const value = section.scores[index];

          return (
            <li key={element} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span className="text-slate-700">
                <span className="mr-2 tabular-nums text-slate-400">{index + 1}.</span>
                {element}
              </span>
              {value === null || value === undefined ? (
                <span className="text-xs text-slate-400">Not rated</span>
              ) : (
                <span className={cn("inline-flex size-7 items-center justify-center rounded-full text-xs font-semibold tabular-nums", value === 2 ? "bg-emerald-50 text-emerald-700" : value === 1 ? "bg-sky-50 text-sky-700" : "bg-slate-100 text-slate-600")}>
                  {value}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-3 rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-700">
        <span>
          Score <span className="font-semibold tabular-nums text-slate-900">{score}</span> of {HGDG_MAX_SCORE}
        </span>
        <StatusBadge label={band.label} tone={band.tone} />
        <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
          Score bands <PendingValidation />
        </span>
      </div>
      {section.notes ? <p className="text-sm text-slate-600">{section.notes}</p> : null}
    </div>
  );
}

export function MarketView({ section, estimate, referenceDate }: { section: MarketScopingSection; estimate: string; referenceDate: string }) {
  const stats = quotationStats(section.quotations);
  const reference = toDate(referenceDate).getTime();

  return (
    <div className="space-y-5">
      <DescriptionList
        columns={2}
        items={[
          { label: "Method", value: section.method || "—" },
          {
            label: "Rule applied",
            value: (
              <span className="inline-flex flex-wrap items-center gap-1.5">
                At least {MIN_QUOTATIONS} quotations, no older than {QUOTATION_VALIDITY_DAYS} days <PendingValidation />
              </span>
            ),
          },
        ]}
      />
      {section.quotations.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">No quotations recorded yet.</p>
      ) : (
        <div className="overflow-x-auto scroll-thin rounded-lg border border-slate-200">
          <table className="min-w-full divide-y divide-slate-100 text-sm">
            <thead className="bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th scope="col" className="px-3 py-2 text-left">Supplier</th>
                <th scope="col" className="px-3 py-2 text-left">Reference</th>
                <th scope="col" className="px-3 py-2 text-left">Date</th>
                <th scope="col" className="px-3 py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {section.quotations.map((quotation) => {
                const age = quotation.quotedOn ? Math.round((reference - toDate(quotation.quotedOn).getTime()) / DAY_MS) : null;
                const stale = age !== null && age > QUOTATION_VALIDITY_DAYS;

                return (
                  <tr key={quotation.id}>
                    <td className="px-3 py-2.5 font-medium text-slate-800">{supplierName(quotation.supplierId)}</td>
                    <td className="px-3 py-2.5 font-mono text-xs text-slate-500">{quotation.reference || "—"}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-slate-700">
                      {formatDate(quotation.quotedOn)}
                      {age !== null ? <span className={cn("ml-2 text-xs", stale ? "font-medium text-amber-700" : "text-slate-400")}>{age} days</span> : null}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-medium tabular-nums text-slate-900">{formatMoney(quotation.amount)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {stats ? (
        <div className="grid gap-3 rounded-lg bg-slate-50 p-4 text-sm sm:grid-cols-4">
          <div>
            <p className="text-xs text-slate-500">Lowest</p>
            <p className="font-semibold tabular-nums text-slate-900">{formatMoney(stats.lowest)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Average</p>
            <p className="font-semibold tabular-nums text-slate-900">{formatMoney(stats.average)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Highest</p>
            <p className="font-semibold tabular-nums text-slate-900">{formatMoney(stats.highest)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Estimate</p>
            <p className="font-semibold tabular-nums text-slate-900">{formatMoney(estimate)}</p>
          </div>
        </div>
      ) : null}
      {section.notes ? <p className="text-sm text-slate-600">{section.notes}</p> : null}
    </div>
  );
}

export function TorView({ section }: { section: TorSection }) {
  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Scope</p>
        <p className="mt-1 text-sm text-slate-800">{section.scope || <span className="text-slate-400">Not written yet.</span>}</p>
      </div>
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Deliverables</p>
        {section.deliverables.length === 0 ? (
          <p className="mt-1 text-sm text-slate-400">None listed yet.</p>
        ) : (
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-slate-800">
            {section.deliverables.map((deliverable) => (
              <li key={deliverable}>{deliverable}</li>
            ))}
          </ul>
        )}
      </div>
      <DescriptionList
        columns={2}
        items={[
          { label: "Timeline", value: section.timeline || "—" },
          { label: "Warranty", value: section.warranty || "—" },
          { label: "Key specifications", value: section.specifications || "—", span: 2 },
        ]}
      />
    </div>
  );
}

export function WfpView({ section, fiscalYear, fiscalYearAmount }: { section: WfpSection; fiscalYear: number; fiscalYearAmount: string }) {
  const total = sumAmounts(section.quarters);
  const max = section.quarters.reduce((highest, amount) => (compareAmounts(amount || "0", highest) > 0 ? amount : highest), "0");

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-4">
        {QUARTERS.map((quarter, index) => {
          const amount = section.quarters[index] ?? "0.00";

          return (
            <div key={quarter} className="rounded-lg border border-slate-200 px-4 py-3">
              <p className="text-xs font-medium text-slate-500">{QUARTER_LABELS[quarter]}</p>
              <p className="mt-0.5 font-semibold tabular-nums text-slate-900">{formatMoney(amount)}</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-brand-500" style={{ width: `${compareAmounts(max, "0") > 0 ? percentOf(amount || "0", max) : 0}%` }} />
              </div>
            </div>
          );
        })}
      </div>
      <p className={cn("text-sm", compareAmounts(total, fiscalYearAmount) === 0 ? "text-emerald-700" : "text-amber-700")}>
        Quarters total {formatMoney(total)} against the FY {fiscalYear} amount of {formatMoney(fiscalYearAmount)}.
      </p>
      <DescriptionList
        columns={2}
        items={[
          { label: "Physical targets", value: section.physicalTargets || "—", span: 2 },
          { label: "Expected fund source", value: section.fundSource ? fundLabel(section.fundSource, fiscalYear) : "—" },
          { label: "Last updated", value: section.updatedBy ? `${section.updatedBy}, ${formatDate(section.updatedAt)}` : "—" },
        ]}
      />
    </div>
  );
}
