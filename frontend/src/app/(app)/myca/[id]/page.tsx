"use client";

import Link from "next/link";
import { useState } from "react";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Briefcase,
  Building2,
  CalendarRange,
  ClipboardList,
  ExternalLink,
  FilePen,
  FileText,
  Hourglass,
  Info,
  ListOrdered,
  NotebookText,
  SearchX,
  ShieldCheck,
  Stamp,
  UserRound,
  Wallet,
} from "lucide-react";
import { AccessDenied, RequirePermission } from "@/components/access/guards";
import { Badge, MockBadge, StatusBadge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DescriptionList, Money } from "@/components/ui/data-display";
import { Alert, EmptyState } from "@/components/ui/feedback";
import type { PickedFile } from "@/components/ui/form";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { DocumentList } from "@/components/workflow/documents";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { LifecycleStepper, TraceabilityChain } from "@/components/workflow/lifecycle";
import { WorkflowPanel, WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { MycaApplicabilityCard } from "@/features/bac/myca-applicability-card";
import { MycaFormModal } from "@/features/bac/myca-form-modal";
import { MycaGateCard } from "@/features/bac/myca-gate-card";
import { MycaIssuanceModal } from "@/features/bac/myca-issuance-modal";
import { useActivityDirectory } from "@/features/bac/use-activity-directory";
import { useProposalLookup } from "@/features/bac/use-proposal-lookup";
import { YearAmountsTable } from "@/features/bac/year-amounts-table";
import { formatDate, formatDateTime } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { useRecord } from "@/mock/hooks";
import { updateRecord } from "@/mock/modules/bac/mutations";
import { mycaValidity } from "@/mock/modules/bac/rules";
import { coverageLabel, sumYearAmounts } from "@/mock/modules/bac/selectors";
import type { MycaRequest } from "@/mock/modules/bac/types";
import { MYCA_EVIDENCE_KIND, mycaWorkflow } from "@/mock/modules/bac/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import { STAGES } from "@/mock/spine";
import type { DocumentRef, HistoryEntry } from "@/mock/types";

const PROPONENT_DOCUMENT_KINDS = ["Cost estimate", "Implementation schedule", "Market study", "Technical assessment", "PPMP extract", "Supporting document"];
const BUDGET_DOCUMENT_KINDS = [MYCA_EVIDENCE_KIND, "Transmittal to DBM", "Supporting document"];

function lastAction(history: HistoryEntry[], code: string): HistoryEntry | undefined {
  return [...history].reverse().find((entry) => entry.actionCode === code);
}

function AuthorityEmpty({ status, canEnter, onEnter }: { status: string; canEnter: boolean; onEnter: () => void }) {
  const copy =
    status === "endorsed"
      ? {
          title: "Awaiting the DBM-issued MYCA",
          description:
            "The endorsed request was forwarded to DBM through the Budget Section outside BPMS. When the certified copy arrives, the Budget Section enters its reference, yearly amounts and validity here.",
        }
      : status === "rejected"
        ? { title: "No authority — request rejected", description: "A rejected request is not forwarded to DBM. The reason is kept in the history." }
        : { title: "Not yet forwarded to DBM", description: "The request must be submitted and endorsed by the division head before DBM can issue a MYCA." };

  return (
    <Card>
      <EmptyState
        icon={ShieldCheck}
        title={copy.title}
        description={copy.description}
        action={
          canEnter ? (
            <Button icon={Stamp} onClick={onEnter}>
              Enter issuance details
            </Button>
          ) : undefined
        }
      />
    </Card>
  );
}

function MycaDetail() {
  const { id } = useParams<{ id: string }>();
  const { user, can } = useSession();
  const request = useRecord<MycaRequest>("mycaRequests", id);
  const { byId: activities } = useActivityDirectory();
  const lookupProposal = useProposalLookup();
  const [tab, setTab] = useState("overview");
  const [editing, setEditing] = useState(false);
  const [entering, setEntering] = useState(false);

  if (!user) {
    return null;
  }

  if (!request) {
    return (
      <Card>
        <EmptyState
          icon={SearchX}
          title="MYCA request not found"
          description="The link may be incorrect, or the request is no longer on record. Open it from the MYCA register instead."
          action={
            <LinkButton href={routes.myca} variant="secondary" icon={ArrowLeft}>
              Back to MYCA requests
            </LinkButton>
          }
        />
      </Card>
    );
  }

  if (!canSeeOffice(user, request.officeId)) {
    return <AccessDenied title="This MYCA request is outside your office scope" />;
  }

  const current = request;
  const sessionUser = user;
  const activity = current.activityId ? activities.get(current.activityId) : undefined;
  const projectKey = current.projectKey ?? activity?.projectKey;
  const proposal = lookupProposal(current);
  const issuance = current.issuance;
  const recordedIssuance = current.status === "issued_recorded" ? current.issuance : undefined;
  const validity = mycaValidity(current);
  const editable = can("myca.request.create") && (current.status === "draft" || current.status === "returned");
  const canEnterIssuance = can("myca.record.manage") && current.status === "endorsed";
  const budgetUpload = can("myca.record.manage") && current.status === "endorsed";
  const canUpload = editable || budgetUpload;
  const lastReturn = lastAction(current.history, "return");
  const rejection = lastAction(current.history, "reject");
  const canOpenProposal = Boolean(proposal?.id) && can("planning.proposal.view");
  const canOpenActivity = Boolean(activity) && can("procurement.activity.view");

  function upload(file: PickedFile, kind: string) {
    const document: DocumentRef = {
      id: newId("doc"),
      name: file.name,
      kind,
      fileType: file.fileType,
      sizeKb: file.sizeKb,
      version: 1,
      status: "pending_review",
      uploadedAt: nowIso(),
      uploadedBy: sessionUser.name,
    };

    updateRecord<MycaRequest>("mycaRequests", current.id, (record) => ({ documents: [document, ...record.documents] }), actorOf(sessionUser), `Uploaded ${file.name} to ${current.number}`, {
      historyAction: `Document uploaded — ${kind}`,
    });
  }

  const proposalValue = proposal ? (
    canOpenProposal && proposal.id ? (
      <Link href={routes.proposal(proposal.id)} className="font-medium text-brand-700 hover:underline">
        {proposal.number}
      </Link>
    ) : (
      proposal.number
    )
  ) : (
    "Not linked"
  );

  const activityValue = activity ? (
    <span className="flex flex-wrap items-center gap-2">
      {canOpenActivity ? (
        <Link href={routes.activity(activity.id)} className="font-medium text-brand-700 hover:underline">
          {activity.ref}
        </Link>
      ) : (
        <span className="font-medium">{activity.ref}</span>
      )}
      <StatusBadge label={STAGES[activity.stage].label} tone={STAGES[activity.stage].tone} />
    </span>
  ) : (
    "Not yet in procurement"
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={current.number}
        description={current.title}
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "BAC & MYCA" }, { label: "MYCA Requests", href: routes.myca }, { label: current.number }]}
        badges={
          <>
            <WorkflowStatusBadge workflow={mycaWorkflow} status={current.status} size="md" />
            <Badge tone="neutral" size="md">
              {coverageLabel(current.startFiscalYear, current.endFiscalYear)}
            </Badge>
          </>
        }
        meta={
          <>
            <MetaItem icon={Building2}>{officeName(current.officeId)}</MetaItem>
            <MetaItem icon={Wallet}>
              <Money value={current.totalCost} className="font-medium text-slate-800" />
            </MetaItem>
            <MetaItem icon={UserRound}>Requested by {current.requestedByName}</MetaItem>
            {activity ? <MetaItem icon={Briefcase}>{activity.ref}</MetaItem> : null}
            {issuance ? <MetaItem icon={ShieldCheck}>{issuance.reference}</MetaItem> : null}
          </>
        }
        actions={
          editable || canEnterIssuance ? (
            <>
              {editable ? (
                <Button variant="secondary" icon={FilePen} onClick={() => setEditing(true)}>
                  Edit request
                </Button>
              ) : null}
              {canEnterIssuance ? (
                <Button icon={Stamp} onClick={() => setEntering(true)}>
                  {issuance ? "Correct issuance details" : "Enter issuance details"}
                </Button>
              ) : null}
            </>
          ) : undefined
        }
      />

      {current.status === "returned" && lastReturn ? (
        <Alert tone="warning" title={`Returned by ${lastReturn.actorName} on ${formatDateTime(lastReturn.at)}`}>
          “{lastReturn.reason}” Correct the request, then submit it again.
        </Alert>
      ) : null}

      {current.status === "rejected" && rejection ? (
        <Alert tone="danger" title={`Rejected by ${rejection.actorName} on ${formatDateTime(rejection.at)}`}>
          “{rejection.reason}”
        </Alert>
      ) : null}

      {current.status === "endorsed" ? (
        issuance ? (
          <Alert tone="warning" icon={Stamp} title="Issuance details entered — not yet recorded">
            Check them against the certified copy under Documents, then use “Record MYCA issuance” to complete the record.
          </Alert>
        ) : (
          <Alert tone="info" icon={Hourglass} title="Awaiting the DBM-issued MYCA" action={<MockBadge>Recorded by staff</MockBadge>}>
            Endorsed by {current.endorsedByName ?? "the division head"}
            {current.endorsedAt ? ` on ${formatDate(current.endorsedAt)}` : ""} and forwarded to DBM through the Budget Section outside BPMS. BPMS tracks the request only.
          </Alert>
        )
      ) : null}

      {recordedIssuance && (validity.state === "expiring" || validity.state === "expired") ? (
        <Alert tone={validity.state === "expired" ? "danger" : "warning"} title={validity.label}>
          {validity.state === "expired"
            ? "The recorded authority is no longer valid. Procurement under this MYCA is blocked until a new authority is recorded."
            : `The recorded authority ends on ${formatDate(recordedIssuance.validTo)}. Coordinate with the Budget Section if the contract will run beyond it.`}
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { id: "overview", label: "Overview", icon: ClipboardList },
              { id: "authority", label: "DBM issuance", icon: ShieldCheck },
              { id: "documents", label: "Documents", icon: FileText, count: current.documents.length },
              { id: "history", label: "History", icon: ListOrdered, count: current.history.length },
            ]}
          />

          {tab === "overview" ? (
            <>
              <Card title="Request details" icon={ClipboardList}>
                <DescriptionList
                  items={[
                    { label: "Proponent office", value: officeName(current.officeId) },
                    { label: "Category", value: current.category },
                    { label: "Requested by", value: current.requestedByName },
                    { label: "Fund source", value: current.fundSource },
                    { label: "Fiscal years covered", value: coverageLabel(current.startFiscalYear, current.endFiscalYear), hint: `${current.yearlyAmounts.length} fiscal years` },
                    { label: "Total contract cost", value: <Money value={current.totalCost} className="font-semibold" /> },
                    { label: "Project proposal", value: proposalValue, hint: proposal?.title },
                    { label: "Procurement activity", value: activityValue, hint: activity?.title },
                    { label: "Submitted", value: current.submittedAt ? formatDateTime(current.submittedAt) : "Not yet submitted" },
                    { label: "Endorsed", value: current.endorsedAt ? `${current.endorsedByName ?? "Division head"}, ${formatDateTime(current.endorsedAt)}` : "Not yet endorsed" },
                  ]}
                />
              </Card>

              <Card title="Amounts per fiscal year" description="How the contract cost is charged against the appropriations of each year." icon={Wallet}>
                <YearAmountsTable rows={current.yearlyAmounts} total={current.totalCost} amountLabel="Requested" />
              </Card>

              <Card title="Justification" icon={FileText}>
                <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{current.justification}</p>
              </Card>

              <MycaApplicabilityCard answers={current.applicability} />
            </>
          ) : null}

          {tab === "authority" ? (
            issuance ? (
              <Card
                title="Authority as issued by DBM"
                description={`Entered by ${issuance.enteredByName} on ${formatDateTime(issuance.enteredAt)} from the certified copy.`}
                icon={ShieldCheck}
                actions={<MockBadge>Recorded by staff</MockBadge>}
              >
                <div className="space-y-5">
                  {!recordedIssuance ? (
                    <Alert tone="warning" title="Entered — not yet recorded">
                      These details take effect once “Record MYCA issuance” is completed. Until then they can still be corrected.
                    </Alert>
                  ) : null}
                  <DescriptionList
                    items={[
                      { label: "MYCA reference", value: <span className="font-mono">{issuance.reference}</span> },
                      { label: "Issued by", value: issuance.issuedBy },
                      { label: "Date of issue", value: formatDate(issuance.issuedOn) },
                      {
                        label: "Validity",
                        value: `${formatDate(issuance.validFrom)} – ${formatDate(issuance.validTo)}`,
                        hint: recordedIssuance ? <StatusBadge label={validity.label} tone={validity.tone} /> : undefined,
                      },
                      { label: "Projects covered", value: issuance.coveredProjects, span: 2 },
                      ...(issuance.remarks ? [{ label: "Remarks", value: issuance.remarks, span: 2 as const }] : []),
                    ]}
                  />
                  <section className="space-y-2">
                    <h3 className="text-sm font-semibold text-slate-900">Amount authorised per fiscal year</h3>
                    <YearAmountsTable rows={issuance.yearlyAmounts} total={sumYearAmounts(issuance.yearlyAmounts)} requested={current.yearlyAmounts} amountLabel="Authorised" />
                  </section>
                  <p className="flex items-start gap-1.5 text-xs text-slate-500">
                    <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                    BPMS does not issue or transmit a MYCA. The Budget Section copied these details from the certified true copy kept under Documents.
                  </p>
                </div>
              </Card>
            ) : (
              <AuthorityEmpty status={current.status} canEnter={canEnterIssuance} onEnter={() => setEntering(true)} />
            )
          ) : null}

          {tab === "documents" ? (
            <Card title="Documents" description="Cost estimate, implementation schedule and other support, and the certified copy of the DBM-issued MYCA once received.">
              <DocumentList
                documents={current.documents}
                canUpload={canUpload}
                kinds={budgetUpload ? BUDGET_DOCUMENT_KINDS : PROPONENT_DOCUMENT_KINDS}
                onUpload={upload}
                emptyText="No documents attached yet."
              />
            </Card>
          ) : null}

          {tab === "history" ? (
            <>
              <Card title="History">
                <HistoryTimeline history={current.history} workflow={mycaWorkflow} />
              </Card>
              {can("audit.trail.view") ? (
                <Card title="Audit events">
                  <AuditTrailPanel entityType="mycaRequests" entityId={current.id} />
                </Card>
              ) : null}
            </>
          ) : null}

          {projectKey ? (
            <Card title="Procurement context" description="The procurement this authority covers, and its linked records.">
              <div className="space-y-5">
                {activity ? <LifecycleStepper stage={activity.stage} /> : null}
                <TraceabilityChain projectKey={projectKey} />
              </div>
            </Card>
          ) : null}
        </div>

        <div className="space-y-6">
          <WorkflowPanel workflow={mycaWorkflow} record={current} />

          <MycaGateCard request={current} />

          <Card title="Key facts">
            <DescriptionList
              columns={1}
              items={[
                { label: "Reference", value: current.number },
                { label: "Coverage", value: coverageLabel(current.startFiscalYear, current.endFiscalYear), hint: `${current.yearlyAmounts.length} fiscal years` },
                { label: "Total contract cost", value: <Money value={current.totalCost} /> },
                {
                  label: "MYCA reference",
                  value: issuance ? <span className="font-mono text-xs">{issuance.reference}</span> : "Not yet issued",
                  hint: issuance && !recordedIssuance ? "Entered, not yet recorded" : undefined,
                },
                { label: "Authorised total", value: recordedIssuance ? <Money value={sumYearAmounts(recordedIssuance.yearlyAmounts)} /> : "—" },
                {
                  label: "Valid until",
                  value: recordedIssuance ? formatDate(recordedIssuance.validTo) : "—",
                  hint: recordedIssuance ? <StatusBadge label={validity.label} tone={validity.tone} /> : undefined,
                },
              ]}
            />
          </Card>

          <Card title="Related">
            <ul className="space-y-2 text-sm">
              {canOpenProposal && proposal?.id ? (
                <li>
                  <Link href={routes.proposal(proposal.id)} className="inline-flex items-center gap-1.5 font-medium text-brand-700 hover:underline">
                    <NotebookText className="size-4" aria-hidden /> Project proposal {proposal.number}
                  </Link>
                </li>
              ) : null}
              {canOpenActivity && activity ? (
                <li>
                  <Link href={routes.activity(activity.id)} className="inline-flex items-center gap-1.5 font-medium text-brand-700 hover:underline">
                    <ExternalLink className="size-4" aria-hidden /> Procurement activity {activity.ref}
                  </Link>
                </li>
              ) : null}
              <li>
                <Link href={routes.myca} className="inline-flex items-center gap-1.5 font-medium text-brand-700 hover:underline">
                  <CalendarRange className="size-4" aria-hidden /> All MYCA requests
                </Link>
              </li>
            </ul>
          </Card>
        </div>
      </div>

      <MycaFormModal open={editing} request={current} onClose={() => setEditing(false)} onSaved={() => setEditing(false)} />
      <MycaIssuanceModal request={current} open={entering} onClose={() => setEntering(false)} />
    </div>
  );
}

export default function MycaRequestPage() {
  return (
    <RequirePermission anyOf={["myca.request.view", "myca.request.create", "myca.request.endorse", "myca.record.manage"]}>
      <MycaDetail />
    </RequirePermission>
  );
}
