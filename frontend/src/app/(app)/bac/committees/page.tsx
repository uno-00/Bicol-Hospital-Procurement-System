"use client";

import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, CalendarClock, ChevronRight, ClipboardCheck, FilePen, Plus, Users, UsersRound } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Avatar, DescriptionList } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { Alert, EmptyState, PageSkeleton } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Tabs } from "@/components/ui/tabs";
import { DocumentList } from "@/components/workflow/documents";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { CompositionChangeModal } from "@/features/bac/composition-change-modal";
import { CompositionHistory } from "@/features/bac/composition-history";
import { MemberRow } from "@/features/bac/member-card";
import { NewTwgModal } from "@/features/bac/new-twg-modal";
import { SampleNote } from "@/features/bac/sample-note";
import { TwgAssignModal } from "@/features/bac/twg-assign-modal";
import { TwgAssignmentDrawer } from "@/features/bac/twg-assignment-drawer";
import { useActivityDirectory } from "@/features/bac/use-activity-directory";
import { formatDate } from "@/lib/format";
import { DEMO_TODAY } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import { MEMBER_ROLE_META } from "@/mock/modules/bac/labels";
import { assignmentHref, committeeTabHref, type CommitteeTab } from "@/mock/modules/bac/links";
import { BAC_MAX_VOTING_MEMBERS, BAC_MIN_VOTING_MEMBERS, QUORUM_RULE_TEXT, quorumRequired } from "@/mock/modules/bac/rules";
import { declarationSummary, versionOn, votingMembers } from "@/mock/modules/bac/selectors";
import type { BacCommittee, CommitteeMember, TwgAssignment } from "@/mock/modules/bac/types";
import { twgAssignmentWorkflow } from "@/mock/modules/bac/workflows";
import { canSeeOffice } from "@/mock/people";
import { useSession } from "@/mock/session";
import { STAGES } from "@/mock/spine";

function byRole(a: CommitteeMember, b: CommitteeMember): number {
  return MEMBER_ROLE_META[a.role].order - MEMBER_ROLE_META[b.role].order || a.name.localeCompare(b.name);
}

function MemberList({ members }: { members: CommitteeMember[] }) {
  return (
    <ul className="divide-y divide-slate-100">
      {[...members].sort(byRole).map((member) => (
        <MemberRow key={member.key} member={member} />
      ))}
    </ul>
  );
}

function TwgCard({
  committee,
  assignments,
  canCompose,
  onChange,
  onShowAssignments,
}: {
  committee: BacCommittee;
  assignments: TwgAssignment[];
  canCompose: boolean;
  onChange: () => void;
  onShowAssignments: () => void;
}) {
  const version = versionOn(committee, DEMO_TODAY);
  const mine = assignments.filter((assignment) => assignment.committeeId === committee.id);
  const active = mine.filter((assignment) => assignment.status === "active").length;
  const pending = mine.filter((assignment) => assignment.status === "pending_coi").length;

  return (
    <Card
      title={committee.name}
      description={`${committee.code} · Office Order No. ${version.officeOrderNo} · since ${formatDate(version.effectiveFrom)}`}
      actions={
        canCompose ? (
          <Button size="sm" variant="secondary" icon={FilePen} onClick={onChange}>
            Record change
          </Button>
        ) : undefined
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <span>
            {active} active assignment{active === 1 ? "" : "s"}
            {pending > 0 ? ` · ${pending} awaiting declarations` : ""}
          </span>
          <button type="button" onClick={onShowAssignments} className="group/link inline-flex items-center gap-1 rounded text-sm font-medium text-slate-600 hover:text-slate-900">
            View assignments
            <ArrowRight className="size-3.5 text-slate-400 transition-transform duration-150 group-hover/link:translate-x-0.5 group-hover/link:text-slate-600" aria-hidden />
          </button>
        </div>
      }
    >
      <p className="text-sm text-slate-600">{committee.mandate}</p>
      <div className="mt-2">
        <MemberList members={version.members} />
      </div>
      <details className="group border-t border-slate-100 pt-3">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded text-sm font-medium text-slate-600 hover:text-slate-900 [&::-webkit-details-marker]:hidden">
          <ChevronRight className="size-4 text-slate-400 transition-transform duration-200 group-open:rotate-90" aria-hidden />
          Composition history ({committee.versions.length})
        </summary>
        <div className="mt-4">
          <CompositionHistory committee={committee} />
        </div>
      </details>
    </Card>
  );
}

