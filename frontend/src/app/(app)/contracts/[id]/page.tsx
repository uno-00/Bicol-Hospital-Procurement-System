"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Award as AwardIcon, Banknote, Building2, CalendarDays, FileSignature, Hash, Route, Truck } from "lucide-react";
import { AccessDenied, FullPageLoader, RequirePermission } from "@/components/access/guards";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DescriptionList, type DescriptionItem } from "@/components/ui/data-display";
import { EmptyState } from "@/components/ui/feedback";
import type { PickedFile } from "@/components/ui/form";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { DocumentList } from "@/components/workflow/documents";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { LifecycleStepper, TraceabilityChain } from "@/components/workflow/lifecycle";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { AWARD_PERMISSIONS } from "@/features/contracts/award/award-sections";
import { CloseoutPanel } from "@/features/contracts/contract/closeout-panel";
import { CONTRACT_DOCUMENT_KINDS, CONTRACT_VIEW_PERMISSIONS, changeContract, newDocument, withDocument } from "@/features/contracts/contract/contract-ops";
import { DeliveriesPanel } from "@/features/contracts/contract/deliveries-panel";
import { ImplementationPanel } from "@/features/contracts/contract/implementation-panel";
import { NtpPanel } from "@/features/contracts/contract/ntp-panel";
import { ContractOverview, SignaturesPanel } from "@/features/contracts/contract/overview-signatures";
import { PaymentsPanel } from "@/features/contracts/contract/payments-panel";
import { SecurityPanel } from "@/features/contracts/contract/security-panel";
import { VariationsPanel } from "@/features/contracts/contract/variations-panel";
import { syncActivityStage } from "@/features/contracts/shared";
import { GateList, WorkflowCard, type GateItem } from "@/features/contracts/workflow-card";
import { cn } from "@/lib/cn";
import { compareAmounts } from "@/lib/decimal";
import { formatDate, formatMoney } from "@/lib/format";
import { supplierName } from "@/mock/directory";
import { useCollection, useRecord } from "@/mock/hooks";
import { CLOSEOUT_MANUAL, SECURITY_STATUS, SIGNATORY_LABEL } from "@/mock/modules/contracts/config";
import { allSignaturesDone, closeoutAutoChecks, currentSecurity, milestoneProgress, milestoneTotal, paymentTotals, securityValidated, stageForContract } from "@/mock/modules/contracts/logic";
import type { Award, Contract } from "@/mock/modules/contracts/types";
import { contractWorkflow, protestBlocker } from "@/mock/modules/contracts/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import { SPINE_BY_KEY } from "@/mock/spine";
import { stateMeta } from "@/mock/workflow";

interface ActivityRow {
  id: string;
  status?: string;
}

const TAB_IDS = ["overview", "signatures", "security", "ntp", "implementation", "deliveries", "payments", "variations", "closeout", "documents", "history"];

function hasDraft(contract: Contract): boolean {
  return contract.documents.some((document) => document.kind === "Contract draft" && document.status !== "superseded");
}

