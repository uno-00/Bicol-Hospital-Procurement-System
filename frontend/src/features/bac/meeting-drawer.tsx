"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarDays, ClipboardList, FileText, ListOrdered, MapPin, NotebookPen, SearchX, Users } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { DescriptionList } from "@/components/ui/data-display";
import { EmptyState } from "@/components/ui/feedback";
import { Drawer } from "@/components/ui/modal";
import { Tabs } from "@/components/ui/tabs";
import { DocumentList } from "@/components/workflow/documents";
import { HistoryTimeline } from "@/components/workflow/history";
import { WorkflowActions, WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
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
      <div className="space-y-3 rounded-xl border border-slate-200 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <WorkflowStatusBadge workflow={meetingWorkflow} status={meeting.status} size="md" />
          <Badge tone={MEETING_TYPE_META[meeting.type].tone}>{MEETING_TYPE_META[meeting.type].label}</Badge>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="size-4 text-slate-400" aria-hidden />
            {formatDateTime(meeting.scheduledAt)}
            {meeting.endsAt ? ` – ${formatTime(meeting.endsAt)}` : ""}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="size-4 text-slate-400" aria-hidden />
            {meeting.venue}
          </span>
        </div>
        <p className="text-xs text-slate-500">{meetingWorkflow.states[meeting.status]?.description}</p>
        <WorkflowActions workflow={meetingWorkflow} record={meeting} size="sm" />
      </div>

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
        <div className="space-y-5">
          <DescriptionList
            items={[
              { label: "Reference", value: meeting.number },
              { label: "Committee", value: committee?.name ?? "—" },
              {
                label: "Procurement activity",
                span: 2,
                value:
                  meeting.activityIds.length === 0 ? (
                    "—"
                  ) : (
                    <ul className="space-y-1.5">
                      {meeting.activityIds.map((id) => {
                        const activity = activities.get(id);

                        return (
                          <li key={id} className="flex flex-wrap items-center gap-2">
                            <Link href={routes.activity(id)} className="font-medium text-brand-700 hover:underline">
                              {activity?.ref ?? id}
                            </Link>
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
                label: "Quorum",
                value: quorum.recorded ? `${quorum.present} of ${quorum.voting} voting members present (${quorum.met ? "met" : "not met"})` : "Not yet recorded",
              },
              {
                label: "Resolutions",
                value:
                  related.length === 0 ? (
                    "—"
                  ) : (
                    <span className="flex flex-col gap-1">
                      {related.map((resolution) => (
                        <Link key={resolution.id} href={routes.bacResolution(resolution.id)} className="font-medium text-brand-700 hover:underline">
                          BAC Resolution No. {resolution.seq}
                        </Link>
                      ))}
                    </span>
                  ),
              },
            ]}
          />
          <section>
            <h3 className="mb-2 text-sm font-semibold text-slate-900">Agenda</h3>
            <ol className="space-y-2">
              {meeting.agenda.map((item, index) => (
                <li key={item} className="flex gap-3 rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700">{index + 1}</span>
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
        <DocumentList documents={meeting.documents} canUpload={can("bac.activity.record") && meeting.status !== "cancelled"} kinds={DOCUMENT_KINDS} onUpload={upload} emptyText="No documents attached to this meeting." />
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
