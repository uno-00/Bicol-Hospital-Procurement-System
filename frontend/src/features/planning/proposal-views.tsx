"use client";

import { CheckCircle2, Circle, CircleDashed } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { DescriptionList } from "@/components/ui/data-display";
import { TH_CLASS, THEAD_CLASS } from "@/components/ui/data-table";
import { RichText, richTextToPlain } from "@/components/ui/rich-text";
import { cn } from "@/lib/cn";
import { compareAmounts, percentOf, sumAmounts } from "@/lib/decimal";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { toDate } from "@/mock/clock";
import { officeById, officeName, userById } from "@/mock/people";
import {
  classesOf,
  classTotals,
  EXPENSE_CLASS_LABELS,
  EXPENSE_CLASS_SHORT,
  fundLabel,
  HGDG_ELEMENTS,
  HGDG_MAX_SCORE,
  hgdgBand,
  hgdgScore,
  QUOTATION_VALIDITY_DAYS,
  type CompletenessItem,
  type CompletenessKey,
} from "@/mock/modules/planning/logic";
import type { HgdgSection, MarketScopingSection, Proposal, TorSection, WfpSection, YearAmount } from "@/mock/modules/planning/types";
import { MarketScopingChecklist, WfpForm, wfpGroupOf } from "./official-forms";
import { PendingValidation } from "./ui";

const DAY_MS = 86_400_000;

export function sectionState(item: Pick<CompletenessItem, "complete" | "started">): { label: string; tone: "success" | "info" | "neutral" } {
  if (item.complete) return { label: "Complete", tone: "success" };
  if (item.started) return { label: "In progress", tone: "info" };

  return { label: "Not started", tone: "neutral" };
}

function Placeholder({ children }: { children: string }) {
  return <span className="text-slate-500">{children}</span>;
}

