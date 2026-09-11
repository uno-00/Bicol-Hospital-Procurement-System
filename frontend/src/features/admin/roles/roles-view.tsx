"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Fingerprint, KeyRound, Layers, ListChecks, ShieldBan, ShieldCheck, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Avatar } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { Alert } from "@/components/ui/feedback";
import { Drawer } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Tabs } from "@/components/ui/tabs";
import { routes } from "@/config/routes";
import { cn } from "@/lib/cn";
import {
  ADMIN_FORBIDDEN_PERMISSIONS,
  MODULE_LABELS,
  PERMISSIONS,
  permissionLabel,
  STEP_UP_PERMISSIONS,
  type ModuleCode,
  type PermissionDef,
} from "@/mock/access/permission-catalog";
import { ROLES, ROLES_BY_CODE, SCOPE_LABELS, type RoleDef } from "@/mock/access/roles";
import { useCollection } from "@/mock/hooks";
import { PROVISIONAL_ROLES_LABEL } from "@/mock/modules/admin/constants";
import type { UserAccount } from "@/mock/modules/admin/types";
import { officeName } from "@/mock/people";
import { useSession } from "@/mock/session";
import { accountsHoldingRole, adminCrumbs } from "../lib";
import { PermissionGroups, PermissionMarkers, RowButton } from "../ui";

const MODULES = Object.keys(MODULE_LABELS) as ModuleCode[];

const MODULE_SHORT: Record<ModuleCode, string> = {
  identity: "Identity",
  admin: "Platform",
  workflow: "Workflow",
  policy: "Policy",
  document: "Documents",
  audit: "Audit",
  notification: "Notices",
  planning: "Planning",
  budget: "Budget",
  procurement: "Procurement",
  bidding: "Bidding",
  award: "Award",
  supplier: "Suppliers",
  portal: "Portal",
  bac: "BAC",
  myca: "MYCA",
  contract: "Contracts",
  reporting: "Reports",
};

const MODULE_TOTALS = new Map(MODULES.map((module) => [module, PERMISSIONS.filter((permission) => permission.module === module).length]));

function countIn(role: RoleDef, module: ModuleCode): number {
  return role.permissions.filter((code) => PERMISSIONS.find((permission) => permission.code === code)?.module === module).length;
}

function shade(count: number, total: number): string {
  if (count === 0) return "text-slate-300";

  const ratio = count / Math.max(1, total);

  if (ratio >= 0.6) return "bg-brand-600 text-white";
  if (ratio >= 0.3) return "bg-brand-200 text-brand-900";

  return "bg-brand-50 text-brand-800";
}

interface RoleStat {
  role: RoleDef;
  holders: UserAccount[];
  stepUp: number;
  decisions: number;
}

