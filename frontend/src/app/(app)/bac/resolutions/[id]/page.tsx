"use client";

import Link from "next/link";
import { useState } from "react";
import { useParams } from "next/navigation";
import { ArrowLeft, Briefcase, CalendarDays, FilePen, FileText, Info, ListOrdered, Printer, ScrollText, SearchX, UserRound } from "lucide-react";
import { AccessDenied, RequirePermission } from "@/components/access/guards";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Avatar, DescriptionList, Money } from "@/components/ui/data-display";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { DocumentList } from "@/components/workflow/documents";
import { HistoryTimeline } from "@/components/workflow/history";
import { TraceabilityChain } from "@/components/workflow/lifecycle";
import { WorkflowActions, WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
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
import { STAGES } from "@/mock/spine";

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
  const typeMeta = RESOLUTION_TYPE_META[current.type];

  function onDone(toStatus: string) {
    if (toStatus === "approved" && current.type === "recommend_award" && activity) {
      addNotification({
        title: `Award recommended — ${activity.ref}`,
        body: `BAC Resolution No. ${current.seq} recommends the award to ${supplierName(current.supplierId)} for ${formatMoney(current.amount)}. For the HoPE's decision in the Award module.`,
        href: routes.awards,
        module: "bac",
        tone: "warning",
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
          badges={
            <>
              <WorkflowStatusBadge workflow={resolutionWorkflow} status={current.status} size="md" />
              <Badge tone={typeMeta.tone} size="md">
                {typeMeta.label}
              </Badge>
            </>
          }
          meta={
            <>
              {activity ? (
                <MetaItem icon={Briefcase}>
                  <Link href={routes.activity(activity.id)} className="font-medium text-brand-700 hover:underline">
                    {activity.ref}
                  </Link>
                </MetaItem>
              ) : null}
              <MetaItem icon={CalendarDays}>Dated {formatDate(current.resolvedOn)}</MetaItem>
              <MetaItem icon={UserRound}>Drafted by {current.draftedByName}</MetaItem>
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

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="min-w-0 space-y-6 lg:col-span-2">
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
                        value: activity ? (
                          <span className="flex flex-wrap items-center gap-2">
                            <Link href={routes.activity(activity.id)} className="font-medium text-brand-700 hover:underline">
                              {activity.ref}
                            </Link>
                            <span>{activity.title}</span>
                            <StatusBadge label={STAGES[activity.stage].label} tone={STAGES[activity.stage].tone} />
                          </span>
                        ) : (
                          "—"
                        ),
                      },
                      { label: "Meeting", value: meeting ? <Link href={meetingHref(meeting.id)} className="font-medium text-brand-700 hover:underline">{meeting.number}</Link> : "—", hint: meeting?.title },
                      { label: "Approved Budget for the Contract", value: activity ? <Money value={activity.abc} /> : "—" },
                      ...(current.supplierId ? [{ label: "Bidder", value: <Link href={routes.supplier(current.supplierId)} className="font-medium text-brand-700 hover:underline">{supplierName(current.supplierId)}</Link> }] : []),
                      ...(current.amount ? [{ label: "Recommended contract amount", value: <Money value={current.amount} className="font-semibold" /> }] : []),
                      ...(current.modeLabel ? [{ label: "Recommended mode", value: current.modeLabel }] : []),
                      { label: "Drafted", value: `${current.draftedByName}, ${formatDateTime(current.draftedAt)}` },
                      { label: "Submitted", value: current.submittedAt ? formatDateTime(current.submittedAt) : "Not yet submitted" },
                      { label: "Approved", value: current.approvedAt ? `${current.approvedByName}, ${formatDateTime(current.approvedAt)}` : "Not yet approved" },
                    ]}
                  />
                </Card>
                {activity?.projectKey ? (
                  <Card title="Traceability" description="Upstream and downstream records of this procurement.">
                    <TraceabilityChain projectKey={activity.projectKey} />
                  </Card>
                ) : null}
              </>
            ) : null}

            {tab === "documents" ? (
              <Card title="Documents" description="Signed copies and the evidence the decision relies on.">
                <DocumentList documents={current.documents} canUpload={can("bac.resolution.draft")} kinds={DOCUMENT_KINDS} onUpload={upload} emptyText="No documents attached yet." />
              </Card>
            ) : null}

            {tab === "history" ? (
              <Card title="History">
                <HistoryTimeline history={current.history} workflow={resolutionWorkflow} />
              </Card>
            ) : null}
          </div>

          <div className="space-y-6">
            <Card title="Status & actions">
              <div className="space-y-4">
                <div>
                  <WorkflowStatusBadge workflow={resolutionWorkflow} status={current.status} size="md" />
                  <p className="mt-2 text-sm text-slate-600">{resolutionWorkflow.states[current.status]?.description}</p>
                </div>
                <WorkflowActions workflow={resolutionWorkflow} record={current} onDone={onDone} />
                <p className="flex items-start gap-1.5 border-t border-slate-100 pt-3 text-xs text-slate-500">
                  <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  The person who drafted or submitted a resolution cannot approve it. Every action is recorded in the history and audit trail.
                </p>
              </div>
            </Card>

            <Card title="Key facts">
              <DescriptionList
                columns={1}
                items={[
                  { label: "Resolution No.", value: current.seq },
                  { label: "Activity", value: activity ? `${activity.ref} — ${activity.title}` : "Not linked" },
                  { label: "Stage of the procurement", value: activity ? <StatusBadge label={STAGES[activity.stage].label} tone={STAGES[activity.stage].tone} /> : "—" },
                  ...(current.amount ? [{ label: "Amount", value: <Money value={current.amount} /> }] : []),
                ]}
              />
            </Card>

            {composition ? (
              <Card title="Signatories" description={`Composition in force on ${formatDate(current.resolvedOn)} — Office Order No. ${composition.officeOrderNo}`}>
                <ul className="space-y-3">
                  {composition.members
                    .filter((member) => member.voting)
                    .map((member) => (
                      <li key={member.key} className="flex items-center gap-3">
                        <Avatar name={member.name} size="sm" />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-slate-900">{member.name}</span>
                          <span className="block text-xs text-slate-500">{MEMBER_ROLE_META[member.role].label}</span>
                        </span>
                      </li>
                    ))}
                </ul>
              </Card>
            ) : null}
          </div>
        </div>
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
