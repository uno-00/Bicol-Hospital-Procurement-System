"use client";

import { Plus, Split, Trash2 } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Button, IconButton } from "@/components/ui/button";
import { Checkbox, Field, Input, MoneyInput, Select, Textarea, type SelectOption } from "@/components/ui/form";
import { cn } from "@/lib/cn";
import { compareAmounts, isValidAmount, percentOf, subtractAmounts, sumAmounts } from "@/lib/decimal";
import { formatMoney } from "@/lib/format";
import { newId } from "@/mock/actions";
import { SUPPLIERS } from "@/mock/directory";
import {
  draftItemsTotal,
  draftLineAmount,
  EXPENSE_CLASS_LABELS,
  FUND_SOURCES,
  HGDG_ELEMENTS,
  HGDG_MAX_SCORE,
  HGDG_RATINGS,
  hgdgBand,
  hgdgScore,
  MARKET_METHODS,
  MIN_QUOTATIONS,
  normalizeAmount,
  PRIORITY_META,
  PROPOSAL_CATEGORIES,
  QUARTER_LABELS,
  QUARTERS,
  quarterSplit,
  QUOTATION_VALIDITY_DAYS,
  quotationStats,
  validateHgdg,
  validateMarketScoping,
  validateTor,
  validateWfp,
  type DetailsDraft,
  type FieldErrors,
  type ItemsDraft,
  type LineItemDraft,
} from "@/mock/modules/planning/logic";
import type { ExpenseClass, HgdgSection, MarketScopingSection, Priority, Quarter, TorSection, WfpSection } from "@/mock/modules/planning/types";
import { PendingValidation } from "./ui";

/* ------------------------------------------------------------------ */
/* Draft shapes and conversions                                        */
/* ------------------------------------------------------------------ */

export interface HgdgDraft {
  genderIssue: string;
  scores: Array<number | null>;
  notes: string;
}

export interface QuotationDraft {
  id: string;
  supplierId: string;
  amount: string;
  quotedOn: string;
  reference: string;
}

export interface MarketDraft {
  method: string;
  quotations: QuotationDraft[];
  notes: string;
}

export interface TorDraft {
  scope: string;
  /** One deliverable per line. */
  deliverables: string;
  timeline: string;
  specifications: string;
  warranty: string;
}

export interface WfpDraft {
  quarters: string[];
  physicalTargets: string;
  fundSource: string;
}

interface Stamp {
  at: string;
  by: string;
}

export function hgdgDraftOf(section: HgdgSection): HgdgDraft {
  return { genderIssue: section.genderIssue, scores: HGDG_ELEMENTS.map((_, index) => section.scores[index] ?? null), notes: section.notes };
}

export function marketDraftOf(section: MarketScopingSection): MarketDraft {
  return { method: section.method, quotations: section.quotations.map((quotation) => ({ ...quotation })), notes: section.notes };
}

export function torDraftOf(section: TorSection): TorDraft {
  return { scope: section.scope, deliverables: section.deliverables.join("\n"), timeline: section.timeline, specifications: section.specifications, warranty: section.warranty };
}

export function wfpDraftOf(section: WfpSection): WfpDraft {
  return { quarters: QUARTERS.map((_, index) => section.quarters[index] ?? "0.00"), physicalTargets: section.physicalTargets, fundSource: section.fundSource };
}

