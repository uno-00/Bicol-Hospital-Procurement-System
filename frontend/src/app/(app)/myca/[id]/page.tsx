"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { ArrowLeft, ClipboardList, FilePen, FileText, Hourglass, Info, ListOrdered, SearchX, ShieldCheck, Stamp } from "lucide-react";
import { AccessDenied, RequirePermission } from "@/components/access/guards";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { MockBadge, StatusBadge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DescriptionList, Money, RefCode } from "@/components/ui/data-display";
import { Alert, EmptyState } from "@/components/ui/feedback";
import type { PickedFile } from "@/components/ui/form";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { TextLink } from "@/components/ui/text-link";
import { DocumentList } from "@/components/workflow/documents";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { LifecycleStepper, TraceabilityChain } from "@/components/workflow/lifecycle";
import { RecordLayout } from "@/components/workflow/record-layout";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { LinkedRecordList } from "@/features/bac/linked-records";
import { MycaApplicabilityCard } from "@/features/bac/myca-applicability-card";
import { MycaFormModal } from "@/features/bac/myca-form-modal";
import { MycaGateCard } from "@/features/bac/myca-gate-card";
import { MycaIssuanceModal } from "@/features/bac/myca-issuance-modal";
import { NextStepCard } from "@/features/bac/next-step";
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
import type { DocumentRef, HistoryEntry } from "@/mock/types";

const PROPONENT_DOCUMENT_KINDS = ["Cost estimate", "Implementation schedule", "Market study", "Technical assessment", "PPMP extract", "Supporting document"];
const BUDGET_DOCUMENT_KINDS = [MYCA_EVIDENCE_KIND, "Transmittal to DBM", "Supporting document"];

function lastAction(history: HistoryEntry[], code: string): HistoryEntry | undefined {
  return [...history].reverse().find((entry) => entry.actionCode === code);
}

function AuthorityEmpty({ status }: { status: string }) {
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
      <EmptyState icon={ShieldCheck} title={copy.title} description={copy.description} />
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

  const proposalValue = proposal ? canOpenProposal && proposal.id ? <TextLink href={routes.proposal(proposal.id)}>{proposal.number}</TextLink> : proposal.number : "Not linked";
  const activityValue = activity ? canOpenActivity ? <TextLink href={routes.activity(activity.id)}>{activity.ref}</TextLink> : activity.ref : "Not yet in procurement";

  return (
    <div className="space-y-6">
      <PageHeader
        title={current.number}
        description={current.title}
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "BAC & MYCA" }, { label: "MYCA Requests", href: routes.myca }, { label: current.number }]}
        badges={<WorkflowStatusBadge workflow={mycaWorkflow} status={current.status} size="md" />}
        meta={
          <>
            <MetaItem>{coverageLabel(current.startFiscalYear, current.endFiscalYear)}</MetaItem>
            <MetaItem>{officeName(current.officeId)}</MetaItem>
            <MetaItem>
              <Money value={current.totalCost} className="font-medium text-slate-800" />
            </MetaItem>
            {issuance ? (
              <MetaItem>
                MYCA <RefCode>{issuance.reference}</RefCode>
              </MetaItem>
            ) : null}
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
                <Button variant={issuance ? "secondary" : "primary"} icon={Stamp} onClick={() => setEntering(true)}>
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
          <Alert tone="info" title="Issuance details entered — not yet recorded">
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

      <RecordLayout
        lifecycle={activity ? <LifecycleStepper stage={activity.stage} /> : undefined}
        tabs={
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
        }
        actions={
          <>
            <NextStepCard workflow={mycaWorkflow} record={current} />
            <MycaGateCard request={current} />
          </>
        }
        aside={
          <Card title="Linked records">
            {projectKey ? (
              <TraceabilityChain projectKey={projectKey} variant="list" />
            ) : (
              <LinkedRecordList
                records={[
                  { label: "Project proposal", reference: proposal?.number, href: canOpenProposal && proposal?.id ? routes.proposal(proposal.id) : undefined },
                  { label: "Procurement activity", reference: activity?.ref, href: canOpenActivity && activity ? routes.activity(activity.id) : undefined },
                ]}
              />
            )}
          </Card>
        }
      >
        {tab === "overview" ? (
          <>
            <Card title="Request details">
              <DescriptionList
                items={[
                  { label: "Proponent office", value: officeName(current.officeId) },
                  { label: "Category", value: current.category },
                  { label: "Requested by", value: current.requestedByName },
                  { label: "Fund source", value: current.fundSource },
                  { label: "Project proposal", value: proposalValue, hint: proposal?.title },
                  { label: "Procurement activity", value: activityValue, hint: activity?.title },
                  { label: "Submitted", value: current.submittedAt ? formatDateTime(current.submittedAt) : "Not yet submitted" },
                  { label: "Endorsed", value: current.endorsedAt ? `${current.endorsedByName ?? "Division head"}, ${formatDateTime(current.endorsedAt)}` : "Not yet endorsed" },
                ]}
              />
            </Card>

            <Card title="Amounts per fiscal year">
              <YearAmountsTable rows={current.yearlyAmounts} total={current.totalCost} amountLabel="Requested" />
            </Card>

            <Card title="Justification">
              <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{current.justification}</p>
            </Card>

            <MycaApplicabilityCard answers={current.applicability} />
          </>
        ) : null}

        {tab === "authority" ? (
          issuance ? (
            <Card title="Authority as issued by DBM" description={`Entered by ${issuance.enteredByName} on ${formatDateTime(issuance.enteredAt)} from the certified copy.`} actions={<MockBadge>Recorded by staff</MockBadge>}>
              <div className="space-y-5">
                <DescriptionList
                  items={[
                    { label: "MYCA reference", value: <RefCode>{issuance.reference}</RefCode> },
                    { label: "Issued by", value: issuance.issuedBy },
                    { label: "Date of issue", value: formatDate(issuance.issuedOn) },
                    {
                      label: "Validity",
                      value: `${formatDate(issuance.validFrom)} – ${formatDate(issuance.validTo)}`,
                      hint: recordedIssuance ? <StatusBadge label={validity.label} tone={validity.tone} /> : "Takes effect once the issuance is recorded",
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
            <AuthorityEmpty status={current.status} />
          )
        ) : null}

        {tab === "documents" ? (
          <Card title="Documents" description="Supporting documents, and the certified copy of the DBM-issued MYCA once received.">
            <DocumentList
              documents={current.documents}
              canUpload={!PROCUREMENT_FROM_API && canUpload}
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
      </RecordLayout>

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
