"use client";

import { useState } from "react";
import { Briefcase, PencilLine, ShieldAlert, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DescriptionList, Money, RefCode } from "@/components/ui/data-display";
import { THEAD_CLASS, TH_CLASS } from "@/components/ui/data-table";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { TextLink } from "@/components/ui/text-link";
import { useToast } from "@/components/ui/toast";
import { TraceabilityChain } from "@/components/workflow/lifecycle";
import { routes } from "@/config/routes";
import { compareAmounts, fromCentavos, sumAmounts, toCentavos } from "@/lib/decimal";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { DEMO_TODAY } from "@/mock/clock";
import type { ProcurementActivity, PurchaseRequest, TermsOfReference } from "@/mock/modules/procurement/types";
import { prReadinessIssues, prWorkflow } from "@/mock/modules/procurement/workflows";
import { actorOf, useSession } from "@/mock/session";
import { SPINE_BY_KEY } from "@/mock/spine";
import { NextStepActions, type NextStepItem } from "./next-step";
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
import { lineTotal, ppmpItemById, prNextStep, type CafInfo } from "./pr-logic";
import { savePurchaseRequest } from "./store-ops";
import { Prose, RelatedLink } from "./ui";

/** Sections of the purchase request page: read views, edit dialogs, the Next step card and linked records. */

const TH_LEFT = `${TH_CLASS} text-left`;
const TH_RIGHT = `${TH_CLASS} text-right`;

function cafSummary(pr: PurchaseRequest, caf: CafInfo): string {
  return caf.state === "issued" ? `Issued${caf.issuedAt ? ` ${formatDate(caf.issuedAt)}` : ""}` : caf.state === "prepared" ? "Prepared — not yet issued" : caf.state === "superseded" ? "Superseded — replacement pending" : pr.status === "approved" ? "Not yet issued" : "Not yet requested";
}

// ---------------------------------------------------------------------------
// Details & items
// ---------------------------------------------------------------------------