/** The business gates in front of the next decision, shown above the actions. */
function gatesFor(contract: Contract): { title: string; items: GateItem[] } | null {
  const scheduleOk = compareAmounts(milestoneTotal(contract), contract.amount) === 0;
  const security = currentSecurity(contract);
  const securityHint = security ? `${security.referenceNo} · ${SECURITY_STATUS[security.status].label}` : "Not yet posted by the supplier";

  switch (contract.status) {
    case "draft":
      return {
        title: "Before legal review",
        items: [
          { label: "Contract draft attached", ok: hasDraft(contract), hint: "Documents tab — type “Contract draft”" },
          { label: "Delivery or service schedule defined", ok: contract.milestones.length > 0 },
          { label: "Milestone amounts equal the contract amount", ok: scheduleOk, hint: `${formatMoney(milestoneTotal(contract))} of ${formatMoney(contract.amount)}` },
          { label: "No unresolved protest or suspension", ok: protestBlocker(contract.activityId) === null },
        ],
      };
    case "legal_review":
      return {
        title: "Legal review",
        items: [
          { label: "Contract draft attached", ok: hasDraft(contract) },
          { label: "Milestone amounts equal the contract amount", ok: scheduleOk },
          { label: "Performance security validated (needed before the NTP)", ok: securityValidated(contract), hint: securityHint },
        ],
      };
    case "for_signature":
      return {
        title: "Signature ladder",
        items: [...contract.signatures]
          .sort((a, b) => a.order - b.order)
          .map((step) => ({ label: SIGNATORY_LABEL[step.role], ok: Boolean(step.signedAt), hint: step.signedAt ? `${step.signatoryName} · ${formatDate(step.signedAt)}` : step.signatoryName })),
      };
    case "signed":
      return {
        title: "Before the Notice to Proceed",
        items: [
          { label: "Every signature recorded", ok: allSignaturesDone(contract) },
          { label: "Performance security validated", ok: securityValidated(contract), hint: securityHint },
          { label: "No unresolved protest or suspension", ok: protestBlocker(contract.activityId) === null },
        ],
      };
    case "ntp_issued":
      return {
        title: "Before implementation starts",
        items: [
          { label: "Supplier's receipt of the NTP recorded", ok: Boolean(contract.ntp?.receivedAt), hint: "Notice to Proceed tab" },
          { label: "At least one milestone", ok: contract.milestones.length > 0 },
        ],
      };
    case "implementing": {
      const progress = milestoneProgress(contract);

      return { title: "Before completion", items: [{ label: `Every milestone accepted (${progress.accepted} of ${progress.total})`, ok: progress.total > 0 && progress.accepted === progress.total }] };
    }
    case "completed": {
      const manualDone = contract.closeout ? CLOSEOUT_MANUAL.every((item) => contract.closeout?.confirmed.includes(item.code)) : false;

      return {
        title: "Close-out evidence",
        items: [
          ...closeoutAutoChecks(contract).map((check) => ({ label: check.label, ok: check.done })),
          { label: "Close-out checklist confirmed", ok: manualDone, hint: contract.closeout ? `Prepared by ${contract.closeout.preparedByName}` : "Close-out & rating tab" },
        ],
      };
    }
    default:
      return null;
  }
}

function periodText(contract: Contract): string {
  if (contract.closedAt) return `Closed ${formatDate(contract.closedAt)}`;
  if (contract.ntp?.receivedAt) return `${formatDate(contract.startDate ?? contract.ntp.receivedAt)} – ${formatDate(contract.completionDate)}`;
  if (contract.ntp) return `NTP issued ${formatDate(contract.ntp.issuedAt)}`;
  if (contract.signedAt) return `Signed ${formatDate(contract.signedAt)}`;

  return `Estimated completion ${formatDate(contract.completionDate)}`;
}

