"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Fingerprint,
  IdCard,
  KeyRound,
  Mail,
  MailPlus,
  Pencil,
  ShieldCheck,
  ShieldPlus,
  UserX,
} from "lucide-react";
import { AccessDenied } from "@/components/access/guards";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DescriptionList } from "@/components/ui/data-display";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { HistoryTimeline } from "@/components/workflow/history";
import { WorkflowPanel, WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { formatDate, formatDateTime, formatLabel, formatRelative } from "@/lib/format";
import { ADMIN_FORBIDDEN_PERMISSIONS, permissionLabel } from "@/mock/access/permission-catalog";
import { ROLES_BY_CODE, SCOPE_LABELS } from "@/mock/access/roles";
import { newId, nowIso } from "@/mock/actions";
import { DEMO_TODAY } from "@/mock/clock";
import { useMockState, useRecord } from "@/mock/hooks";
import type { NotificationDelivery, RoleAssignment, SignInEvent, UserAccount } from "@/mock/modules/admin/types";
import { userAccountWorkflow } from "@/mock/modules/admin/workflows";
import { canSeeOffice, descendantOfficeIds, officeById, officeChain, OFFICES } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import type { Tone } from "@/mock/types";
import { adminCrumbs, ASSIGNMENT_STATE_META, assignmentState, currentRoleCodes, effectivePermissions, rolesOf } from "../lib";
import { addAdminRecord, updateAdminRecord } from "../store";
import { PermissionGroups } from "../ui";
import { AssignRoleModal } from "./assign-role-modal";
import { UserFormModal } from "./user-form-modal";

const SIGN_IN_META: Record<SignInEvent["outcome"], { label: string; tone: Tone }> = {
  success: { label: "Signed in", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
  locked_out: { label: "Locked out", tone: "danger" },
  step_up: { label: "Step-up confirmed", tone: "violet" },
};

function scopeCoverage(account: UserAccount): { summary: string; offices: string[] } {
  switch (account.scope) {
    case "agency_wide":
      return { summary: `All ${OFFICES.length} offices of the agency.`, offices: [] };
    case "own_and_descendants": {
      const ids = descendantOfficeIds(account.officeId);

      return { summary: `${ids.length} offices — their own and every unit below it.`, offices: ids.map((id) => officeById(id)?.name ?? id) };
    }
    case "own_office":
      return { summary: "Records of their own office only.", offices: [officeById(account.officeId)?.name ?? account.officeId] };
    case "assigned":
      return { summary: "Only the procurements, contracts or openings they are assigned to.", offices: [] };
  }
}

function NotFound() {
  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-card">
      <EmptyState
        icon={UserX}
        title="User account not found"
        description="Check the link, or go back to the list of users and choose the account from there."
        action={
          <LinkButton href={routes.adminUsers} variant="secondary" icon={ArrowLeft}>
            Back to users
          </LinkButton>
        }
      />
    </div>
  );
}

export function UserDetail({ id }: { id: string }) {
  const toast = useToast();
  const { user, can } = useSession();
  const account = useRecord<UserAccount>("userAccounts", id);
  const state = useMockState();
  const [tab, setTab] = useState("overview");
  const [editOpen, setEditOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [ending, setEnding] = useState<RoleAssignment | null>(null);

  const accountEvents = useMemo(() => state.audit.filter((event) => event.entityType === "userAccounts" && event.entityId === id), [state.audit, id]);
  const actorEvents = useMemo(() => state.audit.filter((event) => event.actorId === id && !(event.entityType === "userAccounts" && event.entityId === id)).slice(0, 15), [state.audit, id]);

  if (!user) {
    return null;
  }

  if (!account) {
    return <NotFound />;
  }

  if (!canSeeOffice(user, account.officeId)) {
    return <AccessDenied title="This account is outside your office scope" />;
  }

  const actor = actorOf(user);
  const isSelf = user.id === account.id;
  const roles = rolesOf(currentRoleCodes(account));
  const permissions = effectivePermissions(account);
  const decisionPermissions = permissions.filter((code) => ADMIN_FORBIDDEN_PERMISSIONS.has(code));
  const isPlatformAdmin = roles.some((role) => role.isPlatformAdmin);
  const coverage = scopeCoverage(account);
  const chain = officeChain(account.officeId);
  const canAssign = can("identity.role.assign");
  const assignments = [...account.roleAssignments].sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));

  function resendInvitation() {
    if (!user || !account) return;

    const at = nowIso();
    const delivery: NotificationDelivery = {
      id: newId("dlv"),
      status: "queued",
      officeId: null,
      eventType: "identity.account_invitation",
      subject: "Invitation to the BRHMC Procurement Management System (re-sent)",
      moduleLabel: "Administration",
      recipientName: account.name,
      recipientUserId: account.id,
      address: account.email,
      channel: "email",
      queuedAt: at,
      lastAttemptAt: null,
      attempts: [],
      history: [],
      createdAt: at,
      updatedAt: at,
    };

    updateAdminRecord<UserAccount>("userAccounts", account.id, { invitedAt: at }, actor, `Re-sent the invitation to ${account.email}`, {
      historyAction: "Invitation re-sent",
      auditAction: "identity.user.invitation_resent",
    });
    addAdminRecord("notificationDeliveries", delivery, actor, `Queued the invitation email to ${account.email}`);
    toast.success("Invitation re-sent", "The email is queued — follow it in the notification log.");
  }

  function endAssignment(reason: string): string | void {
    if (!user || !account || !ending) return;

    if (isSelf) return "You cannot change your own roles.";

    const role = ROLES_BY_CODE.get(ending.roleCode);
    const at = nowIso();
    const wasScheduled = assignmentState(ending) === "scheduled";

    updateAdminRecord<UserAccount>(
      "userAccounts",
      account.id,
      (current) => ({
        roleAssignments: current.roleAssignments.map((item) =>
          item.id === ending.id
            ? { ...item, endedAt: at, endedById: user.id, endedByName: user.name, endReason: reason, effectiveTo: wasScheduled ? item.effectiveTo : DEMO_TODAY }
            : item,
        ),
      }),
      actor,
      `${wasScheduled ? "Cancelled the scheduled" : "Ended the"} ${role?.name ?? ending.roleCode} assignment of ${account.name} (step-up confirmed)`,
      { historyAction: `Role assignment ${wasScheduled ? "cancelled" : "ended"}: ${role?.name ?? ending.roleCode}`, reason, auditAction: "identity.role.ended" },
    );
    toast.success(wasScheduled ? "Scheduled assignment cancelled" : "Role assignment ended", `${role?.name ?? ending.roleCode} no longer applies to ${account.name}.`);
  }

  const tabs = [
    { id: "overview", label: "Overview" },
    { id: "roles", label: "Roles & permissions", count: account.roleAssignments.length },
    ...(can("identity.session.view") ? [{ id: "security", label: "Sign-in activity", count: account.signIns.length }] : []),
    ...(can("audit.trail.view") ? [{ id: "activity", label: "Audit events", count: accountEvents.length }] : []),
    { id: "history", label: "History", count: account.history.length },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={account.name}
        breadcrumbs={adminCrumbs({ label: "Users", href: routes.adminUsers }, { label: account.name })}
        badges={
          <>
            <WorkflowStatusBadge workflow={userAccountWorkflow} status={account.status} size="md" />
            {isPlatformAdmin ? (
              <Badge tone="neutral" icon={ShieldCheck} size="md">
                Platform administrator
              </Badge>
            ) : null}
          </>
        }
        description={account.position}
        meta={
          <>
            <MetaItem icon={IdCard}>{account.number}</MetaItem>
            <MetaItem icon={Building2}>{chain.map((office) => office.shortName).join(" · ")}</MetaItem>
            <MetaItem icon={Mail}>{account.email}</MetaItem>
            <MetaItem icon={Clock}>{account.lastSignInAt ? `Last sign-in ${formatRelative(account.lastSignInAt)}` : "Has not signed in yet"}</MetaItem>
          </>
        }
        actions={
          <>
            {can("identity.user.update") ? (
              <Button variant="secondary" icon={Pencil} onClick={() => setEditOpen(true)}>
                Edit account
              </Button>
            ) : null}
            {canAssign ? (
              <Button icon={ShieldPlus} onClick={() => setAssignOpen(true)} disabled={isSelf || account.status === "disabled"} title={isSelf ? "Another administrator must change your roles" : undefined}>
                Assign role
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Tabs tabs={tabs} value={tab} onChange={setTab} />

          {tab === "overview" ? (
            <>
              <Card title="Profile">
                <DescriptionList
                  items={[
                    { label: "Full name", value: account.name },
                    { label: "Position", value: account.position },
                    { label: "Employee number", value: account.number },
                    { label: "Email", value: account.email },
                    { label: "Mobile number", value: account.phone || "—" },
                    { label: "Office", value: officeById(account.officeId)?.name ?? "—", hint: chain.slice(1).map((office) => office.shortName).join(" · ") || undefined },
                    { label: "Account created", value: formatDateTime(account.createdAt) },
                    { label: "Invitation sent", value: formatDateTime(account.invitedAt) },
                  ]}
                />
              </Card>

              <Card title="Office scope" description="Which records this person can see and act on. Scope is stored per person — it is never implied by a role.">
                <div className="space-y-3 text-sm">
                  <p>
                    <Badge tone="brand" size="md">
                      {SCOPE_LABELS[account.scope]}
                    </Badge>
                    <span className="ml-2 text-slate-600">{coverage.summary}</span>
                  </p>
                  {coverage.offices.length > 0 ? (
                    <ul className="flex flex-wrap gap-1.5">
                      {coverage.offices.map((name) => (
                        <li key={name} className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                          {name}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </Card>

              <Card title="Procurement authority" icon={KeyRound}>
                {account.status === "disabled" ? (
                  <p className="text-sm text-slate-600">The account is disabled, so none of its permissions apply.</p>
                ) : isPlatformAdmin ? (
                  <Alert tone="success" icon={ShieldCheck} title="No procurement authority">
                    This is a platform-administration account. The {ADMIN_FORBIDDEN_PERMISSIONS.size} decision permissions reserved for named officers (docs/10 §4) are refused to it,
                    whatever else it holds.
                  </Alert>
                ) : decisionPermissions.length > 0 ? (
                  <div className="space-y-2 text-sm">
                    <p className="text-slate-600">Holds {decisionPermissions.length} decision permissions reserved for named officers. These can never be given to a platform administrator:</p>
                    <ul className="flex flex-wrap gap-1.5">
                      {decisionPermissions.map((code) => (
                        <li key={code}>
                          <Badge tone="violet" title={code}>
                            {permissionLabel(code)}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="text-sm text-slate-600">Holds none of the decision permissions reserved for named officers (approvals, CAF issuance, bid opening, award, NOA, NTP, contract signing).</p>
                )}
              </Card>
            </>
          ) : null}

          {tab === "roles" ? (
            <>
              <Card
                title="Role assignments"
                description="Effective-dated. Ending an assignment keeps it on record with the reason."
                padded={false}
                actions={
                  canAssign && !isSelf && account.status !== "disabled" ? (
                    <Button size="sm" icon={ShieldPlus} onClick={() => setAssignOpen(true)}>
                      Assign role
                    </Button>
                  ) : undefined
                }
              >
                {assignments.length === 0 ? (
                  <EmptyState icon={ShieldPlus} title="No roles assigned" description="Assign a role to give this person permissions." compact />
                ) : (
                  <div className="overflow-x-auto scroll-thin">
                    <table className="min-w-full divide-y divide-slate-100 text-sm">
                      <thead className="bg-slate-50/80 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                        <tr>
                          <th scope="col" className="px-4 py-2.5">
                            Role
                          </th>
                          <th scope="col" className="px-4 py-2.5">
                            Effective
                          </th>
                          <th scope="col" className="px-4 py-2.5">
                            Basis
                          </th>
                          <th scope="col" className="px-4 py-2.5">
                            Status
                          </th>
                          <th scope="col" className="px-4 py-2.5">
                            <span className="sr-only">Actions</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {assignments.map((assignment) => {
                          const role = ROLES_BY_CODE.get(assignment.roleCode);
                          const itemState = assignmentState(assignment);
                          const meta = ASSIGNMENT_STATE_META[itemState];

                          return (
                            <tr key={assignment.id} className="align-top">
                              <td className="px-4 py-3">
                                <Badge tone={itemState === "ended" ? "neutral" : (role?.tone ?? "neutral")}>{role?.name ?? assignment.roleCode}</Badge>
                                <p className="mt-1 text-xs text-slate-500">
                                  By {assignment.assignedByName}, {formatDate(assignment.assignedAt)}
                                </p>
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                                {formatDate(assignment.effectiveFrom)} – {assignment.effectiveTo ? formatDate(assignment.effectiveTo) : "open-ended"}
                              </td>
                              <td className="max-w-64 px-4 py-3 text-slate-600">
                                {assignment.basis}
                                {assignment.endReason ? (
                                  <p className="mt-1 text-xs text-slate-500">
                                    Ended by {assignment.endedByName}: “{assignment.endReason}”
                                  </p>
                                ) : null}
                              </td>
                              <td className="px-4 py-3">
                                <StatusBadge label={meta.label} tone={meta.tone} />
                              </td>
                              <td className="px-4 py-3 text-right">
                                {canAssign && !isSelf && itemState !== "ended" ? (
                                  <Button size="xs" variant="ghost" onClick={() => setEnding(assignment)}>
                                    {itemState === "scheduled" ? "Cancel" : "End"}
                                  </Button>
                                ) : null}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>

              <Card
                title="Effective permissions today"
                description={
                  account.status === "disabled"
                    ? "The account is disabled, so no permissions apply."
                    : `${permissions.length} permissions from ${roles.length === 1 ? "1 role" : `${roles.length} roles`}. Every action is still checked against office scope and the record’s status.`
                }
              >
                <PermissionGroups codes={permissions} emptyText={account.status === "disabled" ? "None — account disabled." : "No active role assignment."} />
              </Card>
            </>
          ) : null}

          {tab === "security" ? (
            <Card title="Recent sign-in activity" description="Sign-ins, failed attempts and step-up confirmations, newest first." padded={false}>
              {account.signIns.length === 0 ? (
                <EmptyState icon={Fingerprint} title="No sign-in activity yet" description="Activity appears after the first sign-in." compact />
              ) : (
                <div className="overflow-x-auto scroll-thin">
                  <table className="min-w-full divide-y divide-slate-100 text-sm">
                    <thead className="bg-slate-50/80 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <tr>
                        <th scope="col" className="px-4 py-2.5">
                          When
                        </th>
                        <th scope="col" className="px-4 py-2.5">
                          Event
                        </th>
                        <th scope="col" className="px-4 py-2.5">
                          IP address
                        </th>
                        <th scope="col" className="hidden px-4 py-2.5 md:table-cell">
                          Device
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {account.signIns.map((event) => (
                        <tr key={event.id} className="align-top">
                          <td className="whitespace-nowrap px-4 py-3 text-slate-700">{formatDateTime(event.at)}</td>
                          <td className="px-4 py-3">
                            <StatusBadge label={SIGN_IN_META[event.outcome].label} tone={SIGN_IN_META[event.outcome].tone} />
                            {event.detail ? <p className="mt-1 text-xs text-slate-500">{event.detail}</p> : null}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-600">{event.ipAddress}</td>
                          <td className="hidden px-4 py-3 text-xs text-slate-600 md:table-cell">{event.device}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          ) : null}

          {tab === "activity" ? (
            <>
              <Card
                title="Changes to this account"
                padded={false}
                actions={
                  <Link href={routes.adminAudit} className="text-sm font-medium text-brand-700 hover:underline">
                    Open audit trail
                  </Link>
                }
              >
                {accountEvents.length === 0 ? (
                  <EmptyState icon={CheckCircle2} title="No audit events for this account" compact />
                ) : (
                  <ul className="divide-y divide-slate-100 text-sm">
                    {accountEvents.map((event) => (
                      <li key={event.id} className="flex flex-wrap items-baseline justify-between gap-2 px-5 py-3">
                        <span className="min-w-0">
                          <span className="block font-medium text-slate-800">{event.summary}</span>
                          <span className="block text-xs text-slate-500">
                            {event.actorName} · <code>{event.action}</code>
                            {event.reason ? ` · “${event.reason}”` : ""}
                          </span>
                        </span>
                        <time className="text-xs text-slate-500">{formatDateTime(event.at)}</time>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
              <Card title="Recent actions by this person" description="The latest 15 audit events where this person is the actor." padded={false}>
                {actorEvents.length === 0 ? (
                  <EmptyState icon={CheckCircle2} title="No other actions recorded" compact />
                ) : (
                  <ul className="divide-y divide-slate-100 text-sm">
                    {actorEvents.map((event) => (
                      <li key={event.id} className="flex flex-wrap items-baseline justify-between gap-2 px-5 py-3">
                        <span className="min-w-0">
                          <span className="block font-medium text-slate-800">{event.summary}</span>
                          <span className="block text-xs text-slate-500">
                            {event.entityLabel ?? formatLabel(event.entityType)} · <code>{event.action}</code>
                          </span>
                        </span>
                        <time className="text-xs text-slate-500">{formatDateTime(event.at)}</time>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </>
          ) : null}

          {tab === "history" ? (
            <Card title="Account history">
              <HistoryTimeline history={account.history} workflow={userAccountWorkflow} />
            </Card>
          ) : null}
        </div>

        <div className="space-y-6">
          {isSelf ? (
            <Card title="Status & actions">
              <div className="space-y-3">
                <WorkflowStatusBadge workflow={userAccountWorkflow} status={account.status} size="md" />
                <Alert tone="info" title="This is your own account">
                  You cannot lock, disable or change the roles of your own account. Another administrator must do it.
                </Alert>
              </div>
            </Card>
          ) : (
            <WorkflowPanel workflow={userAccountWorkflow} record={account} title="Account status & actions" />
          )}

          {account.status === "invited" && can("identity.user.update") ? (
            <Card title="Invitation" icon={MailPlus}>
              <p className="text-sm text-slate-600">
                Sent {formatDateTime(account.invitedAt)} to {account.email}. The person has not completed first sign-in.
              </p>
              <Button variant="secondary" size="sm" icon={MailPlus} className="mt-3" onClick={resendInvitation}>
                Re-send invitation
              </Button>
            </Card>
          ) : null}

          <Card title="Key facts">
            <DescriptionList
              columns={1}
              items={[
                { label: "Roles today", value: roles.length > 0 ? roles.map((role) => role.name).join(", ") : "None" },
                { label: "Office scope", value: SCOPE_LABELS[account.scope] },
                { label: "Last sign-in", value: account.lastSignInAt ? formatDateTime(account.lastSignInAt) : "Never" },
                ...(account.lockReason ? [{ label: "Lock reason", value: account.lockReason }] : []),
                ...(account.disabledReason ? [{ label: "Disabled", value: `${formatDate(account.disabledAt)} — ${account.disabledReason}` }] : []),
              ]}
            />
          </Card>

          <p className="flex items-start gap-1.5 text-xs text-slate-500">
            <CalendarClock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Role assignments start and end on their effective dates. Accounts are never deleted — a disabled account keeps its history for audit.
          </p>
        </div>
      </div>

      <UserFormModal open={editOpen} onClose={() => setEditOpen(false)} mode="edit" account={account} />
      <AssignRoleModal account={account} open={assignOpen} onClose={() => setAssignOpen(false)} />
      <ConfirmDialog
        open={ending !== null}
        onClose={() => setEnding(null)}
        title={ending && assignmentState(ending) === "scheduled" ? "Cancel this scheduled assignment?" : "End this role assignment?"}
        confirmLabel={ending && assignmentState(ending) === "scheduled" ? "Cancel assignment" : "End assignment"}
        tone="danger"
        stepUp
        requireReason
        reasonLabel="Reason (e.g. reassignment, end of designation)"
        message={
          ending ? (
            <p>
              {ROLES_BY_CODE.get(ending.roleCode)?.name ?? ending.roleCode} will stop applying to {account.name}
              {assignmentState(ending) === "scheduled" ? " before it starts" : " today"}. The assignment stays on record.
            </p>
          ) : undefined
        }
        onConfirm={({ reason }) => endAssignment(reason)}
      />
    </div>
  );
}
