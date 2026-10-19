"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, CircleAlert, Layers, Save, Search } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { Badge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DescriptionList, Money, RefCode } from "@/components/ui/data-display";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Field, FileChip, FileDrop, Input, Textarea, type PickedFile } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { useToast } from "@/components/ui/toast";
import { routes } from "@/config/routes";
import { PR_CREATE_PERMISSIONS } from "@/features/procurement/permissions";
import {
  LineItemsEditor,
  MarketStudyEditor,
  TorEditor,
  draftLinesTotal,
  emptyLine,
  emptyQuote,
  isBlankQuote,
  linesFromDraft,
  quotationsFromDraft,
  torIssues,
  validateLines,
  validateQuotes,
  type LineDraft,
  type MarketDraft,
} from "@/features/procurement/pr-editors";
import { MARKET_METHODS, apiPpmpSourceItems, nextPrNumber, ppmpItemsInScope, ppmpRemaining, type FinalAppSource } from "@/features/procurement/pr-logic";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { createPurchaseRequest, uploadPrDocument } from "@/lib/api/procurement-commands";
import { addPurchaseRequest } from "@/features/procurement/store-ops";
import { cn } from "@/lib/cn";
import { compareAmounts, subtractAmounts } from "@/lib/decimal";
import { formatMoney } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { DEMO_TODAY } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import type { PpmpSourceItem, ProcurementActivity, PurchaseRequest, TermsOfReference } from "@/mock/modules/procurement/types";
import { officeName } from "@/mock/people";
import { documentRef } from "@/mock/seed-helpers";
import { actorOf, useSession } from "@/mock/session";

interface PpmpOption {
  item: PpmpSourceItem;
  remaining: string;
}