function KeyDates({ contract, award }: { contract: Contract; award?: Award }) {
  const items: Array<{ label: string; value?: string; hint?: string }> = [
    { label: "Notice of Award", value: award?.noaIssuedAt, hint: contract.noaNo },
    { label: "Legal clearance", value: contract.legalReview?.clearedAt },
    { label: "Contract signed", value: contract.signedAt },
    { label: "NTP issued", value: contract.ntp?.issuedAt, hint: contract.ntp?.number },
    { label: "Contract start", value: contract.ntp?.receivedAt ? (contract.startDate ?? contract.ntp.receivedAt) : undefined, hint: "NTP received" },
    {
      label: contract.completedAt ? "Completed" : "Target completion",
      value: contract.completedAt ?? contract.completionDate,
      hint: contract.completedAt ? undefined : contract.ntp?.receivedAt ? `${contract.contractDays} calendar days` : "Estimated",
    },
    { label: "Closed", value: contract.closedAt },
  ];

  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
      {items.map((item) => (
        <div key={item.label} className={cn("rounded-lg border px-3 py-2", item.value ? "border-slate-200 bg-white" : "border-dashed border-slate-300 bg-slate-50/60")}>
          <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{item.label}</dt>
          <dd className={cn("mt-0.5 text-sm font-medium", item.value ? "text-slate-900" : "text-slate-400")}>{item.value ? formatDate(item.value) : "Not yet"}</dd>
          {item.hint && item.value ? <dd className="text-xs text-slate-500">{item.hint}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

function RelatedLink({ label, reference, href }: { label: string; reference: string; href?: string }) {
  return (
    <li className="flex items-center justify-between gap-3 py-2 text-sm">
      <span className="text-slate-500">{label}</span>
      {href ? (
        <Link href={href} className="inline-flex items-center gap-1 text-right font-medium text-brand-700 hover:underline">
          {reference} <ArrowRight className="size-3.5 shrink-0" aria-hidden />
        </Link>
      ) : (
        <span className="text-right font-medium text-slate-900">{reference}</span>
      )}
    </li>
  );
}

function ContractDetail() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const { user, can, canAny } = useSession();
  const contract = useRecord<Contract>("contracts", id);
  const awards = useCollection<Award>("awards");
  const activities = useCollection<ActivityRow>("procurementActivities");
  const [tab, setTab] = useState<string | null>(null);

  if (!user) {
    return null;
  }

  if (!contract) {
    return (
      <EmptyState
        icon={FileSignature}
        title="Contract not found"
        description="The contract may have been removed, or the link is incorrect. Check the contract number and try again."
        action={
          <LinkButton href={routes.contracts} variant="secondary" icon={ArrowLeft}>
            Back to contracts
          </LinkButton>
        }
      />
    );
  }

  if (!canSeeOffice(user, contract.officeId)) {
    return <AccessDenied title="This contract is outside your office scope" />;
  }

  const current = contract;
  const sessionUser = user;
  const award = awards.find((item) => item.id === current.awardId);
  const activity = activities.find((item) => item.id === current.activityId);
  const spine = current.projectKey ? SPINE_BY_KEY.get(current.projectKey) : undefined;
  const requested = tab ?? searchParams.get("tab") ?? "overview";
  const activeTab = TAB_IDS.includes(requested) ? requested : "overview";
  const gates = gatesFor(current);
  const security = currentSecurity(current);
  const totals = paymentTotals(current);
  const version = current.versions.find((item) => item.current);
  const meta = stateMeta(contractWorkflow, current.status);
  const progress = milestoneProgress(current);

  function onDone(toStatus: string) {
    const actor = actorOf(sessionUser);

    if (toStatus === "signed") {
      syncActivityStage(current.activityId, "contracted", actor, `Contract ${current.number} signed`);
    }

    if (toStatus === "ntp_issued") {
      syncActivityStage(current.activityId, "ntp_issued", actor, `Notice to Proceed issued for ${current.number}`);
      setTab("ntp");
    }

    if (toStatus === "closed") {
      syncActivityStage(current.activityId, "closed", actor, `Contract ${current.number} closed out`);
    }
  }

  function uploadDocument(file: PickedFile, kind: string) {
    changeContract(
      current,
      sessionUser,
      (record) => ({ documents: withDocument(record.documents, newDocument(file.name, kind, sessionUser, { fileType: file.fileType, sizeKb: file.sizeKb })) }),
      `Uploaded ${file.name} to ${current.number}`,
      { action: `Uploaded document: ${file.name}`, note: kind },
    );
  }

  const keyFacts: DescriptionItem[] = [
    { label: "Contract amount", value: <span className="font-semibold">{formatMoney(current.amount)}</span>, hint: version ? `Version ${version.version} — ${version.basis}` : "Version 1 is created at signature" },
    ...(compareAmounts(current.amount, current.originalAmount) !== 0 ? [{ label: "Original amount", value: formatMoney(current.originalAmount) }] : []),
    { label: "Approved Budget for the Contract", value: formatMoney(current.abc) },
    { label: "Contract time", value: `${current.contractDays} calendar days`, hint: `${progress.accepted} of ${progress.total} milestones accepted` },
    { label: "Performance security", value: security ? SECURITY_STATUS[security.status].label : "Not yet posted", hint: security ? `${security.referenceNo} · ${formatMoney(security.amount)}` : undefined },
    { label: "Paid per Accounting records", value: formatMoney(totals.paid), hint: `${formatMoney(totals.inProcess)} in process` },
    { label: "Supplier rating", value: current.rating ? `${current.rating.overall} / 5` : "Not yet rated" },
  ];

  const tabs = [
    { id: "overview", label: "Overview" },
    { id: "signatures", label: "Signatures" },
    { id: "security", label: "Performance security", count: current.performanceSecurity.length },
    { id: "ntp", label: "Notice to Proceed" },
    { id: "implementation", label: "Implementation", count: current.milestones.length },
    { id: "deliveries", label: "Deliveries & inspection", count: current.deliveries.length },
    { id: "payments", label: "Payments", count: current.payments.length },
    { id: "variations", label: "Variations", count: current.variations.length },
    { id: "closeout", label: "Close-out & rating" },
    { id: "documents", label: "Documents", count: current.documents.length },
    { id: "history", label: "History", count: current.history.length },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={current.title}
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Contracts", href: routes.contracts }, { label: current.number }]}
        badges={<WorkflowStatusBadge workflow={contractWorkflow} status={current.status} size="md" />}
        description={meta.description}
        meta={
          <>
            <MetaItem icon={Hash}>
              {current.number} · {current.noaNo}
            </MetaItem>
            <MetaItem icon={Truck}>{supplierName(current.supplierId)}</MetaItem>
            <MetaItem icon={Banknote}>{formatMoney(current.amount)}</MetaItem>
            <MetaItem icon={Building2}>{officeName(current.officeId, true)}</MetaItem>
            <MetaItem icon={CalendarDays}>{periodText(current)}</MetaItem>
          </>
        }
        actions={
          canAny(AWARD_PERMISSIONS) ? (
            <LinkButton href={routes.award(current.awardId)} variant="secondary" icon={AwardIcon}>
              Award {current.noaNo}
            </LinkButton>
          ) : undefined
        }
      />

      <Card title="Procurement lifecycle" description={`${current.activityRef} · key dates and traceability from proposal to contract`} icon={Route}>
        <div className="space-y-5">
          <LifecycleStepper stage={stageForContract(current)} />
          <KeyDates contract={current} award={award} />
          {spine ? (
            <div className="overflow-x-auto pb-1 scroll-thin">
              <TraceabilityChain projectKey={spine.key} />
            </div>
          ) : null}
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Card padded={false}>
            <div className="px-5 pt-2">
              <Tabs tabs={tabs} value={activeTab} onChange={setTab} />
            </div>
            <div className="p-5">
              {activeTab === "overview" ? <ContractOverview contract={current} awardNumber={award?.number} /> : null}
              {activeTab === "signatures" ? <SignaturesPanel contract={current} /> : null}
              {activeTab === "security" ? <SecurityPanel contract={current} /> : null}
              {activeTab === "ntp" ? <NtpPanel contract={current} onDone={onDone} /> : null}
              {activeTab === "implementation" ? <ImplementationPanel contract={current} /> : null}
              {activeTab === "deliveries" ? <DeliveriesPanel contract={current} /> : null}
              {activeTab === "payments" ? <PaymentsPanel contract={current} /> : null}
              {activeTab === "variations" ? <VariationsPanel contract={current} /> : null}
              {activeTab === "closeout" ? <CloseoutPanel contract={current} onDone={onDone} /> : null}
              {activeTab === "documents" ? (
                <DocumentList
                  documents={current.documents}
                  canUpload={can("document.version.upload") && current.status !== "closed"}
                  kinds={CONTRACT_DOCUMENT_KINDS}
                  onUpload={uploadDocument}
                  emptyText="No documents attached to this contract yet."
                />
              ) : null}
              {activeTab === "history" ? (
                <div className="space-y-6">
                  <HistoryTimeline history={current.history} workflow={contractWorkflow} />
                  {can("audit.trail.view") ? (
                    <div className="border-t border-slate-100 pt-4">
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Audit events</p>
                      <AuditTrailPanel entityType="contracts" entityId={current.id} />
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </Card>
        </div>

        <div className="min-w-0 space-y-6">
          <WorkflowCard workflow={contractWorkflow} record={current} onDone={onDone}>
            {gates ? <GateList title={gates.title} items={gates.items} /> : null}
          </WorkflowCard>

          <Card title="Key facts">
            <DescriptionList columns={1} items={keyFacts} />
          </Card>

          <Card title="Related records">
            <ul className="divide-y divide-slate-100">
              <RelatedLink label="Award / NOA" reference={current.noaNo} href={canAny(AWARD_PERMISSIONS) ? routes.award(current.awardId) : undefined} />
              <RelatedLink label="Procurement activity" reference={current.activityRef} href={activity || spine ? routes.activity(current.activityId) : undefined} />
              {spine ? <RelatedLink label="Purchase request" reference={spine.prNo} href={routes.purchaseRequest(spine.prId)} /> : null}
              {spine?.cafId && spine.cafNo ? <RelatedLink label="CAF" reference={spine.cafNo} href={routes.caf(spine.cafId)} /> : null}
              <RelatedLink label="Supplier" reference={supplierName(current.supplierId)} href={can("supplier.record.view") ? routes.supplier(current.supplierId) : undefined} />
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function ContractDetailPage() {
  return (
    <RequirePermission anyOf={CONTRACT_VIEW_PERMISSIONS}>
      <Suspense fallback={<FullPageLoader />}>
        <ContractDetail />
      </Suspense>
    </RequirePermission>
  );
}
