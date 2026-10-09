"use client";

import type { ReactNode } from "react";
import { FileText, Paperclip, Plus, Split, Trash2 } from "lucide-react";
import { AGENCY_NAME, F_CELL, F_HEAD, F_LABEL, formatMonth, rowTotal, targetTotal } from "./official-forms";
import { StatusBadge } from "@/components/ui/badge";
import { Button, IconButton } from "@/components/ui/button";
import { DescriptionList } from "@/components/ui/data-display";
import { Checkbox, Field, FileChip, FileDrop, Input, MoneyInput, Select, Textarea, type PickedFile, type SelectOption } from "@/components/ui/form";
import { isRichText, linesToRichText, RichTextEditor, richTextToLines, richTextToPlain } from "@/components/ui/rich-text";
import { cn } from "@/lib/cn";
import { compareAmounts, isValidAmount, percentOf, subtractAmounts, sumAmounts } from "@/lib/decimal";
import { formatDate, formatMoney } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { SUPPLIERS } from "@/mock/directory";
import {
  classTotals,
  draftItemsTotal,
  draftLineAmount,
  EXPENSE_CLASS_LABELS,
  EXPENSE_CLASS_SHORT,
  EXPENSE_CLASSES,
  FUND_SOURCES,
  HGDG_CHECKLIST,
  HGDG_MAX_SCORE,
  HGDG_RESPONSES,
  HGDG_STAGE_LABELS,
  hgdgBand,
  hgdgElementScore,
  hgdgResponsesOf,
  hgdgScore,
  hgdgScoresOf,
  MARKET_ACTIVITIES,
  MARKET_CONSIDERED_OPTIONS,
  MARKET_PARAMETERS,
  marketMethodOf,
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
  WFP_PLAN_LEVELS,
  type DetailsDraft,
  type FieldErrors,
  type ItemsDraft,
  type LineItemDraft,
} from "@/mock/modules/planning/logic";
import {
  OTHER_SUPPLIER,
  type ExpenseClass,
  type HgdgResponse,
  type HgdgSection,
  type MarketScopingResult,
  type MarketScopingSection,
  type Priority,
  type Quarter,
  type QuotationAttachment,
  type TorSection,
  type WfpRow,
  type WfpSection,
} from "@/mock/modules/planning/types";
import { useSession } from "@/mock/session";
import { PendingValidation } from "./ui";

/* ------------------------------------------------------------------ */
/* Draft shapes and conversions                                        */
/* ------------------------------------------------------------------ */

export interface HgdgDraft {
  eligible: boolean | null;
  genderIssue: string;
  responses: Record<string, HgdgResponse>;
  remarks: Record<string, string>;
  notes: string;
}

export interface QuotationDraft {
  id: string;
  supplierId: string;
  supplierName: string;
  amount: string;
  quotedOn: string;
  reference: string;
  attachment?: QuotationAttachment;
}

export interface MarketDraft {
  method: string;
  quotations: QuotationDraft[];
  notes: string;
  scopingFrom: string;
  scopingTo: string;
  expectedDelivery: string;
  activities: string[];
  otherActivity: string;
  results: Record<string, MarketScopingResult>;
}

export interface TorDraft {
  /** Formatted text. */
  scope: string;
  /** Formatted text — one list item per deliverable. */
  deliverables: string;
  timeline: string;
  /** Formatted text. */
  specifications: string;
  warranty: string;
}

export interface WfpDraft {
  quarters: string[];
  physicalTargets: string;
  fundSource: string;
  cluster: string;
  costStructure: string;
  planLevel: string;
  revisionNo: string;
  rows: WfpRow[];
}

interface Stamp {
  at: string;
  by: string;
}

export function hgdgDraftOf(section: HgdgSection): HgdgDraft {
  return { eligible: section.eligible ?? null, genderIssue: section.genderIssue, responses: hgdgResponsesOf(section), remarks: section.remarks ?? {}, notes: section.notes };
}

export function marketDraftOf(section: MarketScopingSection): MarketDraft {
  return {
    method: section.method,
    quotations: section.quotations.map((quotation) => ({ ...quotation, supplierName: quotation.supplierName ?? "" })),
    notes: section.notes,
    scopingFrom: section.scopingFrom ?? "",
    scopingTo: section.scopingTo ?? "",
    expectedDelivery: section.expectedDelivery ?? "",
    // Earlier records only carry the method text: show it as the price-sourcing activity.
    activities: section.activities ?? (section.method ? ["price_sourcing"] : []),
    otherActivity: section.otherActivity ?? "",
    results: Object.fromEntries(MARKET_PARAMETERS.map((parameter) => [parameter.code, section.results?.[parameter.code] ?? { considered: "", recommendation: "" }])),
  };
}

export function torDraftOf(section: TorSection): TorDraft {
  return { scope: section.scope, deliverables: linesToRichText(section.deliverables), timeline: section.timeline, specifications: section.specifications, warranty: section.warranty };
}

export function blankWfpRow(fundSource = "", objectOfExpenditure = ""): WfpRow {
  return { id: newId("wr"), activity: "", physicalTargets: ["", "", "", ""], objectOfExpenditure, amounts: ["", "", "", ""], fundSource, remarks: "" };
}

export function wfpDraftOf(section: WfpSection): WfpDraft {
  const quarters = QUARTERS.map((_, index) => section.quarters[index] ?? "0.00");
  const rows =
    section.rows && section.rows.length > 0
      ? section.rows.map((row) => ({ ...row, physicalTargets: [...row.physicalTargets], amounts: [...row.amounts] }))
      : // Earlier records keep their quarterly amounts as one activity row.
        [{ ...blankWfpRow(section.fundSource), activity: richTextToPlain(section.physicalTargets), amounts: quarters.map((value) => (Number(value) === 0 ? "" : value)) }];

  return {
    quarters,
    physicalTargets: section.physicalTargets,
    fundSource: section.fundSource,
    cluster: section.cluster ?? "",
    costStructure: section.costStructure ?? "",
    planLevel: section.planLevel ?? "",
    revisionNo: section.revisionNo ?? "",
    rows,
  };
}

export function deliverablesOf(text: string): string[] {
  return isRichText(text)
    ? richTextToLines(text)
    : text
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
}

export function hgdgFromDraft(draft: HgdgDraft, stamp: Stamp): HgdgSection {
  const remarks = Object.fromEntries(Object.entries(draft.remarks).flatMap(([code, text]) => (text.trim() ? [[code, text.trim()]] : [])));

  return { complete: false, eligible: draft.eligible, genderIssue: draft.genderIssue.trim(), scores: hgdgScoresOf(draft.responses), responses: draft.responses, remarks, notes: draft.notes.trim(), updatedAt: stamp.at, updatedBy: stamp.by };
}

