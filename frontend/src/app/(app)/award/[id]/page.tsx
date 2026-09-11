"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Banknote, Building2, CalendarDays, FilePlus2, FileSignature, Hash, Route, Truck } from "lucide-react";
import { AccessDenied, RequirePermission } from "@/components/access/guards";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DescriptionList } from "@/components/ui/data-display";
import { EmptyState } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { DocumentList } from "@/components/workflow/documents";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { LifecycleStepper, TraceabilityChain } from "@/components/workflow/lifecycle";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { AWARD_PERMISSIONS, BidComparison, NoaPanel, RecommendationPanel, resolutionSeq } from "@/features/contracts/award/award-sections";
import { ConflictChecksPanel } from "@/features/contracts/award/conflict-check";
import { NewContractModal } from "@/features/contracts/new-contract-modal";
import { syncActivityStage } from "@/features/contracts/shared";
import { GateList, WorkflowCard, type GateItem } from "@/features/contracts/workflow-card";
import { compareAmounts } from "@/lib/decimal";
import { formatDate, formatMoney, formatPercent } from "@/lib/format";
import { newId, nowIso, updateRecord } from "@/mock/actions";
import { supplierName } from "@/mock/directory";
import { useCollection, useRecord } from "@/mock/hooks";
import { AWARD_STAGE_HINT } from "@/mock/modules/contracts/config";
import { latestConflictCheck, savingsOf, stageForAward, stageForContract } from "@/mock/modules/contracts/logic";
import type { Award, Contract } from "@/mock/modules/contracts/types";
import { awardWorkflow, protestBlocker, supplierBlocker } from "@/mock/modules/contracts/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import { SPINE_BY_KEY, type ActivityStage } from "@/mock/spine";

interface ActivityRow {
  id: string;
  status?: string;
}

const DOCUMENT_KINDS = ["BAC resolution", "Abstract of bids", "Post-qualification report", "Conflict-of-interest check", "Notice of Award", "NOA conforme", "Supporting document"];

function RelatedLink({ label, reference, href }: { label: string; reference: string; href?: string }) {
  return (
    <li className="flex items-center justify-between gap-3 py-2 text-sm">
      <span className="text-slate-500">{label}</span>
      {href ? (
        <Link href={href} className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline">
          {reference} <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      ) : (
        <span className="font-medium text-slate-900">{reference}</span>
      )}
    </li>
  );
}

