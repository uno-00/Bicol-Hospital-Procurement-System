"use client";

import Link from "next/link";
import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, BadgeCheck, Building2, CalendarDays, Hash, PencilLine, Printer, RotateCcw, Route, Wallet } from "lucide-react";
import { AccessDenied, RequirePermission } from "@/components/access/guards";
import { Badge, MockBadge, StatusBadge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DescriptionList, Money } from "@/components/ui/data-display";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { DocumentList } from "@/components/workflow/documents";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { LifecycleStepper, TraceabilityChain } from "@/components/workflow/lifecycle";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { amountInWords } from "@/features/budget/amount-words";
import { EditCafModal } from "@/features/budget/caf-modals";
import { afterCafIssued, afterCafSuperseded, releaseCommitment } from "@/features/budget/effects";
import { activityEnded, activityForCaf, type ActivityLite } from "@/features/budget/external";
import { CAF_VIEW_PERMISSIONS } from "@/features/budget/permissions";
import { BudgetStatusCard } from "@/features/budget/status-card";
import { AmountLockedBadge, BalanceBar, BalanceFigures, FundClassBadge, LedgerTypeBadge, PendingNote, PendingValue, RelatedLink } from "@/features/budget/ui";
import { useBudgetData } from "@/features/budget/use-budget";
import { compareAmounts, subtractAmounts } from "@/lib/decimal";
import { formatDateTime, formatMoney } from "@/lib/format";
import { newId, nowIso, updateRecord } from "@/mock/actions";
import { useCollection } from "@/mock/hooks";
import { balanceFor, committedForCaf, maxAmount, reservedForPr } from "@/mock/modules/budget/balances";
import { allocationHref } from "@/mock/modules/budget/links";
import { findAppItem, findPpmpItem } from "@/mock/modules/budget/selectors";
import type { Caf } from "@/mock/modules/budget/types";
import { cafWorkflow } from "@/mock/modules/budget/workflows";
import { canSeeOffice, officeName, userName } from "@/mock/people";
import { documentRef } from "@/mock/seed-helpers";
import { actorOf, useSession } from "@/mock/session";
import { SPINE_BY_KEY, STAGES, type ActivityStage } from "@/mock/spine";

const DOCUMENT_KINDS = ["Signed CAF (scanned)", "Funding validation evidence", "Supporting document"];

type LineageStep = { label: string; reference: string; detail: string; href?: string };

/** PR → Final PPMP item → Final APP item → allocation, each linked when the user may open it. */
function Lineage({ steps }: { steps: LineageStep[] }) {
  return (
    <ol className="flex flex-wrap items-stretch gap-2" aria-label="Funding lineage">
      {steps.map((step, index) => (
        <li key={step.label} className="flex items-center gap-2">
          <div className="flex h-full min-w-44 max-w-64 flex-col rounded-lg border border-slate-200 bg-white px-3 py-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{step.label}</span>
            {step.href ? (
              <Link href={step.href} className="mt-0.5 font-mono text-sm font-medium text-brand-700 hover:underline">
                {step.reference}
              </Link>
            ) : (
              <span className="mt-0.5 font-mono text-sm font-medium text-slate-900">{step.reference}</span>
            )}
            <span className="mt-0.5 text-xs text-slate-500">{step.detail}</span>
          </div>
          {index < steps.length - 1 ? <ArrowRight className="size-4 shrink-0 text-slate-300" aria-hidden /> : null}
        </li>
      ))}
    </ol>
  );
}

function CafDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user, can, canAny } = useSession();
  const toast = useToast();
  const { funds, allocations, ledger, finalPpmps, finalApps, cafs } = useBudgetData();
  const activities = useCollection<ActivityLite>("procurementActivities");
  const [tab, setTab] = useState("certificate");
  const [editing, setEditing] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const caf = cafs.find((candidate) => candidate.id === id);

  if (!user) {
    return null;
  }

  if (!caf) {
    return (
      <EmptyState
        icon={BadgeCheck}
        title="CAF not found"
        description="The certificate may have been removed, or the link is incorrect. Check the reference or go back to the list."
        action={
          <LinkButton href={routes.cafs} variant="secondary" icon={ArrowLeft}>
            Back to CAFs
          </LinkButton>
        }
      />
    );
  }

  if (!canSeeOffice(user, caf.officeId)) {
    return <AccessDenied title="This CAF is outside your office scope" />;
  }

  const current = caf;
  const sessionUser = user;
  const fund = funds.find((candidate) => candidate.id === caf.fundId);
  const allocation = allocations.find((candidate) => candidate.id === caf.allocationId);
  const planLine = findPpmpItem(finalPpmps, caf.ppmpItemId);
  const appLine = findAppItem(finalApps, caf.appItemId);
  const replacement = cafs.find((candidate) => candidate.id === caf.supersededById);
  const original = cafs.find((candidate) => candidate.id === caf.supersedesId);
  const entries = ledger.filter((entry) => entry.prId === caf.prId).sort((a, b) => a.postedAt.localeCompare(b.postedAt));
  const balance = balanceFor(allocations, ledger, caf.fiscalYear, caf.divisionId, caf.fundId);
  const held = maxAmount(reservedForPr(ledger, caf.prId, caf.fundId), "0.00");
  const committed = committedForCaf(ledger, caf.id);
  const needed = subtractAmounts(caf.amount, held);
  const sufficient = compareAmounts(needed, balance.available) <= 0;
  const activity = activityForCaf(activities, caf);
  const spine = caf.projectKey ? SPINE_BY_KEY.get(caf.projectKey) : undefined;
  const stage = (activity?.status ?? (spine?.stage === "caf_pending" && caf.status === "issued" ? "caf_issued" : spine?.stage)) as ActivityStage | undefined;
  const ended = activityEnded(activity);
  const releasable = caf.status === "issued" && !caf.commitmentReleasedAt && compareAmounts(committed, "0") > 0 && ended;
  const canEdit = caf.status === "prepared" && can("budget.caf.prepare");
  const canPrint = can("budget.caf.print") && caf.number !== null && caf.status !== "prepared";
  const supersessionReason = caf.supersessionReason ?? [...caf.history].reverse().find((entry) => entry.actionCode === "supersede")?.reason;

  function handleDone(toStatus: string) {
    const actor = actorOf(sessionUser);

    if (toStatus === "issued") {
      afterCafIssued(current.id, actor);
      toast.info("Commitment posted", `${formatMoney(current.amount)} moved from reserved to committed on ${fund?.title ?? "the fund"}.`);
    }

    if (toStatus === "superseded") {
      const replacementId = afterCafSuperseded(current.id, actor);

      if (replacementId) {
        toast.info("Replacement prepared", "Review the replacement CAF, then issue it to certify the amount again.");
        router.push(routes.caf(replacementId));
      }
    }
  }

  function uploadDocument(file: { name: string; sizeKb: number; fileType: "pdf" | "docx" | "xlsx" | "jpg" | "png" }, kind: string) {
    const document = documentRef(newId("doc"), file.name, kind, nowIso(), sessionUser.name, { fileType: file.fileType, sizeKb: file.sizeKb, status: "pending_review" });

    updateRecord<Caf>("cafs", current.id, (record) => ({ documents: [...record.documents, document] }), actorOf(sessionUser), `Uploaded ${file.name} to ${current.number ?? current.prNo}`, {
      historyAction: `Uploaded document: ${file.name}`,
    });
  }

  const lineage: LineageStep[] = [
    {
      label: "Purchase Request",
      reference: caf.prNo,
      detail: `${officeName(caf.officeId, true)} · ${caf.requestedByName}`,
      href: can("procurement.pr.view") ? routes.purchaseRequest(caf.prId) : undefined,
    },
    {
      label: "Final PPMP item",
      reference: caf.ppmpItemId ? caf.ppmpItemId.toUpperCase() : "—",
      detail: planLine ? `${planLine.ppmp.number} · ${formatMoney(planLine.item.amount)}` : "Not found in the Final PPMPs",
      href: planLine && canAny(["planning.ppmp.view", "budget.final_ppmp.manage", "budget.final_ppmp.approve"]) ? routes.finalPpmpDetail(planLine.ppmp.id) : undefined,
    },
    {
      label: "Final APP item",
      reference: caf.appItemId ? caf.appItemId.toUpperCase() : "—",
      detail: appLine ? `${appLine.app.number} · ${appLine.item.quarter} · ${appLine.item.modeLabel}` : "Not found in the Final APP",
      href: appLine && can("planning.app.view") ? routes.finalAppDetail(appLine.app.id) : undefined,
    },
    {
      label: "Allocation",
      reference: allocation?.number ?? "—",
      detail: `${officeName(caf.divisionId, true)} · ${fund?.classCode ?? "fund"} line`,
      href: allocation && can("budget.allocation.view") ? allocationHref(allocation.id) : undefined,
    },
  ];

  const tabs = [
    { id: "certificate", label: "Certificate" },
    { id: "ledger", label: "Ledger entries", count: entries.length },
    { id: "documents", label: "Documents", count: caf.documents.length },
    { id: "history", label: "History", count: caf.history.length },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={caf.title}
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Budget" }, { label: "CAF", href: routes.cafs }, { label: caf.number ?? caf.prNo }]}
        badges={
          <>
            <WorkflowStatusBadge workflow={cafWorkflow} status={caf.status} size="md" />
            {caf.amountLocked ? <AmountLockedBadge /> : null}
            {caf.commitmentReleasedAt ? <Badge tone="neutral">Commitment released</Badge> : null}
            {caf.supersedesId ? <Badge tone="violet">Replacement</Badge> : null}
          </>
        }
        meta={
          <>
            <MetaItem icon={Hash}>{caf.number ?? "Number assigned on issue"}</MetaItem>
            <MetaItem icon={Route}>{caf.prNo}</MetaItem>
            <MetaItem icon={Building2}>{officeName(caf.officeId)}</MetaItem>
            <MetaItem icon={Wallet}>
              <Money value={caf.amount} className="font-medium text-slate-800" />
            </MetaItem>
            <MetaItem icon={CalendarDays}>{caf.issuedAt ? `Issued ${formatDateTime(caf.issuedAt)}` : `Prepared ${formatDateTime(caf.preparedAt)}`}</MetaItem>
          </>
        }
        actions={
          <>
            {canEdit ? (
              <Button variant="secondary" icon={PencilLine} onClick={() => setEditing(true)}>
                Edit details
              </Button>
            ) : null}
            {canPrint ? (
              <LinkButton href={routes.cafPrint(caf.id)} variant="secondary" icon={Printer}>
                Print certificate
              </LinkButton>
            ) : null}
          </>
        }
      />

      {caf.status === "prepared" ? (
        <Alert tone={sufficient ? "info" : "warning"} title={sufficient ? "Awaiting issue" : "Balance not enough to issue"}>
          {sufficient
            ? "Issuing assigns the next CAF number, locks the certified amount and converts the reservation into a commitment. The Budget Officer confirms their identity to issue."
            : `${officeName(caf.divisionId, true)} has ${formatMoney(balance.available)} available on ${fund?.title ?? "this fund"}; ${formatMoney(needed)} more is needed. An allocation augmentation must be confirmed first.`}
        </Alert>
      ) : null}
      {caf.status === "superseded" ? (
        <Alert tone="neutral" title={`Superseded${replacement?.number ? ` by ${replacement.number}` : ""}`}>
          {supersessionReason ? <p>“{supersessionReason}”</p> : null}
          <p className="mt-1">
            This certificate is kept unchanged for the record.{" "}
            {replacement ? (
              <Link href={routes.caf(replacement.id)} className="font-medium text-brand-700 hover:underline">
                Open the replacement {replacement.number ?? "(awaiting issue)"}
              </Link>
            ) : null}
          </p>
        </Alert>
      ) : null}
      {original ? (
        <Alert tone="violet" title={`Replaces ${original.number ?? "a superseded CAF"}`}>
          Prepared through the supersession of{" "}
          <Link href={routes.caf(original.id)} className="font-medium text-brand-700 hover:underline">
            {original.number}
          </Link>
          . The funding details were carried over for review.
        </Alert>
      ) : null}
      {caf.commitmentReleasedAt ? (
        <Alert tone="neutral" title="Commitment released">
          The committed amount was returned to the available balance on {formatDateTime(caf.commitmentReleasedAt)}. The certificate stays issued and unchanged for the record; any new procurement needs a fresh CAF.
        </Alert>
      ) : null}

      <Card title="Funding lineage" description="Where the certified amount comes from, from the Purchase Request back to the division allocation." icon={Route}>
        <div className="overflow-x-auto pb-1 scroll-thin">
          <Lineage steps={lineage} />
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Tabs tabs={tabs} value={tab} onChange={setTab} />

          {tab === "certificate" ? (
            <Card title="Certificate details">
              <div className="space-y-5">
                <DescriptionList
                  items={[
                    {
                      label: "CAF number",
                      value: (
                        <span className="inline-flex flex-wrap items-center gap-2">
                          <span className="font-mono">{caf.number ?? "Assigned on issue"}</span> <PendingValue question="question B1" />
                        </span>
                      ),
                    },
                    { label: "Date issued", value: caf.issuedAt ? formatDateTime(caf.issuedAt) : "Not yet issued" },
                    {
                      label: "Amount certified",
                      value: (
                        <span className="inline-flex flex-wrap items-center gap-2">
                          <span className="font-semibold">{formatMoney(caf.amount)}</span>
                          {caf.amountLocked ? <AmountLockedBadge /> : <span className="text-xs text-slate-500">Editable until issue</span>}
                        </span>
                      ),
                      hint: amountInWords(caf.amount),
                      span: 2,
                    },
                    {
                      label: "Fund",
                      value: (
                        <span className="inline-flex flex-wrap items-center gap-2">
                          <FundClassBadge code={fund?.classCode} /> {fund?.title ?? "—"}
                        </span>
                      ),
                    },
                    { label: "Allotment reference", value: <span className="font-mono text-xs">{fund?.allotmentRef ?? "—"}</span> },
                    {
                      label: "Object of expenditure",
                      value: (
                        <span className="inline-flex flex-wrap items-center gap-2">
                          {caf.objectOfExpenditure} <PendingValue question="question B3" />
                        </span>
                      ),
                      span: 2,
                    },
                    { label: "Purpose", value: caf.purpose, span: 2 },
                    { label: "Requested by", value: `${caf.requestedByName} · ${officeName(caf.officeId, true)}` },
                    { label: "Prepared by", value: `${caf.preparedByName}, ${formatDateTime(caf.preparedAt)}` },
                    { label: "Issued by", value: caf.issuedById ? userName(caf.issuedById) : "Not yet issued" },
                    { label: "Division", value: officeName(caf.divisionId) },
                  ]}
                />
                <p className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-4 text-xs text-slate-600">
                  <MockBadge>Recorded by staff</MockBadge>
                  BPMS assigns the number and locks the amount on issue. The Budget Officer signs the printed certificate; the scanned signed copy is kept under Documents.
                </p>
              </div>
            </Card>
          ) : null}

          {tab === "ledger" ? (
            <Card title={`Ledger entries for ${caf.prNo}`} description="Reservation on PR approval, commitment on issue, and any reversal or release." padded={false}>
              {entries.length === 0 ? (
                <EmptyState title="No ledger entries yet" compact />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {entries.map((entry) => (
                    <li key={entry.id} className="flex flex-wrap items-start gap-x-4 gap-y-1.5 px-5 py-3">
                      <div className="w-36 shrink-0">
                        <p className="font-mono text-xs font-medium text-slate-900">{entry.entryNo}</p>
                        <p className="text-xs text-slate-500">{formatDateTime(entry.postedAt)}</p>
                      </div>
                      <LedgerTypeBadge type={entry.type} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-slate-700">{entry.description}</p>
                        <p className="text-xs text-slate-500">
                          {entry.cafNo ? `${entry.cafNo} · ` : ""}
                          {entry.postedByName}
                        </p>
                      </div>
                      <Money value={entry.amount} className="shrink-0 text-sm font-medium text-slate-900" />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          ) : null}

          {tab === "documents" ? (
            <Card title="Documents" description="Funding validation evidence and the signed, scanned certificate.">
              <DocumentList
                documents={caf.documents}
                canUpload={caf.status !== "superseded" && (can("budget.caf.prepare") || can("budget.caf.issue") || can("document.version.upload"))}
                kinds={DOCUMENT_KINDS}
                onUpload={uploadDocument}
                emptyText="No documents attached yet."
              />
            </Card>
          ) : null}

          {tab === "history" ? (
            <div className="space-y-6">
              <Card title="CAF history">
                <HistoryTimeline history={caf.history} workflow={cafWorkflow} />
              </Card>
              {can("audit.trail.view") ? (
                <Card title="Audit events">
                  <AuditTrailPanel entityType="cafs" entityId={caf.id} />
                </Card>
              ) : null}
            </div>
          ) : null}

          <Card title="Procurement context" description="The procurement this certificate funds.">
            {spine && stage ? (
              <div className="space-y-5">
                <LifecycleStepper stage={stage} interruptedAt="receiving" />
                <div className="overflow-x-auto pb-1 scroll-thin">
                  <TraceabilityChain projectKey={spine.key} />
                </div>
              </div>
            ) : activity ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-sm font-medium text-slate-900">{activity.referenceNo ?? activity.id}</p>
                  <p className="text-xs text-slate-500">{stage && STAGES[stage] ? STAGES[stage].description : "Procurement activity"}</p>
                </div>
                <div className="flex items-center gap-2">
                  {stage && STAGES[stage] ? <StatusBadge label={STAGES[stage].label} tone={STAGES[stage].tone} /> : null}
                  {can("procurement.activity.view") ? (
                    <LinkButton href={routes.activity(activity.id)} variant="secondary" size="sm" iconRight={ArrowRight}>
                      Open activity
                    </LinkButton>
                  ) : null}
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-500">No procurement activity yet. The BAC Secretariat opens one after the CAF is issued.</p>
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-6">
          <BudgetStatusCard workflow={cafWorkflow} record={caf} onDone={handleDone} />

          {releasable ? (
            <Card title="Procurement ended" icon={RotateCcw}>
              <div className="space-y-3">
                <p className="text-sm text-slate-600">
                  {activity?.referenceNo ?? "The procurement"} was {activity?.status === "cancelled" ? "cancelled" : "declared failed"}. {formatMoney(committed)} is still committed on this CAF.
                </p>
                {activity?.cancelReason ? <blockquote className="rounded-lg border-l-2 border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-700">“{activity.cancelReason}”</blockquote> : null}
                {can("budget.caf.supersede") ? (
                  <Button variant="secondary" icon={RotateCcw} onClick={() => setReleasing(true)}>
                    Release commitment
                  </Button>
                ) : (
                  <p className="text-xs text-slate-500">The Budget Officer releases the commitment back to the available balance.</p>
                )}
                <PendingNote question="question B4">Who may release a commitment after a failed or cancelled procurement is awaiting BRHMC confirmation.</PendingNote>
              </div>
            </Card>
          ) : null}

          <Card title="Funding check" description={`${officeName(caf.divisionId, true)} on ${fund?.classCode ?? "this fund"}, FY ${caf.fiscalYear}`}>
            <div className="space-y-4">
              <BalanceBar balance={balance} />
              <BalanceFigures balance={balance} compact />
              <dl className="space-y-1.5 border-t border-slate-100 pt-3 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Reserved for {caf.prNo}</dt>
                  <dd className="tabular-nums text-slate-900">{formatMoney(held)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Committed on this CAF</dt>
                  <dd className="tabular-nums text-slate-900">{formatMoney(committed)}</dd>
                </div>
                {caf.status === "prepared" ? (
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">Still needed to issue</dt>
                    <dd className={sufficient ? "tabular-nums text-emerald-700" : "tabular-nums font-semibold text-rose-700"}>{formatMoney(maxAmount(needed, "0.00"))}</dd>
                  </div>
                ) : null}
              </dl>
            </div>
          </Card>

          <Card title="Related records">
            <ul className="divide-y divide-slate-100">
              <RelatedLink label="Purchase Request" reference={caf.prNo} href={can("procurement.pr.view") ? routes.purchaseRequest(caf.prId) : undefined} />
              {activity ? <RelatedLink label="Procurement activity" reference={activity.referenceNo ?? activity.id} href={can("procurement.activity.view") ? routes.activity(activity.id) : undefined} /> : null}
              {original ? <RelatedLink label="Supersedes" reference={original.number ?? "CAF"} href={routes.caf(original.id)} /> : null}
              {replacement ? <RelatedLink label="Replaced by" reference={replacement.number ?? "Awaiting issue"} href={routes.caf(replacement.id)} /> : null}
              {can("budget.balance.view") ? <RelatedLink label="Balances" reference="Ledger" href={routes.ledger} /> : null}
            </ul>
          </Card>
        </div>
      </div>

      <EditCafModal caf={caf} open={editing} onClose={() => setEditing(false)} />

      <ConfirmDialog
        open={releasing}
        onClose={() => setReleasing(false)}
        title="Release the commitment?"
        message={`${formatMoney(committed)} returns to ${officeName(caf.divisionId, true)}'s available balance on ${fund?.title ?? "this fund"}. The CAF stays issued and unchanged for the record.`}
        confirmLabel="Release commitment"
        requireReason
        reasonLabel="Reason for release"
        onConfirm={({ reason }) => {
          const error = releaseCommitment(current.id, reason, actorOf(sessionUser));

          if (error) {
            return error;
          }

          toast.success("Commitment released", `${formatMoney(committed)} is available again to ${officeName(current.divisionId, true)}.`);
        }}
      />
    </div>
  );
}

export default function CafDetailPage() {
  return (
    <RequirePermission anyOf={CAF_VIEW_PERMISSIONS}>
      <CafDetail />
    </RequirePermission>
  );
}
