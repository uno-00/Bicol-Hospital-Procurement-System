"use client";

import { useId } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, IconButton } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/feedback";
import { Checkbox, Field, Input, MoneyInput, Select, Textarea } from "@/components/ui/form";
import { compareAmounts, fromCentavos, isValidAmount, multiplyAmount, percentOf, subtractAmounts, sumAmounts, toCentavos } from "@/lib/decimal";
import { formatMoney } from "@/lib/format";
import { newId } from "@/mock/actions";
import { SUPPLIERS } from "@/mock/directory";
import type { MarketQuotation, MarketStudy, PrLineItem, TermsOfReference } from "@/mock/modules/procurement/types";
import { MARKET_METHODS, UNITS } from "./pr-logic";

/**
 * Controlled editors for the parts of a purchase request: line items (with the
 * live total checked against the remaining Final PPMP amount), the market
 * study quotations and the Terms of Reference. Values are kept as strings
 * while editing and converted with the helpers below when saved.
 */

// ---------------------------------------------------------------------------
// Drafts and conversions
// ---------------------------------------------------------------------------

export interface LineDraft {
  key: string;
  description: string;
  specification: string;
  unit: string;
  quantity: string;
  unitCost: string;
}

export interface QuoteDraft {
  key: string;
  supplierName: string;
  amount: string;
  quotedOn: string;
  reference: string;
}

export interface MarketDraft {
  method: string;
  conductedOn: string;
  notes: string;
  quotations: QuoteDraft[];
}

export function emptyLine(key: string): LineDraft {
  return { key, description: "", specification: "", unit: "unit", quantity: "1", unitCost: "" };
}

export function emptyQuote(key: string): QuoteDraft {
  return { key, supplierName: "", amount: "", quotedOn: "", reference: "" };
}

function cleanAmount(value: string): string {
  return fromCentavos(toCentavos(value.trim() === "" ? "0" : value));
}

function quantityOf(value: string): number {
  const parsed = Number(value);

  return Number.isInteger(parsed) && parsed > 0 ? parsed : 0;
}

export function draftFromLines(lines: PrLineItem[]): LineDraft[] {
  return lines.map((line) => ({ key: line.id, description: line.description, specification: line.specification, unit: line.unit, quantity: String(line.quantity), unitCost: line.unitCost }));
}

export function linesFromDraft(lines: LineDraft[]): PrLineItem[] {
  return lines.map((line) => ({
    id: line.key,
    description: line.description.trim(),
    specification: line.specification.trim(),
    unit: line.unit.trim(),
    quantity: quantityOf(line.quantity),
    unitCost: cleanAmount(line.unitCost),
  }));
}

export function draftFromMarket(market: MarketStudy): MarketDraft {
  return {
    method: market.method,
    conductedOn: market.conductedOn,
    notes: market.notes,
    quotations: market.quotations.map((quote) => ({ key: quote.id, supplierName: quote.supplierName, amount: quote.amount, quotedOn: quote.quotedOn, reference: quote.reference })),
  };
}

export function isBlankQuote(quote: QuoteDraft): boolean {
  return !quote.supplierName.trim() && !quote.amount.trim() && !quote.quotedOn && !quote.reference.trim();
}

export function quotationsFromDraft(quotes: QuoteDraft[]): MarketQuotation[] {
  return quotes
    .filter((quote) => !isBlankQuote(quote))
    .map((quote) => {
      const supplier = SUPPLIERS.find((entry) => entry.name.toLowerCase() === quote.supplierName.trim().toLowerCase());

      return { id: quote.key, supplierName: quote.supplierName.trim(), supplierId: supplier?.id, amount: cleanAmount(quote.amount), quotedOn: quote.quotedOn, reference: quote.reference.trim() };
    });
}

