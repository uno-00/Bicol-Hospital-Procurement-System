"use client";

import { useState, type ReactNode } from "react";
import { useParams } from "next/navigation";
import { Building2, CalendarRange, FileText, Hash, Lock, Pencil, UserRound, Wallet } from "lucide-react";
import { AccessDenied, RequirePermission } from "@/components/access/guards";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DescriptionList, Money } from "@/components/ui/data-display";
import { Alert, ProgressBar } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { DocumentList } from "@/components/workflow/documents";
import { TraceabilityChain } from "@/components/workflow/lifecycle";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { PROPOSAL_VIEW, SECTION_PERMISSIONS } from "@/features/planning/permissions";
import { DetailsForm, HgdgForm, ItemsForm, MarketForm, TorForm, WfpForm } from "@/features/planning/proposal-forms";
import { CompletenessChecklist, HgdgView, LineItemsTable, MarketView, sectionState, TorView, WfpView, YearAmountsList } from "@/features/planning/proposal-views";
import { patchPlanningRecord } from "@/features/planning/store-ops";
import { FyBadge, NotFoundCard, PlanningStatusCard, RecordLink } from "@/features/planning/ui";
import { formatDate, formatDateTime } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { useCollection, useRecord } from "@/mock/hooks";
import {
  appLabel,
  EXPENSE_CLASS_LABELS,
  fyAmount,
  latestDecisions,
  ppmpLabel,
  PRIORITY_META,
  proposalCompleteness,
  QUARTER_LABELS,
  quotationReferenceDate,
  type CompletenessItem,
  type CompletenessKey,
} from "@/mock/modules/planning/logic";
import type { BudgetCall, IndicativeApp, IndicativePpmp, Proposal, RankingRound } from "@/mock/modules/planning/types";
import { proposalWorkflow } from "@/mock/modules/planning/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { documentRef } from "@/mock/seed-helpers";
import { actorOf, useSession } from "@/mock/session";

type TabId = "overview" | "amounts" | "hgdg" | "marketScoping" | "tor" | "wfp" | "documents" | "history";
type EditKey = "details" | "amounts" | "hgdg" | "marketScoping" | "tor" | "wfp";

const TAB_FOR: Record<CompletenessKey, TabId> = { details: "overview", amounts: "amounts", hgdg: "hgdg", marketScoping: "marketScoping", tor: "tor", wfp: "wfp" };

const DOCUMENT_KINDS = ["Project proposal", "HGDG checklist", "Market scoping", "Terms of Reference", "Work and Financial Plan", "Supporting document"];

function SectionPanel({ title, description, item, canEdit, onEdit, children }: { title: string; description?: string; item?: CompletenessItem; canEdit: boolean; onEdit: () => void; children: ReactNode }) {
  const state = item ? sectionState(item) : null;

  return (
    <Card
      title={title}
      description={description}
      actions={
        <>
          {state ? <StatusBadge label={state.label} tone={state.tone} /> : null}
          {canEdit ? (
            <Button size="sm" variant="secondary" icon={Pencil} onClick={onEdit}>
              Edit
            </Button>
          ) : null}
        </>
      }
    >
      {item && !item.complete ? (
        <Alert tone="warning" className="mb-5">
          {item.hint}
        </Alert>
      ) : null}
      {children}
    </Card>
  );
}

