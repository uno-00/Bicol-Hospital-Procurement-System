"use client";

import { useState } from "react";
import { ClipboardList, FileText, ListOrdered, NotebookPen, SearchX, Users } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { DescriptionList } from "@/components/ui/data-display";
import { EmptyState } from "@/components/ui/feedback";
import { Drawer } from "@/components/ui/modal";
import { Tabs } from "@/components/ui/tabs";
import { TextLink } from "@/components/ui/text-link";
import { DocumentList } from "@/components/workflow/documents";
import { HistoryTimeline } from "@/components/workflow/history";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { formatDateTime, formatTime } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { updateRecord } from "@/mock/modules/bac/mutations";
import { daysFromToday } from "@/mock/clock";
import { useCollection, useRecord } from "@/mock/hooks";
import { MEETING_TYPE_META } from "@/mock/modules/bac/labels";
import { quorumOf } from "@/mock/modules/bac/selectors";
import type { BacCommittee, BacMeeting, BacResolution } from "@/mock/modules/bac/types";
import { meetingWorkflow } from "@/mock/modules/bac/workflows";
import { actorOf, useSession } from "@/mock/session";
import { STAGES } from "@/mock/spine";
import { AttendancePanel } from "./attendance-panel";
import { MinutesPanel } from "./minutes-panel";
import { MycaActivityStatus } from "./myca-activity-link";
import { NextStepSection } from "./next-step";
import { useActivityDirectory } from "./use-activity-directory";

const DOCUMENT_KINDS = ["Notice of meeting", "Attendance sheet", "Minutes (signed copy)", "Meeting material", "TWG report", "Abstract of bids"];

function Body({ meeting }: { meeting: BacMeeting }) {
  const { user, can } = useSession();
  const [tab, setTab] = useState("overview");
  const committees = useCollection<BacCommittee>("bacCommittees");
  const resolutions = useCollection<BacResolution>("bacResolutions");
  const { byId: activities } = useActivityDirectory();
  const committee = committees.find((candidate) => candidate.id === meeting.committeeId);
  const related = resolutions.filter((resolution) => resolution.meetingId === meeting.id);
  const quorum = quorumOf(meeting);
  const presentCount = meeting.attendance.filter((entry) => entry.present).length;
  const onTheDay = daysFromToday(meeting.scheduledAt) <= 0;
  const attendanceEditable = can("bac.activity.record") && meeting.status === "scheduled" && onTheDay;

  function upload(file: { name: string; sizeKb: number; fileType: "pdf" | "docx" | "xlsx" | "jpg" | "png" }, kind: string) {
    if (!user) {
      return;
    }

    const document = { id: newId("doc"), name: file.name, kind, fileType: file.fileType, sizeKb: file.sizeKb, version: 1, status: "pending_review" as const, uploadedAt: nowIso(), uploadedBy: user.name };

    updateRecord<BacMeeting>("bacMeetings", meeting.id, (current) => ({ documents: [document, ...current.documents] }), actorOf(user), `Uploaded ${file.name} to ${meeting.number}`, {
      historyAction: `Document uploaded — ${kind}`,
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-slate-600">
        <WorkflowStatusBadge workflow={meetingWorkflow} status={meeting.status} size="md" />
        <span className="tabular-nums">
          {formatDateTime(meeting.scheduledAt)}
          {meeting.endsAt ? ` – ${formatTime(meeting.endsAt)}` : ""}
        </span>
        <span>{meeting.venue}</span>
      </div>

      <NextStepSection workflow={meetingWorkflow} record={meeting} />

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "overview", label: "Overview", icon: ClipboardList },
          { id: "attendance", label: "Attendance", icon: Users, count: presentCount },
          { id: "minutes", label: "Minutes", icon: NotebookPen },
          { id: "documents", label: "Documents", icon: FileText, count: meeting.documents.length },
          { id: "history", label: "History", icon: ListOrdered, count: meeting.history.length },
        ]}
      />

      {tab === "overview" ? (
        <div className="space-y-6">
          <DescriptionList
            items={[
              { label: "Committee", value: committee?.name ?? "—" },
              {
                label: "Quorum",
                value: quorum.recorded ? `${quorum.present} of ${quorum.voting} voting members present (${quorum.met ? "met" : "not met"})` : "Not yet recorded",
              },
              {
                label: "Procurement activity",
                span: 2,
                value:
                  meeting.activityIds.length === 0 ? (
                    "—"
                  ) : (
                    <ul className="space-y-2">
                      {meeting.activityIds.map((id) => {
                        const activity = activities.get(id);

                        return (
                          <li key={id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <TextLink href={routes.activity(id)}>{activity?.ref ?? id}</TextLink>
                            <span className="text-slate-600">{activity?.title}</span>
                            {activity ? <StatusBadge label={STAGES[activity.stage].label} tone={STAGES[activity.stage].tone} /> : null}
                            <MycaActivityStatus activityId={id} />
                          </li>
                        );
                      })}
                    </ul>
                  ),
              },
              {
                label: "Resolutions",
                span: 2,
                value:
                  related.length === 0 ? (
                    "—"
                  ) : (
                    <span className="flex flex-col items-start gap-1">
                      {related.map((resolution) => (
                        <TextLink key={resolution.id} href={routes.bacResolution(resolution.id)}>
                          BAC Resolution No. {resolution.seq}
                        </TextLink>
                      ))}
                    </span>
                  ),
              },
            ]}
          />
          <section>
            <h3 className="text-sm font-semibold text-slate-900">Agenda</h3>
            <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-slate-700 marker:text-slate-500">
              {meeting.agenda.map((item) => (
                <li key={item} className="pl-1">
                  {item}
                </li>
              ))}
            </ol>
          </section>
        </div>
      ) : null}

      {tab === "attendance" ? (
        <AttendancePanel
          key={meeting.updatedAt}
          meeting={meeting}
          editable={attendanceEditable}
          lockedNote={
            meeting.status === "scheduled" && !onTheDay
              ? "Attendance is recorded on the day of the meeting."
              : meeting.status !== "scheduled"
                ? "Attendance was locked when the meeting was recorded as held."
                : undefined
          }
        />
      ) : null}

      {tab === "minutes" ? <MinutesPanel key={meeting.updatedAt} meeting={meeting} editable={can("bac.activity.record") && meeting.status === "held"} /> : null}

      {tab === "documents" ? (
        <DocumentList documents={meeting.documents} canUpload={!PROCUREMENT_FROM_API && can("bac.activity.record") && meeting.status !== "cancelled"} kinds={DOCUMENT_KINDS} onUpload={upload} emptyText="No documents attached to this meeting." />
      ) : null}

      {tab === "history" ? <HistoryTimeline history={meeting.history} workflow={meetingWorkflow} /> : null}
    </div>
  );
}

/** Side panel for one BAC meeting: agenda, attendance and quorum, minutes, documents and history. */
export function MeetingDrawer({ meetingId, onClose }: { meetingId: string | null; onClose: () => void }) {
  const meeting = useRecord<BacMeeting>("bacMeetings", meetingId);

  return (
    <Drawer open={meetingId !== null} onClose={onClose} width="lg" title={meeting?.title ?? "BAC meeting"} description={meeting ? `${meeting.number} · ${MEETING_TYPE_META[meeting.type].label}` : undefined}>
      {meeting ? <Body key={meeting.id} meeting={meeting} /> : <EmptyState icon={SearchX} title="Meeting not found" description="The link may be incorrect, or the meeting is no longer on record." />}
    </Drawer>
  );
}