export function draftLinesTotal(lines: LineDraft[]): string {
  return sumAmounts(lines.map((line) => (isValidAmount(line.unitCost) ? multiplyAmount(cleanAmount(line.unitCost), quantityOf(line.quantity)) : "0")));
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

export type LineErrors = Partial<Record<"description" | "unit" | "quantity" | "unitCost", string>>;
export type QuoteErrors = Partial<Record<"supplierName" | "amount" | "quotedOn" | "reference", string>>;

export function validateLines(lines: LineDraft[]): Record<string, LineErrors> {
  const result: Record<string, LineErrors> = {};

  for (const line of lines) {
    const errors: LineErrors = {};

    if (line.description.trim().length < 3) errors.description = "Describe the item.";
    if (!line.unit.trim()) errors.unit = "Enter the unit of issue.";
    if (quantityOf(line.quantity) < 1) errors.quantity = "Enter a whole number of at least 1.";
    if (!isValidAmount(line.unitCost) || compareAmounts(cleanAmount(line.unitCost), "0") <= 0) errors.unitCost = "Enter the estimated unit cost.";

    if (Object.keys(errors).length > 0) {
      result[line.key] = errors;
    }
  }

  return result;
}

export function validateQuotes(quotes: QuoteDraft[]): Record<string, QuoteErrors> {
  const result: Record<string, QuoteErrors> = {};

  for (const quote of quotes) {
    if (isBlankQuote(quote)) {
      continue;
    }

    const errors: QuoteErrors = {};

    if (quote.supplierName.trim().length < 3) errors.supplierName = "Enter the supplier's name.";
    if (!isValidAmount(quote.amount) || compareAmounts(cleanAmount(quote.amount), "0") <= 0) errors.amount = "Enter the quoted amount.";
    if (!quote.quotedOn) errors.quotedOn = "Enter the quotation date.";
    if (!quote.reference.trim()) errors.reference = "Enter the quotation reference.";

    if (Object.keys(errors).length > 0) {
      result[quote.key] = errors;
    }
  }

  return result;
}

export function torIssues(tor: TermsOfReference): string[] {
  const issues: string[] = [];

  if (!tor.scope.trim()) issues.push("Scope of work");
  if (!tor.specifications.trim()) issues.push("Technical specifications");
  if (!tor.deliveryPeriod.trim()) issues.push("Delivery period");
  if (!tor.deliveryPlace.trim()) issues.push("Place of delivery");

  return issues;
}

// ---------------------------------------------------------------------------
// Line items
// ---------------------------------------------------------------------------

function LineRow({
  line,
  index,
  errors,
  canRemove,
  onChange,
  onRemove,
  unitListId,
}: {
  line: LineDraft;
  index: number;
  errors?: LineErrors;
  canRemove: boolean;
  onChange: (line: LineDraft) => void;
  onRemove: () => void;
  unitListId: string;
}) {
  const id = useId();
  const total = isValidAmount(line.unitCost) ? multiplyAmount(cleanAmount(line.unitCost), quantityOf(line.quantity)) : "0.00";

  return (
    <li className="rounded-lg border border-slate-200 p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Line {index + 1}</span>
        <span className="flex items-center gap-2">
          <span className="text-sm text-slate-500">
            Line total <span className="font-semibold tabular-nums text-slate-900">{formatMoney(total)}</span>
          </span>
          {canRemove ? <IconButton icon={Trash2} label={`Remove line ${index + 1}`} size="sm" onClick={onRemove} /> : null}
        </span>
      </div>
      <div className="grid gap-3 md:grid-cols-12">
        <Field label="Description" htmlFor={`${id}-description`} required error={errors?.description} className="md:col-span-5">
          <Input id={`${id}-description`} value={line.description} invalid={Boolean(errors?.description)} onChange={(event) => onChange({ ...line, description: event.target.value })} placeholder="e.g. Volumetric infusion pump" />
        </Field>
        <Field label="Unit" htmlFor={`${id}-unit`} required error={errors?.unit} className="md:col-span-2">
          <Input id={`${id}-unit`} list={unitListId} value={line.unit} invalid={Boolean(errors?.unit)} onChange={(event) => onChange({ ...line, unit: event.target.value })} />
        </Field>
        <Field label="Quantity" htmlFor={`${id}-quantity`} required error={errors?.quantity} className="md:col-span-2">
          <Input id={`${id}-quantity`} type="number" min={1} step={1} inputMode="numeric" value={line.quantity} invalid={Boolean(errors?.quantity)} onChange={(event) => onChange({ ...line, quantity: event.target.value })} />
        </Field>
        <Field label="Estimated unit cost" htmlFor={`${id}-cost`} required error={errors?.unitCost} className="md:col-span-3">
          <MoneyInput id={`${id}-cost`} value={line.unitCost} invalid={Boolean(errors?.unitCost)} onChange={(value) => onChange({ ...line, unitCost: value })} placeholder="0.00" />
        </Field>
        <Field label="Specification" htmlFor={`${id}-spec`} hint="Performance-based and brand-neutral." className="md:col-span-12">
          <Textarea id={`${id}-spec`} rows={2} value={line.specification} onChange={(event) => onChange({ ...line, specification: event.target.value })} />
        </Field>
      </div>
    </li>
  );
}

export function LineItemsEditor({
  lines,
  onChange,
  errors = {},
  remaining,
}: {
  lines: LineDraft[];
  onChange: (lines: LineDraft[]) => void;
  errors?: Record<string, LineErrors>;
  /** Remaining Final PPMP amount available to this request. */
  remaining?: string;
}) {
  const unitListId = useId();
  const total = draftLinesTotal(lines);
  const over = remaining !== undefined && compareAmounts(total, remaining) > 0;

  return (
    <div className="space-y-4">
      <datalist id={unitListId}>
        {UNITS.map((unit) => (
          <option key={unit} value={unit} />
        ))}
      </datalist>
      <ol className="space-y-3">
        {lines.map((line, index) => (
          <LineRow
            key={line.key}
            line={line}
            index={index}
            errors={errors[line.key]}
            canRemove={lines.length > 1}
            unitListId={unitListId}
            onChange={(next) => onChange(lines.map((entry) => (entry.key === line.key ? next : entry)))}
            onRemove={() => onChange(lines.filter((entry) => entry.key !== line.key))}
          />
        ))}
      </ol>
      <Button variant="secondary" size="sm" icon={Plus} onClick={() => onChange([...lines, emptyLine(newId("line"))])}>
        Add line item
      </Button>
      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <span className="text-sm font-medium text-slate-700">Total estimated cost</span>
          <span className={over ? "text-lg font-semibold tabular-nums text-rose-700" : "text-lg font-semibold tabular-nums text-slate-900"}>{formatMoney(total)}</span>
        </div>
        {remaining !== undefined ? (
          <div className="mt-3 space-y-1.5">
            <ProgressBar value={Math.min(100, percentOf(total, remaining))} tone={over ? "danger" : "brand"} label={`Remaining in the Final PPMP item: ${formatMoney(remaining)}`} />
            {over ? (
              <p className="text-xs font-medium text-rose-600" role="alert">
                The total exceeds the remaining PPMP amount by {formatMoney(subtractAmounts(total, remaining))}. Reduce quantities or unit costs.
              </p>
            ) : (
              <p className="text-xs text-slate-500">Balance left on the PPMP item after this request: {formatMoney(subtractAmounts(remaining, total))}</p>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Market study
// ---------------------------------------------------------------------------

function QuoteRow({
  quote,
  index,
  errors,
  onChange,
  onRemove,
  supplierListId,
}: {
  quote: QuoteDraft;
  index: number;
  errors?: QuoteErrors;
  onChange: (quote: QuoteDraft) => void;
  onRemove: () => void;
  supplierListId: string;
}) {
  const id = useId();

  return (
    <li className="grid gap-3 rounded-lg border border-slate-200 p-4 md:grid-cols-12">
      <Field label={`Supplier ${index + 1}`} htmlFor={`${id}-supplier`} error={errors?.supplierName} className="md:col-span-4">
        <Input id={`${id}-supplier`} list={supplierListId} value={quote.supplierName} invalid={Boolean(errors?.supplierName)} onChange={(event) => onChange({ ...quote, supplierName: event.target.value })} placeholder="Company name" />
      </Field>
      <Field label="Quoted amount" htmlFor={`${id}-amount`} error={errors?.amount} className="md:col-span-3">
        <MoneyInput id={`${id}-amount`} value={quote.amount} invalid={Boolean(errors?.amount)} onChange={(value) => onChange({ ...quote, amount: value })} placeholder="0.00" />
      </Field>
      <Field label="Quotation date" htmlFor={`${id}-date`} error={errors?.quotedOn} className="md:col-span-2">
        <Input id={`${id}-date`} type="date" value={quote.quotedOn} invalid={Boolean(errors?.quotedOn)} onChange={(event) => onChange({ ...quote, quotedOn: event.target.value })} />
      </Field>
      <Field label="Reference" htmlFor={`${id}-ref`} error={errors?.reference} className="md:col-span-2">
        <Input id={`${id}-ref`} value={quote.reference} invalid={Boolean(errors?.reference)} onChange={(event) => onChange({ ...quote, reference: event.target.value })} placeholder="Quotation no." />
      </Field>
      <div className="flex items-end md:col-span-1 md:justify-end">
        <IconButton icon={Trash2} label={`Remove quotation ${index + 1}`} size="sm" onClick={onRemove} />
      </div>
    </li>
  );
}

export function MarketStudyEditor({ market, onChange, errors = {} }: { market: MarketDraft; onChange: (market: MarketDraft) => void; errors?: Record<string, QuoteErrors> }) {
  const id = useId();
  const supplierListId = useId();
  const filled = market.quotations.filter((quote) => !isBlankQuote(quote));
  const valid = filled.filter((quote) => isValidAmount(quote.amount) && compareAmounts(cleanAmount(quote.amount), "0") > 0);
  const average = valid.length > 0 ? fromCentavos(toCentavos(sumAmounts(valid.map((quote) => cleanAmount(quote.amount)))) / BigInt(valid.length)) : null;

  return (
    <div className="space-y-4">
      <datalist id={supplierListId}>
        {SUPPLIERS.map((supplier) => (
          <option key={supplier.id} value={supplier.name} />
        ))}
      </datalist>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Method" htmlFor={`${id}-method`} required className="sm:col-span-2">
          <Select id={`${id}-method`} value={market.method} onChange={(event) => onChange({ ...market, method: event.target.value })} options={MARKET_METHODS.map((value) => ({ value, label: value }))} />
        </Field>
        <Field label="Conducted on" htmlFor={`${id}-date`}>
          <Input id={`${id}-date`} type="date" value={market.conductedOn} onChange={(event) => onChange({ ...market, conductedOn: event.target.value })} />
        </Field>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-slate-700">Price quotations</p>
        <span className="flex items-center gap-2">
          {average ? <span className="text-xs text-slate-500">Average {formatMoney(average)}</span> : null}
          <Badge tone={filled.length >= 3 ? "success" : "warning"}>{filled.length} of at least 3</Badge>
        </span>
      </div>
      {market.quotations.length === 0 ? <p className="text-sm text-slate-500">No quotations recorded yet.</p> : null}
      <ol className="space-y-3">
        {market.quotations.map((quote, index) => (
          <QuoteRow
            key={quote.key}
            quote={quote}
            index={index}
            errors={errors[quote.key]}
            supplierListId={supplierListId}
            onChange={(next) => onChange({ ...market, quotations: market.quotations.map((entry) => (entry.key === quote.key ? next : entry)) })}
            onRemove={() => onChange({ ...market, quotations: market.quotations.filter((entry) => entry.key !== quote.key) })}
          />
        ))}
      </ol>
      {filled.length < 3 ? (
        <p className="text-xs font-medium text-amber-700">At least three price quotations are needed before the request can be submitted.</p>
      ) : null}
      <Button variant="secondary" size="sm" icon={Plus} onClick={() => onChange({ ...market, quotations: [...market.quotations, emptyQuote(newId("quote"))] })}>
        Add quotation
      </Button>
      <Field label="Notes" htmlFor={`${id}-notes`} hint="How the ABC was derived from the quotations.">
        <Textarea id={`${id}-notes`} rows={3} value={market.notes} onChange={(event) => onChange({ ...market, notes: event.target.value })} />
      </Field>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Terms of Reference
// ---------------------------------------------------------------------------

export function TorEditor({ tor, onChange, showMissing = false }: { tor: TermsOfReference; onChange: (tor: TermsOfReference) => void; showMissing?: boolean }) {
  const id = useId();
  const missing = showMissing ? torIssues(tor) : [];

  return (
    <div className="space-y-4">
      <Field label="Scope of work" htmlFor={`${id}-scope`} required error={missing.includes("Scope of work") ? "Describe the scope of work." : null}>
        <Textarea id={`${id}-scope`} rows={3} value={tor.scope} onChange={(event) => onChange({ ...tor, scope: event.target.value })} />
      </Field>
      <Field
        label="Technical specifications"
        htmlFor={`${id}-specs`}
        required
        hint="One requirement per line. Describe performance and function; do not name a brand or model."
        error={missing.includes("Technical specifications") ? "Enter the technical specifications." : null}
      >
        <Textarea id={`${id}-specs`} rows={6} value={tor.specifications} onChange={(event) => onChange({ ...tor, specifications: event.target.value })} placeholder={"• Requirement one\n• Requirement two"} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Delivery period" htmlFor={`${id}-period`} required error={missing.includes("Delivery period") ? "Enter the delivery period." : null}>
          <Input id={`${id}-period`} value={tor.deliveryPeriod} onChange={(event) => onChange({ ...tor, deliveryPeriod: event.target.value })} placeholder="Within 45 calendar days from receipt of the Notice to Proceed" />
        </Field>
        <Field label="Place of delivery" htmlFor={`${id}-place`} required error={missing.includes("Place of delivery") ? "Enter the place of delivery." : null}>
          <Input id={`${id}-place`} value={tor.deliveryPlace} onChange={(event) => onChange({ ...tor, deliveryPlace: event.target.value })} />
        </Field>
      </div>
      <Field label="Warranty and after-sales service" htmlFor={`${id}-warranty`}>
        <Input id={`${id}-warranty`} value={tor.warranty} onChange={(event) => onChange({ ...tor, warranty: event.target.value })} />
      </Field>
      <Checkbox
        checked={tor.brandNeutral}
        onChange={(event) => onChange({ ...tor, brandNeutral: event.target.checked })}
        label="The specifications are brand-neutral"
        description="I confirm that no brand, model or single manufacturer is named or implied."
      />
    </div>
  );
}
