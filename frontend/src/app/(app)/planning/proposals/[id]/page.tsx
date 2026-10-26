"use client";

import { useState, type ReactNode } from "react";
import { useParams } from "next/navigation";
import { FileText, Lock, Pencil, Printer } from "lucide-react";
import { AccessDenied, RequirePermission } from "@/components/access/guards";
import { StatusBadge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DescriptionList, Money, RefCode } from "@/components/ui/data-display";
import { Alert } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { RichText } from "@/components/ui/rich-text";
import { Tabs } from "@/components/ui/tabs";
import { TextLink } from "@/components/ui/text-link";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { DocumentList } from "@/components/workflow/documents";
import { TraceabilityChain } from "@/components/workflow/lifecycle";
import { RecordLayout } from "@/components/workflow/record-layout";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { PLANNING_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { uploadProposalDocument } from "@/lib/api/planning-commands";
import { DiscussionBoard } from "@/features/planning/discussion-board";
import { ProjectProposalForm } from "@/features/planning/official-forms";
import { PROPOSAL_VIEW, SECTION_PERMISSIONS } from "@/features/planning/permissions";
import { DetailsForm, FormDetailsForm, HgdgForm, ItemsForm, MarketForm, TorForm, WfpForm } from "@/features/planning/proposal-forms";
import { CompletenessChecklist, ExpenseClassSummary, HgdgView, LineItemsTable, MarketView, sectionState, TorView, WfpView, YearAmountsList } from "@/features/planning/proposal-views";
import { patchPlanningRecord } from "@/features/planning/store-ops";
import { LinkedRecordList, LinkedRef, NotFoundCard, NotYet, PlanningStatusCard, type LinkedItem } from "@/features/planning/ui";
import { formatDate, formatDateTime } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { useCollection, useRecord } from "@/mock/hooks";
import {
  appLabel,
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
import { appWorkflow, ppmpWorkflow, proposalWorkflow } from "@/mock/modules/planning/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { documentRef } from "@/mock/seed-helpers";
import { actorOf, useSession } from "@/mock/session";
import { stateMeta } from "@/mock/workflow";

type TabId = "overview" | "form" | "amounts" | "hgdg" | "marketScoping" | "tor" | "wfp" | "documents" | "history";
type EditKey = "details" | "form" | "amounts" | "hgdg" | "marketScoping" | "tor" | "wfp";

const TAB_FOR: Record<CompletenessKey, TabId> = { details: "overview", amounts: "amounts", hgdg: "hgdg", marketScoping: "marketScoping", tor: "tor", wfp: "wfp" };

const DOCUMENT_KINDS = ["Project proposal", "HGDG checklist", "Market scoping", "Terms of Reference", "Work and Financial Plan", "Supporting document"];

function SectionPanel({ title, item, canEdit, onEdit, children }: { title: string; item?: CompletenessItem; canEdit: boolean; onEdit: () => void; children: ReactNode }) {
  const state = item ? sectionState(item) : null;

  return (
    <Card
      title={title}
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
        <Alert tone="info" className="mb-5">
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
  const inPreparation = proposal.status === "draft" || proposal.status === "returned";
  const openForEdits = inPreparation && can("planning.proposal.update");
  const canEdit = (key: EditKey) => openForEdits && can(SECTION_PERMISSIONS[key]);
  const amount = fyAmount(proposal);
  const lastReturn = [...proposal.history].reverse().find((entry) => entry.actionCode === "return");
  const ppmpHits = ppmps.filter((item) => item.status !== "superseded" && item.lines.some((line) => line.proposalId === proposal.id)).sort((a, b) => (a.scope === b.scope ? b.version - a.version : a.scope === "division" ? -1 : 1));
  const roundHits = rounds.filter((round) => round.entries.some((entry) => entry.proposalId === proposal.id));
  const appHits = apps.filter((app) => app.items.some((item) => item.proposalId === proposal.id)).sort((a, b) => b.version - a.version);
  const decision = latestDecisions(rounds, proposal.fiscalYear).get(proposal.id);
  const milestones = [
    { label: "Submitted", at: proposal.submittedAt },
    { label: "Endorsed", at: proposal.endorsedAt },
    { label: "Approved", at: proposal.approvedAt },
  ].filter((item) => item.at);

  function changeTab(id: string) {
    setTab(id as TabId);
    setEditing(null);
  }

  function edit(key: EditKey) {
    setTab(key === "details" ? "overview" : key);
    setEditing(key);
  }

  // A check on each tab whose part passes validation; it updates as the parts are edited.
  const doneOf = (key: CompletenessKey) => (inPreparation ? byKey.get(key)?.complete : undefined);
  const tabs = [
    { id: "overview", label: "Overview", done: doneOf("details") },
    { id: "form", label: "Proposal form" },
    { id: "amounts", label: "Items & amounts", done: doneOf("amounts") },
    { id: "hgdg", label: "HGDG", done: doneOf("hgdg") },
    { id: "marketScoping", label: "Market scoping", done: doneOf("marketScoping") },
    { id: "tor", label: "TOR", done: doneOf("tor") },
    { id: "wfp", label: "WFP", done: doneOf("wfp") },
    { id: "documents", label: "Documents", count: proposal.documents.length },
    { id: "history", label: "History" },
  ];

  const planningTrail: LinkedItem[] =
    proposal.status === "approved"
      ? [
          {
            label: "Indicative PPMP",
            value:
              ppmpHits.length > 0 ? (
                ppmpHits.map((item) => (
                  <LinkedRef key={item.id} href={routes.indicativePpmpDetail(item.id)} detail={stateMeta(ppmpWorkflow, item.status).label}>
                    {ppmpLabel(item)}
                  </LinkedRef>
                ))
              ) : (
                <NotYet />
              ),
          },
          {
            label: "Ranking round",
            value:
              roundHits.length > 0 ? (
                roundHits.map((round) => {
                  const entry = round.entries.find((item) => item.proposalId === proposal.id);
                  const detail = [
                    entry?.rank ? `Rank ${entry.rank}` : null,
                    entry?.decision ? (entry.decision === "selected" ? "Selected" : "Not selected") : round.status === "scoring" || round.status === "draft" ? "Being ranked" : null,
                  ]
                    .filter(Boolean)
                    .join(" · ");

                  return (
                    <LinkedRef key={round.id} href={routes.rankingRound(round.id)} detail={detail || undefined}>
                      {round.number}
                    </LinkedRef>
                  );
                })
              ) : (
                <NotYet>Not ranked yet</NotYet>
              ),
          },
          ...(decision && roundHits.length > 1 ? [{ label: "Latest HoPE decision", value: `${decision.decision === "selected" ? "Selected" : "Not selected"} (${decision.roundNumber})` }] : []),
          {
            label: "Indicative APP",
            value:
              appHits.length > 0 ? (
                appHits.map((app) => (
                  <LinkedRef key={app.id} href={routes.indicativeAppDetail(app.id)} detail={stateMeta(appWorkflow, app.status).label}>
                    {appLabel(app)}
                  </LinkedRef>
                ))
              ) : (
                <NotYet />
              ),
          },
        ]
      : [];

  const nextStep = (
    <PlanningStatusCard workflow={proposalWorkflow} record={proposal}>
      {proposal.status === "returned" && lastReturn ? (
        <Alert tone="warning" title="Returned for correction">
          <p>“{lastReturn.reason}”</p>
          <p className="mt-1 text-xs">
            {lastReturn.actorName}, {formatDateTime(lastReturn.at)}
          </p>
        </Alert>
      ) : null}
      {inPreparation && call && call.status !== "open" ? (
        <Alert tone="danger" icon={Lock} title="Budget Call closed">
          {call.title} closed on {formatDate(call.closesOn)}. This proposal can no longer be submitted.
        </Alert>
      ) : null}
      {inPreparation ? (
        <div>
          <p className="mb-1.5 text-xs font-medium tabular-nums text-slate-500">
            {completeCount} of {completeness.length} parts complete
          </p>
          <CompletenessChecklist items={completeness} onSelect={(key) => changeTab(TAB_FOR[key])} />
        </div>
      ) : null}
    </PlanningStatusCard>
  );

  const linkedRecords = (
    <>
      <DiscussionBoard proposal={proposal} />
      {planningTrail.length > 0 || proposal.spineKey ? (
        <Card title="Linked records">
          {planningTrail.length > 0 ? <LinkedRecordList items={planningTrail} /> : null}
          {proposal.spineKey ? <TraceabilityChain projectKey={proposal.spineKey} variant="list" className={planningTrail.length > 0 ? "mt-2 border-t border-slate-100 pt-2" : undefined} /> : null}
        </Card>
      ) : null}
    </>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={proposal.title}
        breadcrumbs={[{ label: "Planning" }, { label: "Project Proposals", href: routes.proposals }, { label: proposal.number }]}
        badges={<WorkflowStatusBadge workflow={proposalWorkflow} status={proposal.status} size="md" />}
        meta={
          <>
            <MetaItem>
              <RefCode>{proposal.number}</RefCode>
            </MetaItem>
            <MetaItem>FY {proposal.fiscalYear}</MetaItem>
            <MetaItem>{officeName(proposal.officeId, true)}</MetaItem>
            <MetaItem>{proposal.proponentName}</MetaItem>
            <MetaItem>
              Estimate <Money value={proposal.estimatedAmount} className="font-medium text-slate-900" />
            </MetaItem>
            {proposal.requiresMyca ? <MetaItem>MYCA</MetaItem> : null}
            {proposal.deferredTo ? <MetaItem>Deferred to FY {proposal.deferredTo}</MetaItem> : null}
            {call ? (
              <MetaItem>
                Budget Call <TextLink href={routes.budgetCall(call.id)}>{call.number}</TextLink>
              </MetaItem>
            ) : null}
          </>
        }
      />

      <RecordLayout tabs={<Tabs tabs={tabs} value={tab} onChange={changeTab} />} actions={nextStep} aside={linkedRecords}>
        {tab === "overview" ? (
          editing === "details" ? (
            <DetailsForm proposal={proposal} onClose={() => setEditing(null)} />
          ) : (
            <SectionPanel title="Project details" item={byKey.get("details")} canEdit={canEdit("details")} onEdit={() => edit("details")}>
              <DescriptionList
                columns={3}
                items={[
                  { label: "Objective", value: <RichText html={proposal.objective} />, span: 3 },
                  { label: "Justification", value: <RichText html={proposal.justification} />, span: 3 },
                  { label: "Beneficiaries", value: proposal.beneficiaries || "—", span: 3 },
                  { label: "Requesting office", value: officeName(proposal.officeId) },
                  { label: "Proponent", value: proposal.proponentName },
                  { label: "Category", value: proposal.category },
                  { label: "Expense class", value: <ExpenseClassSummary proposal={proposal} /> },
                  { label: "Target quarter", value: QUARTER_LABELS[proposal.targetQuarter] },
                  { label: "Proponent's priority", value: PRIORITY_META[proposal.priority].label },
                  ...milestones.map((item) => ({ label: item.label, value: formatDateTime(item.at) })),
                ]}
              />
            </SectionPanel>
          )
        ) : null}

        {tab === "form" ? (
          editing === "form" ? (
            <FormDetailsForm proposal={proposal} onClose={() => setEditing(null)} />
          ) : (
            <Card
              title="Project Proposal form"
              description="The proposal in the official form layout. Signatory names and designations are placeholders until BRHMC confirms them."
              actions={
                <>
                  {canEdit("form") ? (
                    <Button size="sm" variant="secondary" icon={Pencil} onClick={() => edit("form")}>
                      Edit
                    </Button>
                  ) : null}
                  <LinkButton size="sm" variant="secondary" icon={Printer} href={routes.proposalPrint(proposal.id)}>
                    Print
                  </LinkButton>
                </>
              }
            >
              <div className="overflow-x-auto">
                <ProjectProposalForm proposal={proposal} />
              </div>
            </Card>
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
                  <p className="mb-2 text-sm font-medium text-slate-900">Amount per fiscal year</p>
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
            <SectionPanel title="HGDG checklist" item={byKey.get("hgdg")} canEdit={canEdit("hgdg")} onEdit={() => edit("hgdg")}>
              <HgdgView section={proposal.sections.hgdg} projectName={proposal.title} fiscalYear={proposal.fiscalYear} fiscalYearAmount={amount} />
            </SectionPanel>
          )
        ) : null}

        {tab === "marketScoping" ? (
          editing === "marketScoping" ? (
            <MarketForm proposal={proposal} onClose={() => setEditing(null)} />
          ) : (
            <SectionPanel title="Market scoping" item={byKey.get("marketScoping")} canEdit={canEdit("marketScoping")} onEdit={() => edit("marketScoping")}>
              <MarketView section={proposal.sections.marketScoping} estimate={proposal.estimatedAmount} referenceDate={quotationReferenceDate(proposal)} proposal={proposal} />
            </SectionPanel>
          )
        ) : null}

        {tab === "tor" ? (
          editing === "tor" ? (
            <TorForm proposal={proposal} onClose={() => setEditing(null)} />
          ) : (
            <SectionPanel title="Terms of Reference" item={byKey.get("tor")} canEdit={canEdit("tor")} onEdit={() => edit("tor")}>
              <TorView section={proposal.sections.tor} projectTitle={proposal.title} />
            </SectionPanel>
          )
        ) : null}

        {tab === "wfp" ? (
          editing === "wfp" ? (
            <WfpForm proposal={proposal} onClose={() => setEditing(null)} />
          ) : (
            <SectionPanel title={`Work and Financial Plan, FY ${proposal.fiscalYear}`} item={byKey.get("wfp")} canEdit={canEdit("wfp")} onEdit={() => edit("wfp")}>
              <WfpView section={proposal.sections.wfp} fiscalYear={proposal.fiscalYear} fiscalYearAmount={amount} proposal={proposal} />
            </SectionPanel>
          )
        ) : null}

        {tab === "documents" ? (
          <Card title="Documents" description="Approved versions are never overwritten.">
            <DocumentList
              documents={proposal.documents}
              canUpload={can("document.version.upload")}
              kinds={DOCUMENT_KINDS}
              onUpload={async (file, kind) => {
                if (PLANNING_FROM_API) {
                  if (!file.file) return "Choose the file again.";

                  const outcome = await uploadProposalDocument(record.id, kind, undefined, file.file);

                  return outcome.ok ? undefined : outcome.error;
                }

                patchPlanningRecord<Proposal>(
                  "proposals",
                  record.id,
                  (current) => ({
                    documents: [...current.documents, documentRef(newId("doc"), file.name, kind, nowIso(), sessionUser.name, { fileType: file.fileType, sizeKb: file.sizeKb, status: "pending_review" })],
                  }),
                  actorOf(sessionUser),
                  `Uploaded ${file.name} to ${record.number}`,
                  { historyAction: `Uploaded document: ${file.name}` },
                );
              }}
            />
          </Card>
        ) : null}

        {tab === "history" ? (
          <>
            <Card title="Proposal history">
              <HistoryTimeline history={proposal.history} workflow={proposalWorkflow} />
            </Card>
            {can("audit.trail.view") ? (
              <Card title="Audit events (this session)">
                <AuditTrailPanel entityType="proposals" entityId={proposal.id} />
              </Card>
            ) : null}
          </>
        ) : null}
      </RecordLayout>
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
