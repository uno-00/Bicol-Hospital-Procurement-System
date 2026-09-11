"use client";

import Link from "next/link";
import { useState } from "react";
import { BadgeCheck, Banknote, Briefcase, CircleSlash, ExternalLink, Hourglass, PencilLine, ShieldCheck, ShieldAlert } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DescriptionList, Money } from "@/components/ui/data-display";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { routes } from "@/config/routes";
import { compareAmounts, fromCentavos, sumAmounts, toCentavos } from "@/lib/decimal";
import { formatDate, formatMoney } from "@/lib/format";
import { DEMO_TODAY } from "@/mock/clock";
import type { ProcurementActivity, PurchaseRequest, TermsOfReference } from "@/mock/modules/procurement/types";
import { actorOf, useSession } from "@/mock/session";
import { STAGES } from "@/mock/spine";
import {
  LineItemsEditor,
  MarketStudyEditor,
  TorEditor,
  draftFromLines,
  draftFromMarket,
  draftLinesTotal,
  linesFromDraft,
  quotationsFromDraft,
  torIssues,
  validateLines,
  validateQuotes,
  type LineDraft,
  type MarketDraft,
} from "./pr-editors";
import { lineTotal, type CafInfo } from "./pr-logic";
import { patchPurchaseRequest } from "./store-ops";
import { Prose } from "./ui";

/** Sections of the purchase request page: read views, edit dialogs and the funding card. */

// ---------------------------------------------------------------------------
// Details & items
// ---------------------------------------------------------------------------

export function PrItemsSection({ pr, remaining, canEdit }: { pr: PurchaseRequest; remaining: string; canEdit: boolean }) {
  const [editing, setEditing] = useState(false);

  return (
    <div className="space-y-6">
      <Card
        title="Request details"
        actions={
          canEdit ? (
            <Button size="sm" variant="secondary" icon={PencilLine} onClick={() => setEditing(true)}>
              Edit details and items
            </Button>
          ) : undefined
        }
      >
        <DescriptionList
          items={[
            { label: "Purpose", value: <Prose text={pr.purpose} />, span: 2 },
            { label: "Category", value: pr.category },
            { label: "Fund source", value: pr.fundSource },
            { label: "Final PPMP item", value: <span className="font-mono text-xs">{pr.ppmpItemRef}</span>, hint: `${formatMoney(remaining)} not yet requested by other PRs` },
            { label: "Final APP item", value: <span className="font-mono text-xs">{pr.appItemId.toUpperCase()}</span> },
            { label: "Project proposal", value: pr.proposalNo ?? "—" },
            { label: "Requested by", value: pr.requestedByName },
            ...(pr.mycaRequired ? [{ label: "Multi-Year Contractual Authority", value: pr.mycaId ? pr.mycaId.toUpperCase() : "Required — not yet on record" }] : []),
          ]}
        />
      </Card>

      <Card title="Line items" description={`${pr.lineItems.length} line${pr.lineItems.length === 1 ? "" : "s"}`} padded={false}>
        <div className="overflow-x-auto scroll-thin">
          <table className="min-w-full divide-y divide-slate-100 text-sm">
            <thead className="bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th scope="col" className="px-4 py-2.5 text-left">#</th>
                <th scope="col" className="px-4 py-2.5 text-left">Item and specification</th>
                <th scope="col" className="px-4 py-2.5 text-right">Quantity</th>
                <th scope="col" className="px-4 py-2.5 text-right">Unit cost</th>
                <th scope="col" className="px-4 py-2.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pr.lineItems.map((line, index) => (
                <tr key={line.id}>
                  <td className="px-4 py-3 align-top text-slate-500">{index + 1}</td>
                  <td className="min-w-64 px-4 py-3 align-top">
                    <p className="font-medium text-slate-900">{line.description}</p>
                    {line.specification ? <p className="mt-0.5 text-xs text-slate-500">{line.specification}</p> : null}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right align-top tabular-nums text-slate-700">
                    {line.quantity.toLocaleString("en-PH")} {line.unit}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right align-top">
                    <Money value={line.unitCost} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right align-top font-medium text-slate-900">
                    <Money value={lineTotal(line)} />
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50/60">
                <td colSpan={4} className="px-4 py-3 text-right text-sm font-semibold text-slate-700">
                  Total
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right text-base font-semibold text-slate-900">
                  <Money value={pr.total} />
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>

      {editing ? <EditItemsDialog pr={pr} remaining={remaining} onClose={() => setEditing(false)} /> : null}
    </div>
  );
}

