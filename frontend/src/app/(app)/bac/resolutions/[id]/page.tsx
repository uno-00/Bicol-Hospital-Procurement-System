"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { ArrowLeft, FilePen, FileText, Info, ListOrdered, Printer, ScrollText, SearchX } from "lucide-react";
import { AccessDenied, RequirePermission } from "@/components/access/guards";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Avatar, DescriptionList, Money, RefCode } from "@/components/ui/data-display";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { TextLink } from "@/components/ui/text-link";
import { DocumentList } from "@/components/workflow/documents";
import { HistoryTimeline } from "@/components/workflow/history";
import { LifecycleStepper, TraceabilityChain } from "@/components/workflow/lifecycle";
import { RecordLayout } from "@/components/workflow/record-layout";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { LinkedRecordList, type LinkedRecord } from "@/features/bac/linked-records";
import { NextStepCard } from "@/features/bac/next-step";
import { ResolutionDocument } from "@/features/bac/resolution-document";
import { ResolutionFormModal } from "@/features/bac/resolution-form-modal";
import { useActivityDirectory } from "@/features/bac/use-activity-directory";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { addNotification, newId, nowIso } from "@/mock/actions";
import { supplierName } from "@/mock/directory";
import { useCollection, useRecord } from "@/mock/hooks";
import { BAC_COMMITTEE_ID, MEMBER_ROLE_META, RESOLUTION_TYPE_META } from "@/mock/modules/bac/labels";
import { meetingHref } from "@/mock/modules/bac/links";
import { updateRecord } from "@/mock/modules/bac/mutations";
import { versionOn } from "@/mock/modules/bac/selectors";
import type { BacCommittee, BacMeeting, BacResolution } from "@/mock/modules/bac/types";
import { resolutionWorkflow } from "@/mock/modules/bac/workflows";
import { canSeeOffice } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";

const DOCUMENT_KINDS = ["Signed resolution", "TWG report", "Abstract of bids", "Post-qualification report", "Supporting document"];

