"use client";

import Link from "next/link";
import {
  ArrowRight,
  Database,
  FileClock,
  FilePen,
  GitBranch,
  Lock,
  MailCheck,
  MailWarning,
  Network,
  Power,
  ScrollText,
  ShieldCheck,
  ToggleRight,
  UserCheck,
  UserCog,
  type LucideIcon,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { routes } from "@/config/routes";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { ADMIN_FORBIDDEN_PERMISSIONS } from "@/mock/access/permission-catalog";
import { DEMO_TODAY } from "@/mock/clock";
import { useCollection, useMockState } from "@/mock/hooks";
import type { ModuleSwitch, NotificationDelivery, PolicyDraft, UserAccount } from "@/mock/modules/admin/types";
import { canSeeOffice } from "@/mock/people";
import { useSession } from "@/mock/session";
import type { Tone } from "@/mock/types";
import { ADMIN_AREAS, manilaDate } from "../lib";

const AREA_ICONS: Record<string, LucideIcon> = {
  [routes.adminUsers]: UserCog,
  [routes.adminRoles]: ShieldCheck,
  [routes.adminOffices]: Network,
  [routes.adminModules]: ToggleRight,
  [routes.adminPolicies]: ScrollText,
  [routes.adminReferenceData]: Database,
  [routes.adminAudit]: FileClock,
  [routes.adminNotifications]: MailCheck,
  [routes.adminWorkflows]: GitBranch,
};

const ATTENTION_LIMIT = 8;

interface AttentionItem {
  key: string;
  title: string;
  detail: string;
  href: string;
  label: string;
  tone: Tone;
  at: string;
}

/** Landing page of the Administration area: what needs attention and where to go. */
export function AdminHome() {
  const { user, can, canAny } = useSession();
  const state = useMockState();
  const accounts = useCollection<UserAccount>("userAccounts");
  const drafts = useCollection<PolicyDraft>("policyDrafts");
  const deliveries = useCollection<NotificationDelivery>("notificationDeliveries");
  const switches = useCollection<ModuleSwitch>("moduleSwitches");

  if (!user) {
    return null;
  }

  const sessionUser = user;
  const visibleAccounts = accounts.filter((account) => canSeeOffice(sessionUser, account.officeId));
  const locked = visibleAccounts.filter((account) => account.status === "locked");
  const invited = visibleAccounts.filter((account) => account.status === "invited");
  const openDrafts = drafts.filter((draft) => draft.status === "draft");
  const troubled = deliveries.filter((delivery) => delivery.status === "failed" || delivery.status === "retrying");
  const auditToday = state.audit.filter((event) => canSeeOffice(sessionUser, event.officeId) && manilaDate(event.at) === DEMO_TODAY).length;
  const areas = ADMIN_AREAS.filter((area) => canAny(area.anyPermission));

  const attention: AttentionItem[] = [
    ...(can("identity.user.view")
      ? [
          ...locked.map((account) => ({
            key: `locked-${account.id}`,
            title: `Account locked: ${account.name}`,
            detail: account.lockReason ?? "Sign-in is blocked until an administrator unlocks the account.",
            href: routes.adminUser(account.id),
            label: "Locked",
            tone: "warning" as Tone,
            at: account.lockedAt ?? account.updatedAt,
          })),
          ...invited.map((account) => ({
            key: `invited-${account.id}`,
            title: `Invitation pending: ${account.name}`,
            detail: `Invited ${formatDate(account.invitedAt)} — first sign-in not completed.`,
            href: routes.adminUser(account.id),
            label: "Invited",
            tone: "info" as Tone,
            at: account.invitedAt ?? account.createdAt,
          })),
        ]
      : []),
    ...(can("policy.policy.view")
      ? openDrafts.map((draft) => ({
          key: `draft-${draft.id}`,
          title: `${draft.policyTitle} — draft version ${draft.version}`,
          detail: `Takes effect ${formatDate(draft.effectiveFrom)} once activated.`,
          href: `${routes.adminPolicies}?policy=${draft.policyId}`,
          label: "Draft",
          tone: "violet" as Tone,
          at: draft.updatedAt,
        }))
      : []),
    ...(can("notification.delivery.view")
      ? troubled.map((delivery) => ({
          key: `delivery-${delivery.id}`,
          title: delivery.subject,
          detail: delivery.error ?? `${delivery.recipientName} — ${delivery.address}`,
          href: `${routes.adminNotifications}?delivery=${delivery.id}`,
          label: delivery.status === "failed" ? "Failed" : "Retrying",
          tone: (delivery.status === "failed" ? "danger" : "warning") as Tone,
          at: delivery.lastAttemptAt ?? delivery.queuedAt,
        }))
      : []),
  ].sort((a, b) => b.at.localeCompare(a.at));

  const stats = [
    ...(can("identity.user.view")
      ? [
          { key: "active", label: "Active accounts", value: visibleAccounts.filter((account) => account.status === "active").length, icon: UserCheck, tone: "success" as Tone, hint: `${invited.length} invitation${invited.length === 1 ? "" : "s"} pending`, href: routes.adminUsers },
          { key: "locked", label: "Locked accounts", value: locked.length, icon: Lock, tone: "warning" as Tone, hint: "Unlock after confirming identity", href: routes.adminUsers },
        ]
      : []),
    ...(can("policy.policy.view")
      ? [{ key: "drafts", label: "Policy drafts to activate", value: openDrafts.length, icon: FilePen, tone: "violet" as Tone, hint: "Not in force until activated", href: routes.adminPolicies }]
      : []),
    ...(can("notification.delivery.view")
      ? [{ key: "deliveries", label: "Deliveries needing attention", value: troubled.length, icon: MailWarning, tone: "danger" as Tone, hint: "Failed or retrying", href: routes.adminNotifications }]
      : []),
    ...(can("admin.module.view")
      ? [{ key: "modules", label: "Modules switched on", value: switches.filter((item) => item.status === "enabled").length, icon: Power, tone: "brand" as Tone, hint: `of ${switches.length}`, href: routes.adminModules }]
      : []),
    ...(can("audit.trail.view")
      ? [{ key: "audit", label: "Audit events today", value: formatNumber(auditToday), icon: FileClock, tone: "info" as Tone, hint: "Since midnight, Manila time", href: routes.adminAudit }]
      : []),
  ].slice(0, 4);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Administration"
        description="Accounts, roles and office scope; policy versions and reference data; module switches; the audit trail and the notification log."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Administration" }]}
      />

      {sessionUser.isPlatformAdmin ? (
        <Alert tone="success" icon={ShieldCheck} title="Platform administration holds no procurement authority">
          The {ADMIN_FORBIDDEN_PERMISSIONS.size} decision permissions reserved for named officers — approvals, CAF issuance, bid opening, award, Notice of Award, contract signing, Notice to Proceed
          and gate overrides — are refused to this account whatever roles it holds (docs/10 §4).
        </Alert>
      ) : null}

      {stats.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((stat) => (
            <StatCard key={stat.key} label={stat.label} value={stat.value} icon={stat.icon} tone={stat.tone} hint={stat.hint} href={stat.href} />
          ))}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="grid content-start gap-4 sm:grid-cols-2 lg:col-span-2">
          {areas.map((area) => {
            const Icon = AREA_ICONS[area.href] ?? ArrowRight;

            return (
              <Link
                key={area.href}
                href={area.href}
                className="group flex items-start gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-card transition hover:border-brand-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 group-hover:text-brand-700">{area.label}</span>
                    <ArrowRight className="size-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600" aria-hidden />
                  </span>
                  <span className="mt-1 block text-sm text-slate-500">{area.description}</span>
                </span>
              </Link>
            );
          })}
        </div>

        <Card title="Needs attention" description="Locked accounts, pending invitations, policy drafts and failed deliveries you can act on." padded={false}>
          {attention.length === 0 ? (
            <EmptyState icon={ShieldCheck} title="Nothing needs attention" description="Locked accounts, policy drafts and delivery failures will appear here." compact />
          ) : (
            <ul className="divide-y divide-slate-100">
              {attention.slice(0, ATTENTION_LIMIT).map((item) => (
                <li key={item.key}>
                  <Link href={item.href} className="block px-5 py-3 hover:bg-slate-50">
                    <span className="flex items-start justify-between gap-2">
                      <span className="min-w-0 text-sm font-medium text-slate-900">{item.title}</span>
                      <StatusBadge label={item.label} tone={item.tone} />
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-xs text-slate-500">{item.detail}</span>
                    <span className="mt-0.5 block text-[11px] text-slate-400">{formatDateTime(item.at)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {attention.length > ATTENTION_LIMIT ? <p className="border-t border-slate-100 px-5 py-2.5 text-xs text-slate-500">{attention.length - ATTENTION_LIMIT} more — open the areas on the left.</p> : null}
        </Card>
      </div>
    </div>
  );
}