function RoleDrawer({ stat, onClose, canSeeUsers }: { stat: RoleStat | null; onClose: () => void; canSeeUsers: boolean }) {
  const role = stat?.role;

  return (
    <Drawer open={stat !== null} onClose={onClose} width="lg" title={role?.name ?? ""} description={role?.description}>
      {role && stat ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={role.tone} size="md">
              {role.code}
            </Badge>
            <Badge tone="neutral" size="md">
              Usual scope: {SCOPE_LABELS[role.scope]}
            </Badge>
            {role.isPlatformAdmin ? (
              <Badge tone="neutral" icon={ShieldCheck} size="md">
                Platform administration
              </Badge>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-200 px-3 py-2">
              <p className="text-xs text-slate-500">Permissions</p>
              <p className="text-lg font-semibold tabular-nums text-slate-900">{role.permissions.length}</p>
            </div>
            <div className="rounded-lg border border-slate-200 px-3 py-2">
              <p className="text-xs text-slate-500">People</p>
              <p className="text-lg font-semibold tabular-nums text-slate-900">{stat.holders.length}</p>
            </div>
            <div className="rounded-lg border border-slate-200 px-3 py-2">
              <p className="text-xs text-slate-500">Step-up</p>
              <p className="text-lg font-semibold tabular-nums text-violet-700">{stat.stepUp}</p>
            </div>
            <div className="rounded-lg border border-slate-200 px-3 py-2">
              <p className="text-xs text-slate-500">Decision rights</p>
              <p className="text-lg font-semibold tabular-nums text-slate-900">{stat.decisions}</p>
            </div>
          </div>

          {role.isPlatformAdmin ? (
            <Alert tone="success" icon={ShieldBan} title="No procurement authority">
              <p>These {ADMIN_FORBIDDEN_PERMISSIONS.size} permissions are refused to this role even if someone adds them, and to any account that holds it (docs/10 §4):</p>
              <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                {Array.from(ADMIN_FORBIDDEN_PERMISSIONS).map((code) => (
                  <li key={code} className="flex items-center gap-1.5 text-xs">
                    <ShieldBan className="size-3.5 shrink-0 text-rose-600" aria-hidden />
                    {permissionLabel(code)}
                  </li>
                ))}
              </ul>
            </Alert>
          ) : stat.decisions > 0 ? (
            <Alert tone="violet" icon={KeyRound} title="Holds decision rights">
              This role includes {stat.decisions} permissions reserved from platform administrators, so it can never be combined with a platform-administration role on the same account.
            </Alert>
          ) : null}

          <Alert tone="warning" title={PROVISIONAL_ROLES_LABEL}>
            Bundles follow docs/10 §15 and are not BRHMC’s approved approval and delegation matrix. They are changed by loading the approved matrix, not edited here.
          </Alert>

          {canSeeUsers ? (
            <section>
              <h3 className="text-sm font-semibold text-slate-900">People holding this role today</h3>
              {stat.holders.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">Nobody holds this role at the moment.</p>
              ) : (
                <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {stat.holders.map((account) => (
                    <li key={account.id}>
                      <Link href={routes.adminUser(account.id)} className="flex items-center gap-3 px-3 py-2 hover:bg-slate-50">
                        <Avatar name={account.name} size="xs" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-slate-800">{account.name}</span>
                          <span className="block truncate text-xs text-slate-500">
                            {account.position} · {officeName(account.officeId, true)}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : null}

          <section>
            <h3 className="mb-3 text-sm font-semibold text-slate-900">Permissions by module</h3>
            <PermissionGroups codes={role.permissions} />
          </section>
        </div>
      ) : null}
    </Drawer>
  );
}

export function RolesView() {
  const { can } = useSession();
  const accounts = useCollection<UserAccount>("userAccounts");
  const [tab, setTab] = useState("bundles");
  const [selectedCode, setSelectedCode] = useState<string | null>(null);

  const stats = useMemo<RoleStat[]>(
    () =>
      ROLES.map((role) => ({
        role,
        holders: accountsHoldingRole(accounts, role.code),
        stepUp: role.permissions.filter((code) => STEP_UP_PERMISSIONS.has(code)).length,
        decisions: role.permissions.filter((code) => ADMIN_FORBIDDEN_PERMISSIONS.has(code)).length,
      })),
    [accounts],
  );

  const selected = stats.find((stat) => stat.role.code === selectedCode) ?? null;
  const canSeeCatalogue = can("identity.permission.view");

  const permissionColumns: Column<PermissionDef>[] = [
    {
      key: "permission",
      header: "Permission",
      sortValue: (permission) => permission.label,
      cell: (permission) => (
        <div className="min-w-64">
          <p className="text-slate-900">{permission.label}</p>
          <code className="text-xs text-slate-500">{permission.code}</code>
        </div>
      ),
    },
    { key: "module", header: "Module", sortValue: (permission) => MODULE_LABELS[permission.module], hideBelow: "md", cell: (permission) => <span className="whitespace-nowrap">{MODULE_LABELS[permission.module]}</span> },
    { key: "markers", header: "Controls", cell: (permission) => <PermissionMarkers code={permission.code} /> },
    {
      key: "roles",
      header: "Held by",
      sortValue: (permission) => ROLES.filter((role) => role.permissions.includes(permission.code)).length,
      cell: (permission) => {
        const holders = ROLES.filter((role) => role.permissions.includes(permission.code));

        return holders.length === 0 ? (
          <span className="text-xs text-slate-400">No role yet</span>
        ) : (
          <span className="text-xs text-slate-600" title={holders.map((role) => role.name).join(", ")}>
            {holders.length === ROLES.length ? "Every role" : holders.length <= 2 ? holders.map((role) => role.name).join(", ") : `${holders.length} roles`}
          </span>
        );
      },
    },
  ];

  const permissionFilters: TableFilter<PermissionDef>[] = [
    { key: "module", label: "Module", options: MODULES.map((module) => ({ value: module, label: MODULE_LABELS[module] })), predicate: (permission, value) => permission.module === value },
    {
      key: "control",
      label: "Control",
      options: [
        { value: "step_up", label: "Asks for step-up" },
        { value: "admin_forbidden", label: "Never for platform admin" },
        { value: "none", label: "No special control" },
      ],
      predicate: (permission, value) =>
        value === "step_up" ? permission.stepUp : value === "admin_forbidden" ? permission.adminForbidden : !permission.stepUp && !permission.adminForbidden,
    },
    {
      key: "role",
      label: "Role",
      options: ROLES.map((role) => ({ value: role.code, label: role.name })),
      predicate: (permission, value) => ROLES_BY_CODE.get(value)?.permissions.includes(permission.code) ?? false,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Roles & permissions"
        description="Roles are bundles of permissions and nothing more — no screen or rule checks a role name. Every action is also checked against office scope and the record’s status."
        breadcrumbs={adminCrumbs({ label: "Roles & permissions" })}
      />

      <Alert tone="warning" title={PROVISIONAL_ROLES_LABEL}>
        These bundles are a starting point from docs/10 §15. The real bundles come from BRHMC’s approval and delegation matrix (question C2) and will be loaded as a new approved set.
      </Alert>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Roles" value={ROLES.length} icon={Layers} tone="brand" hint="Provisional bundles" />
        <StatCard label="Permissions in the catalogue" value={PERMISSIONS.length} icon={ListChecks} tone="info" hint={`${MODULES.length} modules`} />
        <StatCard label="Ask for step-up" value={STEP_UP_PERMISSIONS.size} icon={Fingerprint} tone="violet" hint="Re-enter password when acting" />
        <StatCard label="Never for platform admin" value={ADMIN_FORBIDDEN_PERMISSIONS.size} icon={ShieldBan} tone="danger" hint="docs/10 §4" />
      </div>

      <Tabs
        tabs={[
          { id: "bundles", label: "Role bundles", count: ROLES.length },
          { id: "matrix", label: "Role × module matrix" },
          ...(canSeeCatalogue ? [{ id: "catalogue", label: "Permission catalogue", count: PERMISSIONS.length }] : []),
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === "bundles" ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {stats.map((stat) => (
            <button
              key={stat.role.code}
              type="button"
              onClick={() => setSelectedCode(stat.role.code)}
              className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 text-left shadow-card transition hover:border-brand-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50"
            >
              <div className="flex items-start justify-between gap-2">
                <Badge tone={stat.role.tone}>{stat.role.name}</Badge>
                {stat.role.isPlatformAdmin ? <ShieldCheck className="size-4 text-slate-400" aria-label="Platform administration" /> : null}
              </div>
              <p className="mt-3 line-clamp-3 flex-1 text-sm text-slate-600">{stat.role.description}</p>
              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <span>{SCOPE_LABELS[stat.role.scope]}</span>
                <span className="font-medium text-slate-700">{stat.role.permissions.length} permissions</span>
                <span className="inline-flex items-center gap-1">
                  <Users className="size-3.5" aria-hidden />
                  {stat.holders.length}
                </span>
                {stat.stepUp > 0 ? <span className="text-violet-700">{stat.stepUp} step-up</span> : null}
                {stat.role.isPlatformAdmin ? <span className="text-emerald-700">No procurement authority</span> : null}
              </div>
            </button>
          ))}
        </div>
      ) : null}

      {tab === "matrix" ? (
        <Card title="Role × module matrix" description="Number of permissions each role holds in each module. Darker cells cover more of the module’s capabilities. Select a role to see the detail." padded={false}>
          <div className="overflow-x-auto scroll-thin">
            <table className="min-w-full border-separate border-spacing-0 text-xs">
              <thead>
                <tr>
                  <th scope="col" className="sticky left-0 z-10 border-b border-slate-200 bg-white px-4 py-2.5 text-left font-semibold uppercase tracking-wide text-slate-500">
                    Role
                  </th>
                  {MODULES.map((module) => (
                    <th key={module} scope="col" className="border-b border-slate-200 px-1.5 py-2.5 text-center font-semibold text-slate-500" title={`${MODULE_LABELS[module]} — ${MODULE_TOTALS.get(module)} permissions`}>
                      <span className="whitespace-nowrap">{MODULE_SHORT[module]}</span>
                    </th>
                  ))}
                  <th scope="col" className="border-b border-slate-200 px-3 py-2.5 text-right font-semibold uppercase tracking-wide text-slate-500">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {stats.map((stat) => (
                  <tr key={stat.role.code} className="hover:bg-slate-50/60">
                    <th scope="row" className="sticky left-0 z-10 border-b border-slate-100 bg-white px-4 py-1.5 text-left font-medium">
                      <RowButton onClick={() => setSelectedCode(stat.role.code)}>
                        <span className="whitespace-nowrap text-sm text-slate-800 group-hover:text-brand-700 group-hover:underline">{stat.role.name}</span>
                      </RowButton>
                    </th>
                    {MODULES.map((module) => {
                      const count = countIn(stat.role, module);
                      const total = MODULE_TOTALS.get(module) ?? 0;

                      return (
                        <td key={module} className="border-b border-slate-100 px-1 py-1.5 text-center">
                          <span
                            className={cn("inline-flex h-7 min-w-8 items-center justify-center rounded-md px-1 font-semibold tabular-nums", shade(count, total))}
                            title={`${stat.role.name} — ${MODULE_LABELS[module]}: ${count} of ${total}`}
                          >
                            {count === 0 ? "·" : count}
                          </span>
                        </td>
                      );
                    })}
                    <td className="border-b border-slate-100 px-3 py-1.5 text-right font-semibold tabular-nums text-slate-800">{stat.role.permissions.length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center gap-4 border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block size-3 rounded bg-brand-50 ring-1 ring-brand-100" /> Under 30% of the module
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block size-3 rounded bg-brand-200" /> 30–59%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block size-3 rounded bg-brand-600" /> 60% or more
            </span>
          </div>
        </Card>
      ) : null}

      {tab === "catalogue" && canSeeCatalogue ? (
        <DataTable
          rows={PERMISSIONS}
          columns={permissionColumns}
          rowKey={(permission) => permission.code}
          searchText={(permission) => `${permission.code} ${permission.label} ${MODULE_LABELS[permission.module]}`}
          searchPlaceholder="Search permissions…"
          filters={permissionFilters}
          initialSort={{ key: "module", direction: "asc" }}
          pageSize={15}
          emptyTitle="No permissions"
          caption="Permission catalogue"
        />
      ) : null}

      <RoleDrawer stat={selected} onClose={() => setSelectedCode(null)} canSeeUsers={can("identity.user.view")} />
    </div>
  );
}