/** Section completeness list; clicking an item can jump to its tab. */
export function CompletenessChecklist({ items, onSelect }: { items: CompletenessItem[]; onSelect?: (key: CompletenessKey) => void }) {
  return (
    <ul className="-mx-2 space-y-0.5">
      {items.map((item) => {
        const Icon = item.complete ? CheckCircle2 : item.started ? CircleDashed : Circle;
        const content = (
          <>
            <Icon className={cn("mt-0.5 size-4 shrink-0", item.complete ? "text-slate-400" : item.started ? "text-amber-600" : "text-slate-300")} aria-hidden />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-slate-800">{item.label}</span>
              <span className={cn("block text-xs", item.complete ? "text-slate-500" : "text-slate-600")}>{item.hint}</span>
            </span>
          </>
        );

        return (
          <li key={item.key}>
            {onSelect ? (
              <button type="button" onClick={() => onSelect(item.key)} className="row-link flex w-full items-start gap-2.5 rounded-md px-2 py-1.5 text-left">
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

/** Line items in one section per expense class, each with its subtotal. */
export function LineItemsTable({ proposal }: { proposal: Pick<Proposal, "lineItems" | "estimatedAmount" | "expenseClass"> }) {
  const lines = proposal.lineItems.map((line) => ({ ...line, expenseClass: line.expenseClass ?? proposal.expenseClass }));
  const classes = classesOf(lines);
  const subtotals = classTotals(lines);
  // Row numbers run across the sections, so they are assigned before rendering.
  const numbered = new Map(classes.flatMap((expenseClass) => lines.filter((line) => line.expenseClass === expenseClass)).map((line, index) => [line.id, index + 1]));

  return (
    <div className="overflow-x-auto scroll-thin rounded-lg border border-slate-200">
      <table className="min-w-full divide-y divide-slate-100 text-sm">
        <thead className={THEAD_CLASS}>
          <tr>
            <th scope="col" className={cn(TH_CLASS, "w-10 text-left")}>
              #
            </th>
            <th scope="col" className={cn(TH_CLASS, "text-left")}>
              Description
            </th>
            <th scope="col" className={cn(TH_CLASS, "text-right")}>
              Quantity
            </th>
            <th scope="col" className={cn(TH_CLASS, "text-right")}>
              Unit cost
            </th>
            <th scope="col" className={cn(TH_CLASS, "text-right")}>
              Amount
            </th>
          </tr>
        </thead>
        {classes.map((expenseClass) => (
          <tbody key={expenseClass} className="divide-y divide-slate-100">
            <tr className="bg-slate-50/70">
              <th scope="rowgroup" colSpan={4} className="px-4 py-2 text-left text-xs font-semibold text-slate-700">
                {EXPENSE_CLASS_LABELS[expenseClass]}
              </th>
              <td className="whitespace-nowrap px-4 py-2 text-right text-xs font-semibold tabular-nums text-slate-700">{classes.length > 1 ? formatMoney(subtotals[expenseClass]) : null}</td>
            </tr>
            {lines
              .filter((line) => line.expenseClass === expenseClass)
              .map((line) => {
                return (
                  <tr key={line.id}>
                    <td className="px-4 py-2.5 tabular-nums text-slate-500">{numbered.get(line.id)}</td>
                    <td className="px-4 py-2.5 text-slate-800">{line.description}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums text-slate-700">
                      {formatNumber(line.quantity)} {line.unit}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums text-slate-700">{formatMoney(line.unitCost)}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-medium tabular-nums text-slate-900">{formatMoney(line.amount)}</td>
                  </tr>
                );
              })}
          </tbody>
        ))}
        <tfoot className="border-t border-slate-200">
          <tr>
            <td colSpan={4} className="px-4 py-2.5 text-right text-sm text-slate-600">
              Estimated cost
            </td>
            <td className="whitespace-nowrap px-4 py-2.5 text-right font-semibold tabular-nums text-slate-900">{formatMoney(proposal.estimatedAmount)}</td>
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
            <span className="hidden text-xs tabular-nums text-slate-500 sm:inline">{percentOf(year.amount, total).toFixed(0)}%</span>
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
  const eligible = section.eligible ?? null;

  if (eligible === null) {
    return <p className="text-sm text-slate-500">Not yet indicated whether the project is eligible for HGDG.</p>;
  }

  if (!eligible) {
    return (
      <DescriptionList
        columns={1}
        items={[
          { label: "Eligible for HGDG?", value: <StatusBadge label="No" tone="neutral" /> },
          { label: "Checklist", value: <Placeholder>Not required — the project is recorded as not eligible for HGDG.</Placeholder> },
        ]}
      />
    );
  }

  return (
    <div className="space-y-5">
      <DescriptionList
        columns={2}
        items={[
          { label: "Eligible for HGDG?", value: <StatusBadge label="Yes" tone="success" /> },
          { label: "Gender issue or concern", value: section.genderIssue || <Placeholder>Not described yet.</Placeholder>, span: 2 },
        ]}
      />
      <ol className="divide-y divide-slate-100 rounded-lg border border-slate-200">
        {HGDG_ELEMENTS.map((element, index) => {
          const value = section.scores[index];

          return (
            <li key={element} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
              <span className="text-slate-700">
                <span className="mr-2 tabular-nums text-slate-500">{index + 1}.</span>
                {element}
              </span>
              {value === null || value === undefined ? (
                <span className="shrink-0 text-xs text-slate-500">Not rated</span>
              ) : (
                <span
                  className={cn(
                    "inline-flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                    value === 0 ? "text-slate-500 ring-1 ring-inset ring-slate-200" : "bg-slate-100 text-slate-800",
                  )}
                >
                  {value}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-3 text-sm text-slate-700">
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

export function MarketView({ section, estimate, referenceDate, proposal }: { section: MarketScopingSection; estimate: string; referenceDate: string; proposal: Pick<Proposal, "title" | "officeId" | "proponentId" | "proponentName" | "status" | "submittedAt"> }) {
  const reference = toDate(referenceDate).getTime();
  const stale = section.quotations.filter((quotation) => quotation.quotedOn && Math.round((reference - toDate(quotation.quotedOn).getTime()) / DAY_MS) > QUOTATION_VALIDITY_DAYS).length;
  const proponent = userById(proposal.proponentId);
  const office = officeById(proposal.officeId);

  return (
    <div className="space-y-4">
      <MarketScopingChecklist
        section={section}
        projectName={proposal.title}
        officeId={proposal.officeId}
        representative={{ name: proposal.proponentName, title: proponent?.title ?? "End-User representative" }}
        estimate={estimate}
        preparedBy={{ name: proposal.proponentName, title: proponent?.title ?? "", date: proposal.submittedAt }}
        approvedBy={office?.headName ? { name: office.headName, title: `Head, ${office.shortName}` } : undefined}
      />
      <p className="text-xs text-slate-500">
        {section.quotations.length} price quotation{section.quotations.length === 1 ? "" : "s"} on file
        {stale > 0 ? <span className="font-medium text-amber-700"> · {stale} older than {QUOTATION_VALIDITY_DAYS} days</span> : ""}
        {section.notes ? ` · ${section.notes}` : ""}
      </p>
    </div>
  );
}

export function TorView({ section }: { section: TorSection }) {
  return (
    <DescriptionList
      columns={2}
      items={[
        { label: "I. Scope", value: section.scope ? <RichText html={section.scope} /> : <Placeholder>Not written yet.</Placeholder>, span: 2 },
        {
          label: "II. Deliverables",
          value:
            section.deliverables.length === 0 ? (
              <Placeholder>None listed yet.</Placeholder>
            ) : (
              <ul className="list-disc space-y-1 pl-5 text-slate-800">
                {section.deliverables.map((deliverable) => (
                  <li key={deliverable}>{deliverable}</li>
                ))}
              </ul>
            ),
          span: 2,
        },
        { label: "III. Timeline", value: section.timeline || "—" },
        { label: "V. Warranty", value: section.warranty || "—" },
        { label: "IV. Key specifications", value: section.specifications ? <RichText html={section.specifications} /> : "—", span: 2 },
      ]}
    />
  );
}

export function WfpView({ section, fiscalYear, fiscalYearAmount, proposal }: { section: WfpSection; fiscalYear: number; fiscalYearAmount: string; proposal: Pick<Proposal, "title" | "objective" | "sections" | "expenseClass" | "expenseClasses" | "officeId" | "proponentId" | "proponentName" | "submittedAt"> }) {
  const total = sumAmounts(section.quarters);
  const proponent = userById(proposal.proponentId);

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto scroll-thin">
      <WfpForm
        header={{ proponent: officeName(proposal.officeId), fiscalYear, cluster: section.cluster, overallObjective: richTextToPlain(proposal.objective), costStructure: section.costStructure, planLevel: section.planLevel, revisionNo: section.revisionNo }}
        groups={[wfpGroupOf(proposal)]}
        preparedBy={{ name: proposal.proponentName, title: proponent?.title ?? "", date: proposal.submittedAt }}
      />
      </div>
      <p className={cn("text-xs", compareAmounts(total, fiscalYearAmount) === 0 ? "text-slate-500" : "font-medium text-amber-700")}>
        Total {formatMoney(total)} against the FY {fiscalYear} amount of {formatMoney(fiscalYearAmount)}
        {section.fundSource ? ` · ${fundLabel(section.fundSource, fiscalYear)}` : ""}
        {section.updatedBy ? ` · last updated by ${section.updatedBy}, ${formatDate(section.updatedAt)}` : ""}
      </p>
    </div>
  );
}

/** "Capital Outlay (CO) + MOOE" with the split, for a proposal charged to more than one class. */
export function ExpenseClassSummary({ proposal }: { proposal: Pick<Proposal, "expenseClasses" | "expenseClass" | "lineItems"> }) {
  const classes = proposal.expenseClasses ?? [proposal.expenseClass];
  const totals = classTotals(proposal.lineItems.map((line) => ({ ...line, expenseClass: line.expenseClass ?? proposal.expenseClass })));

  return (
    <span>
      {classes.map((expenseClass) => EXPENSE_CLASS_LABELS[expenseClass]).join(" + ")}
      {classes.length > 1 ? (
        <span className="mt-0.5 block text-xs text-slate-500">
          {EXPENSE_CLASS_SHORT.CO} {formatMoney(totals.CO)} · {EXPENSE_CLASS_SHORT.MOOE} {formatMoney(totals.MOOE)} · listed under {EXPENSE_CLASS_SHORT[proposal.expenseClass]} in the plans
        </span>
      ) : null}
    </span>
  );
}