function CommitteesContent() {
  const { user, can, canAny } = useSession();
  const router = useRouter();
  const params = useSearchParams();
  const committees = useCollection<BacCommittee>("bacCommittees");
  const assignments = useCollection<TwgAssignment>("twgAssignments");
  const { byId: activities } = useActivityDirectory();
  const [changingId, setChangingId] = useState<string | null>(null);
  const [newTwg, setNewTwg] = useState(false);
  const [newBac, setNewBac] = useState(false);
  const [assigning, setAssigning] = useState(false);

  const assignmentId = params.get("assignment");
  const tabParam = params.get("tab");
  const tab: CommitteeTab = tabParam === "bac" || tabParam === "twg" || tabParam === "assignments" ? tabParam : assignmentId ? "assignments" : "bac";

  const visibleCommittees = useMemo(() => committees.filter((committee) => user && canSeeOffice(user, committee.officeId)), [committees, user]);
  const visibleAssignments = useMemo(() => assignments.filter((assignment) => user && canSeeOffice(user, assignment.officeId)), [assignments, user]);

  if (!user) {
    return null;
  }

  const bac = visibleCommittees.find((committee) => committee.kind === "bac");
  const twgs = visibleCommittees.filter((committee) => committee.kind === "twg");
  const canCompose = canAny(["bac.committee.manage", "bac.member.manage"]);
  const changing = visibleCommittees.find((committee) => committee.id === changingId);
  const bacVersion = bac ? versionOn(bac, DEMO_TODAY) : undefined;
  const scheduled = bac?.versions.find((version) => version.effectiveFrom > DEMO_TODAY);
  const voting = bacVersion ? votingMembers(bacVersion) : [];
  const nonVoting = bacVersion ? bacVersion.members.filter((member) => !member.voting) : [];
  const openDeclarations = visibleAssignments.filter((assignment) => assignment.status === "pending_coi").map(declarationSummary);
  const pendingCount = openDeclarations.reduce((total, summary) => total + summary.pending.length, 0);
  const conflictCount = openDeclarations.reduce((total, summary) => total + summary.conflicts.length, 0);

  function setTab(id: string) {
    router.replace(committeeTabHref(id as CommitteeTab), { scroll: false });
  }

  const columns: Column<TwgAssignment>[] = [
    {
      key: "activity",
      header: "Procurement activity",
      sortValue: (row) => row.activityRef,
      cell: (row) => (
        <div className="min-w-64">
          <p className="font-medium text-slate-900">{row.activityTitle}</p>
          <p className="text-xs tabular-nums text-slate-500">
            {row.number} · {row.activityRef}
          </p>
        </div>
      ),
    },
    { key: "status", header: "Status", sortValue: (row) => row.status, cell: (row) => <WorkflowStatusBadge workflow={twgAssignmentWorkflow} status={row.status} /> },
    {
      key: "declarations",
      header: "Declarations",
      sortValue: (row) => declarationSummary(row).signed / Math.max(1, declarationSummary(row).total),
      cell: (row) => {
        const summary = declarationSummary(row);

        if (summary.conflicts.length > 0) return <StatusBadge label={`Conflict · ${summary.signed}/${summary.total}`} tone="danger" />;
        if (summary.pending.length > 0) return <StatusBadge label={`${summary.signed}/${summary.total} signed`} tone="info" />;

        return <StatusBadge label={`${summary.total}/${summary.total} signed`} tone="success" />;
      },
    },
    { key: "twg", header: "TWG", sortValue: (row) => committees.find((item) => item.id === row.committeeId)?.shortName ?? "", cell: (row) => committees.find((item) => item.id === row.committeeId)?.shortName ?? "—", hideBelow: "md" },
    {
      key: "stage",
      header: "Procurement stage",
      hideBelow: "lg",
      sortValue: (row) => activities.get(row.activityId)?.stage ?? "",
      cell: (row) => {
        const stage = activities.get(row.activityId)?.stage;

        return stage ? <StatusBadge label={STAGES[stage].label} tone={STAGES[stage].tone} /> : "—";
      },
    },
    {
      key: "members",
      header: "Members",
      hideBelow: "xl",
      cell: (row) => (
        <span className="flex -space-x-1.5">
          {row.members
            .filter((member) => !member.replaced)
            .map((member) => (
              <span key={member.key} title={member.name} className="rounded-full ring-2 ring-white">
                <Avatar name={member.name} size="xs" />
              </span>
            ))}
        </span>
      ),
    },
    { key: "assigned", header: "Assigned", sortValue: (row) => row.assignedAt, cell: (row) => <span className="whitespace-nowrap text-xs text-slate-600">{formatDate(row.assignedAt)}</span>, hideBelow: "xl" },
  ];

  const filters: TableFilter<TwgAssignment>[] = [
    { key: "status", label: "Status", options: Object.entries(twgAssignmentWorkflow.states).map(([value, state]) => ({ value, label: state.label })), predicate: (row, value) => row.status === value },
    { key: "twg", label: "TWG", options: twgs.map((committee) => ({ value: committee.id, label: committee.shortName })), predicate: (row, value) => row.committeeId === value },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Committees & TWG"
        description="Committee composition by Office Order, and the TWG assigned to each procurement activity."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "BAC & MYCA" }, { label: "Committees & TWG" }]}
        actions={
          <>
            {!bac && can("bac.committee.manage") ? (
              <Button variant="secondary" icon={Plus} onClick={() => setNewBac(true)}>
                Constitute the BAC
              </Button>
            ) : null}
            {can("bac.committee.manage") ? (
              <Button variant="secondary" icon={Plus} onClick={() => setNewTwg(true)}>
                Constitute a TWG
              </Button>
            ) : null}
            {can("bac.twg.assign") ? (
              <Button icon={ClipboardCheck} onClick={() => setAssigning(true)}>
                Assign TWG
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Voting BAC members" value={voting.length} tone="neutral" hint={`Quorum ${quorumRequired(voting.length)} of ${voting.length} (pending validation)`} />
        <StatCard label="Technical Working Groups" value={twgs.length} tone="neutral" hint="Constituted by Office Order" />
        <StatCard
          label="Active TWG assignments"
          value={visibleAssignments.filter((item) => item.status === "active").length}
          tone="neutral"
          hint={`${visibleAssignments.filter((item) => item.status === "released").length} released after award`}
        />
        <StatCard
          label="Declarations pending"
          value={pendingCount}
          tone={conflictCount > 0 ? "danger" : "neutral"}
          hint={conflictCount > 0 ? `${conflictCount} conflict of interest to resolve` : "Conflict-of-interest declarations"}
        />
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "bac", label: "Bids and Awards Committee", icon: Users },
          { id: "twg", label: "Technical Working Groups", icon: UsersRound, count: twgs.length },
          { id: "assignments", label: "TWG assignments", icon: ClipboardCheck, count: visibleAssignments.length },
        ]}
      />

      {tab === "bac" ? (
        bac && bacVersion ? (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="min-w-0 space-y-6 lg:col-span-2">
              {scheduled ? (
                <Alert tone="info" icon={CalendarClock} title={`Office Order No. ${scheduled.officeOrderNo} takes effect on ${formatDate(scheduled.effectiveFrom)}`}>
                  Until then, the composition below (Office Order No. {bacVersion.officeOrderNo}) stays in force. See the composition history for the changes.
                </Alert>
              ) : null}
              <Card
                title="Composition in force"
                description={`${bac.name} · Office Order No. ${bacVersion.officeOrderNo}, effective ${formatDate(bacVersion.effectiveFrom)}`}
                actions={
                  canCompose ? (
                    <Button size="sm" variant="secondary" icon={FilePen} onClick={() => setChangingId(bac.id)}>
                      Record composition change
                    </Button>
                  ) : undefined
                }
                footer={
                  <SampleNote>
                    Quorum: {QUORUM_RULE_TEXT.toLowerCase()} — {quorumRequired(voting.length)} of {voting.length}. Composition check: {BAC_MIN_VOTING_MEMBERS} to {BAC_MAX_VOTING_MEMBERS} voting members.
                  </SampleNote>
                }
              >
                <h3 className="text-[13px] font-medium text-slate-500">Voting members</h3>
                <MemberList members={voting} />
                {nonVoting.length > 0 ? (
                  <>
                    <h3 className="mt-5 text-[13px] font-medium text-slate-500">BAC Secretariat (non-voting)</h3>
                    <MemberList members={nonVoting} />
                  </>
                ) : null}
              </Card>
              <Card title="Office Orders">
                <DocumentList documents={bac.documents} emptyText="No Office Orders attached." />
              </Card>
            </div>
            <div className="min-w-0 space-y-6">
              <Card title="Composition history" description="Every Office Order is kept as its own version.">
                <CompositionHistory committee={bac} />
              </Card>
              <Card title="About the committee">
                <DescriptionList
                  columns={1}
                  items={[
                    { label: "Code", value: bac.code },
                    { label: "Mandate", value: bac.mandate },
                    { label: "Technical Working Groups", value: twgs.map((committee) => committee.shortName).join(", ") || "—" },
                  ]}
                />
              </Card>
            </div>
          </div>
        ) : (
          <Card>
            <EmptyState
              icon={Users}
              title="No committee on record"
              description="The BAC composition appears here once its Office Order is recorded."
              action={
                can("bac.committee.manage") ? (
                  <Button icon={Plus} onClick={() => setNewBac(true)}>
                    Constitute the BAC
                  </Button>
                ) : undefined
              }
            />
          </Card>
        )
      ) : null}

      {tab === "twg" ? (
        twgs.length > 0 ? (
          <div className="grid gap-6 xl:grid-cols-2">
            {twgs.map((committee) => (
              <TwgCard key={committee.id} committee={committee} assignments={visibleAssignments} canCompose={canCompose} onChange={() => setChangingId(committee.id)} onShowAssignments={() => setTab("assignments")} />
            ))}
          </div>
        ) : (
          <Card>
            <EmptyState icon={UsersRound} title="No Technical Working Groups yet" description="Constitute a TWG by recording its Office Order and members." />
          </Card>
        )
      ) : null}

      {tab === "assignments" ? (
        <DataTable
          rows={visibleAssignments}
          columns={columns}
          rowKey={(row) => row.id}
          rowHref={(row) => assignmentHref(row.id)}
          searchText={(row) => `${row.number} ${row.activityRef} ${row.activityTitle} ${row.members.map((member) => member.name).join(" ")}`}
          searchPlaceholder="Search activity, reference or member…"
          filters={filters}
          initialSort={{ key: "assigned", direction: "desc" }}
          emptyTitle="No TWG assignments yet"
          emptyDescription="Assign a TWG to a procurement activity so it can review specifications, evaluate bids and post-qualify."
          caption="TWG assignments"
        />
      ) : null}

      <TwgAssignmentDrawer assignmentId={assignmentId} onClose={() => router.replace(committeeTabHref("assignments"), { scroll: false })} />
      {changing ? <CompositionChangeModal committee={changing} open onClose={() => setChangingId(null)} /> : null}
      <NewTwgModal committees={committees} open={newTwg} onClose={() => setNewTwg(false)} />
      <NewTwgModal kind="bac" committees={committees} open={newBac} onClose={() => setNewBac(false)} />
      <TwgAssignModal
        open={assigning}
        onClose={() => setAssigning(false)}
        onCreated={(id) => {
          setAssigning(false);
          router.push(assignmentHref(id), { scroll: false });
        }}
      />
    </div>
  );
}

export default function CommitteesPage() {
  return (
    <RequirePermission anyOf={["bac.committee.view", "bac.twg.assign", "bac.activity.view"]}>
      <Suspense fallback={<PageSkeleton />}>
        <CommitteesContent />
      </Suspense>
    </RequirePermission>
  );
}