function ProposalContent() {
  const params = useParams<{ id: string }>();
  const { user, can } = useSession();
  const proposal = useRecord<Proposal>("proposals", params.id);
  const calls = useCollection<BudgetCall>("budgetCalls");
  const ppmps = useCollection<IndicativePpmp>("indicativePpmps");
  const rounds = useCollection<RankingRound>("rankingRounds");
  const apps = useCollection<IndicativeApp>("indicativeApps");
  const [tab, setTab] = useState<TabId>("overview");
  const [editing, setEditing] = useState<EditKey | null>(null);

  if (!user) {
    return null;
  }

  if (!proposal) {
    return <NotFoundCard title="Proposal not found" description="There is no project proposal with this reference." href={routes.proposals} label="Back to proposals" icon={FileText} />;
  }

  if (!canSeeOffice(user, proposal.officeId)) {
    return <AccessDenied title="This proposal is outside your office scope" />;
  }

  const record = proposal;
  const sessionUser = user;
  const call = calls.find((item) => item.id === proposal.budgetCallId);
  const completeness = proposalCompleteness(proposal);
  const byKey = new Map(completeness.map((item) => [item.key, item]));
  const completeCount = completeness.filter((item) => item.complete).length;
  const openForEdits = (proposal.status === "draft" || proposal.status === "returned") && can("planning.proposal.update");
  const canEdit = (key: EditKey) => openForEdits && can(SECTION_PERMISSIONS[key]);
  const amount = fyAmount(proposal);
  const lastReturn = [...proposal.history].reverse().find((entry) => entry.actionCode === "return");
  const ppmpHits = ppmps.filter((item) => item.status !== "superseded" && item.lines.some((line) => line.proposalId === proposal.id)).sort((a, b) => (a.scope === b.scope ? b.version - a.version : a.scope === "division" ? -1 : 1));
  const roundHits = rounds.filter((round) => round.entries.some((entry) => entry.proposalId === proposal.id));
  const appHits = apps.filter((app) => app.items.some((item) => item.proposalId === proposal.id)).sort((a, b) => b.version - a.version);
  const decision = latestDecisions(rounds, proposal.fiscalYear).get(proposal.id);

  function changeTab(id: string) {
    setTab(id as TabId);
    setEditing(null);
  }

  function edit(key: EditKey) {
    setTab(key === "details" ? "overview" : key);
    setEditing(key);
  }

  const tabs = [
    { id: "overview", label: "Overview" },
    { id: "amounts", label: "Items & amounts" },
    { id: "hgdg", label: "HGDG" },
    { id: "marketScoping", label: "Market scoping" },
    { id: "tor", label: "TOR" },
    { id: "wfp", label: "WFP" },
    { id: "documents", label: "Documents", count: proposal.documents.length },
    { id: "history", label: "History" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={proposal.title}
        breadcrumbs={[{ label: "Planning" }, { label: "Project Proposals", href: routes.proposals }, { label: proposal.number }]}
        badges={
          <>
            <WorkflowStatusBadge workflow={proposalWorkflow} status={proposal.status} size="md" />
            <FyBadge fy={proposal.fiscalYear} />
            {proposal.requiresMyca ? <Badge tone="violet">MYCA</Badge> : null}
            {proposal.deferredTo ? <Badge tone="warning">Deferred to FY {proposal.deferredTo}</Badge> : null}
          </>
        }
        meta={
          <>
            <MetaItem icon={Hash}>{proposal.number}</MetaItem>
            <MetaItem icon={Building2}>{officeName(proposal.officeId)}</MetaItem>
            <MetaItem icon={UserRound}>{proposal.proponentName}</MetaItem>
            <MetaItem icon={Wallet}>
              Estimate <Money value={proposal.estimatedAmount} className="font-medium text-slate-800" />
            </MetaItem>
          </>
        }
        actions={
          call ? (
            <LinkButton href={routes.budgetCall(call.id)} variant="secondary" icon={CalendarRange}>
              {call.number}
            </LinkButton>
          ) : undefined
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Tabs tabs={tabs} value={tab} onChange={changeTab} />

          {tab === "overview" ? (
            editing === "details" ? (
              <DetailsForm proposal={proposal} onClose={() => setEditing(null)} />
            ) : (
              <SectionPanel title="Project details" item={byKey.get("details")} canEdit={canEdit("details")} onEdit={() => edit("details")}>
                <div className="space-y-5">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Objective</p>
                    <p className="mt-1 text-sm text-slate-800">{proposal.objective}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Justification</p>
                    <p className="mt-1 text-sm text-slate-800">{proposal.justification}</p>
                  </div>
                  <DescriptionList
                    columns={3}
                    items={[
                      { label: "Requesting office", value: officeName(proposal.officeId) },
                      { label: "Proponent", value: proposal.proponentName },
                      { label: "Category", value: proposal.category },
                      { label: "Expense class", value: EXPENSE_CLASS_LABELS[proposal.expenseClass] },
                      { label: "Target quarter", value: QUARTER_LABELS[proposal.targetQuarter] },
                      { label: "Proponent's priority", value: <Badge tone={PRIORITY_META[proposal.priority].tone}>{PRIORITY_META[proposal.priority].label}</Badge> },
                    ]}
                  />
                </div>
              </SectionPanel>
            )
          ) : null}

          {tab === "amounts" ? (
            editing === "amounts" ? (
              <ItemsForm proposal={proposal} onClose={() => setEditing(null)} />
            ) : (
              <SectionPanel title="Items and amounts" item={byKey.get("amounts")} canEdit={canEdit("amounts")} onEdit={() => edit("amounts")}>
                <div className="space-y-5">
                  <LineItemsTable proposal={proposal} />
                  <div>
                    <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">Amount per fiscal year</p>
                    <YearAmountsList yearAmounts={proposal.yearAmounts} fiscalYear={proposal.fiscalYear} total={proposal.estimatedAmount} />
                    {proposal.requiresMyca ? <p className="mt-2 text-xs text-slate-500">Flagged for a Multi-Year Contractual Authority. The MYCA request is handled under BAC Administration.</p> : null}
                  </div>
                </div>
              </SectionPanel>
            )
          ) : null}

          {tab === "hgdg" ? (
            editing === "hgdg" ? (
              <HgdgForm proposal={proposal} onClose={() => setEditing(null)} />
            ) : (
              <SectionPanel title="HGDG design checklist" description="Harmonized Gender and Development Guidelines." item={byKey.get("hgdg")} canEdit={canEdit("hgdg")} onEdit={() => edit("hgdg")}>
                <HgdgView section={proposal.sections.hgdg} />
              </SectionPanel>
            )
          ) : null}

          {tab === "marketScoping" ? (
            editing === "marketScoping" ? (
              <MarketForm proposal={proposal} onClose={() => setEditing(null)} />
            ) : (
              <SectionPanel title="Market scoping" description="Indicative quotations used to set the estimate." item={byKey.get("marketScoping")} canEdit={canEdit("marketScoping")} onEdit={() => edit("marketScoping")}>
                <MarketView section={proposal.sections.marketScoping} estimate={proposal.estimatedAmount} referenceDate={quotationReferenceDate(proposal)} />
              </SectionPanel>
            )
          ) : null}

          {tab === "tor" ? (
            editing === "tor" ? (
              <TorForm proposal={proposal} onClose={() => setEditing(null)} />
            ) : (
              <SectionPanel title="Terms of Reference" item={byKey.get("tor")} canEdit={canEdit("tor")} onEdit={() => edit("tor")}>
                <TorView section={proposal.sections.tor} />
              </SectionPanel>
            )
          ) : null}

          {tab === "wfp" ? (
            editing === "wfp" ? (
              <WfpForm proposal={proposal} onClose={() => setEditing(null)} />
            ) : (
              <SectionPanel title="Work and Financial Plan" description={`Quarterly obligations for FY ${proposal.fiscalYear}.`} item={byKey.get("wfp")} canEdit={canEdit("wfp")} onEdit={() => edit("wfp")}>
                <WfpView section={proposal.sections.wfp} fiscalYear={proposal.fiscalYear} fiscalYearAmount={amount} />
              </SectionPanel>
            )
          ) : null}

          {tab === "documents" ? (
            <Card title="Documents" description="Proposal, HGDG checklist, quotations, TOR, WFP and supporting documents. Approved versions are never overwritten.">
              <DocumentList
                documents={proposal.documents}
                canUpload={can("document.version.upload")}
                kinds={DOCUMENT_KINDS}
                onUpload={(file, kind) =>
                  patchPlanningRecord<Proposal>(
                    "proposals",
                    record.id,
                    (current) => ({
                      documents: [...current.documents, documentRef(newId("doc"), file.name, kind, nowIso(), sessionUser.name, { fileType: file.fileType, sizeKb: file.sizeKb, status: "pending_review" })],
                    }),
                    actorOf(sessionUser),
                    `Uploaded ${file.name} to ${record.number}`,
                    { historyAction: `Uploaded document: ${file.name}` },
                  )
                }
              />
            </Card>
          ) : null}

          {tab === "history" ? (
            <div className="space-y-6">
              <Card title="Proposal history">
                <HistoryTimeline history={proposal.history} workflow={proposalWorkflow} />
              </Card>
              {can("audit.trail.view") ? (
                <Card title="Audit events (this session)">
                  <AuditTrailPanel entityType="proposals" entityId={proposal.id} />
                </Card>
              ) : null}
            </div>
          ) : null}

          {proposal.spineKey ? (
            <Card title="Traceability" description="Linked records from this proposal to the contract.">
              <TraceabilityChain projectKey={proposal.spineKey} />
            </Card>
          ) : null}
        </div>

        <div className="space-y-6">
          <PlanningStatusCard workflow={proposalWorkflow} record={proposal}>
            {proposal.status === "returned" && lastReturn ? (
              <Alert tone="warning" title="Returned for correction">
                <p>“{lastReturn.reason}”</p>
                <p className="mt-1 text-xs">
                  {lastReturn.actorName}, {formatDateTime(lastReturn.at)}
                </p>
              </Alert>
            ) : null}
            {(proposal.status === "draft" || proposal.status === "returned") && call && call.status !== "open" ? (
              <Alert tone="danger" icon={Lock} title="Budget Call closed">
                {call.title} closed on {formatDate(call.closesOn)}. This proposal can no longer be submitted.
              </Alert>
            ) : null}
            {proposal.status === "draft" || proposal.status === "returned" ? <ProgressBar value={completeCount} max={completeness.length} tone={completeCount === completeness.length ? "success" : "warning"} label={`${completeCount} of ${completeness.length} parts complete`} /> : null}
          </PlanningStatusCard>

          <Card title="Submission checklist" description="Every part must be complete before the proposal can be submitted.">
            <CompletenessChecklist items={completeness} onSelect={(key) => changeTab(TAB_FOR[key])} />
          </Card>

          <Card title="Key facts">
            <DescriptionList
              columns={1}
              items={[
                { label: "Estimated cost", value: <Money value={proposal.estimatedAmount} className="font-semibold" /> },
                { label: `FY ${proposal.fiscalYear} amount`, value: <Money value={amount} />, hint: proposal.yearAmounts.length > 1 ? `${proposal.yearAmounts.length} fiscal years` : undefined },
                { label: "Budget Call", value: call ? <RecordLink href={routes.budgetCall(call.id)}>{call.title}</RecordLink> : "—" },
                { label: "Submitted", value: formatDateTime(proposal.submittedAt) },
                { label: "Endorsed", value: formatDateTime(proposal.endorsedAt) },
                { label: "Approved", value: formatDateTime(proposal.approvedAt) },
              ]}
            />
          </Card>

          {proposal.status === "approved" ? (
            <Card title="Planning trail" description="Where this approved proposal went next.">
              <ul className="space-y-3 text-sm">
                <li>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Indicative PPMP</p>
                  {ppmpHits.length > 0 ? (
                    ppmpHits.map((item) => (
                      <p key={item.id}>
                        <RecordLink href={routes.indicativePpmpDetail(item.id)}>{ppmpLabel(item)}</RecordLink> <span className="text-xs text-slate-500">({item.status})</span>
                      </p>
                    ))
                  ) : (
                    <p className="text-slate-500">Not in an Indicative PPMP yet.</p>
                  )}
                </li>
                <li>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Ranking and HoPE selection</p>
                  {roundHits.length > 0 ? (
                    roundHits.map((round) => {
                      const entry = round.entries.find((item) => item.proposalId === proposal.id);

                      return (
                        <p key={round.id}>
                          <RecordLink href={routes.rankingRound(round.id)}>{round.number}</RecordLink>
                          <span className="text-xs text-slate-500">
                            {entry?.rank ? ` · rank ${entry.rank}` : ""}
                            {entry?.decision ? ` · ${entry.decision === "selected" ? "selected" : "not selected"}` : round.status === "scoring" || round.status === "draft" ? " · being ranked" : ""}
                          </span>
                        </p>
                      );
                    })
                  ) : (
                    <p className="text-slate-500">Not ranked yet.</p>
                  )}
                  {decision ? <p className="mt-1 text-xs text-slate-500">Latest HoPE decision: {decision.decision === "selected" ? "selected" : "not selected"} ({decision.roundNumber}).</p> : null}
                </li>
                <li>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Indicative APP</p>
                  {appHits.length > 0 ? (
                    appHits.map((app) => (
                      <p key={app.id}>
                        <RecordLink href={routes.indicativeAppDetail(app.id)}>{appLabel(app)}</RecordLink> <span className="text-xs text-slate-500">({app.status})</span>
                      </p>
                    ))
                  ) : (
                    <p className="text-slate-500">Not in an Indicative APP.</p>
                  )}
                </li>
              </ul>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default function ProposalPage() {
  return (
    <RequirePermission anyOf={PROPOSAL_VIEW}>
      <ProposalContent />
    </RequirePermission>
  );
}
