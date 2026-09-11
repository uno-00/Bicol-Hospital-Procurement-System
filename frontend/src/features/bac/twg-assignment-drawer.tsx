"use client";

import Link from "next/link";
import { useState } from "react";
import { FileSignature, SearchX, UserRoundPlus } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, DescriptionList } from "@/components/ui/data-display";
import { EmptyState, ProgressBar } from "@/components/ui/feedback";
import { Drawer } from "@/components/ui/modal";
import { HistoryTimeline } from "@/components/workflow/history";
import { WorkflowActions, WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { cn } from "@/lib/cn";
import { formatDate, formatDateTime } from "@/lib/format";
import { useCollection, useRecord } from "@/mock/hooks";
import { DECLARATION_META, MEMBER_ROLE_META } from "@/mock/modules/bac/labels";
import { COI_DECLARATION_TEXT } from "@/mock/modules/bac/rules";
import { declarationSummary } from "@/mock/modules/bac/selectors";
import type { BacCommittee, TwgAssignment, TwgAssignmentMember } from "@/mock/modules/bac/types";
import { twgAssignmentWorkflow } from "@/mock/modules/bac/workflows";
import { useSession } from "@/mock/session";
import { CoiDeclarationModal, type DeclarationMode } from "./coi-declaration-modal";
import { MycaActivityStatus } from "./myca-activity-link";
import { ReplaceMemberModal } from "./replace-member-modal";
import { SampleNote } from "./sample-note";

function MemberRow({
  member,
  canSign,
  canRecord,
  canReplace,
  onDeclare,
  onReplace,
}: {
  member: TwgAssignmentMember;
  canSign: boolean;
  canRecord: boolean;
  canReplace: boolean;
  onDeclare: (mode: DeclarationMode) => void;
  onReplace: () => void;
}) {
  const declaration = DECLARATION_META[member.declaration.status];

  return (
    <li className={cn("space-y-2 px-4 py-3", member.replaced && "bg-slate-50/80")}>
      <div className="flex flex-wrap items-start gap-3">
        <Avatar name={member.name} size="sm" className={member.replaced ? "opacity-50" : undefined} />
        <div className="min-w-0 flex-1">
          <p className={cn("text-sm font-medium", member.replaced ? "text-slate-500 line-through" : "text-slate-900")}>{member.name}</p>
          <p className="text-xs text-slate-500">{member.position}</p>
        </div>
        <Badge tone={MEMBER_ROLE_META[member.role].tone}>{MEMBER_ROLE_META[member.role].label}</Badge>
        {member.replaced ? <StatusBadge label="Replaced" tone="neutral" /> : <StatusBadge label={declaration.label} tone={declaration.tone} />}
      </div>
      <div className="pl-11 text-xs text-slate-500">
        {member.replaced ? (
          <p>
            Replaced on {formatDate(member.replaced.at)} by {member.replaced.byName} — “{member.replaced.reason}”
          </p>
        ) : member.declaration.at ? (
          <p>
            {member.declaration.selfDeclared ? "Signed in BPMS" : `Signed form recorded by ${member.declaration.recordedByName ?? "the Secretariat"}`} · {formatDateTime(member.declaration.at)}
          </p>
        ) : (
          <p>Not yet declared.</p>
        )}
        {member.declaration.note && !member.replaced ? <p className="mt-1 rounded-md bg-slate-100 px-2 py-1 text-slate-700">“{member.declaration.note}”</p> : null}
      </div>
      {canSign || canRecord || canReplace ? (
        <div className="flex flex-wrap gap-2 pl-11">
          {canSign ? (
            <Button size="xs" icon={FileSignature} onClick={() => onDeclare("self")}>
              Sign my declaration
            </Button>
          ) : null}
          {canRecord ? (
            <Button size="xs" variant="secondary" onClick={() => onDeclare("record")}>
              Record signed form
            </Button>
          ) : null}
          {canReplace ? (
            <Button size="xs" variant={member.declaration.status === "conflict" ? "primary" : "ghost"} icon={UserRoundPlus} onClick={onReplace}>
              Replace
            </Button>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

function Body({ assignment }: { assignment: TwgAssignment }) {
  const { user, can } = useSession();
  const committees = useCollection<BacCommittee>("bacCommittees");
  const committee = committees.find((candidate) => candidate.id === assignment.committeeId);
  const [declaring, setDeclaring] = useState<{ member: TwgAssignmentMember; mode: DeclarationMode } | null>(null);
  const [replacing, setReplacing] = useState<TwgAssignmentMember | null>(null);
  const summary = declarationSummary(assignment);
  const open = assignment.status !== "released";
  const manages = can("bac.twg.assign") && open;

  return (
    <div className="space-y-6">
      <div className="space-y-3 rounded-xl border border-slate-200 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <WorkflowStatusBadge workflow={twgAssignmentWorkflow} status={assignment.status} size="md" />
          <span className="text-xs text-slate-500">{twgAssignmentWorkflow.states[assignment.status]?.description}</span>
        </div>
        <WorkflowActions workflow={twgAssignmentWorkflow} record={assignment} size="sm" />
      </div>

      <DescriptionList
        items={[
          {
            label: "Procurement activity",
            value: (
              <span className="flex flex-col gap-1.5">
                <Link href={routes.activity(assignment.activityId)} className="font-medium text-brand-700 hover:underline">
                  {assignment.activityRef}
                </Link>
                <MycaActivityStatus activityId={assignment.activityId} />
              </span>
            ),
            hint: assignment.activityTitle,
            span: 2,
          },
          { label: "Technical Working Group", value: committee?.name ?? "—" },
          { label: "Assigned", value: `${formatDate(assignment.assignedAt)} by ${assignment.assignedByName}` },
          {
            label: "Scope of work",
            span: 2,
            value: (
              <span className="flex flex-wrap gap-1.5">
                {assignment.scope.map((item) => (
                  <Badge key={item} tone="neutral">
                    {item}
                  </Badge>
                ))}
              </span>
            ),
          },
          ...(assignment.remarks ? [{ label: "Remarks", value: assignment.remarks, span: 2 as const }] : []),
          ...(assignment.releasedAt ? [{ label: "Released", value: formatDateTime(assignment.releasedAt) }] : []),
        ]}
      />

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">Members and declarations</h3>
          <span className="text-xs text-slate-500">
            {summary.signed} of {summary.total} declared{summary.conflicts.length > 0 ? ` · ${summary.conflicts.length} conflict` : ""}
          </span>
        </div>
        <ProgressBar value={summary.signed} max={Math.max(1, summary.total)} tone={summary.conflicts.length > 0 ? "danger" : summary.pending.length > 0 ? "warning" : "success"} />
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {assignment.members.map((member) => {
            const pending = member.declaration.status === "pending" && !member.replaced && open;

            return (
              <MemberRow
                key={member.key}
                member={member}
                canSign={pending && Boolean(user && member.userId === user.id)}
                canRecord={pending && can("bac.twg.assign")}
                canReplace={manages && !member.replaced}
                onDeclare={(mode) => setDeclaring({ member, mode })}
                onReplace={() => setReplacing(member)}
              />
            );
          })}
        </ul>
        <details className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-600">
          <summary className="cursor-pointer font-medium text-slate-700">Declaration wording</summary>
          <p className="mt-2">{COI_DECLARATION_TEXT}</p>
          <SampleNote className="mt-2" note="Declaration wording awaiting BRHMC confirmation" />
        </details>
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">History</h3>
        <HistoryTimeline history={assignment.history} workflow={twgAssignmentWorkflow} />
      </section>

      <CoiDeclarationModal assignment={assignment} member={declaring?.member ?? null} mode={declaring?.mode ?? "record"} onClose={() => setDeclaring(null)} />
      <ReplaceMemberModal assignment={assignment} member={replacing} onClose={() => setReplacing(null)} />
    </div>
  );
}

/** Side panel for one TWG assignment, opened from the assignments table or a notification link. */
export function TwgAssignmentDrawer({ assignmentId, onClose }: { assignmentId: string | null; onClose: () => void }) {
  const assignment = useRecord<TwgAssignment>("twgAssignments", assignmentId);

  return (
    <Drawer
      open={assignmentId !== null}
      onClose={onClose}
      width="lg"
      title={assignment ? `${assignment.number} — TWG assignment` : "TWG assignment"}
      description={assignment ? `${assignment.activityRef} · ${assignment.activityTitle}` : undefined}
    >
      {assignment ? (
        <Body key={assignment.id} assignment={assignment} />
      ) : (
        <EmptyState icon={SearchX} title="Assignment not found" description="The link may be incorrect, or the assignment is no longer on record." />
      )}
    </Drawer>
  );
}