export function deliverablesOf(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

export function hgdgFromDraft(draft: HgdgDraft, stamp: Stamp): HgdgSection {
  return { complete: false, genderIssue: draft.genderIssue.trim(), scores: draft.scores, notes: draft.notes.trim(), updatedAt: stamp.at, updatedBy: stamp.by };
}

export function marketFromDraft(draft: MarketDraft, stamp: Stamp): MarketScopingSection {
  return {
    complete: false,
    method: draft.method,
    quotations: draft.quotations.map((quotation) => ({
      id: quotation.id,
      supplierId: quotation.supplierId,
      amount: normalizeAmount(quotation.amount.trim()),
      quotedOn: quotation.quotedOn,
      reference: quotation.reference.trim(),
    })),
    notes: draft.notes.trim(),
    updatedAt: stamp.at,
    updatedBy: stamp.by,
  };
}

export function torFromDraft(draft: TorDraft, stamp: Stamp): TorSection {
  return {
    complete: false,
    scope: draft.scope.trim(),
    deliverables: deliverablesOf(draft.deliverables),
    timeline: draft.timeline.trim(),
    specifications: draft.specifications.trim(),
    warranty: draft.warranty.trim(),
    updatedAt: stamp.at,
    updatedBy: stamp.by,
  };
}

export function wfpFromDraft(draft: WfpDraft, stamp: Stamp): WfpSection {
  return {
    complete: false,
    quarters: draft.quarters.map((value) => normalizeAmount(value.trim() === "" ? "0" : value.trim())),
    physicalTargets: draft.physicalTargets.trim(),
    fundSource: draft.fundSource,
    updatedAt: stamp.at,
    updatedBy: stamp.by,
  };
}

export function hgdgErrorsOf(draft: HgdgDraft): FieldErrors {
  return validateHgdg(draft);
}

export function marketErrorsOf(draft: MarketDraft, referenceDate: string): FieldErrors {
  return validateMarketScoping(draft, referenceDate);
}

export function torErrorsOf(draft: TorDraft): FieldErrors {
  return validateTor({ ...draft, deliverables: deliverablesOf(draft.deliverables) });
}

export function wfpErrorsOf(draft: WfpDraft, fiscalYearAmount: string): FieldErrors {
  return validateWfp(draft, fiscalYearAmount);
}

/** The summary message of a set of field errors (for toasts). */
export function firstErrorOf(errors: FieldErrors): string {
  const summary = Object.entries(errors).find(([key]) => !key.includes("."));

  return summary?.[1] ?? Object.values(errors)[0] ?? "";
}

/* ------------------------------------------------------------------ */
/* Details                                                             */
/* ------------------------------------------------------------------ */

const CATEGORY_OPTIONS: SelectOption[] = PROPOSAL_CATEGORIES.map((value) => ({ value, label: value }));
const CLASS_OPTIONS: SelectOption[] = (Object.keys(EXPENSE_CLASS_LABELS) as ExpenseClass[]).map((value) => ({ value, label: EXPENSE_CLASS_LABELS[value] }));
const QUARTER_OPTIONS: SelectOption[] = QUARTERS.map((value) => ({ value, label: QUARTER_LABELS[value] }));
const PRIORITY_OPTIONS: SelectOption[] = (Object.keys(PRIORITY_META) as Priority[]).map((value) => ({ value, label: PRIORITY_META[value].label }));

export function DetailsEditor({
  value,
  onChange,
  errors = {},
  officeOptions,
  officeLocked = false,
}: {
  value: DetailsDraft;
  onChange: (next: DetailsDraft) => void;
  errors?: FieldErrors;
  officeOptions: SelectOption[];
  officeLocked?: boolean;
}) {
  function set<K extends keyof DetailsDraft>(key: K, next: DetailsDraft[K]) {
    onChange({ ...value, [key]: next });
  }

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field label="Project title" htmlFor="pd-title" required error={errors.title} hint="A short, specific name, e.g. “Neonatal Incubators and Phototherapy Units”." className="sm:col-span-2">
        <Input id="pd-title" value={value.title} invalid={Boolean(errors.title)} maxLength={160} onChange={(event) => set("title", event.target.value)} />
      </Field>
      <Field label="Objective" htmlFor="pd-objective" required error={errors.objective} hint="What the project will achieve for patients or operations." className="sm:col-span-2">
        <Textarea id="pd-objective" rows={3} value={value.objective} invalid={Boolean(errors.objective)} onChange={(event) => set("objective", event.target.value)} />
      </Field>
      <Field label="Justification" htmlFor="pd-justification" required error={errors.justification} hint="Why it is needed now: incidents, utilisation, findings or ageing equipment." className="sm:col-span-2">
        <Textarea id="pd-justification" rows={3} value={value.justification} invalid={Boolean(errors.justification)} onChange={(event) => set("justification", event.target.value)} />
      </Field>
      <Field label="Requesting office" htmlFor="pd-office" required error={errors.officeId} hint={officeLocked ? "Proposals are filed under your own office." : undefined}>
        <Select id="pd-office" value={value.officeId} options={officeOptions} placeholder="Choose an office" disabled={officeLocked} invalid={Boolean(errors.officeId)} onChange={(event) => set("officeId", event.target.value)} />
      </Field>
      <Field label="Category" htmlFor="pd-category" required error={errors.category}>
        <Select id="pd-category" value={value.category} options={CATEGORY_OPTIONS} placeholder="Choose a category" invalid={Boolean(errors.category)} onChange={(event) => set("category", event.target.value)} />
      </Field>
      <Field label="Expense class" htmlFor="pd-class" required error={errors.expenseClass}>
        <Select id="pd-class" value={value.expenseClass} options={CLASS_OPTIONS} placeholder="Choose the expense class" invalid={Boolean(errors.expenseClass)} onChange={(event) => set("expenseClass", event.target.value as ExpenseClass | "")} />
      </Field>
      <Field label="Target quarter" htmlFor="pd-quarter" required error={errors.targetQuarter} hint="When the items are needed.">
        <Select id="pd-quarter" value={value.targetQuarter} options={QUARTER_OPTIONS} placeholder="Choose a quarter" invalid={Boolean(errors.targetQuarter)} onChange={(event) => set("targetQuarter", event.target.value as Quarter | "")} />
      </Field>
      <Field label="Proponent's priority" htmlFor="pd-priority" required error={errors.priority} hint="Your office's view; the ranking round sets the agency priority.">
        <Select id="pd-priority" value={value.priority} options={PRIORITY_OPTIONS} placeholder="Choose a priority" invalid={Boolean(errors.priority)} onChange={(event) => set("priority", event.target.value as Priority | "")} />
      </Field>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Items and amounts                                                   */
/* ------------------------------------------------------------------ */

export function ItemsEditor({ value, onChange, errors = {}, fiscalYear }: { value: ItemsDraft; onChange: (next: ItemsDraft) => void; errors?: FieldErrors; fiscalYear: number }) {
  const total = draftItemsTotal(value);
  const yearTotal = sumAmounts(value.yearAmounts.map((year) => (isValidAmount(year.amount) ? year.amount : "0")));

  function setLines(lineItems: LineItemDraft[]) {
    onChange({ ...value, lineItems, structure: lineItems.length > 1 ? "multi" : "single", yearAmounts: value.multiYear ? value.yearAmounts : [{ fiscalYear, amount: draftItemsTotal({ ...value, lineItems }) }] });
  }

  function updateLine(index: number, patch: Partial<LineItemDraft>) {
    setLines(value.lineItems.map((line, position) => (position === index ? { ...line, ...patch } : line)));
  }

  function addLine() {
    setLines([...value.lineItems, { id: newId("li"), description: "", unit: "", quantity: "1", unitCost: "" }]);
  }

  function toggleMultiYear(on: boolean) {
    onChange({
      ...value,
      multiYear: on,
      requiresMyca: on ? true : value.requiresMyca,
      yearAmounts: on
        ? [
            { fiscalYear, amount: total },
            { fiscalYear: fiscalYear + 1, amount: "0.00" },
          ]
        : [{ fiscalYear, amount: total }],
    });
  }

  function setYearAmount(index: number, amount: string) {
    onChange({ ...value, yearAmounts: value.yearAmounts.map((year, position) => (position === index ? { ...year, amount } : year)) });
  }

  function addYear() {
    const last = value.yearAmounts[value.yearAmounts.length - 1]?.fiscalYear ?? fiscalYear;

    onChange({ ...value, yearAmounts: [...value.yearAmounts, { fiscalYear: last + 1, amount: "0.00" }] });
  }

  function removeLastYear() {
    onChange({ ...value, yearAmounts: value.yearAmounts.slice(0, -1) });
  }

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        {value.lineItems.map((line, index) => {
          const amount = draftLineAmount(line);

          return (
            <div key={line.id} className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Line {index + 1}</span>
                <div className="flex items-center gap-3">
                  <span className="text-sm text-slate-600">
                    Amount <span className="font-semibold tabular-nums text-slate-900">{amount ? formatMoney(amount) : "—"}</span>
                  </span>
                  {value.lineItems.length > 1 ? <IconButton icon={Trash2} label={`Remove line ${index + 1}`} size="sm" onClick={() => setLines(value.lineItems.filter((_, position) => position !== index))} /> : null}
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-12">
                <Field label="Description" htmlFor={`li-desc-${line.id}`} error={errors[`line.${index}.description`]} className="sm:col-span-5">
                  <Input id={`li-desc-${line.id}`} value={line.description} invalid={Boolean(errors[`line.${index}.description`])} onChange={(event) => updateLine(index, { description: event.target.value })} />
                </Field>
                <Field label="Unit" htmlFor={`li-unit-${line.id}`} error={errors[`line.${index}.unit`]} className="sm:col-span-2">
                  <Input id={`li-unit-${line.id}`} value={line.unit} placeholder="unit, lot, box" invalid={Boolean(errors[`line.${index}.unit`])} onChange={(event) => updateLine(index, { unit: event.target.value })} />
                </Field>
                <Field label="Quantity" htmlFor={`li-qty-${line.id}`} error={errors[`line.${index}.quantity`]} className="sm:col-span-2">
                  <Input id={`li-qty-${line.id}`} inputMode="numeric" value={line.quantity} className="tabular-nums" invalid={Boolean(errors[`line.${index}.quantity`])} onChange={(event) => updateLine(index, { quantity: event.target.value.replace(/[^\d]/g, "") })} />
                </Field>
                <Field label="Unit cost" htmlFor={`li-cost-${line.id}`} error={errors[`line.${index}.unitCost`]} className="sm:col-span-3">
                  <MoneyInput id={`li-cost-${line.id}`} value={line.unitCost} invalid={Boolean(errors[`line.${index}.unitCost`])} onChange={(next) => updateLine(index, { unitCost: next })} />
                </Field>
              </div>
            </div>
          );
        })}
        {errors.lineItems ? <p className="text-xs font-medium text-rose-600">{errors.lineItems}</p> : null}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="secondary" size="sm" icon={Plus} onClick={addLine}>
            Add line item
          </Button>
          <p className="text-sm text-slate-600">
            Estimated cost <span className="text-lg font-semibold tabular-nums text-slate-900">{formatMoney(total)}</span>
          </p>
        </div>
      </div>

      <div className="space-y-4 rounded-xl border border-slate-200 p-4">
        <Checkbox
          label="This project spans more than one fiscal year"
          description="Show how much is needed in each year. Multi-year projects need a Multi-Year Contractual Authority (MYCA)."
          checked={value.multiYear}
          onChange={(event) => toggleMultiYear(event.target.checked)}
        />
        {value.multiYear ? (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              {value.yearAmounts.map((year, index) => (
                <Field key={year.fiscalYear} label={`FY ${year.fiscalYear}${year.fiscalYear === fiscalYear ? " (this call)" : ""}`} htmlFor={`fy-${year.fiscalYear}`}>
                  <MoneyInput id={`fy-${year.fiscalYear}`} value={year.amount} onChange={(next) => setYearAmount(index, next)} />
                </Field>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {value.yearAmounts.length < 5 ? (
                <Button variant="ghost" size="xs" icon={Plus} onClick={addYear}>
                  Add a fiscal year
                </Button>
              ) : null}
              {value.yearAmounts.length > 2 ? (
                <Button variant="ghost" size="xs" icon={Trash2} onClick={removeLastYear}>
                  Remove FY {value.yearAmounts[value.yearAmounts.length - 1]?.fiscalYear}
                </Button>
              ) : null}
              <span className={cn("ml-auto text-xs", compareAmounts(yearTotal, total) === 0 ? "text-emerald-700" : "text-amber-700")}>
                Fiscal-year total {formatMoney(yearTotal)} · estimate {formatMoney(total)}
              </span>
            </div>
            {errors.yearAmounts ? <p className="text-xs font-medium text-rose-600">{errors.yearAmounts}</p> : null}
            <Checkbox label="Requires a Multi-Year Contractual Authority (MYCA)" checked={value.requiresMyca} onChange={(event) => onChange({ ...value, requiresMyca: event.target.checked })} />
            {errors.requiresMyca ? <p className="text-xs font-medium text-rose-600">{errors.requiresMyca}</p> : null}
          </div>
        ) : (
          <p className="text-sm text-slate-500">The whole estimate is charged to FY {fiscalYear}.</p>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* HGDG                                                                */
/* ------------------------------------------------------------------ */

function RatingPicker({ value, onChange, label }: { value: number | null; onChange: (value: number) => void; label: string }) {
  return (
    <div className="inline-flex shrink-0 rounded-lg bg-slate-100 p-0.5" role="radiogroup" aria-label={label}>
      {HGDG_RATINGS.map((rating) => (
        <button
          key={rating.value}
          type="button"
          role="radio"
          aria-checked={value === rating.value}
          title={rating.label}
          onClick={() => onChange(rating.value)}
          className={cn("min-w-8 rounded-md px-2.5 py-1 text-xs font-semibold tabular-nums transition", value === rating.value ? "bg-white text-brand-700 shadow-sm" : "text-slate-500 hover:text-slate-800")}
        >
          {rating.value}
        </button>
      ))}
    </div>
  );
}

export function HgdgEditor({ value, onChange, errors = {} }: { value: HgdgDraft; onChange: (next: HgdgDraft) => void; errors?: FieldErrors }) {
  const score = hgdgScore(value.scores);
  const band = hgdgBand(score);
  const rated = value.scores.filter((entry) => entry !== null).length;

  return (
    <div className="space-y-5">
      <Field label="Gender issue or concern addressed" htmlFor="hgdg-issue" required error={errors.genderIssue} hint="Who is affected, how, and how the project responds.">
        <Textarea id="hgdg-issue" rows={3} value={value.genderIssue} invalid={Boolean(errors.genderIssue)} onChange={(event) => onChange({ ...value, genderIssue: event.target.value })} />
      </Field>
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium text-slate-700">
            Design checklist<span className="ml-0.5 text-rose-600">*</span>
          </p>
          <span className="text-xs text-slate-500">
            {rated} of {HGDG_ELEMENTS.length} rated · 0 not done, 1 partly done, 2 fully done
          </span>
        </div>
        <ol className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
          {HGDG_ELEMENTS.map((element, index) => (
            <li key={element} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5">
              <span className="min-w-0 flex-1 text-sm text-slate-700">
                <span className="mr-2 tabular-nums text-slate-400">{index + 1}.</span>
                {element}
              </span>
              <RatingPicker
                label={element}
                value={value.scores[index] ?? null}
                onChange={(rating) => onChange({ ...value, scores: value.scores.map((entry, position) => (position === index ? rating : entry)) })}
              />
            </li>
          ))}
        </ol>
        {errors.scores ? <p className="mt-1.5 text-xs font-medium text-rose-600">{errors.scores}</p> : null}
      </div>
      <div className="flex flex-wrap items-center gap-3 rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-700">
        <span>
          Score <span className="font-semibold tabular-nums text-slate-900">{score}</span> of {HGDG_MAX_SCORE}
        </span>
        <StatusBadge label={band.label} tone={band.tone} />
        <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
          Score bands <PendingValidation />
        </span>
      </div>
      <Field label="Notes" htmlFor="hgdg-notes" hint="Optional — e.g. when it was reviewed with the GAD Focal Point System.">
        <Textarea id="hgdg-notes" rows={2} value={value.notes} onChange={(event) => onChange({ ...value, notes: event.target.value })} />
      </Field>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Market scoping                                                      */
/* ------------------------------------------------------------------ */

const SUPPLIER_OPTIONS: SelectOption[] = SUPPLIERS.map((supplier) => ({ value: supplier.id, label: supplier.name }));
const METHOD_OPTIONS: SelectOption[] = MARKET_METHODS.map((value) => ({ value, label: value }));

export function MarketEditor({ value, onChange, errors = {}, estimate }: { value: MarketDraft; onChange: (next: MarketDraft) => void; errors?: FieldErrors; estimate: string }) {
  const stats = quotationStats(value.quotations);
  const difference = stats ? percentOf(subtractAmounts(estimate, stats.average), stats.average) : null;

  function update(index: number, patch: Partial<QuotationDraft>) {
    onChange({ ...value, quotations: value.quotations.map((quotation, position) => (position === index ? { ...quotation, ...patch } : quotation)) });
  }

  function add() {
    onChange({ ...value, quotations: [...value.quotations, { id: newId("q"), supplierId: "", amount: "", quotedOn: "", reference: "" }] });
  }

  return (
    <div className="space-y-5">
      <Field label="How the market was scoped" htmlFor="ms-method" required error={errors.method}>
        <Select id="ms-method" value={value.method} options={METHOD_OPTIONS} placeholder="Choose a method" invalid={Boolean(errors.method)} onChange={(event) => onChange({ ...value, method: event.target.value })} />
      </Field>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium text-slate-700">
            Indicative quotations<span className="ml-0.5 text-rose-600">*</span>
          </p>
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            At least {MIN_QUOTATIONS} from different suppliers, no older than {QUOTATION_VALIDITY_DAYS} days <PendingValidation />
          </span>
        </div>
        {value.quotations.length === 0 ? <p className="rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">No quotations yet. Add the quotations you received.</p> : null}
        {value.quotations.map((quotation, index) => (
          <div key={quotation.id} className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-start">
            <Field label="Supplier" htmlFor={`q-sup-${quotation.id}`} error={errors[`q.${index}.supplierId`]}>
              <Select id={`q-sup-${quotation.id}`} value={quotation.supplierId} options={SUPPLIER_OPTIONS} placeholder="Choose a supplier" invalid={Boolean(errors[`q.${index}.supplierId`])} onChange={(event) => update(index, { supplierId: event.target.value })} />
            </Field>
            <Field label="Amount" htmlFor={`q-amt-${quotation.id}`} error={errors[`q.${index}.amount`]}>
              <MoneyInput id={`q-amt-${quotation.id}`} value={quotation.amount} invalid={Boolean(errors[`q.${index}.amount`])} onChange={(next) => update(index, { amount: next })} />
            </Field>
            <Field label="Date" htmlFor={`q-date-${quotation.id}`} error={errors[`q.${index}.quotedOn`]}>
              <Input id={`q-date-${quotation.id}`} type="date" value={quotation.quotedOn} invalid={Boolean(errors[`q.${index}.quotedOn`])} onChange={(event) => update(index, { quotedOn: event.target.value })} />
            </Field>
            <Field label="Reference" htmlFor={`q-ref-${quotation.id}`}>
              <Input id={`q-ref-${quotation.id}`} value={quotation.reference} placeholder="Quotation no." onChange={(event) => update(index, { reference: event.target.value })} />
            </Field>
            <IconButton icon={Trash2} label={`Remove quotation ${index + 1}`} size="sm" className="sm:mt-7" onClick={() => onChange({ ...value, quotations: value.quotations.filter((_, position) => position !== index) })} />
          </div>
        ))}
        {errors.quotations ? <p className="text-xs font-medium text-rose-600">{errors.quotations}</p> : null}
        <Button variant="secondary" size="sm" icon={Plus} onClick={add}>
          Add quotation
        </Button>
      </div>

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
            <p className="text-xs text-slate-500">Your estimate</p>
            <p className="font-semibold tabular-nums text-slate-900">{formatMoney(estimate)}</p>
            {difference !== null ? (
              <p className={cn("text-xs", Math.abs(difference) > 10 ? "text-amber-700" : "text-slate-500")}>
                {difference === 0 ? "Equal to the average" : `${Math.abs(difference).toFixed(1)}% ${difference > 0 ? "above" : "below"} the average`}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      <Field label="Notes" htmlFor="ms-notes" hint="Optional — e.g. how the estimate was set from the quotations.">
        <Textarea id="ms-notes" rows={2} value={value.notes} onChange={(event) => onChange({ ...value, notes: event.target.value })} />
      </Field>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Terms of Reference                                                  */
/* ------------------------------------------------------------------ */

export function TorEditor({ value, onChange, errors = {} }: { value: TorDraft; onChange: (next: TorDraft) => void; errors?: FieldErrors }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field label="Scope of work or supply" htmlFor="tor-scope" required error={errors.scope} className="sm:col-span-2">
        <Textarea id="tor-scope" rows={3} value={value.scope} invalid={Boolean(errors.scope)} onChange={(event) => onChange({ ...value, scope: event.target.value })} />
      </Field>
      <Field label="Deliverables" htmlFor="tor-deliverables" required error={errors.deliverables} hint="One deliverable per line." className="sm:col-span-2">
        <Textarea id="tor-deliverables" rows={4} value={value.deliverables} invalid={Boolean(errors.deliverables)} onChange={(event) => onChange({ ...value, deliverables: event.target.value })} />
      </Field>
      <Field label="Delivery or implementation timeline" htmlFor="tor-timeline" required error={errors.timeline} className="sm:col-span-2">
        <Input id="tor-timeline" value={value.timeline} placeholder="e.g. Delivery within 60 calendar days from the Notice to Proceed" invalid={Boolean(errors.timeline)} onChange={(event) => onChange({ ...value, timeline: event.target.value })} />
      </Field>
      <Field label="Key technical specifications" htmlFor="tor-specs" required error={errors.specifications} hint="Brand-neutral; the full specifications are attached as a document." className="sm:col-span-2">
        <Textarea id="tor-specs" rows={4} value={value.specifications} invalid={Boolean(errors.specifications)} onChange={(event) => onChange({ ...value, specifications: event.target.value })} />
      </Field>
      <Field label="Warranty" htmlFor="tor-warranty" hint="Optional." className="sm:col-span-2">
        <Input id="tor-warranty" value={value.warranty} placeholder="e.g. At least 1 year parts and labour" onChange={(event) => onChange({ ...value, warranty: event.target.value })} />
      </Field>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Work and Financial Plan                                             */
/* ------------------------------------------------------------------ */

const FUND_OPTIONS: SelectOption[] = FUND_SOURCES.map((value) => ({ value, label: value }));

export function WfpEditor({
  value,
  onChange,
  errors = {},
  fiscalYear,
  fiscalYearAmount,
  targetQuarter,
}: {
  value: WfpDraft;
  onChange: (next: WfpDraft) => void;
  errors?: FieldErrors;
  fiscalYear: number;
  fiscalYearAmount: string;
  targetQuarter: Quarter | "";
}) {
  const total = sumAmounts(value.quarters.map((amount) => (isValidAmount(amount) ? amount : "0")));
  const matches = compareAmounts(total, fiscalYearAmount) === 0;

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium text-slate-700">
            Quarterly obligation schedule, FY {fiscalYear}
            <span className="ml-0.5 text-rose-600">*</span>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" size="xs" icon={Split} onClick={() => onChange({ ...value, quarters: quarterSplit(fiscalYearAmount, "even") })}>
              Spread evenly
            </Button>
            {targetQuarter ? (
              <Button variant="ghost" size="xs" onClick={() => onChange({ ...value, quarters: quarterSplit(fiscalYearAmount, targetQuarter) })}>
                All in {targetQuarter}
              </Button>
            ) : null}
          </div>
        </div>
        <div className="mt-2 grid gap-3 sm:grid-cols-4">
          {QUARTERS.map((quarter, index) => (
            <Field key={quarter} label={QUARTER_LABELS[quarter]} htmlFor={`wfp-${quarter}`}>
              <MoneyInput
                id={`wfp-${quarter}`}
                value={value.quarters[index] ?? ""}
                invalid={Boolean(errors.quarters)}
                onChange={(next) => onChange({ ...value, quarters: value.quarters.map((amount, position) => (position === index ? next : amount)) })}
              />
            </Field>
          ))}
        </div>
        <p className={cn("mt-2 text-xs", matches ? "text-emerald-700" : "text-slate-500")}>
          Quarters total {formatMoney(total)} · FY {fiscalYear} amount {formatMoney(fiscalYearAmount)}
        </p>
        {errors.quarters ? <p className="mt-1 text-xs font-medium text-rose-600">{errors.quarters}</p> : null}
      </div>
      <Field label="Physical targets" htmlFor="wfp-targets" required error={errors.physicalTargets} hint="What will be delivered, installed or accepted, and by when.">
        <Textarea id="wfp-targets" rows={3} value={value.physicalTargets} invalid={Boolean(errors.physicalTargets)} onChange={(event) => onChange({ ...value, physicalTargets: event.target.value })} />
      </Field>
      <Field label="Expected fund source" htmlFor="wfp-fund" required error={errors.fundSource}>
        <Select id="wfp-fund" value={value.fundSource} options={FUND_OPTIONS} placeholder="Choose a fund source" invalid={Boolean(errors.fundSource)} onChange={(event) => onChange({ ...value, fundSource: event.target.value })} />
      </Field>
    </div>
  );
}
