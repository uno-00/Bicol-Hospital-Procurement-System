"use client";

import Link from "next/link";
import { ChevronRight, ShieldCheck } from "lucide-react";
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
          tone: "neutral" as Tone,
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
          { key: "active", label: "Active accounts", value: visibleAccounts.filter((account) => account.status === "active").length, tone: "neutral" as Tone, hint: `${invited.length} invitation${invited.length === 1 ? "" : "s"} pending`, href: routes.adminUsers },
          { key: "locked", label: "Locked accounts", value: locked.length, tone: "warning" as Tone, hint: "Unlock after confirming identity", href: routes.adminUsers },
        ]
      : []),
    ...(can("policy.policy.view") ? [{ key: "drafts", label: "Policy drafts to activate", value: openDrafts.length, tone: "neutral" as Tone, hint: "Not in force until activated", href: routes.adminPolicies }] : []),
    ...(can("notification.delivery.view")
      ? [{ key: "deliveries", label: "Deliveries needing attention", value: troubled.length, tone: "danger" as Tone, hint: "Failed or retrying", href: routes.adminNotifications }]
      : []),
    ...(can("admin.module.view")
      ? [{ key: "modules", label: "Modules switched on", value: switches.filter((item) => item.status === "enabled").length, tone: "neutral" as Tone, hint: `of ${switches.length}`, href: routes.adminModules }]
      : []),
    ...(can("audit.trail.view") ? [{ key: "audit", label: "Audit events today", value: formatNumber(auditToday), tone: "neutral" as Tone, hint: "Since midnight, Manila time", href: routes.adminAudit }] : []),
  ].slice(0, 4);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Administration"
        description="Accounts, roles, policies, reference data, the audit trail and the notification log."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Administration" }]}
      />

      {sessionUser.isPlatformAdmin ? (
        <Alert tone="info" icon={ShieldCheck} title="Platform administration holds no procurement authority">
          The {ADMIN_FORBIDDEN_PERMISSIONS.size} decision permissions reserved for named officers — approvals, CAF issuance, bid opening, award, Notice of Award, contract signing, Notice to Proceed
          and gate overrides — are refused to this account whatever roles it holds (docs/10 §4).
        </Alert>
      ) : null}

      {stats.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((stat) => (
            <StatCard key={stat.key} label={stat.label} value={stat.value} tone={stat.tone} hint={stat.hint} href={stat.href} />
          ))}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="stagger grid content-start gap-3 sm:grid-cols-2 lg:col-span-2">
          {areas.map((area) => (
            <Link
              key={area.href}
              href={area.href}
              className="lift group flex items-start justify-between gap-4 rounded-lg border border-slate-200 bg-white px-5 py-4 hover:border-slate-300 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-600"
            >
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-slate-900">{area.label}</span>
                <span className="mt-1 block text-sm text-slate-500">{area.description}</span>
              </span>
              <ChevronRight className="mt-0.5 size-4 shrink-0 text-slate-300 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-slate-500" aria-hidden />
            </Link>
          ))}
        </div>

        <Card title="Needs attention" padded={false}>
          {attention.length === 0 ? (
            <EmptyState icon={ShieldCheck} title="Nothing needs attention" description="Locked accounts, policy drafts and delivery failures will appear here." compact />
          ) : (
            <ul className="divide-y divide-slate-100">
              {attention.slice(0, ATTENTION_LIMIT).map((item) => (
                <li key={item.key}>
                  <Link href={item.href} className="row-link block px-5 py-3">
                    <span className="flex items-start justify-between gap-2">
                      <span className="min-w-0 text-sm font-medium text-slate-900">{item.title}</span>
                      <StatusBadge label={item.label} tone={item.tone} />
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-xs text-slate-500">{item.detail}</span>
                    <span className="mt-0.5 block text-xs text-slate-500">{formatDateTime(item.at)}</span>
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