function ResolutionDetail() {
  const { id } = useParams<{ id: string }>();
  const { user, can } = useSession();
  const resolution = useRecord<BacResolution>("bacResolutions", id);
  const committees = useCollection<BacCommittee>("bacCommittees");
  const meetings = useCollection<BacMeeting>("bacMeetings");
  const { byId: activities } = useActivityDirectory();
  const [tab, setTab] = useState("text");
  const [editing, setEditing] = useState(false);

  if (!user) {
    return null;
  }

  if (!resolution) {
    return (
      <Card>
        <EmptyState
          icon={SearchX}
          title="Resolution not found"
          description="The link may be incorrect, or the resolution is no longer on record."
          action={
            <LinkButton href={routes.bacResolutions} variant="secondary" icon={ArrowLeft}>
              Back to resolutions
            </LinkButton>
          }
        />
      </Card>
    );
  }

  if (!canSeeOffice(user, resolution.officeId)) {
    return <AccessDenied title="This resolution is outside your office scope" />;
  }

  const current = resolution;
  const committee = committees.find((candidate) => candidate.id === BAC_COMMITTEE_ID);
  const activity = current.activityId ? activities.get(current.activityId) : undefined;
  const meeting = meetings.find((candidate) => candidate.id === current.meetingId);
  const editable = can("bac.resolution.draft") && (current.status === "draft" || current.status === "returned");
  const lastReturn = [...current.history].reverse().find((entry) => entry.actionCode === "return");
  const composition = committee ? versionOn(committee, current.resolvedOn) : undefined;
  const signatories = composition ? composition.members.filter((member) => member.voting) : [];
  const typeMeta = RESOLUTION_TYPE_META[current.type];
  const projectKey = activity?.projectKey;
  const otherLinks: LinkedRecord[] = [
    ...(activity && !projectKey ? [{ label: "Procurement activity", reference: activity.ref, href: routes.activity(activity.id) }] : []),
    ...(meeting ? [{ label: "BAC meeting", reference: meeting.number, href: meetingHref(meeting.id) }] : []),
  ];

  function onDone(toStatus: string) {
    if (toStatus === "approved" && current.type === "recommend_award" && activity) {
      addNotification({
        title: `Award recommended — ${activity.ref}`,
        body: `BAC Resolution No. ${current.seq} recommends the award to ${supplierName(current.supplierId)} for ${formatMoney(current.amount)}. For the HoPE's decision in the Award module.`,
        href: routes.awards,
        module: "bac",
        tone: "info",
        recipientRoleCodes: ["hope"],
      });
    }
  }

  function upload(file: { name: string; sizeKb: number; fileType: "pdf" | "docx" | "xlsx" | "jpg" | "png" }, kind: string) {
    if (!user) {
      return;
    }

    const document = { id: newId("doc"), name: file.name, kind, fileType: file.fileType, sizeKb: file.sizeKb, version: 1, status: "pending_review" as const, uploadedAt: nowIso(), uploadedBy: user.name };

    updateRecord<BacResolution>("bacResolutions", current.id, (record) => ({ documents: [document, ...record.documents] }), actorOf(user), `Uploaded ${file.name} to ${current.number}`, {
      historyAction: `Document uploaded — ${kind}`,
    });
  }

  return (
    <>
      <div className="space-y-6 print:hidden">
        <PageHeader
          title={`BAC Resolution No. ${current.seq}`}
          description={current.title}
          breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "BAC & MYCA" }, { label: "Resolutions", href: routes.bacResolutions }, { label: `No. ${current.seq}` }]}
          badges={<WorkflowStatusBadge workflow={resolutionWorkflow} status={current.status} size="md" />}
          meta={
            <>
              <MetaItem>{typeMeta.label}</MetaItem>
              {activity ? (
                <MetaItem>
                  <RefCode>{activity.ref}</RefCode>
                </MetaItem>
              ) : null}
              <MetaItem>Dated {formatDate(current.resolvedOn)}</MetaItem>
              {current.amount ? (
                <MetaItem>
                  <Money value={current.amount} className="font-medium text-slate-800" />
                </MetaItem>
              ) : null}
            </>
          }
          actions={
            <>
              {editable ? (
                <Button variant="secondary" icon={FilePen} onClick={() => setEditing(true)}>
                  Edit text
                </Button>
              ) : null}
              <Button variant="secondary" icon={Printer} onClick={() => window.print()}>
                Print
              </Button>
            </>
          }
        />

        {current.status === "returned" && lastReturn ? (
          <Alert tone="warning" title={`Returned by ${lastReturn.actorName} on ${formatDateTime(lastReturn.at)}`}>
            “{lastReturn.reason}” Revise the text, then submit it again.
          </Alert>
        ) : null}

        <RecordLayout
          lifecycle={activity ? <LifecycleStepper stage={activity.stage} /> : undefined}
          tabs={
            <Tabs
              value={tab}
              onChange={setTab}
              tabs={[
                { id: "text", label: "Resolution text", icon: ScrollText },
                { id: "details", label: "Details", icon: Info },
                { id: "documents", label: "Documents", icon: FileText, count: current.documents.length },
                { id: "history", label: "History", icon: ListOrdered, count: current.history.length },
              ]}
            />
          }
          actions={<NextStepCard workflow={resolutionWorkflow} record={current} onDone={onDone} />}
          aside={
            projectKey || otherLinks.length > 0 ? (
              <Card title="Linked records">
                {projectKey ? <TraceabilityChain projectKey={projectKey} variant="list" /> : null}
                <LinkedRecordList records={otherLinks} className={projectKey ? "mt-2 border-t border-slate-100 pt-2" : undefined} />
              </Card>
            ) : undefined
          }
        >
          {tab === "text" ? (
            <Card padded={false}>
              <div className="overflow-x-auto px-5 py-8 sm:px-10">
                <ResolutionDocument resolution={current} committee={committee} />
              </div>
            </Card>
          ) : null}

          {tab === "details" ? (
            <>
              <Card title="Decision details">
                <DescriptionList
                  items={[
                    { label: "Type", value: typeMeta.label },
                    { label: "Dated", value: formatDate(current.resolvedOn) },
                    {
                      label: "Procurement activity",
                      span: 2,
                      value: activity ? <TextLink href={routes.activity(activity.id)}>{activity.ref}</TextLink> : "—",
                      hint: activity?.title,
                    },
                    { label: "Meeting", value: meeting ? <TextLink href={meetingHref(meeting.id)}>{meeting.number}</TextLink> : "—", hint: meeting?.title },
                    { label: "Approved Budget for the Contract", value: activity ? <Money value={activity.abc} /> : "—" },
                    ...(current.supplierId ? [{ label: "Bidder", value: <TextLink href={routes.supplier(current.supplierId)}>{supplierName(current.supplierId)}</TextLink> }] : []),
                    ...(current.amount ? [{ label: "Recommended contract amount", value: <Money value={current.amount} className="font-semibold" /> }] : []),
                    ...(current.modeLabel ? [{ label: "Recommended mode", value: current.modeLabel }] : []),
                    { label: "Drafted", value: `${current.draftedByName}, ${formatDateTime(current.draftedAt)}` },
                    { label: "Submitted", value: current.submittedAt ? formatDateTime(current.submittedAt) : "Not yet submitted" },
                    { label: "Approved", value: current.approvedAt ? `${current.approvedByName}, ${formatDateTime(current.approvedAt)}` : "Not yet approved" },
                  ]}
                />
              </Card>
              {composition && signatories.length > 0 ? (
                <Card title="Signatories" description={`Voting members in force on ${formatDate(current.resolvedOn)} under Office Order No. ${composition.officeOrderNo}.`}>
                  <ul className="divide-y divide-slate-100">
                    {signatories.map((member) => (
                      <li key={member.key} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                        <Avatar name={member.name} size="sm" />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900">{member.name}</span>
                        <span className="shrink-0 text-xs text-slate-500">{MEMBER_ROLE_META[member.role].label}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
              ) : null}
            </>
          ) : null}

          {tab === "documents" ? (
            <Card title="Documents">
              <DocumentList documents={current.documents} canUpload={!PROCUREMENT_FROM_API && can("bac.resolution.draft")} kinds={DOCUMENT_KINDS} onUpload={upload} emptyText="No documents attached yet." />
            </Card>
          ) : null}

          {tab === "history" ? (
            <Card title="History">
              <HistoryTimeline history={current.history} workflow={resolutionWorkflow} />
            </Card>
          ) : null}
        </RecordLayout>
      </div>

      <div className="hidden print:block">
        <ResolutionDocument resolution={current} committee={committee} />
      </div>

      <ResolutionFormModal open={editing} resolution={current} onClose={() => setEditing(false)} onSaved={() => setEditing(false)} />
    </>
  );
}

export default function ResolutionPage() {
  return (
    <RequirePermission anyOf={["bac.activity.view", "bac.resolution.draft", "bac.resolution.approve"]}>
      <ResolutionDetail />
    </RequirePermission>
  );
}