function PpmpPicker({ options, value, onSelect, error }: { options: PpmpOption[]; value: string; onSelect: (item: PpmpSourceItem) => void; error?: string | null }) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const visible = options.filter((option) => !needle || `${option.item.reference} ${option.item.title} ${option.item.category} ${officeName(option.item.officeId)}`.toLowerCase().includes(needle));

  if (options.length === 0) {
    return <EmptyState icon={Layers} title="No approved Final PPMP items in your office scope" description="A purchase request can only be raised from an item of the approved Final PPMP. Ask your division head about the PPMP of your office." compact />;
  }

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search PPMP reference, item or category…" className="pl-9" aria-label="Search Final PPMP items" />
      </div>
      <ul role="radiogroup" aria-label="Approved Final PPMP items" className="max-h-[26rem] space-y-2 overflow-y-auto pr-1 scroll-thin">
        {visible.map((option) => {
          const exhausted = compareAmounts(option.remaining, "0") <= 0;
          const selected = option.item.id === value;

          return (
            <li key={option.item.id}>
              <button
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={exhausted}
                onClick={() => onSelect(option.item)}
                className={cn(
                  "flex w-full flex-wrap items-start justify-between gap-3 rounded-lg border px-4 py-3 text-left transition",
                  selected ? "border-brand-500 bg-brand-50/60 ring-1 ring-brand-500" : "border-slate-200 bg-white hover:border-slate-300",
                  exhausted && "cursor-not-allowed opacity-60 hover:border-slate-200",
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-xs tabular-nums text-slate-500">{option.item.reference}</span>
                  <span className="block text-sm font-medium text-slate-900">{option.item.title}</span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    {officeName(option.item.officeId, true)} · {option.item.category} · {option.item.schedule}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-xs text-slate-500">Remaining of {formatMoney(option.item.amount)}</span>
                  <span className={cn("block text-sm font-semibold tabular-nums", exhausted ? "text-slate-500" : "text-slate-900")}>{formatMoney(option.remaining)}</span>
                  {exhausted ? <Badge tone="neutral">Fully requested</Badge> : null}
                </span>
              </button>
            </li>
          );
        })}
        {visible.length === 0 ? <li className="px-1 py-4 text-sm text-slate-500">No PPMP item matches “{query}”.</li> : null}
      </ul>
      {error ? (
        <p className="text-xs font-medium text-red-600" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const EMPTY_TOR: TermsOfReference = { scope: "", specifications: "", deliveryPeriod: "", deliveryPlace: "", warranty: "", brandNeutral: false };

function NewPurchaseRequestContent() {
  const { user } = useSession();
  const router = useRouter();
  const toast = useToast();
  const prs = useCollection<PurchaseRequest>("purchaseRequests");
  const activities = useCollection<ProcurementActivity>("procurementActivities");
  const finalApps = useCollection<FinalAppSource & { id: string }>("finalApps");
  const funds = useCollection<{ id: string; title: string }>("funds");
  const [saving, setSaving] = useState(false);
  const [itemId, setItemId] = useState("");
  const [title, setTitle] = useState("");
  const [titleEdited, setTitleEdited] = useState(false);
  const [purpose, setPurpose] = useState("");
  const [lines, setLines] = useState<LineDraft[]>([emptyLine("line-1")]);
  const [market, setMarket] = useState<MarketDraft>({ method: MARKET_METHODS[0], conductedOn: "", notes: "", quotations: [emptyQuote("quote-1"), emptyQuote("quote-2"), emptyQuote("quote-3")] });
  const [tor, setTor] = useState<TermsOfReference>(EMPTY_TOR);
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [attempted, setAttempted] = useState(false);

  if (!user) {
    return null;
  }

  const sessionUser = user;
  const options: PpmpOption[] = (PROCUREMENT_FROM_API ? apiPpmpSourceItems(user, finalApps, funds) : ppmpItemsInScope(user))
    .map((item) => ({ item, remaining: ppmpRemaining(item, prs, activities) }))
    .sort((a, b) => Number(compareAmounts(b.remaining, "0") > 0) - Number(compareAmounts(a.remaining, "0") > 0) || a.item.reference.localeCompare(b.item.reference));
  const selected = options.find((option) => option.item.id === itemId);
  const total = draftLinesTotal(lines);
  const lineErrors = validateLines(lines);
  const quoteErrors = validateQuotes(market.quotations);
  const filledQuotes = market.quotations.filter((quote) => !isBlankQuote(quote)).length;
  const overRemaining = selected ? compareAmounts(total, selected.remaining) > 0 : false;

  const errors = {
    item: selected ? null : "Choose the approved Final PPMP item this request is for.",
    title: title.trim().length < 5 ? "Enter a title of at least 5 characters." : null,
    purpose: purpose.trim().length < 20 ? "Explain why the items are needed (at least 20 characters)." : null,
  };
  const blocking = Boolean(errors.item || errors.title || errors.purpose) || Object.keys(lineErrors).length > 0 || Object.keys(quoteErrors).length > 0 || overRemaining;

  const readiness = [
    { label: "At least three price quotations", done: filledQuotes >= 3 },
    { label: "Terms of Reference complete", done: torIssues(tor).length === 0 },
    { label: "Specifications confirmed brand-neutral", done: tor.brandNeutral },
    ...(selected?.item.mycaRequired ? [{ label: "Multi-Year Contractual Authority on record", done: Boolean(selected.item.mycaId) }] : []),
  ];

  function selectItem(item: PpmpSourceItem) {
    setItemId(item.id);

    if (!titleEdited) {
      setTitle(item.title);
    }
  }

  async function save() {
    setAttempted(true);

    if (blocking || !selected) {
      toast.error("The request was not saved", overRemaining ? "The total exceeds the remaining PPMP amount." : "Correct the highlighted fields and try again.");
      return;
    }

    if (PROCUREMENT_FROM_API) {
      setSaving(true);
      const outcome = await createPurchaseRequest(selected.item.id, {
        title: title.trim(),
        purpose: purpose.trim(),
        lineItems: linesFromDraft(lines),
        marketStudy: { method: market.method, quotations: quotationsFromDraft(market.quotations), conductedByName: sessionUser.name, conductedOn: market.conductedOn || new Date().toISOString().slice(0, 10), notes: market.notes.trim() },
        tor: { scope: tor.scope.trim(), specifications: tor.specifications.trim(), deliveryPeriod: tor.deliveryPeriod.trim(), deliveryPlace: tor.deliveryPlace.trim(), warranty: tor.warranty.trim(), brandNeutral: tor.brandNeutral },
      });

      if (!outcome.ok) {
        setSaving(false);
        toast.error("The request was not saved", outcome.error);
        return;
      }

      for (const file of files) {
        if (file.file) {
          const uploaded = await uploadPrDocument(outcome.value, "other", file.file);

          if (!uploaded.ok) {
            toast.error(`${file.name} was not attached`, uploaded.error);
          }
        }
      }

      setSaving(false);
      toast.success("Purchase request saved as draft", "Submit it for division review when it is complete.");
      router.push(routes.purchaseRequest(outcome.value));

      return;
    }

    const item = selected.item;
    const at = nowIso();
    const fiscalYear = Number(DEMO_TODAY.slice(0, 4));
    const { id, number } = nextPrNumber(prs, fiscalYear);
    const record: PurchaseRequest = {
      id,
      status: "draft",
      number,
      title: title.trim(),
      fiscalYear,
      category: item.category,
      purpose: purpose.trim(),
      ppmpItemId: item.id,
      ppmpItemRef: item.reference,
      appItemId: item.appItemId,
      proposalId: item.proposalId,
      proposalNo: item.proposalNo,
      projectKey: item.projectKey,
      fundSource: item.fundSource,
      requestedById: sessionUser.id,
      requestedByName: sessionUser.name,
      officeId: item.officeId,
      lineItems: linesFromDraft(lines),
      total,
      ppmpAvailable: selected.remaining,
      marketStudy: {
        method: market.method,
        quotations: quotationsFromDraft(market.quotations),
        conductedByName: sessionUser.name,
        conductedOn: market.conductedOn || DEMO_TODAY,
        notes: market.notes.trim(),
      },
      tor: {
        scope: tor.scope.trim(),
        specifications: tor.specifications.trim(),
        deliveryPeriod: tor.deliveryPeriod.trim(),
        deliveryPlace: tor.deliveryPlace.trim(),
        warranty: tor.warranty.trim(),
        brandNeutral: tor.brandNeutral,
      },
      documents: files.map((file) => documentRef(newId("doc"), file.name, "Supporting document", at, sessionUser.name, { fileType: file.fileType, sizeKb: file.sizeKb, status: "draft" })),
      mycaRequired: item.mycaRequired,
      mycaId: item.mycaId,
      history: [
        {
          id: newId("his"),
          at,
          actorId: sessionUser.id,
          actorName: sessionUser.name,
          actorRole: sessionUser.primaryRole.name,
          action: "Created as draft",
          actionCode: "create",
          toStatus: "draft",
          note: `Created from Final PPMP item ${item.reference}.`,
        },
      ],
      createdAt: at,
      updatedAt: at,
    };

    addPurchaseRequest(record, actorOf(sessionUser), `Created purchase request ${number}`);
    toast.success("Purchase request saved as draft", `${number} — submit it for division review when it is complete.`);
    router.push(routes.purchaseRequest(id));
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="New purchase request"
        description="Raise a request from an approved Final PPMP item; the total may not exceed what remains on it."
        breadcrumbs={[{ label: "Procurement" }, { label: "Purchase requests", href: routes.purchaseRequests }, { label: "New" }]}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Card title="1. Final PPMP item" description="Only approved items of the offices in your scope are listed. The item fixes the office, category and fund source.">
            <PpmpPicker options={options} value={itemId} onSelect={selectItem} error={attempted ? errors.item : null} />
            {selected ? (
              <DescriptionList
                className="mt-5 border-t border-slate-100 pt-5"
                columns={3}
                items={[
                  { label: "Office", value: officeName(selected.item.officeId) },
                  { label: "Category", value: selected.item.category },
                  { label: "Fund source", value: selected.item.fundSource },
                  { label: "Final APP item", value: <RefCode>{selected.item.appItemId.toUpperCase()}</RefCode> },
                  { label: "Project proposal", value: selected.item.proposalNo },
                  { label: "Schedule", value: selected.item.schedule },
                ]}
              />
            ) : null}
            {selected?.item.mycaRequired ? (
              <Alert tone="info" className="mt-4" title="Multi-year obligation">
                This item is covered by a Multi-Year Contractual Authority ({selected.item.mycaId ?? "not yet on record"}). It is attached to the request automatically.
              </Alert>
            ) : null}
          </Card>

          <Card title="2. Request details">
            <div className="space-y-4">
              <Field label="Title" htmlFor="pr-title" required error={attempted ? errors.title : null}>
                <Input
                  id="pr-title"
                  value={title}
                  invalid={attempted && Boolean(errors.title)}
                  onChange={(event) => {
                    setTitle(event.target.value);
                    setTitleEdited(true);
                  }}
                />
              </Field>
              <Field label="Purpose" htmlFor="pr-purpose" required hint="Why the items are needed, for whom, and what happens if they are not procured." error={attempted ? errors.purpose : null}>
                <Textarea id="pr-purpose" rows={4} value={purpose} invalid={attempted && Boolean(errors.purpose)} onChange={(event) => setPurpose(event.target.value)} />
              </Field>
            </div>
          </Card>

          <Card title="3. Line items" description="The total is checked against the remaining PPMP amount as you type.">
            <LineItemsEditor lines={lines} onChange={setLines} errors={attempted ? lineErrors : {}} remaining={selected?.remaining} />
          </Card>

          <Card title="4. Market study" description="Three or more price quotations are required before submission.">
            <MarketStudyEditor market={market} onChange={setMarket} errors={attempted ? quoteErrors : {}} />
          </Card>

          <Card title="5. Terms of Reference and technical specifications">
            <TorEditor tor={tor} onChange={setTor} />
          </Card>

          <Card title="6. Attachments" description="Optional supporting documents, such as supplier quotations or a needs assessment.">
            <div className="space-y-3">
              {files.map((file, index) => (
                <FileChip key={`${file.name}-${index}`} file={file} onRemove={() => setFiles(files.filter((_, position) => position !== index))} />
              ))}
              <FileDrop onPick={(file) => setFiles([...files, file])} />
            </div>
          </Card>
        </div>

        <div className="space-y-6 lg:sticky lg:top-6 lg:self-start">
          <Card title="Summary">
            <div className="space-y-4">
              <DescriptionList
                columns={1}
                items={[
                  { label: "PPMP item", value: selected ? `${selected.item.reference}` : "Not selected" },
                  { label: "Remaining on the item", value: selected ? <Money value={selected.remaining} /> : "—" },
                  { label: "Request total", value: <Money value={total} className={overRemaining ? "font-semibold text-red-700" : "font-semibold"} /> },
                  { label: "Balance after this request", value: selected ? <Money value={subtractAmounts(selected.remaining, total)} className={overRemaining ? "text-red-700" : undefined} /> : "—" },
                ]}
              />
              <div className="border-t border-slate-100 pt-4">
                <p className="text-sm font-medium text-slate-700">Needed before you submit</p>
                <ul className="mt-2 space-y-1.5 text-sm">
                  {readiness.map((entry) => (
                    <li key={entry.label} className="flex items-start gap-2">
                      {entry.done ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden /> : <CircleAlert className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden />}
                      <span className={entry.done ? "text-slate-700" : "text-slate-600"}>{entry.label}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-slate-500">You can save the draft now and complete these later.</p>
              </div>
              <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                <Button icon={Save} onClick={() => void save()} disabled={saving}>
                  Save as draft
                </Button>
                <LinkButton href={routes.purchaseRequests} variant="secondary">
                  Cancel
                </LinkButton>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function NewPurchaseRequestPage() {
  return (
    <RequirePermission anyOf={PR_CREATE_PERMISSIONS}>
      <NewPurchaseRequestContent />
    </RequirePermission>
  );
}