export function marketFromDraft(draft: MarketDraft, stamp: Stamp): MarketScopingSection {
  return {
    complete: false,
    method: marketMethodOf(draft.activities, draft.otherActivity, draft.method),
    scopingFrom: draft.scopingFrom,
    scopingTo: draft.scopingTo,
    expectedDelivery: draft.expectedDelivery,
    activities: draft.activities,
    otherActivity: draft.otherActivity.trim(),
    results: Object.fromEntries(Object.entries(draft.results).map(([code, result]) => [code, { considered: result.considered, recommendation: result.recommendation.trim() }])),
    quotations: draft.quotations.map((quotation) => ({
      id: quotation.id,
      supplierId: quotation.supplierId,
      supplierName: quotation.supplierId === OTHER_SUPPLIER ? quotation.supplierName.trim() : undefined,
      amount: normalizeAmount(quotation.amount.trim()),
      quotedOn: quotation.quotedOn,
      reference: quotation.reference.trim(),
      attachment: quotation.attachment,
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

/** The TOTAL row of the form — what the submission rule checks against the fiscal-year amount. */
export function wfpQuarterTotals(rows: WfpRow[]): string[] {
  return QUARTERS.map((_, index) => rowTotal(rows.map((row) => row.amounts[index] ?? "")));
}

/** Physical targets as one line per activity, kept for the plans that list them as text. */
function wfpTargetsText(rows: WfpRow[]): string {
  return rows
    .filter((row) => row.activity.trim() !== "")
    .map((row) => {
      const total = targetTotal(row.physicalTargets);

      return total ? `${row.activity.trim()} — ${total} (${row.physicalTargets.map((target, index) => `${QUARTERS[index]} ${target || "0"}`).join(", ")})` : row.activity.trim();
    })
    .join("\n");
}

export function wfpFromDraft(draft: WfpDraft, stamp: Stamp): WfpSection {
  const rows = draft.rows.map((row) => ({
    ...row,
    activity: row.activity.trim(),
    physicalTargets: row.physicalTargets.map((target) => target.trim()),
    objectOfExpenditure: row.objectOfExpenditure.trim(),
    amounts: row.amounts.map((amount) => (amount.trim() === "" || !isValidAmount(amount.trim()) ? "" : normalizeAmount(amount.trim()))),
    remarks: row.remarks.trim(),
  }));

  return {
    complete: false,
    quarters: wfpQuarterTotals(rows),
    physicalTargets: wfpTargetsText(rows),
    fundSource: rows.find((row) => row.fundSource)?.fundSource ?? draft.fundSource,
    cluster: draft.cluster.trim(),
    costStructure: draft.costStructure.trim(),
    planLevel: draft.planLevel,
    revisionNo: draft.revisionNo.trim(),
    rows,
    updatedAt: stamp.at,
    updatedBy: stamp.by,
  };
}

export function hgdgErrorsOf(draft: HgdgDraft): FieldErrors {
  return validateHgdg({ ...draft, scores: hgdgScoresOf(draft.responses) });
}

export function marketErrorsOf(draft: MarketDraft, referenceDate: string): FieldErrors {
  return validateMarketScoping(draft, referenceDate);
}

export function torErrorsOf(draft: TorDraft): FieldErrors {
  return validateTor({ ...draft, deliverables: deliverablesOf(draft.deliverables) });
}

export function wfpErrorsOf(draft: WfpDraft, fiscalYearAmount: string): FieldErrors {
  const section = wfpFromDraft(draft, { at: "", by: "" });

  return validateWfp({ quarters: section.quarters, physicalTargets: section.physicalTargets, fundSource: section.fundSource }, fiscalYearAmount);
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
const QUARTER_OPTIONS: SelectOption[] = QUARTERS.map((value) => ({ value, label: QUARTER_LABELS[value] }));
const PRIORITY_OPTIONS: SelectOption[] = (Object.keys(PRIORITY_META) as Priority[]).map((value) => ({ value, label: PRIORITY_META[value].label }));

const CLASS_HINTS: Record<ExpenseClass, string> = {
  CO: "Equipment, works and other assets.",
  MOOE: "Supplies, reagents, services and other operating expenses.",
};

/** Tick every expense class the project charges to — a project can be both. */
export function ExpenseClassPicker({ value, onChange, invalid, disabled = false }: { value: ExpenseClass[]; onChange: (next: ExpenseClass[]) => void; invalid?: boolean; disabled?: boolean }) {
  function toggle(expenseClass: ExpenseClass) {
    onChange(EXPENSE_CLASSES.filter((item) => (item === expenseClass ? !value.includes(item) : value.includes(item))));
  }

  return (
    <div role="group" aria-label="Expense class" aria-invalid={invalid || undefined} className={cn("grid gap-2 sm:grid-cols-2", invalid ? "rounded-lg ring-1 ring-red-400" : "")}>
      {EXPENSE_CLASSES.map((expenseClass) => {
        const checked = value.includes(expenseClass);

        return (
          <label
            key={expenseClass}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 transition",
              checked ? "border-slate-400 bg-slate-50" : "border-slate-200 hover:border-slate-300",
              disabled ? "cursor-not-allowed opacity-60" : "",
            )}
          >
            <input type="checkbox" checked={checked} disabled={disabled} onChange={() => toggle(expenseClass)} className="mt-0.5 size-4 rounded border-slate-300 text-brand-600 focus:ring-brand-600" />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-slate-900">{EXPENSE_CLASS_LABELS[expenseClass]}</span>
              <span className="block text-xs text-slate-500">{CLASS_HINTS[expenseClass]}</span>
            </span>
          </label>
        );
      })}
    </div>
  );
}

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
        <RichTextEditor id="pd-objective" rows={3} value={value.objective} invalid={Boolean(errors.objective)} onChange={(next) => set("objective", next)} />
      </Field>
      <Field label="Justification" htmlFor="pd-justification" required error={errors.justification} hint="Why it is needed now: incidents, utilisation, findings or ageing equipment." className="sm:col-span-2">
        <RichTextEditor id="pd-justification" rows={3} value={value.justification} invalid={Boolean(errors.justification)} onChange={(next) => set("justification", next)} />
      </Field>
      <Field label="Beneficiaries" htmlFor="pd-beneficiaries" hint="Who benefits from the project — item 9 of BP Form 202. Optional." className="sm:col-span-2">
        <Input id="pd-beneficiaries" value={value.beneficiaries} onChange={(event) => set("beneficiaries", event.target.value)} />
      </Field>
      <Field label="Requesting office" htmlFor="pd-office" required error={errors.officeId} hint={officeLocked ? "Proposals are filed under your own office." : undefined}>
        <Select id="pd-office" value={value.officeId} options={officeOptions} placeholder="Choose an office" disabled={officeLocked} invalid={Boolean(errors.officeId)} onChange={(event) => set("officeId", event.target.value)} />
      </Field>
      <Field label="Category" htmlFor="pd-category" required error={errors.category}>
        <Select id="pd-category" value={value.category} options={CATEGORY_OPTIONS} placeholder="Choose a category" invalid={Boolean(errors.category)} onChange={(event) => set("category", event.target.value)} />
      </Field>
      <Field label="Expense class" required error={errors.expenseClasses} hint="Choose every class the project charges to. Each class gets its own section under Items and amounts." className="sm:col-span-2">
        <ExpenseClassPicker value={value.expenseClasses} invalid={Boolean(errors.expenseClasses)} onChange={(next) => set("expenseClasses", next)} />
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
/* Items and amounts — one section per expense class                   */
/* ------------------------------------------------------------------ */

export function blankLine(expenseClass: ExpenseClass): LineItemDraft {
  return { id: newId("li"), description: "", unit: "", quantity: "1", unitCost: "", expenseClass };
}

export function ItemsEditor({
  value,
  onChange,
  errors = {},
  fiscalYear,
  expenseClasses,
}: {
  value: ItemsDraft;
  onChange: (next: ItemsDraft) => void;
  errors?: FieldErrors;
  fiscalYear: number;
  /** The classes chosen in the project details — one section each. */
  expenseClasses: ExpenseClass[];
}) {
  const total = draftItemsTotal(value);
  const yearTotal = sumAmounts(value.yearAmounts.map((year) => (isValidAmount(year.amount) ? year.amount : "0")));
  const sections = EXPENSE_CLASSES.filter((expenseClass) => expenseClasses.includes(expenseClass) || value.lineItems.some((line) => line.expenseClass === expenseClass));
  const subtotals = classTotals(value.lineItems.map((line) => ({ expenseClass: line.expenseClass, amount: draftLineAmount(line) ?? "0" })));

  function setLines(lineItems: LineItemDraft[]) {
    onChange({ ...value, lineItems, structure: lineItems.length > 1 ? "multi" : "single", yearAmounts: value.multiYear ? value.yearAmounts : [{ fiscalYear, amount: draftItemsTotal({ ...value, lineItems }) }] });
  }

  function updateLine(id: string, patch: Partial<LineItemDraft>) {
    setLines(value.lineItems.map((line) => (line.id === id ? { ...line, ...patch } : line)));
  }

  function addLine(expenseClass: ExpenseClass) {
    setLines([...value.lineItems, blankLine(expenseClass)]);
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
      {sections.length === 0 ? <p className="rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">Choose the expense class in the project details first.</p> : null}

      {sections.map((expenseClass) => {
        const lines = value.lineItems.filter((line) => line.expenseClass === expenseClass);
        const orphan = !expenseClasses.includes(expenseClass);

        return (
          <section key={expenseClass} className="rounded-lg border border-slate-200">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">{EXPENSE_CLASS_LABELS[expenseClass]}</h3>
                <p className="text-xs text-slate-500">{orphan ? "This class is no longer chosen in the project details — remove these lines or add the class back." : CLASS_HINTS[expenseClass]}</p>
              </div>
              <p className="text-sm text-slate-600">
                Subtotal <span className="font-semibold tabular-nums text-slate-900">{formatMoney(subtotals[expenseClass])}</span>
              </p>
            </header>
            <div className="space-y-3 p-4">
              {lines.length === 0 ? <p className="text-sm text-slate-500">No {EXPENSE_CLASS_SHORT[expenseClass]} items yet.</p> : null}
              {lines.map((line) => {
                const index = value.lineItems.findIndex((item) => item.id === line.id);
                const amount = draftLineAmount(line);

                return (
                  <div key={line.id} className="rounded-lg border border-slate-200 bg-white p-4">
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-slate-500">
                        {EXPENSE_CLASS_SHORT[expenseClass]} · line {lines.indexOf(line) + 1}
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="text-sm text-slate-600">
                          Amount <span className="font-semibold tabular-nums text-slate-900">{amount ? formatMoney(amount) : "—"}</span>
                        </span>
                        <IconButton icon={Trash2} label={`Remove ${EXPENSE_CLASS_SHORT[expenseClass]} line ${lines.indexOf(line) + 1}`} size="sm" onClick={() => setLines(value.lineItems.filter((item) => item.id !== line.id))} />
                      </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-12">
                      <Field label="Description" htmlFor={`li-desc-${line.id}`} error={errors[`line.${index}.description`]} className="sm:col-span-5">
                        <Input id={`li-desc-${line.id}`} value={line.description} invalid={Boolean(errors[`line.${index}.description`])} onChange={(event) => updateLine(line.id, { description: event.target.value })} />
                      </Field>
                      <Field label="Unit" htmlFor={`li-unit-${line.id}`} error={errors[`line.${index}.unit`]} className="sm:col-span-2">
                        <Input id={`li-unit-${line.id}`} value={line.unit} placeholder="unit, lot, box" invalid={Boolean(errors[`line.${index}.unit`])} onChange={(event) => updateLine(line.id, { unit: event.target.value })} />
                      </Field>
                      <Field label="Quantity" htmlFor={`li-qty-${line.id}`} error={errors[`line.${index}.quantity`]} className="sm:col-span-2">
                        <Input id={`li-qty-${line.id}`} inputMode="numeric" value={line.quantity} className="tabular-nums" invalid={Boolean(errors[`line.${index}.quantity`])} onChange={(event) => updateLine(line.id, { quantity: event.target.value.replace(/[^\d]/g, "") })} />
                      </Field>
                      <Field label="Unit cost" htmlFor={`li-cost-${line.id}`} error={errors[`line.${index}.unitCost`]} className="sm:col-span-3">
                        <MoneyInput id={`li-cost-${line.id}`} value={line.unitCost} invalid={Boolean(errors[`line.${index}.unitCost`])} onChange={(next) => updateLine(line.id, { unitCost: next })} />
                      </Field>
                    </div>
                  </div>
                );
              })}
              {!orphan ? (
                <Button variant="secondary" size="sm" icon={Plus} onClick={() => addLine(expenseClass)}>
                  Add {EXPENSE_CLASS_SHORT[expenseClass]} item
                </Button>
              ) : null}
            </div>
          </section>
        );
      })}

      {errors.lineItems ? <p className="text-xs font-medium text-red-600">{errors.lineItems}</p> : null}

      <div className="flex flex-wrap items-center justify-end gap-x-6 gap-y-1 text-sm text-slate-600">
        {sections.length > 1 ? (
          <span className="text-xs tabular-nums text-slate-500">
            {EXPENSE_CLASS_SHORT.CO} {formatMoney(subtotals.CO)} + {EXPENSE_CLASS_SHORT.MOOE} {formatMoney(subtotals.MOOE)}
          </span>
        ) : null}
        <span>
          Estimated cost <span className="text-lg font-semibold tabular-nums text-slate-900">{formatMoney(total)}</span>
        </span>
      </div>

      <div className="space-y-4 rounded-lg border border-slate-200 p-4">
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
              <span className={cn("ml-auto text-xs tabular-nums", compareAmounts(yearTotal, total) === 0 ? "text-slate-500" : "text-amber-700")}>
                Fiscal-year total {formatMoney(yearTotal)} · estimate {formatMoney(total)}
              </span>
            </div>
            {errors.yearAmounts ? <p className="text-xs font-medium text-red-600">{errors.yearAmounts}</p> : null}
            <Checkbox label="Requires a Multi-Year Contractual Authority (MYCA)" checked={value.requiresMyca} onChange={(event) => onChange({ ...value, requiresMyca: event.target.checked })} />
            {errors.requiresMyca ? <p className="text-xs font-medium text-red-600">{errors.requiresMyca}</p> : null}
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

function ResponsePicker({ value, onChange, label }: { value: HgdgResponse | undefined; onChange: (value: HgdgResponse) => void; label: string }) {
  return (
    <div className="inline-flex shrink-0 rounded-lg bg-slate-100 p-0.5" role="radiogroup" aria-label={label}>
      {HGDG_RESPONSES.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn("min-w-12 rounded-md px-2.5 py-1 text-xs font-semibold transition", value === option.value ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800")}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Yes / No choice shown as two radio cards. */
export function YesNoPicker({ value, onChange, name, invalid, yesHint, noHint }: { value: boolean | null; onChange: (next: boolean) => void; name: string; invalid?: boolean; yesHint?: string; noHint?: string }) {
  const options: Array<{ label: string; value: boolean; hint?: string }> = [
    { label: "Yes", value: true, hint: yesHint },
    { label: "No", value: false, hint: noHint },
  ];

  return (
    <div role="radiogroup" aria-invalid={invalid || undefined} className={cn("grid gap-2 sm:grid-cols-2", invalid ? "rounded-lg ring-1 ring-red-400" : "")}>
      {options.map((option) => {
        const checked = value === option.value;

        return (
          <label key={option.label} className={cn("flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 transition", checked ? "border-slate-400 bg-slate-50" : "border-slate-200 hover:border-slate-300")}>
            <input type="radio" name={name} checked={checked} onChange={() => onChange(option.value)} className="mt-0.5 size-4 border-slate-300 text-brand-600 focus:ring-brand-600" />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-slate-900">{option.label}</span>
              {option.hint ? <span className="block text-xs text-slate-500">{option.hint}</span> : null}
            </span>
          </label>
        );
      })}
    </div>
  );
}

export function HgdgEditor({ value, onChange, errors = {} }: { value: HgdgDraft; onChange: (next: HgdgDraft) => void; errors?: FieldErrors }) {
  const scores = hgdgScoresOf(value.responses);
  const score = hgdgScore(scores);
  const band = hgdgBand(score);
  const rated = scores.filter((entry) => entry !== null).length;

  return (
    <div className="space-y-5">
      <Field label="Eligible for HGDG?" error={errors.eligible} hint="Optional. Answer Yes when the project is gender-responsive and must be assessed with the Harmonized Gender and Development Guidelines. The checklist is shown only then.">
        <YesNoPicker
          name="hgdg-eligible"
          value={value.eligible}
          invalid={Boolean(errors.eligible)}
          yesHint="Complete the HGDG checklist below."
          noHint="No checklist is required for this proposal."
          onChange={(eligible) => onChange({ ...value, eligible })}
        />
      </Field>

      {value.eligible === false ? (
        <p className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-600">This project is recorded as not eligible for HGDG. The section counts as complete; the answer is kept with the proposal.</p>
      ) : null}

      {value.eligible ? (
        <>
          <Field label="Gender issue or concern addressed" htmlFor="hgdg-issue" required error={errors.genderIssue} hint="Who is affected, how, and how the project responds.">
            <Textarea id="hgdg-issue" rows={3} value={value.genderIssue} invalid={Boolean(errors.genderIssue)} onChange={(event) => onChange({ ...value, genderIssue: event.target.value })} />
          </Field>
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-slate-700">
                HGDG checklist<span className="ml-0.5 text-red-600">*</span>
              </p>
              <span className="text-xs text-slate-500">
                {rated} of {HGDG_CHECKLIST.length} elements complete · each element scores up to 2
              </span>
            </div>
            {(["identification", "design"] as const).map((stage) => (
              <div key={stage} className="mt-3">
                <p className="text-xs font-semibold text-slate-600">{HGDG_STAGE_LABELS[stage]}</p>
                <ol className="mt-1.5 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                  {HGDG_CHECKLIST.filter((element) => element.stage === stage).map((element) => {
                    const elementScore = hgdgElementScore(element, value.responses);

                    return (
                      <li key={element.number} className="px-3 py-3">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="text-sm font-medium text-slate-900">
                            <span className="mr-2 tabular-nums text-slate-500">{element.number}.</span>
                            {element.title}
                          </p>
                          <span className="text-xs tabular-nums text-slate-500">{elementScore === null ? "Not complete" : `Score ${elementScore.toFixed(2)} of 2`}</span>
                        </div>
                        <ul className="mt-2 space-y-3">
                          {element.items.map((item) => (
                            <li key={item.code} className="space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <span className="min-w-0 flex-1 text-sm text-slate-700">{element.items.length > 1 ? `${item.code} ${item.text}` : item.text}</span>
                                <ResponsePicker label={item.text} value={value.responses[item.code]} onChange={(response) => onChange({ ...value, responses: { ...value.responses, [item.code]: response } })} />
                              </div>
                              <Input
                                aria-label={`Gender issues identified or remarks, item ${item.code}`}
                                placeholder="Gender issues identified / remarks — name the means of verification"
                                value={value.remarks[item.code] ?? ""}
                                onChange={(event) => onChange({ ...value, remarks: { ...value.remarks, [item.code]: event.target.value } })}
                              />
                            </li>
                          ))}
                        </ul>
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))}
            {errors.scores ? <p className="mt-1.5 text-xs font-medium text-red-600">{errors.scores}</p> : null}
          </div>
          <div className="flex flex-wrap items-center gap-3 rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-700">
            <span>
              Score <span className="font-semibold tabular-nums text-slate-900">{score.toFixed(2)}</span> of {HGDG_MAX_SCORE}
            </span>
            <StatusBadge label={band.label} tone={band.tone} />
            <span className="text-xs text-slate-500">{band.attribution}% of the year’s budget may be attributed to the GAD budget</span>
          </div>
          <Field label="Notes" htmlFor="hgdg-notes" hint="Optional — e.g. when it was reviewed with the GAD Focal Point System.">
            <Textarea id="hgdg-notes" rows={2} value={value.notes} onChange={(event) => onChange({ ...value, notes: event.target.value })} />
          </Field>
        </>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Market scoping — the Market Scoping Checklist                       */
/* ------------------------------------------------------------------ */

const SUPPLIER_OPTIONS: SelectOption[] = [...SUPPLIERS.map((supplier) => ({ value: supplier.id, label: supplier.name })), { value: OTHER_SUPPLIER, label: "Others (not in the supplier registry)" }];
const CONSIDERED_OPTIONS: SelectOption[] = MARKET_CONSIDERED_OPTIONS.map((option) => ({ value: option.value, label: option.label }));
const QUOTATION_ACCEPT = ".pdf,.jpg,.jpeg,.png";

function FormRow({ label, sub, children }: { label: string; sub?: string; children: ReactNode }) {
  return (
    <tr>
      <th scope="row" className={cn(F_LABEL, "w-2/5 text-left font-normal sm:w-1/2")}>
        {label}
        {sub ? <span className="block text-[10px]">{sub}</span> : null}
      </th>
      <td className={cn(F_CELL, "py-1")}>{children}</td>
    </tr>
  );
}

/**
 * Sections 1–4 of the Market Scoping Checklist in the form's order. The
 * quotations are the documentation of the "Price sourcing" activity; they keep
 * the submission rule (at least three, different suppliers, each attached).
 */
export function MarketEditor({
  value,
  onChange,
  errors = {},
  estimate,
  projectTitle,
  officeName,
  representative,
}: {
  value: MarketDraft;
  onChange: (next: MarketDraft) => void;
  errors?: FieldErrors;
  estimate: string;
  projectTitle?: string;
  officeName?: string;
  representative?: string;
}) {
  const { user } = useSession();
  const stats = quotationStats(value.quotations);
  const difference = stats ? percentOf(subtractAmounts(estimate, stats.average), stats.average) : null;
  const representativeLine = representative ? `${representative}${user && user.name === representative ? ` — ${user.title}` : ""}` : user ? `${user.name} — ${user.title}` : "";

  function update(index: number, patch: Partial<QuotationDraft>) {
    onChange({ ...value, quotations: value.quotations.map((quotation, position) => (position === index ? { ...quotation, ...patch } : quotation)) });
  }

  function add() {
    onChange({ ...value, quotations: [...value.quotations, { id: newId("q"), supplierId: "", supplierName: "", amount: "", quotedOn: "", reference: "" }], activities: value.activities.includes("price_sourcing") ? value.activities : [...value.activities, "price_sourcing"] });
  }

  function attach(index: number, file: PickedFile) {
    update(index, { attachment: { name: file.name, fileType: file.fileType, sizeKb: file.sizeKb, uploadedAt: nowIso(), uploadedBy: user?.name ?? "—" } });
  }

  function toggleActivity(code: string) {
    onChange({ ...value, activities: value.activities.includes(code) ? value.activities.filter((item) => item !== code) : [...value.activities, code] });
  }

  function setResult(code: string, patch: Partial<MarketScopingResult>) {
    onChange({ ...value, results: { ...value.results, [code]: { ...(value.results[code] ?? { considered: "", recommendation: "" }), ...patch } } });
  }

  return (
    <div className="space-y-6">
      <div className="text-center">
        <p className="text-xs font-semibold text-slate-700">Agency Letterhead with Logo</p>
        <h3 className="mt-1 border-b-2 border-slate-300 pb-1 text-base font-bold uppercase tracking-wide text-slate-900">Market Scoping Checklist</h3>
      </div>

      <section>
        <h4 className="text-xs font-bold uppercase text-slate-900">1. Agency Information</h4>
        <table className="mt-2 w-full border-collapse text-sm">
          <tbody>
            <FormRow label="Name of Procuring Entity">{AGENCY_NAME}</FormRow>
            <FormRow label="End-User/Implementing Unit">{officeName || <span className="text-slate-500">From the project details</span>}</FormRow>
            <FormRow label="Name & Designation of Representative">{representativeLine || "—"}</FormRow>
          </tbody>
        </table>
      </section>

      <section>
        <h4 className="text-xs font-bold uppercase text-slate-900">2. Project Overview</h4>
        <table className="mt-2 w-full border-collapse text-sm">
          <tbody>
            <FormRow label="Project Name">{projectTitle || <span className="text-slate-500">From the project details</span>}</FormRow>
            <FormRow label="Estimated Budget">
              <span className="tabular-nums">{formatMoney(estimate)}</span>
            </FormRow>
            <FormRow label="Period of Market Scoping" sub="[From (mm/yyyy) To (mm/yyyy)]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-slate-500">From</span>
                <Input type="month" aria-label="Period of market scoping — from" className="w-40 py-1" value={value.scopingFrom} onChange={(event) => onChange({ ...value, scopingFrom: event.target.value })} />
                <span className="text-xs text-slate-500">To</span>
                <Input type="month" aria-label="Period of market scoping — to" className="w-40 py-1" value={value.scopingTo} onChange={(event) => onChange({ ...value, scopingTo: event.target.value })} />
              </div>
            </FormRow>
            <FormRow label="Expected Date of Delivery" sub="(mm/yyyy)">
              <Input type="month" aria-label="Expected date of delivery" className="w-40 py-1" value={value.expectedDelivery} onChange={(event) => onChange({ ...value, expectedDelivery: event.target.value })} />
            </FormRow>
          </tbody>
        </table>
      </section>

      <section>
        <h4 className="text-xs font-bold uppercase text-slate-900">
          3. Market Scoping Activity/ies Conducted <span className="font-normal normal-case italic">(Check all that apply)</span>
        </h4>
        <p className="mt-1 text-xs text-slate-600">
          This confirms that market scoping activities were conducted in accordance with Section 10 of Republic Act No. 12009 and its Implementing Rules and Regulations (IRR), and considered in the
          Project Procurement Management Plan, consistent with the Principle of Proportionality.
        </p>
        {errors.method ? <p className="mt-1 text-xs font-medium text-red-600">Tick at least one activity conducted.</p> : null}
        <table className="mt-2 w-full border-collapse text-sm">
          <thead>
            <tr>
              <th className={cn(F_HEAD, "w-16")}>
                Check
                <br />
                (✓)
              </th>
              <th className={F_HEAD}>Activity/ies Conducted</th>
              <th className={F_HEAD}>
                Documentation
                <br />
                <span className="font-normal">(as may be applicable)</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {MARKET_ACTIVITIES.map((activity) => (
              <tr key={activity.code}>
                <td className={cn(F_CELL, "text-center")}>
                  <input type="checkbox" aria-label={activity.label} checked={value.activities.includes(activity.code)} onChange={() => toggleActivity(activity.code)} className="size-4 rounded border-slate-400 text-brand-600 focus:ring-brand-600" />
                </td>
                <td className={F_CELL}>
                  {activity.label}
                  {activity.code === "other" ? (
                    <Input aria-label="Other analogous market scoping activity" className="mt-1.5 py-1" value={value.otherActivity} onChange={(event) => onChange({ ...value, otherActivity: event.target.value })} />
                  ) : null}
                </td>
                <td className={cn(F_CELL, "text-slate-700")}>
                  {activity.documentation}
                  {activity.code === "price_sourcing" ? (
                    <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-slate-500">
                      <Paperclip className="size-3.5" aria-hidden />
                      {value.quotations.filter((quotation) => quotation.attachment).length} of {value.quotations.length} quotations attached below
                    </p>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-[11px] italic text-slate-600">Notes:</p>
        <ol className="ml-4 list-[lower-roman] text-[11px] italic text-slate-600">
          <li>The market scoping activities shall be identified and undertaken at the option of the End-User or Implementing Unit based on its needs and objectives.</li>
          <li>The list of supporting documents in the Documentation column is not exclusive and may include other documents that may be gathered by the End-User or Implementing Unit pertinent to the activity/ies conducted.</li>
        </ol>

        <div className="mt-4 space-y-3 rounded-lg border border-slate-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-slate-700">
              Price quotations / Canvass sheets<span className="ml-0.5 text-red-600">*</span>
            </p>
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              At least {MIN_QUOTATIONS} from different suppliers, no older than {QUOTATION_VALIDITY_DAYS} days, each with the quotation attached <PendingValidation />
            </span>
          </div>
          {value.quotations.length === 0 ? <p className="rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">No quotations yet. Add each quotation you received and attach it.</p> : null}
          {value.quotations.map((quotation, index) => {
            const other = quotation.supplierId === OTHER_SUPPLIER;

            return (
              <div key={quotation.id} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/50 p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-slate-500">Quotation {index + 1}</span>
                  <IconButton icon={Trash2} label={`Remove quotation ${index + 1}`} size="sm" onClick={() => onChange({ ...value, quotations: value.quotations.filter((_, position) => position !== index) })} />
                </div>
                <div className={cn("grid gap-3", other ? "sm:grid-cols-2" : "sm:grid-cols-1")}>
                  <Field label="Supplier" htmlFor={`q-sup-${quotation.id}`} required error={errors[`q.${index}.supplierId`]}>
                    <Select
                      id={`q-sup-${quotation.id}`}
                      value={quotation.supplierId}
                      options={SUPPLIER_OPTIONS}
                      placeholder="Choose a supplier"
                      invalid={Boolean(errors[`q.${index}.supplierId`])}
                      onChange={(event) => update(index, { supplierId: event.target.value, supplierName: event.target.value === OTHER_SUPPLIER ? quotation.supplierName : "" })}
                    />
                  </Field>
                  {other ? (
                    <Field label="Supplier name" htmlFor={`q-name-${quotation.id}`} required error={errors[`q.${index}.supplierName`]} hint="As printed on the quotation.">
                      <Input id={`q-name-${quotation.id}`} value={quotation.supplierName} invalid={Boolean(errors[`q.${index}.supplierName`])} placeholder="e.g. Sorsogon Medical Traders" onChange={(event) => update(index, { supplierName: event.target.value })} />
                    </Field>
                  ) : null}
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Amount" htmlFor={`q-amt-${quotation.id}`} required error={errors[`q.${index}.amount`]}>
                    <MoneyInput id={`q-amt-${quotation.id}`} value={quotation.amount} invalid={Boolean(errors[`q.${index}.amount`])} onChange={(next) => update(index, { amount: next })} />
                  </Field>
                  <Field label="Date" htmlFor={`q-date-${quotation.id}`} required error={errors[`q.${index}.quotedOn`]}>
                    <Input id={`q-date-${quotation.id}`} type="date" value={quotation.quotedOn} invalid={Boolean(errors[`q.${index}.quotedOn`])} onChange={(event) => update(index, { quotedOn: event.target.value })} />
                  </Field>
                  <Field label="Reference" htmlFor={`q-ref-${quotation.id}`}>
                    <Input id={`q-ref-${quotation.id}`} value={quotation.reference} placeholder="Quotation no." onChange={(event) => update(index, { reference: event.target.value })} />
                  </Field>
                </div>
                <Field label="Quotation file" required error={errors[`q.${index}.attachment`]} hint="PDF or image of the quotation as received.">
                  {quotation.attachment ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="min-w-0 flex-1">
                        <FileChip file={quotation.attachment} onRemove={() => update(index, { attachment: undefined })} />
                      </div>
                      <span className="text-xs text-slate-500">
                        Uploaded {formatDate(quotation.attachment.uploadedAt)} by {quotation.attachment.uploadedBy}
                      </span>
                    </div>
                  ) : (
                    <FileDrop onPick={(file) => attach(index, file)} accept={QUOTATION_ACCEPT} hint="PDF, JPG or PNG up to 10 MB" />
                  )}
                </Field>
              </div>
            );
          })}
          {errors.quotations ? <p className="text-xs font-medium text-red-600">{errors.quotations}</p> : null}
          <Button variant="secondary" size="sm" icon={Plus} onClick={add}>
            Add quotation
          </Button>
          {stats ? (
            <DescriptionList
              columns={4}
              items={[
                { label: "Lowest", value: <span className="font-semibold tabular-nums">{formatMoney(stats.lowest)}</span> },
                { label: "Average", value: <span className="font-semibold tabular-nums">{formatMoney(stats.average)}</span> },
                { label: "Highest", value: <span className="font-semibold tabular-nums">{formatMoney(stats.highest)}</span> },
                {
                  label: "Estimated Budget",
                  value: (
                    <>
                      <span className="block font-semibold tabular-nums">{formatMoney(estimate)}</span>
                      {difference !== null ? (
                        <span className={cn("block text-xs", Math.abs(difference) > 10 ? "text-amber-700" : "text-slate-500")}>
                          {difference === 0 ? "Equal to the average" : `${Math.abs(difference).toFixed(1)}% ${difference > 0 ? "above" : "below"} the average`}
                        </span>
                      ) : null}
                    </>
                  ),
                },
              ]}
            />
          ) : null}
        </div>
      </section>

      <section>
        <h4 className="text-xs font-bold uppercase text-slate-900">4. Market Scoping Results</h4>
        <p className="mt-1 text-xs text-slate-600">
          Indicate recommendations in the column provided based on the results of the market scoping activities undertaken. These recommendations shall be considered in the development of a
          comprehensive and realistic PPMP, taking into account the parameters outlined under Section 10.4 of the IRR of RA 12009, as may be applicable.
        </p>
        <table className="mt-2 w-full border-collapse text-sm">
          <thead>
            <tr>
              <th className={cn(F_HEAD, "w-2/5")}>Parameters</th>
              <th className={cn(F_HEAD, "w-36")}>
                Considered?
                <br />
                <span className="font-normal italic">(Yes/No/ Not Applicable)</span>
              </th>
              <th className={F_HEAD}>
                Recommendations
                <br />
                based on the Market Scoping
                <br />
                <span className="font-normal italic">(Attach additional documents if necessary)</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {MARKET_PARAMETERS.map((parameter) => {
              const result = value.results[parameter.code] ?? { considered: "", recommendation: "" };

              return (
                <tr key={parameter.code}>
                  <td className={F_CELL}>
                    <span className="font-semibold">
                      {parameter.number}. {parameter.label}
                    </span>
                    <span className="block pl-3 text-slate-600">[{parameter.prompt}]</span>
                  </td>
                  <td className={cn(F_CELL, "align-middle")}>
                    <Select aria-label={`${parameter.label} — considered?`} className="py-1" value={result.considered} placeholder="—" options={CONSIDERED_OPTIONS} onChange={(event) => setResult(parameter.code, { considered: event.target.value as MarketScopingResult["considered"] })} />
                  </td>
                  <td className={cn(F_CELL, "py-1")}>
                    <Textarea aria-label={`${parameter.label} — recommendations`} rows={2} className="py-1" value={result.recommendation} onChange={(event) => setResult(parameter.code, { recommendation: event.target.value })} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <Field label="Notes" htmlFor="ms-notes" hint="Optional — e.g. how the estimate was set from the quotations.">
        <Textarea id="ms-notes" rows={2} value={value.notes} onChange={(event) => onChange({ ...value, notes: event.target.value })} />
      </Field>

      <div className="grid gap-8 border-t border-slate-200 pt-4 text-xs text-slate-700 sm:grid-cols-2">
        <p>
          Prepared by:
          <span className="block font-semibold">Personnel-in-Charge, End-User or Implementing Unit</span>
          <span className="mt-1 block">{representativeLine || "—"}</span>
        </p>
        <p>
          Approved by:
          <span className="block font-semibold">Head, End-User or Implementing Unit</span>
          <span className="mt-1 block text-slate-500">Signed on the printed checklist</span>
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Terms of Reference                                                  */
/* ------------------------------------------------------------------ */

/**
 * Sections in the order of the Work and Financial Plan / TOR template:
 * I. Scope, II. Deliverables, III. Timeline, IV. Specifications, V. Warranty.
 * The official template is not on file yet, so the headings are marked
 * pending validation.
 */
export function TorEditor({ value, onChange, errors = {} }: { value: TorDraft; onChange: (next: TorDraft) => void; errors?: FieldErrors }) {
  return (
    <div className="space-y-5">
      <p className="inline-flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
        <FileText className="size-3.5" aria-hidden />
        Section headings follow the official TOR / WFP template <PendingValidation />
      </p>
      <Field label="I. Scope of work or supply" htmlFor="tor-scope" required error={errors.scope}>
        <RichTextEditor id="tor-scope" rows={4} value={value.scope} invalid={Boolean(errors.scope)} placeholder="Describe what is to be supplied, delivered, installed or performed…" onChange={(next) => onChange({ ...value, scope: next })} />
      </Field>
      <Field label="II. Deliverables" htmlFor="tor-deliverables" required error={errors.deliverables} hint="Use a list — one item per deliverable.">
        <RichTextEditor id="tor-deliverables" rows={4} value={value.deliverables} invalid={Boolean(errors.deliverables)} placeholder="e.g. All items delivered with complete accessories and manuals…" onChange={(next) => onChange({ ...value, deliverables: next })} />
      </Field>
      <Field label="III. Delivery or implementation timeline" htmlFor="tor-timeline" required error={errors.timeline}>
        <Input id="tor-timeline" value={value.timeline} placeholder="e.g. Delivery within 60 calendar days from the Notice to Proceed" invalid={Boolean(errors.timeline)} onChange={(event) => onChange({ ...value, timeline: event.target.value })} />
      </Field>
      <Field label="IV. Key technical specifications" htmlFor="tor-specs" required error={errors.specifications} hint="Brand-neutral; the full specifications are attached as a document.">
        <RichTextEditor id="tor-specs" rows={5} value={value.specifications} invalid={Boolean(errors.specifications)} onChange={(next) => onChange({ ...value, specifications: next })} />
      </Field>
      <Field label="V. Warranty" htmlFor="tor-warranty" hint="Optional.">
        <Input id="tor-warranty" value={value.warranty} placeholder="e.g. At least 1 year parts and labour" onChange={(event) => onChange({ ...value, warranty: event.target.value })} />
      </Field>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Work and Financial Plan — Annex C form                              */
/* ------------------------------------------------------------------ */

const FUND_OPTIONS: SelectOption[] = FUND_SOURCES.map((value) => ({ value, label: value }));
const PLAN_LEVEL_OPTIONS: SelectOption[] = WFP_PLAN_LEVELS.map((value) => ({ value, label: value }));
const OE_OPTIONS: SelectOption[] = EXPENSE_CLASSES.map((value) => ({ value: EXPENSE_CLASS_LABELS[value], label: EXPENSE_CLASS_LABELS[value] }));
const CELL_INPUT = "w-full min-w-0 border-0 bg-transparent px-1 py-0.5 text-[12px] text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-brand-600";

function HeadCell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <th scope="row" className={cn(F_LABEL, "w-32 bg-slate-100 text-left text-[11px] uppercase")}>
        {label}
      </th>
      <td className={cn(F_CELL, "py-1")}>{children}</td>
    </>
  );
}

/**
 * The proposal's Work and Financial Plan laid out as the form: the header
 * block, then the work plan and financial plan columns [1]–[8] with one
 * Activity/Process row per line. The TOTAL row is what the submission rule
 * checks against the fiscal-year amount.
 */
export function WfpEditor({
  value,
  onChange,
  errors = {},
  fiscalYear,
  fiscalYearAmount,
  targetQuarter,
  proponent,
  projectTitle,
  objective,
  expenseClasses = [],
}: {
  value: WfpDraft;
  onChange: (next: WfpDraft) => void;
  errors?: FieldErrors;
  fiscalYear: number;
  fiscalYearAmount: string;
  targetQuarter: Quarter | "";
  proponent?: string;
  projectTitle?: string;
  objective?: string;
  expenseClasses?: ExpenseClass[];
}) {
  const rows = value.rows;
  const totals = wfpQuarterTotals(rows);
  const total = rowTotal(totals);

  function setRows(next: WfpRow[]) {
    onChange({ ...value, rows: next, quarters: wfpQuarterTotals(next), fundSource: next.find((row) => row.fundSource)?.fundSource ?? value.fundSource });
  }

  function updateRow(id: string, patch: Partial<WfpRow>) {
    setRows(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  function setCell(id: string, key: "physicalTargets" | "amounts", index: number, next: string) {
    const row = rows.find((item) => item.id === id);

    if (row) {
      updateRow(id, { [key]: row[key].map((item, position) => (position === index ? next : item)) });
    }
  }

  function addRow() {
    const first = rows[0];

    setRows([...rows, blankWfpRow(first?.fundSource ?? value.fundSource, expenseClasses.length === 1 ? EXPENSE_CLASS_LABELS[expenseClasses[0]] : "")]);
  }

  /** Puts the fiscal-year amount on the first row: spread evenly, or all in one quarter. */
  function fill(mode: "even" | Quarter) {
    const first = rows[0] ?? blankWfpRow(value.fundSource);
    const split = quarterSplit(fiscalYearAmount, mode).map((amount) => (Number(amount) === 0 ? "" : amount));

    setRows([{ ...first, amounts: split }, ...rows.slice(1).map((row) => ({ ...row, amounts: ["", "", "", ""] }))]);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold uppercase tracking-wide text-slate-900">Work and Financial Plan</h3>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" size="xs" icon={Split} onClick={() => fill("even")}>
            Spread evenly
          </Button>
          {targetQuarter ? (
            <Button variant="ghost" size="xs" onClick={() => fill(targetQuarter)}>
              All in {targetQuarter}
            </Button>
          ) : null}
        </div>
      </div>

      <table className="w-full border-collapse text-sm">
        <tbody>
          <tr>
            <HeadCell label="Proponent">
              <span className="uppercase">{proponent || <span className="normal-case text-slate-500">From the project details</span>}</span>
            </HeadCell>
            <HeadCell label="Fiscal Year">FY {fiscalYear}</HeadCell>
            <th className={cn(F_HEAD, "w-40 text-[11px] uppercase")}>Plan Level</th>
            <th className={cn(F_HEAD, "w-32 text-[11px] uppercase")}>Revision No.</th>
          </tr>
          <tr>
            <th scope="row" rowSpan={2} className={cn(F_LABEL, "w-32 bg-slate-100 text-left text-[11px] uppercase")}>
              Overall Objective
            </th>
            <td rowSpan={2} className={cn(F_CELL, "py-1")}>
              {objective ? richTextToPlain(objective) : <span className="text-slate-500">From the project details</span>}
            </td>
            <HeadCell label="Cluster">
              <Input aria-label="Cluster" className="py-1" value={value.cluster} placeholder="e.g. Medical cluster" onChange={(event) => onChange({ ...value, cluster: event.target.value })} />
            </HeadCell>
            <td rowSpan={2} className={cn(F_CELL, "py-1 align-middle")}>
              <Select aria-label="Plan level" className="py-1" value={value.planLevel} placeholder="—" options={PLAN_LEVEL_OPTIONS} onChange={(event) => onChange({ ...value, planLevel: event.target.value })} />
            </td>
            <td rowSpan={2} className={cn(F_CELL, "py-1 align-middle")}>
              <Input aria-label="Revision number" className="py-1" value={value.revisionNo} onChange={(event) => onChange({ ...value, revisionNo: event.target.value })} />
            </td>
          </tr>
          <tr>
            <HeadCell label="Cost Structure">
              <Input aria-label="Cost structure" className="py-1" value={value.costStructure} placeholder="e.g. Operations" onChange={(event) => onChange({ ...value, costStructure: event.target.value })} />
            </HeadCell>
          </tr>
        </tbody>
      </table>

      <div className="overflow-x-auto scroll-thin">
        <table className="w-full min-w-[1180px] border-collapse text-sm">
          <thead>
            <tr>
              <th colSpan={8} className={cn(F_HEAD, "bg-slate-800 text-[11px] uppercase text-white")}>
                Work Plan (Per Key Result Area)
              </th>
              <th colSpan={7} className={cn(F_HEAD, "bg-slate-800 text-[11px] uppercase text-white")}>
                Financial Plan
              </th>
              <th rowSpan={3} className={cn(F_HEAD, "w-28 bg-slate-800 text-[11px] uppercase text-white")}>
                Remarks
              </th>
              <th rowSpan={4} className="w-8 border-0" />
            </tr>
            <tr>
              <th rowSpan={2} className={cn(F_HEAD, "w-36")}>
                Specific Objective
              </th>
              <th rowSpan={2} className={cn(F_HEAD, "w-36")}>
                Program/Project Item
                <br />
                per Key Result Area
              </th>
              <th rowSpan={2} className={cn(F_HEAD, "w-44")}>
                Activity/Process
              </th>
              <th colSpan={5} className={F_HEAD}>
                Physical Target
              </th>
              <th rowSpan={2} className={cn(F_HEAD, "w-36")}>
                Object of Expenditure
              </th>
              <th colSpan={5} className={F_HEAD}>
                Amount (in Php)
              </th>
              <th rowSpan={2} className={cn(F_HEAD, "w-36")}>
                Fund Source
              </th>
            </tr>
            <tr>
              {["Q1", "Q2", "Q3", "Q4", "TOTAL"].map((label) => (
                <th key={`pt-${label}`} className={cn(F_HEAD, "w-14 px-1")}>
                  {label}
                </th>
              ))}
              {["Q1", "Q2", "Q3", "Q4", "TOTAL"].map((label) => (
                <th key={`am-${label}`} className={cn(F_HEAD, "w-28 px-1")}>
                  {label}
                </th>
              ))}
            </tr>
            <tr>
              {["[1]", "[2]", "[3]"].map((label) => (
                <th key={label} className={cn(F_HEAD, "font-normal")}>
                  {label}
                </th>
              ))}
              <th colSpan={5} className={cn(F_HEAD, "font-normal")}>
                [4]
              </th>
              <th className={cn(F_HEAD, "font-normal")}>[5]</th>
              <th colSpan={5} className={cn(F_HEAD, "font-normal")}>
                [6]
              </th>
              <th className={cn(F_HEAD, "font-normal")}>[7]</th>
              <th className={cn(F_HEAD, "font-normal")}>[8]</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row.id}>
                {index === 0 ? (
                  <td rowSpan={rows.length} className={cn(F_CELL, "text-[12px]")}>
                    {objective ? richTextToPlain(objective) : ""}
                  </td>
                ) : null}
                {index === 0 ? (
                  <td rowSpan={rows.length} className={cn(F_CELL, "text-[12px]")}>
                    <span className="mb-1 block font-bold uppercase underline">Key Result Area 1</span>
                    1. {projectTitle || "Program/Project 1 Title"}
                  </td>
                ) : null}
                <td className={cn(F_CELL, "p-0")}>
                  <textarea aria-label={`Activity/Process ${index + 1}`} rows={2} className={cn(CELL_INPUT, "resize-none")} placeholder={`1.${index + 1}. Activity Title`} value={row.activity} onChange={(event) => updateRow(row.id, { activity: event.target.value })} />
                </td>
                {QUARTERS.map((quarter, position) => (
                  <td key={quarter} className={cn(F_CELL, "p-0")}>
                    <input aria-label={`Physical target ${quarter}, row ${index + 1}`} inputMode="numeric" className={cn(CELL_INPUT, "text-right tabular-nums")} value={row.physicalTargets[position] ?? ""} onChange={(event) => setCell(row.id, "physicalTargets", position, event.target.value.replace(/[^\d]/g, ""))} />
                  </td>
                ))}
                <td className={cn(F_CELL, "text-right tabular-nums")}>{targetTotal(row.physicalTargets)}</td>
                <td className={cn(F_CELL, "p-0")}>
                  <input aria-label={`Object of expenditure, row ${index + 1}`} list="wfp-oe-options" className={CELL_INPUT} placeholder="OE" value={row.objectOfExpenditure} onChange={(event) => updateRow(row.id, { objectOfExpenditure: event.target.value })} />
                </td>
                {QUARTERS.map((quarter, position) => (
                  <td key={quarter} className={cn(F_CELL, "p-0")}>
                    <input aria-label={`Amount ${quarter}, row ${index + 1}`} inputMode="decimal" className={cn(CELL_INPUT, "text-right tabular-nums", errors.quarters ? "bg-red-50" : "")} value={row.amounts[position] ?? ""} onChange={(event) => setCell(row.id, "amounts", position, event.target.value.replace(/[^\d.]/g, ""))} />
                  </td>
                ))}
                <td className={cn(F_CELL, "whitespace-nowrap text-right tabular-nums")}>{Number(rowTotal(row.amounts)) === 0 ? "" : formatMoney(rowTotal(row.amounts))}</td>
                <td className={cn(F_CELL, "p-0")}>
                  <select aria-label={`Fund source, row ${index + 1}`} className={cn(CELL_INPUT, errors.fundSource ? "bg-red-50" : "")} value={row.fundSource} onChange={(event) => updateRow(row.id, { fundSource: event.target.value })}>
                    <option value="">—</option>
                    {FUND_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </td>
                <td className={cn(F_CELL, "p-0")}>
                  <input aria-label={`Remarks, row ${index + 1}`} className={CELL_INPUT} value={row.remarks} onChange={(event) => updateRow(row.id, { remarks: event.target.value })} />
                </td>
                <td className="border-0 px-1 text-center">{rows.length > 1 ? <IconButton icon={Trash2} label={`Remove row ${index + 1}`} size="sm" onClick={() => setRows(rows.filter((item) => item.id !== row.id))} /> : null}</td>
              </tr>
            ))}
            <tr>
              <td colSpan={9} className={cn(F_CELL, "text-right font-bold uppercase")}>
                Total
              </td>
              {totals.map((amount, position) => (
                <td key={QUARTERS[position]} className={cn(F_CELL, "whitespace-nowrap bg-yellow-100 text-right font-bold tabular-nums")}>
                  {Number(amount) === 0 ? "" : formatMoney(amount)}
                </td>
              ))}
              <td className={cn(F_CELL, "whitespace-nowrap bg-yellow-100 text-right font-bold tabular-nums")}>{Number(total) === 0 ? "" : formatMoney(total)}</td>
              <td className={F_CELL} />
              <td className={F_CELL} />
              <td className="border-0" />
            </tr>
          </tbody>
        </table>
        <datalist id="wfp-oe-options">
          {OE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value} />
          ))}
        </datalist>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="secondary" size="sm" icon={Plus} onClick={addRow}>
          Add Activity/Process
        </Button>
        <p className="text-xs tabular-nums text-slate-500">
          Total {formatMoney(total)} · FY {fiscalYear} amount {formatMoney(fiscalYearAmount)}
        </p>
      </div>
      {errors.quarters ? <p className="text-xs font-medium text-red-600">{errors.quarters}</p> : null}
      {errors.physicalTargets ? <p className="text-xs font-medium text-red-600">Name each Activity/Process and its physical targets.</p> : null}
      {errors.fundSource ? <p className="text-xs font-medium text-red-600">{errors.fundSource}</p> : null}

      <div className="grid gap-6 border-t border-slate-200 pt-4 text-xs text-slate-700 sm:grid-cols-4">
        {["Prepared by :", "Evaluated by :", "Recommending Approval by :", "Approved by :"].map((caption) => (
          <p key={caption}>
            {caption}
            <span className="mt-6 block border-t border-slate-400 pt-0.5 text-center font-semibold">[SIGNATURE OVER PRINTED NAME]</span>
            <span className="block text-center">[Position/Designation]</span>
            <span className="block text-center">[Date Signed]</span>
          </p>
        ))}
      </div>
    </div>
  );
}