function AwardDetail() {
  const { id } = useParams<{ id: string }>();
  const { user, can, canAny } = useSession();
  const award = useRecord<Award>("awards", id);
  const contracts = useCollection<Contract>("contracts");
  const activities = useCollection<ActivityRow>("procurementActivities");
  const resolutions = useCollection<ActivityRow>("bacResolutions");
  const [tab, setTab] = useState("recommendation");
  const [contractOpen, setContractOpen] = useState(false);

  if (!user) {
    return null;
  }

  if (!award) {
    return (
      <EmptyState
        icon={FileSignature}
        title="Award not found"
        description="The award may have been removed, or the link is incorrect. Check the reference and try again."
        action={<LinkButton href={routes.awards} variant="secondary">Back to award decisions</LinkButton>}
      />
    );
  }

  if (!canSeeOffice(user, award.officeId)) {
    return <AccessDenied title="This award is outside your office scope" />;
  }

  const current = award;
  const contract = contracts.find((item) => item.id === current.contractId || item.awardId === current.id);
  const activity = activities.find((item) => item.id === current.activityId);
  const spine = current.projectKey ? SPINE_BY_KEY.get(current.projectKey) : undefined;
  const stage: ActivityStage | undefined = contract ? stageForContract(contract) : (stageForAward(current) ?? (activity?.status as ActivityStage | undefined) ?? spine?.stage);
  const check = latestConflictCheck(current);
  const savings = savingsOf(current.abc, current.amount);
  const seq = resolutionSeq(current.bacResolutionNo);
  const resolution = seq ? resolutions.find((item) => item.id === `res-${seq}`) : undefined;

  const gates: GateItem[] = [
    { label: "BAC resolution recommending award recorded", ok: Boolean(current.bacResolutionNo), hint: current.bacResolutionNo },
    { label: "No unresolved protest or motion for reconsideration", ok: protestBlocker(current.activityId, current.protest.status) === null },
    { label: "Conflict-of-interest and beneficial-ownership check recorded", ok: Boolean(check), hint: check ? `Version ${check.version} · ${check.recordedByName}, ${formatDate(check.recordedAt)}` : "Recorded by the Legal Unit" },
    { label: "No conflict or ownership issue found", ok: check?.conclusion === "no_conflict" },
    { label: "Supplier eligible — not suspended or blacklisted", ok: supplierBlocker(current.supplierId) === null },
    { label: "Award amount within the ABC", ok: compareAmounts(current.amount, current.abc) <= 0 },
  ];

  function onDone(toStatus: string) {
    if (!user) return;

    const actor = actorOf(user);

    if (toStatus === "approved") {
      syncActivityStage(current.activityId, "hope_approved", actor, `Award approved by the HoPE (${current.number})`);
    }

    if (toStatus === "noa_issued") {
      syncActivityStage(current.activityId, "noa_issued", actor, `Notice of Award issued (${current.number})`);
      setTab("noa");
    }
  }

  function uploadDocument(file: { name: string; sizeKb: number; fileType: "pdf" | "docx" | "xlsx" | "jpg" | "png" }, kind: string) {
    if (!user) return;

    const document = { id: newId("doc"), name: file.name, kind, fileType: file.fileType, sizeKb: file.sizeKb, version: 1, status: "pending_review" as const, uploadedAt: nowIso(), uploadedBy: user.name };

    updateRecord<Award>("awards", current.id, (record) => ({ documents: [...record.documents, document] }), actorOf(user), `Uploaded ${file.name} to ${current.number}`, { historyAction: `Uploaded document: ${file.name}` });
  }

  const tabs = [
    { id: "recommendation", label: "Recommendation" },
    { id: "bids", label: "Bid comparison", count: current.bids.length },
    { id: "conflict", label: "Conflict checks", count: current.conflictChecks.length },
    { id: "noa", label: "Notice of Award" },
    { id: "documents", label: "Documents", count: current.documents.length },
    { id: "history", label: "History", count: current.history.length },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={current.title}
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Award decisions", href: routes.awards }, { label: current.number }]}
        badges={<WorkflowStatusBadge workflow={awardWorkflow} status={current.status} size="md" />}
        description={AWARD_STAGE_HINT[current.status]}
        meta={
          <>
            <MetaItem icon={Hash}>{current.noaNo ? `${current.noaNo} · ${current.number}` : current.number}</MetaItem>
            <MetaItem icon={Truck}>{supplierName(current.supplierId)}</MetaItem>
            <MetaItem icon={Banknote}>
              {formatMoney(current.amount)} <span className="text-slate-400">({formatPercent(savings.percent)} below ABC)</span>
            </MetaItem>
            <MetaItem icon={Building2}>{officeName(current.officeId, true)}</MetaItem>
            <MetaItem icon={CalendarDays}>Recommended {formatDate(current.recommendedAt)}</MetaItem>
          </>
        }
        actions={
          contract && can("contract.record.view") ? (
            <LinkButton href={routes.contract(contract.id)} variant="secondary" icon={FileSignature}>
              Open contract {contract.number}
            </LinkButton>
          ) : current.status === "noa_issued" && !contract && can("contract.record.create") ? (
            <Button icon={FilePlus2} onClick={() => setContractOpen(true)}>
              Prepare contract
            </Button>
          ) : undefined
        }
      />

      {spine && stage ? (
        <Card title="Procurement lifecycle" description={`${current.activityRef} · traceability from proposal to contract`} icon={Route}>
          <LifecycleStepper stage={stage} />
          <div className="mt-5 overflow-x-auto pb-1 scroll-thin">
            <TraceabilityChain projectKey={spine.key} />
          </div>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Card padded={false}>
            <div className="px-5 pt-2">
              <Tabs tabs={tabs} value={tab} onChange={setTab} />
            </div>
            <div className="p-5">
              {tab === "recommendation" ? <RecommendationPanel award={current} /> : null}
              {tab === "bids" ? <BidComparison award={current} /> : null}
              {tab === "conflict" ? <ConflictChecksPanel award={current} /> : null}
              {tab === "noa" ? <NoaPanel award={current} /> : null}
              {tab === "documents" ? (
                <DocumentList documents={current.documents} canUpload={can("document.version.upload")} kinds={DOCUMENT_KINDS} onUpload={uploadDocument} emptyText="No documents attached to this award yet." />
              ) : null}
              {tab === "history" ? (
                <div className="space-y-6">
                  <HistoryTimeline history={current.history} workflow={awardWorkflow} />
                  {can("audit.trail.view") ? (
                    <div className="border-t border-slate-100 pt-4">
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Audit events this session</p>
                      <AuditTrailPanel entityType="awards" entityId={current.id} />
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </Card>
        </div>

        <div className="min-w-0 space-y-6">
          <WorkflowCard workflow={awardWorkflow} record={current} onDone={onDone} title="Decision">
            {current.status === "recommended" ? <GateList title="Award gates" items={gates} /> : null}
          </WorkflowCard>

          <Card title="Key facts">
            <DescriptionList
              columns={1}
              items={[
                { label: "Approved Budget for the Contract", value: formatMoney(current.abc) },
                { label: "Award amount", value: <span className="font-semibold">{formatMoney(current.amount)}</span>, hint: `Savings ${formatMoney(savings.amount)} (${formatPercent(savings.percent)})` },
                { label: "Mode", value: current.modeLabel },
                { label: "Fund source", value: current.fundSource },
                { label: "Decision", value: current.approvedAt ? `Approved ${formatDate(current.approvedAt)} · ${current.approvedByName}` : current.declinedAt ? `Declined ${formatDate(current.declinedAt)} · ${current.declinedByName}` : "Pending" },
              ]}
            />
          </Card>

          <Card title="Related records">
            <ul className="divide-y divide-slate-100">
              <RelatedLink label="Procurement activity" reference={current.activityRef} href={activity || spine ? routes.activity(current.activityId) : undefined} />
              {spine ? <RelatedLink label="Purchase request" reference={spine.prNo} href={routes.purchaseRequest(spine.prId)} /> : current.prNo ? <RelatedLink label="Purchase request" reference={current.prNo} /> : null}
              {spine?.cafId && spine.cafNo ? <RelatedLink label="CAF" reference={spine.cafNo} href={routes.caf(spine.cafId)} /> : null}
              <RelatedLink label="BAC resolution" reference={current.bacResolutionNo.replace("BAC Resolution No. ", "No. ")} href={resolution && canAny(["bac.activity.view", "bac.resolution.draft", "bac.resolution.approve"]) ? routes.bacResolution(resolution.id) : undefined} />
              <RelatedLink label="Supplier" reference={supplierName(current.supplierId)} href={can("supplier.record.view") ? routes.supplier(current.supplierId) : undefined} />
              {contract ? <RelatedLink label="Contract" reference={contract.number} href={can("contract.record.view") ? routes.contract(contract.id) : undefined} /> : null}
            </ul>
          </Card>
        </div>
      </div>

      <NewContractModal open={contractOpen} onClose={() => setContractOpen(false)} awardId={current.id} />
    </div>
  );
}

export default function AwardDetailPage() {
  return (
    <RequirePermission anyOf={AWARD_PERMISSIONS}>
      <AwardDetail />
    </RequirePermission>
  );
}
