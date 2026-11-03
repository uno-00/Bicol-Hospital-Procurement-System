"use client";

import { useMemo, useState } from "react";
import { UserPlus, UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Avatar } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { useToast } from "@/components/ui/toast";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { cn } from "@/lib/cn";
import { formatDateTime, formatRelative } from "@/lib/format";
import { allRoles, roleByCode, SCOPE_LABELS } from "@/mock/access/roles";
import { changeAccountStatus, IDENTITY_FROM_API, useIdentityBackend } from "@/lib/api/admin-sync";
import { runTransition } from "@/mock/actions";
import { useCollection } from "@/mock/hooks";
import type { UserAccount } from "@/mock/modules/admin/types";
import { userAccountWorkflow } from "@/mock/modules/admin/workflows";
import { canSeeOffice, OFFICES, officeName } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import type { ScopeType } from "@/mock/types";
import { adminCrumbs, currentRoleCodes, heldRoleCodes } from "../lib";
import { UserFormModal } from "./user-form-modal";

const DISABLE_ACTION = userAccountWorkflow.actions.find((action) => action.code === "disable");

function roleNames(codes: string[]): string {
  return codes.map((code) => roleByCode(code)?.name ?? code).join(", ");
}

export function UsersList() {
  const toast = useToast();
  const { user, can } = useSession();
  useIdentityBackend();
  const accounts = useCollection<UserAccount>("userAccounts");
  const [createOpen, setCreateOpen] = useState(false);
  const [disabling, setDisabling] = useState<UserAccount | null>(null);

  const visible = useMemo(() => (user ? accounts.filter((account) => canSeeOffice(user, account.officeId)) : []), [accounts, user]);

  const counts = useMemo(() => {
    const by = (status: UserAccount["status"]) => visible.filter((account) => account.status === status).length;

    return { active: by("active"), invited: by("invited"), locked: by("locked"), disabled: by("disabled") };
  }, [visible]);

  if (!user) {
    return null;
  }

  const sessionUser = user;
  const canDisable = can("identity.user.disable");

  async function confirmDisable(reason: string): Promise<string | void> {
    if (!disabling) return;

    if (IDENTITY_FROM_API) {
      const outcome = await changeAccountStatus(disabling, "disable", reason);

      if (!outcome.ok) return outcome.error;

      toast.success("Account disabled", `${disabling.name} can no longer sign in. Their records and history are kept.`);
      return;
    }

    const result = runTransition(userAccountWorkflow, disabling.id, "disable", actorOf(sessionUser), reason);

    if (!result.ok) {
      return result.reasons.join(" ");
    }

    toast.success(result.message, `${disabling.name} can no longer sign in. Their records and history are kept.`);
  }

  const columns: Column<UserAccount>[] = [
    {
      key: "name",
      header: "Person",
      sortValue: (account) => account.name,
      cell: (account) => (
        <div className="flex min-w-60 items-center gap-3">
          <Avatar name={account.name} size="sm" />
          <div className="min-w-0">
            <p className="font-medium text-slate-900">{account.name}</p>
            <p className="truncate text-xs text-slate-500">{account.email}</p>
          </div>
        </div>
      ),
    },
    { key: "status", header: "Status", sortValue: (account) => account.status, cell: (account) => <WorkflowStatusBadge workflow={userAccountWorkflow} status={account.status} /> },
    {
      key: "roles",
      header: "Roles",
      sortValue: (account) => roleNames(currentRoleCodes(account)),
      cell: (account) => {
        const current = currentRoleCodes(account);
        const scheduled = heldRoleCodes(account).filter((code) => !current.includes(code));

        if (current.length === 0 && scheduled.length === 0) {
          return <span className="text-xs text-slate-500">No role</span>;
        }

        return (
          <div className="min-w-40 max-w-72">
            {current.length > 0 ? <p className={cn(account.status === "disabled" ? "text-slate-500" : "text-slate-800")}>{roleNames(current)}</p> : null}
            {scheduled.length > 0 ? (
              <p className="text-xs text-slate-500" title="Scheduled — starts later">
                {scheduled.map((code) => `${roleByCode(code)?.name ?? code} (scheduled)`).join(", ")}
              </p>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "office",
      header: "Position & office",
      sortValue: (account) => officeName(account.officeId, true),
      hideBelow: "xl",
      cell: (account) => (
        <div className="min-w-48">
          <p className="text-slate-800">{account.position}</p>
          <p className="text-xs text-slate-500">{officeName(account.officeId)}</p>
        </div>
      ),
    },
    { key: "scope", header: "Scope", sortValue: (account) => SCOPE_LABELS[account.scope], hideBelow: "xl", cell: (account) => <span className="whitespace-nowrap text-slate-600">{SCOPE_LABELS[account.scope]}</span> },
    {
      key: "lastSignIn",
      header: "Last sign-in",
      sortValue: (account) => account.lastSignInAt ?? "",
      hideBelow: "xl",
      cell: (account) =>
        account.lastSignInAt ? (
          <span className="whitespace-nowrap text-xs text-slate-500" title={formatDateTime(account.lastSignInAt)}>
            {formatRelative(account.lastSignInAt)}
          </span>
        ) : (
          <span className="text-xs text-slate-500">Never</span>
        ),
    },
    ...(canDisable
      ? [
          {
            key: "actions",
            header: <span className="sr-only">Actions</span>,
            align: "right" as const,
            cell: (account: UserAccount) =>
              account.status !== "disabled" && account.id !== sessionUser.id ? (
                <Button
                  size="xs"
                  variant="ghost"
                  icon={UserX}
                  onClick={(event) => {
                    event.stopPropagation();
                    setDisabling(account);
                  }}
                  onKeyDown={(event) => event.stopPropagation()}
                  title={`Disable the account of ${account.name}`}
                >
                  Disable
                </Button>
              ) : null,
          },
        ]
      : []),
  ];

  const officesInUse = OFFICES.filter((office) => visible.some((account) => account.officeId === office.id));

  const filters: TableFilter<UserAccount>[] = [
    { key: "role", label: "Role", options: allRoles().map((role) => ({ value: role.code, label: role.name })), predicate: (account, value) => heldRoleCodes(account).includes(value) },
    { key: "office", label: "Office", options: officesInUse.map((office) => ({ value: office.id, label: office.name })), predicate: (account, value) => account.officeId === value },
    {
      key: "status",
      label: "Status",
      options: Object.entries(userAccountWorkflow.states).map(([value, meta]) => ({ value, label: meta.label })),
      predicate: (account, value) => account.status === value,
    },
    {
      key: "scope",
      label: "Scope",
      options: (Object.keys(SCOPE_LABELS) as ScopeType[]).map((value) => ({ value, label: SCOPE_LABELS[value] })),
      predicate: (account, value) => account.scope === value,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users"
        description="Staff accounts, the roles they hold and the offices they can see."
        breadcrumbs={adminCrumbs({ label: "Users" })}
        actions={
          can("identity.user.create") ? (
            <Button icon={UserPlus} onClick={() => setCreateOpen(true)}>
              New user
            </Button>
          ) : undefined
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active accounts" value={counts.active} tone="neutral" hint="Can sign in today" />
        <StatCard label="Invitations pending" value={counts.invited} tone="neutral" hint="First sign-in not completed" />
        <StatCard label="Locked" value={counts.locked} tone="warning" hint="Unlock after confirming identity" />
        <StatCard label="Disabled" value={counts.disabled} tone="neutral" hint="History kept permanently" />
      </div>

      <DataTable
        rows={visible}
        columns={columns}
        rowKey={(account) => account.id}
        rowHref={(account) => routes.adminUser(account.id)}
        searchText={(account) => `${account.name} ${account.email} ${account.number} ${account.position} ${officeName(account.officeId)}`}
        searchPlaceholder="Search name, email or employee no.…"
        filters={filters}
        initialSort={{ key: "name", direction: "asc" }}
        emptyTitle="No user accounts"
        emptyDescription="Accounts you create appear here with their roles and status."
        caption="User accounts"
      />

      <UserFormModal open={createOpen} onClose={() => setCreateOpen(false)} mode="create" />
      <ConfirmDialog
        open={disabling !== null}
        onClose={() => setDisabling(null)}
        title={disabling ? `Disable the account of ${disabling.name}?` : ""}
        confirmLabel="Disable account"
        tone="danger"
        requireReason
        reasonLabel={DISABLE_ACTION?.reasonLabel ?? "Reason"}
        reasonPlaceholder="e.g. Compulsory retirement effective 30 Sep 2026 (HR clearance No. 2026-140). It is recorded in the audit trail."
        message={DISABLE_ACTION?.confirmMessage}
        onConfirm={({ reason }) => confirmDisable(reason)}
      />
    </div>
  );
}