export function PrItemsSection({ pr, caf, remaining, canEdit }: { pr: PurchaseRequest; caf: CafInfo; remaining: string; canEdit: boolean }) {
  const [editing, setEditing] = useState(false);
  const item = ppmpItemById(pr.ppmpItemId);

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
            { label: "Final PPMP item", value: <RefCode>{pr.ppmpItemRef}</RefCode>, hint: `${item ? `${item.schedule} · ` : ""}${formatMoney(remaining)} not yet requested by other PRs` },
            { label: "Final APP item", value: <RefCode>{pr.appItemRef || pr.appItemId.toUpperCase()}</RefCode> },
            { label: "Project proposal", value: pr.proposalNo ? <RefCode>{pr.proposalNo}</RefCode> : "—" },
            { label: "Requested by", value: pr.requestedByName },
            ...(pr.mycaRequired ? [{ label: "Multi-Year Contractual Authority", value: pr.mycaId ? <RefCode>{pr.mycaId.toUpperCase()}</RefCode> : "Required — not yet on record" }] : []),
            {
              label: "Certificate of Availability of Funds",
              value: caf.number ? <RefCode>{caf.number}</RefCode> : pr.status === "approved" ? "Awaiting issue by the Budget Section" : "Requested once the PR is approved",
              hint: pr.status === "approved" || caf.state !== "none" ? cafSummary(pr, caf) : undefined,
            },
            { label: "Submitted", value: pr.submittedAt ? formatDateTime(pr.submittedAt) : "Not yet submitted" },
            ...(pr.endorsedAt ? [{ label: "Endorsed", value: formatDateTime(pr.endorsedAt), hint: pr.endorsedByName }] : []),
            ...(pr.approvedAt ? [{ label: "Approved", value: formatDateTime(pr.approvedAt), hint: pr.approvedByName }] : []),
          ]}
        />
      </Card>

      <Card title="Line items" padded={false}>
        <div className="overflow-x-auto scroll-thin">
          <table className="min-w-full divide-y divide-slate-100 text-sm">
            <thead className={THEAD_CLASS}>
              <tr>
                <th scope="col" className={TH_LEFT}>
                  #
                </th>
                <th scope="col" className={TH_LEFT}>
                  Item and specification
                </th>
                <th scope="col" className={TH_RIGHT}>
                  Quantity
                </th>
                <th scope="col" className={TH_RIGHT}>
                  Unit cost
                </th>
                <th scope="col" className={TH_RIGHT}>
                  Amount
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pr.lineItems.map((line, index) => (
                <tr key={line.id}>
                  <td className="px-4 py-3 align-top tabular-nums text-slate-500">{index + 1}</td>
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
                <td colSpan={4} className="px-4 py-3 text-right text-sm font-medium text-slate-700">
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

  async function save() {
    setAttempted(true);

    if (!user || titleError || purposeError || Object.keys(errors).length > 0 || over || lines.length === 0) {
      return;
    }

    const failed = await savePurchaseRequest(
      pr,
      { title: title.trim(), purpose: purpose.trim(), lineItems: linesFromDraft(lines), total, ppmpAvailable: remaining },
      actorOf(user),
      `Edited details and line items of ${pr.number}`,
      { historyAction: "Edited request details and line items" },
    );

    if (failed) {
      toast.error("Not saved", failed);
      return;
    }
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
        actions={
          canEdit ? (
            <Button size="sm" variant="secondary" icon={PencilLine} onClick={() => setEditing(true)}>
              Edit market study
            </Button>
          ) : undefined
        }
      >
        <div className="space-y-5">
          <DescriptionList
            columns={3}
            items={[
              { label: "Method", value: pr.marketStudy.method, span: 3 },
              {
                label: "Quotations",
                value: (
                  <span className="inline-flex flex-wrap items-center gap-2">
                    <span className="tabular-nums">{quotes.length}</span>
                    <Badge tone={quotes.length >= 3 ? "success" : "warning"}>{quotes.length >= 3 ? "Minimum met" : "Below the minimum of 3"}</Badge>
                  </span>
                ),
              },
              { label: "Average quotation", value: average ? <Money value={average} /> : "—" },
              { label: "Lowest quotation", value: lowest ? <Money value={lowest} /> : "—" },
              { label: "Conducted by", value: pr.marketStudy.conductedByName || "—" },
              { label: "Conducted on", value: formatDate(pr.marketStudy.conductedOn) },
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
              <thead className={THEAD_CLASS}>
                <tr>
                  <th scope="col" className={TH_LEFT}>
                    Supplier
                  </th>
                  <th scope="col" className={TH_LEFT}>
                    Reference
                  </th>
                  <th scope="col" className={TH_LEFT}>
                    Date
                  </th>
                  <th scope="col" className={TH_RIGHT}>
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {quotes.map((quote) => (
                  <tr key={quote.id}>
                    <td className="px-4 py-3">
                      {quote.supplierId && canSeeSuppliers ? (
                        <TextLink href={routes.supplier(quote.supplierId)}>{quote.supplierName}</TextLink>
                      ) : (
                        <span className="font-medium text-slate-900">{quote.supplierName}</span>
                      )}
                      {lowest && compareAmounts(quote.amount, lowest) === 0 ? (
                        <Badge tone="neutral" className="ml-2">
                          Lowest
                        </Badge>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-slate-600">{quote.reference}</td>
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

  async function save() {
    setAttempted(true);

    if (!user || Object.keys(errors).length > 0) {
      return;
    }

    const quotations = quotationsFromDraft(market.quotations);

    const failed = await savePurchaseRequest(
      pr,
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

    if (failed) {
      toast.error("Not saved", failed);
      return;
    }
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
            <p className="text-[13px] text-slate-500">Scope of work</p>
            <Prose text={pr.tor.scope} className="mt-1" />
          </div>
          <div>
            <p className="text-[13px] text-slate-500">Technical specifications</p>
            <Prose text={pr.tor.specifications} className="mt-1" />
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

  async function save() {
    if (!user) {
      return;
    }

    const failed = await savePurchaseRequest(
      pr,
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

    if (failed) {
      toast.error("Not saved", failed);
      return;
    }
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
// Next step and linked records
// ---------------------------------------------------------------------------

/** What happens next on the request: review actions, the CAF, and opening the procurement activity. */
export function PrNextStepCard({
  pr,
  caf,
  activity,
  canOpen,
  onOpen,
}: {
  pr: PurchaseRequest;
  caf: CafInfo;
  activity?: ProcurementActivity;
  canOpen: boolean;
  onOpen: () => string | void | Promise<string | void>;
}) {
  const [confirming, setConfirming] = useState(false);
  const { can } = useSession();
  const next = prNextStep(pr, caf, activity);
  const openable = pr.status === "approved" && !activity && canOpen;
  const after: NextStepItem[] = [];

  // The Budget Section acts next: take it to the CAF instead of "no action for you".
  if (pr.status === "approved" && caf.state !== "issued") {
    if (caf.state === "prepared" && caf.cafRecordId && can("budget.caf.issue")) {
      after.push({ key: "issue-caf", button: <LinkButton href={routes.caf(caf.cafRecordId)}>Open the CAF to issue it</LinkButton> });
    } else if (caf.state !== "prepared" && can("budget.caf.prepare")) {
      after.push({ key: "prepare-caf", button: <LinkButton href={routes.cafs}>Prepare CAF</LinkButton> });
    }
  }

  if (openable) {
    after.push(
      caf.state === "issued"
        ? {
            key: "open-activity",
            button: (
              <Button icon={Briefcase} onClick={() => setConfirming(true)}>
                Open procurement activity
              </Button>
            ),
          }
        : { key: "open-activity", waiting: { label: "Open procurement activity", reason: "Available once the Budget Section issues the CAF for this request." } },
    );
  }

  return (
    <Card title="Next step">
      <div className="space-y-4">
        <div className="text-sm">
          {pr.status === "approved" ? <p className="font-medium text-slate-900">{next.label}</p> : null}
          <p className={pr.status === "approved" ? "mt-0.5 text-slate-600" : "text-slate-600"}>{next.detail}</p>
        </div>

        <NextStepActions
          workflow={prWorkflow}
          record={pr}
          after={after}
          describeWaiting={(item) =>
            (item.action.code === "submit" || item.action.code === "resubmit") && item.blockedBy.includes("gate") ? (
              <ul className="list-disc space-y-0.5 pl-4">
                {prReadinessIssues(pr).map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            ) : undefined
          }
        />

        {openable && caf.state === "issued" ? <p className="text-xs text-slate-500">Opening the activity generates the system&apos;s mode recommendation and asks the BAC Chairperson for the decision.</p> : null}

        {activity ? (
          <TextLink href={routes.activity(activity.id)} arrow>
            Open procurement activity
          </TextLink>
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

function NotYet() {
  return <span className="font-normal text-slate-500">Not yet</span>;
}

/** The single "Linked records" card of a purchase request. */
export function PrLinkedRecords({ pr, caf, activity }: { pr: PurchaseRequest; caf: CafInfo; activity?: ProcurementActivity }) {
  const projectKey = pr.projectKey && SPINE_BY_KEY.has(pr.projectKey) ? pr.projectKey : undefined;

  return (
    <Card title="Linked records">
      {projectKey ? (
        <TraceabilityChain projectKey={projectKey} variant="list" />
      ) : (
        <ul className="divide-y divide-slate-100">
          {pr.proposalNo ? <RelatedLink label="Project proposal" reference={pr.proposalNo} href={pr.proposalId ? routes.proposal(pr.proposalId) : undefined} /> : null}
          <RelatedLink label="Final PPMP item" reference={pr.ppmpItemRef} href={routes.finalPpmp} />
          <RelatedLink label="Final APP item" reference={pr.appItemRef || pr.appItemId.toUpperCase()} href={routes.finalApp} />
          <RelatedLink label="CAF" reference={caf.number ?? <NotYet />} href={caf.number && caf.cafRecordId ? routes.caf(caf.cafRecordId) : undefined} />
          <RelatedLink label="Procurement activity" reference={activity?.referenceNo ?? <NotYet />} href={activity ? routes.activity(activity.id) : undefined} />
        </ul>
      )}
    </Card>
  );
}