function EditItemsDialog({ pr, remaining, onClose }: { pr: PurchaseRequest; remaining: string; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const [title, setTitle] = useState(pr.title);
  const [purpose, setPurpose] = useState(pr.purpose);
  const [lines, setLines] = useState<LineDraft[]>(() => draftFromLines(pr.lineItems));
  const [attempted, setAttempted] = useState(false);
  const errors = validateLines(lines);
  const total = draftLinesTotal(lines);
  const titleError = title.trim().length < 5 ? "Enter a title of at least 5 characters." : null;
  const purposeError = purpose.trim().length < 20 ? "Explain the purpose in at least 20 characters." : null;
  const over = compareAmounts(total, remaining) > 0;

  function save() {
    setAttempted(true);

    if (!user || titleError || purposeError || Object.keys(errors).length > 0 || over || lines.length === 0) {
      return;
    }

    patchPurchaseRequest(
      pr.id,
      { title: title.trim(), purpose: purpose.trim(), lineItems: linesFromDraft(lines), total, ppmpAvailable: remaining },
      actorOf(user),
      `Edited details and line items of ${pr.number}`,
      { historyAction: "Edited request details and line items" },
    );
    toast.success("Request updated", `${pr.number} now totals ${formatMoney(total)}.`);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Edit details and line items"
      description={`${pr.number} · the total may not exceed ${formatMoney(remaining)} remaining on ${pr.ppmpItemRef}.`}
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>Save changes</Button>
        </>
      }
    >
      <div className="space-y-5">
        <Field label="Title" htmlFor="edit-pr-title" required error={attempted ? titleError : null}>
          <Input id="edit-pr-title" value={title} invalid={attempted && Boolean(titleError)} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <Field label="Purpose" htmlFor="edit-pr-purpose" required error={attempted ? purposeError : null}>
          <Textarea id="edit-pr-purpose" rows={3} value={purpose} invalid={attempted && Boolean(purposeError)} onChange={(event) => setPurpose(event.target.value)} />
        </Field>
        <LineItemsEditor lines={lines} onChange={setLines} errors={attempted ? errors : {}} remaining={remaining} />
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Market study
// ---------------------------------------------------------------------------

export function PrMarketSection({ pr, canEdit, canSeeSuppliers }: { pr: PurchaseRequest; canEdit: boolean; canSeeSuppliers: boolean }) {
  const [editing, setEditing] = useState(false);
  const quotes = pr.marketStudy.quotations;
  const amounts = quotes.map((quote) => quote.amount);
  const average = quotes.length > 0 ? fromCentavos(toCentavos(sumAmounts(amounts)) / BigInt(quotes.length)) : null;
  const lowest = quotes.length > 0 ? amounts.reduce((min, value) => (compareAmounts(value, min) < 0 ? value : min)) : null;

  return (
    <div className="space-y-6">
      <Card
        title="Market study"
        description={pr.marketStudy.method}
        actions={
          canEdit ? (
            <Button size="sm" variant="secondary" icon={PencilLine} onClick={() => setEditing(true)}>
              Edit market study
            </Button>
          ) : undefined
        }
      >
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3">
              <p className="text-xs font-medium text-slate-500">Quotations</p>
              <p className="mt-0.5 flex items-center gap-2 text-lg font-semibold text-slate-900">
                {quotes.length}
                <Badge tone={quotes.length >= 3 ? "success" : "warning"}>{quotes.length >= 3 ? "Minimum met" : "Below the minimum of 3"}</Badge>
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3">
              <p className="text-xs font-medium text-slate-500">Average quotation</p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900">{average ? formatMoney(average) : "—"}</p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3">
              <p className="text-xs font-medium text-slate-500">Lowest quotation</p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900">{lowest ? formatMoney(lowest) : "—"}</p>
            </div>
          </div>
          <DescriptionList
            columns={3}
            items={[
              { label: "Conducted by", value: pr.marketStudy.conductedByName || "—" },
              { label: "Conducted on", value: formatDate(pr.marketStudy.conductedOn) },
              { label: "Estimated cost (PR total)", value: <Money value={pr.total} /> },
            ]}
          />
          {pr.marketStudy.notes ? <Prose text={pr.marketStudy.notes} /> : null}
        </div>
      </Card>

      <Card title="Price quotations" padded={false}>
        {quotes.length === 0 ? (
          <p className="px-5 py-6 text-sm text-slate-500">No quotations recorded yet.</p>
        ) : (
          <div className="overflow-x-auto scroll-thin">
            <table className="min-w-full divide-y divide-slate-100 text-sm">
              <thead className="bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="px-4 py-2.5 text-left">Supplier</th>
                  <th scope="col" className="px-4 py-2.5 text-left">Reference</th>
                  <th scope="col" className="px-4 py-2.5 text-left">Date</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {quotes.map((quote) => (
                  <tr key={quote.id}>
                    <td className="px-4 py-3">
                      {quote.supplierId && canSeeSuppliers ? (
                        <Link href={routes.supplier(quote.supplierId)} className="font-medium text-brand-700 hover:underline">
                          {quote.supplierName}
                        </Link>
                      ) : (
                        <span className="font-medium text-slate-900">{quote.supplierName}</span>
                      )}
                      {lowest && compareAmounts(quote.amount, lowest) === 0 ? <Badge tone="success" className="ml-2">Lowest</Badge> : null}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-600">{quote.reference}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatDate(quote.quotedOn)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-medium text-slate-900">
                      <Money value={quote.amount} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {editing ? <EditMarketDialog pr={pr} onClose={() => setEditing(false)} /> : null}
    </div>
  );
}

function EditMarketDialog({ pr, onClose }: { pr: PurchaseRequest; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const [market, setMarket] = useState<MarketDraft>(() => draftFromMarket(pr.marketStudy));
  const [attempted, setAttempted] = useState(false);
  const errors = validateQuotes(market.quotations);

  function save() {
    setAttempted(true);

    if (!user || Object.keys(errors).length > 0) {
      return;
    }

    const quotations = quotationsFromDraft(market.quotations);

    patchPurchaseRequest(
      pr.id,
      {
        marketStudy: {
          method: market.method,
          quotations,
          conductedByName: pr.marketStudy.conductedByName || user.name,
          conductedOn: market.conductedOn || DEMO_TODAY,
          notes: market.notes.trim(),
        },
      },
      actorOf(user),
      `Updated the market study of ${pr.number}`,
      { historyAction: `Updated market study (${quotations.length} quotation${quotations.length === 1 ? "" : "s"})` },
    );
    toast.success("Market study updated", `${quotations.length} quotation${quotations.length === 1 ? "" : "s"} recorded.`);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Edit market study"
      description={pr.number}
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>Save market study</Button>
        </>
      }
    >
      <MarketStudyEditor market={market} onChange={setMarket} errors={attempted ? errors : {}} />
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Terms of Reference
// ---------------------------------------------------------------------------

export function PrTorSection({ pr, canEdit }: { pr: PurchaseRequest; canEdit: boolean }) {
  const [editing, setEditing] = useState(false);
  const missing = torIssues(pr.tor);

  return (
    <div className="space-y-6">
      <Card
        title="Terms of Reference"
        actions={
          <>
            {pr.tor.brandNeutral ? (
              <Badge tone="success" icon={ShieldCheck}>
                Brand-neutral confirmed
              </Badge>
            ) : (
              <Badge tone="warning" icon={ShieldAlert}>
                Brand neutrality not confirmed
              </Badge>
            )}
            {canEdit ? (
              <Button size="sm" variant="secondary" icon={PencilLine} onClick={() => setEditing(true)}>
                Edit TOR
              </Button>
            ) : null}
          </>
        }
      >
        <div className="space-y-5">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Scope of work</p>
            <Prose text={pr.tor.scope} className="mt-1" />
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Technical specifications</p>
            <Prose text={pr.tor.specifications} className="mt-1 rounded-lg border border-slate-200 bg-slate-50/60 p-4" />
          </div>
          <DescriptionList
            columns={3}
            items={[
              { label: "Delivery period", value: pr.tor.deliveryPeriod || "—" },
              { label: "Place of delivery", value: pr.tor.deliveryPlace || "—" },
              { label: "Warranty", value: pr.tor.warranty || "—" },
            ]}
          />
          {missing.length > 0 ? <p className="text-xs font-medium text-amber-700">Still to complete: {missing.join(", ")}.</p> : null}
        </div>
      </Card>
      {editing ? <EditTorDialog pr={pr} onClose={() => setEditing(false)} /> : null}
    </div>
  );
}

function EditTorDialog({ pr, onClose }: { pr: PurchaseRequest; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const [tor, setTor] = useState<TermsOfReference>(pr.tor);

  function save() {
    if (!user) {
      return;
    }

    patchPurchaseRequest(
      pr.id,
      {
        tor: {
          scope: tor.scope.trim(),
          specifications: tor.specifications.trim(),
          deliveryPeriod: tor.deliveryPeriod.trim(),
          deliveryPlace: tor.deliveryPlace.trim(),
          warranty: tor.warranty.trim(),
          brandNeutral: tor.brandNeutral,
        },
      },
      actorOf(user),
      `Updated the Terms of Reference of ${pr.number}`,
      { historyAction: "Updated Terms of Reference and specifications" },
    );
    toast.success("Terms of Reference updated");
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Edit Terms of Reference"
      description={pr.number}
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>Save TOR</Button>
        </>
      }
    >
      <TorEditor tor={tor} onChange={setTor} showMissing />
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Funding and procurement activity
// ---------------------------------------------------------------------------

export function PrFundingCard({
  pr,
  caf,
  activity,
  openBlocker,
  canOpen,
  onOpen,
}: {
  pr: PurchaseRequest;
  caf: CafInfo;
  activity?: ProcurementActivity;
  openBlocker: string | null;
  canOpen: boolean;
  onOpen: () => string | void;
}) {
  const [confirming, setConfirming] = useState(false);
  const cafLabel =
    caf.state === "issued" ? `Issued${caf.issuedAt ? ` ${formatDate(caf.issuedAt)}` : ""}` : caf.state === "prepared" ? "Prepared — not yet issued" : caf.state === "superseded" ? "Superseded — replacement pending" : "Not yet requested";

  return (
    <Card title="Funding and procurement" icon={Banknote}>
      <div className="space-y-4">
        <DescriptionList
          columns={1}
          items={[
            {
              label: "Certificate of Availability of Funds",
              value:
                caf.number && caf.cafRecordId ? (
                  <Link href={routes.caf(caf.cafRecordId)} className="font-medium text-brand-700 hover:underline">
                    {caf.number}
                  </Link>
                ) : (
                  (caf.number ?? (pr.status === "approved" ? "Awaiting issue by the Budget Section" : "Requested once the PR is approved"))
                ),
              hint: pr.status === "approved" || caf.state !== "none" ? cafLabel : undefined,
            },
            {
              label: "Procurement activity",
              value: activity ? (
                <Link href={routes.activity(activity.id)} className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline">
                  {activity.referenceNo} <ExternalLink className="size-3.5" aria-hidden />
                </Link>
              ) : (
                "Not yet opened"
              ),
              hint: activity ? (
                <StatusBadge label={STAGES[activity.status].label} tone={STAGES[activity.status].tone} className="mt-1" />
              ) : undefined,
            },
          ]}
        />

        {pr.status === "approved" && !activity && caf.state !== "issued" ? (
          <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            <Hourglass className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Approved — awaiting CAF. Procurement starts once the Budget Section certifies the funds.
          </p>
        ) : null}

        {pr.status === "approved" && !activity && canOpen ? (
          <div className="space-y-2 border-t border-slate-100 pt-4">
            <Button icon={Briefcase} disabled={Boolean(openBlocker)} onClick={() => setConfirming(true)} className="w-full">
              Open procurement activity
            </Button>
            {openBlocker ? (
              <p className="flex items-start gap-2 text-xs text-slate-500">
                <CircleSlash className="mt-0.5 size-3.5 shrink-0 text-slate-400" aria-hidden />
                {openBlocker}
              </p>
            ) : (
              <p className="flex items-start gap-2 text-xs text-slate-500">
                <BadgeCheck className="mt-0.5 size-3.5 shrink-0 text-emerald-600" aria-hidden />
                Funds are certified. Opening the activity generates the system&apos;s mode recommendation and asks the BAC Chairperson for the decision.
              </p>
            )}
          </div>
        ) : null}

        {activity ? (
          <LinkButton href={routes.activity(activity.id)} variant="secondary" size="sm" icon={Briefcase}>
            Go to the procurement activity
          </LinkButton>
        ) : null}
      </div>

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Open the procurement activity?"
        message={`An activity record is opened for ${pr.number} with an approved budget of ${formatMoney(pr.total)}. The system recommends a procurement mode; the BAC Chairperson decides it.`}
        confirmLabel="Open activity"
        onConfirm={() => onOpen()}
      />
    </Card>
  );
}
