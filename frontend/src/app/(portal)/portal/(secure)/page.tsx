"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight, Bell, CalendarClock, CircleCheck, CircleX, FileClock, Receipt, Search, ShieldCheck, Users } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ProgressBar } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { TONE_DOT } from "@/components/ui/tone";
import { ExpiryBadge } from "@/components/workflow/documents";
import { routes } from "@/config/routes";
import { DOCUMENT_STATE_META, NOTICE_META, supplierStatusMeta } from "@/features/suppliers/labels";
import { useOpportunities, type Opportunity } from "@/features/suppliers/opportunities";
import { RequirePortalPermission, usePortal, type PortalContext } from "@/features/suppliers/portal";
import { noticesForSupplier, receiptsForSupplier, type ReceiptRow } from "@/features/suppliers/receipts";
import { cn } from "@/lib/cn";
import { formatDate, formatDateTime, formatMoneyCompact } from "@/lib/format";
import { daysFromToday } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import { documentReadiness, type DocumentReadiness } from "@/mock/modules/suppliers/rules";
import type { BidSubmissionRecord, SupplierNotice, SupplierParticipation, SupplierProfile } from "@/mock/modules/suppliers/types";

function RegistrationCard({ profile, readiness }: { profile: SupplierProfile; readiness: DocumentReadiness }) {
  const meta = supplierStatusMeta(profile.status);
  const validated = readiness.valid.length + readiness.expiring.length;
  let next: React.ReactNode;

  switch (profile.status) {
    case "pending":
      next = "Waiting for the BAC Secretariat to start the review. You can still update documents.";
      break;
    case "under_review":
      next = `The BAC Secretariat is validating your documents — ${validated} of ${readiness.total} validated so far.`;
      break;
    case "returned":
      next = (
        <>
          <span className="block">{profile.returnReason}</span>
          <LinkButton href={routes.portalDocuments} size="sm" className="mt-3">
            Correct and resubmit
          </LinkButton>
        </>
      );
      break;
    case "approved":
      next = `Approved since ${formatDate(profile.approvedAt ?? profile.registeredAt)}. You may join opportunities and submit sealed bids.`;
      break;
    case "suspended":
      next = (
        <>
          <span className="block">{profile.decisionReason}</span>
          <span className="mt-2 block text-xs">Send your renewed documents to the BAC Secretariat. They upload and validate them on your behalf.</span>
        </>
      );
      break;
    case "blacklisted":
      next = profile.decisionReason;
      break;
    default:
      next = profile.decisionReason ?? "Your registration was not approved.";
  }

  return (
    <Card title="Registration status" icon={ShieldCheck}>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StatusBadge label={meta.label} tone={meta.tone} size="md" />
          <span className="text-xs text-slate-500">{profile.number}</span>
        </div>
        <div className={cn("text-sm", profile.status === "returned" ? "text-amber-900" : profile.status === "suspended" || profile.status === "blacklisted" ? "text-rose-800" : "text-slate-600")}>{next}</div>
        <p className="border-t border-slate-100 pt-3 text-xs text-slate-500">Approval is not automatic eligibility for every procurement. Each opportunity lists its own requirements.</p>
      </div>
    </Card>
  );
}

function CompletenessCard({ profile, readiness, canEditProfile }: { profile: SupplierProfile; readiness: DocumentReadiness; canEditProfile: boolean }) {
  const ownership = profile.beneficialOwners.reduce((total, owner) => total + Number(owner.ownershipPercent), 0);
  const items = [
    { id: "identity", label: "Company identity", done: Boolean(profile.name && profile.tin && profile.secDtiNo), href: canEditProfile ? routes.portalProfile : undefined },
    { id: "contact", label: "Address and contact details", done: Boolean(profile.address && profile.city && profile.province && profile.phone && profile.email), href: canEditProfile ? routes.portalProfile : undefined },
    { id: "representative", label: "Authorised representative", done: Boolean(profile.contactName && profile.contactPosition), href: canEditProfile ? routes.portalProfile : undefined },
    { id: "owners", label: "Beneficial ownership declared", done: profile.beneficialOwners.length > 0 && ownership <= 100, href: canEditProfile ? routes.portalProfile : undefined },
    { id: "uploaded", label: "Every required document uploaded", done: readiness.missing.length === 0, href: routes.portalDocuments },
    { id: "current", label: "Documents current and validated", done: readiness.expired.length + readiness.needsCorrection.length + readiness.pending.length === 0, href: routes.portalDocuments },
  ];
  const done = items.filter((item) => item.done).length;

  return (
    <Card title="Profile completeness" icon={CircleCheck}>
      <ProgressBar value={done} max={items.length} showValue label={`${done} of ${items.length} complete`} tone={done === items.length ? "success" : "brand"} />
      <ul className="mt-4 space-y-2 text-sm">
        {items.map((item) => (
          <li key={item.id} className="flex items-center gap-2">
            {item.done ? <CircleCheck className="size-4 shrink-0 text-emerald-600" aria-hidden /> : <CircleX className="size-4 shrink-0 text-amber-600" aria-hidden />}
            {item.href && !item.done ? (
              <Link href={item.href} className="font-medium text-brand-700 hover:underline">
                {item.label}
              </Link>
            ) : (
              <span className={item.done ? "text-slate-700" : "text-slate-900"}>{item.label}</span>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function AttentionDocumentsCard({ readiness }: { readiness: DocumentReadiness }) {
  const items = readiness.items.filter((item) => ["missing", "expired", "needs_correction", "expiring"].includes(item.state) || readiness.pendingExpiring.includes(item));

  return (
    <Card
      title="Documents needing attention"
      icon={FileClock}
      padded={false}
      actions={
        <Link href={routes.portalDocuments} className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
          Documents <ArrowRight className="size-4" aria-hidden />
        </Link>
      }
    >
      {items.length === 0 ? (
        <EmptyState icon={CircleCheck} title="All documents are current" description="We will remind you 30 days before a document expires." compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((item) => (
            <li key={item.requirement.code} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
              <span className="min-w-0">
                <span className="block text-sm font-medium text-slate-900">{item.requirement.shortLabel}</span>
                {item.current?.validationNote && item.state === "needs_correction" ? <span className="block text-xs text-amber-800">{item.current.validationNote}</span> : null}
              </span>
              {item.current?.expiresAt && (item.state === "expired" || item.state === "expiring" || item.state === "pending") ? (
                <ExpiryBadge expiresAt={item.current.expiresAt} />
              ) : (
                <StatusBadge label={DOCUMENT_STATE_META[item.state].label} tone={DOCUMENT_STATE_META[item.state].tone} />
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function OpenOpportunitiesCard({ opportunities, joined }: { opportunities: Opportunity[]; joined: Set<string> }) {
  return (
    <Card
      title="Open opportunities"
      icon={Search}
      padded={false}
      actions={
        <Link href={routes.portalOpportunities} className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
          All opportunities <ArrowRight className="size-4" aria-hidden />
        </Link>
      }
    >
      {opportunities.length === 0 ? (
        <EmptyState icon={Search} title="No open opportunities right now" description="New invitations to bid appear here and in your notices." compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {opportunities.map((opportunity) => {
            const days = opportunity.deadline ? daysFromToday(opportunity.deadline) : null;

            return (
              <li key={opportunity.activityId}>
                <Link href={routes.portalOpportunity(opportunity.activityId)} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3.5 hover:bg-slate-50">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-900">{opportunity.title}</span>
                    <span className="block text-xs text-slate-500">
                      {opportunity.reference} · ABC {formatMoneyCompact(opportunity.abc)}
                    </span>
                  </span>
                  {joined.has(opportunity.activityId) ? <StatusBadge label="Joined" tone="info" /> : null}
                  <span className={cn("text-xs font-medium", days !== null && days <= 7 ? "text-amber-700" : "text-slate-500")}>
                    {days === null ? "—" : days <= 0 ? "Closes today" : `Closes in ${days} day${days === 1 ? "" : "s"}`}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function ReceiptsCard({ receipts, canView }: { receipts: ReceiptRow[]; canView: boolean }) {
  return (
    <Card
      title="My bids and receipts"
      icon={Receipt}
      padded={false}
      actions={
        canView ? (
          <Link href={routes.portalSubmissions} className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
            All receipts <ArrowRight className="size-4" aria-hidden />
          </Link>
        ) : undefined
      }
    >
      {receipts.length === 0 ? (
        <EmptyState icon={Receipt} title="No bids submitted yet" description="Receipts for your sealed bids appear here." compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {receipts.slice(0, 4).map((row) => (
            <li key={row.key} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-slate-900">{row.title}</span>
                <span className="block text-xs text-slate-500">
                  {row.receiptNo} · {formatDateTime(row.submittedAt)}
                </span>
              </span>
              <StatusBadge label={row.statusLabel} tone={row.statusTone} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function NoticesCard({ notices, supplierId }: { notices: SupplierNotice[]; supplierId: string }) {
  return (
    <Card
      title="Latest notices"
      icon={Bell}
      padded={false}
      actions={
        <Link href={routes.portalNotices} className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
          All notices <ArrowRight className="size-4" aria-hidden />
        </Link>
      }
    >
      {notices.length === 0 ? (
        <EmptyState icon={Bell} title="No notices yet" compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {notices.slice(0, 5).map((notice) => {
            const unread = !notice.readBy.includes(supplierId);
            const Icon = NOTICE_META[notice.kind].icon;

            return (
              <li key={notice.id}>
                <Link href={routes.portalNotices} className={cn("flex gap-3 px-5 py-3 hover:bg-slate-50", unread && "bg-brand-50/30")}>
                  <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", unread ? TONE_DOT[notice.tone] : "bg-transparent")} aria-hidden />
                  <Icon className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className={cn("block truncate text-sm", unread ? "font-semibold text-slate-900" : "font-medium text-slate-700")}>{notice.title}</span>
                    <span className="block truncate text-xs text-slate-500">{notice.body}</span>
                  </span>
                  <span className="shrink-0 text-xs text-slate-400">{formatDate(notice.sentAt)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function DashboardBody({ portal, profile }: { portal: PortalContext; profile: SupplierProfile }) {
  const participations = useCollection<SupplierParticipation>("supplierParticipations");
  const submissions = useCollection<BidSubmissionRecord>("bidSubmissions");
  const notices = useCollection<SupplierNotice>("supplierNotices");
  const opportunities = useOpportunities();
  const supplierId = profile.id;

  const readiness = useMemo(() => documentReadiness(profile), [profile]);
  const receipts = useMemo(() => receiptsForSupplier(submissions, participations, supplierId), [submissions, participations, supplierId]);
  const myNotices = useMemo(() => noticesForSupplier(notices, participations, supplierId), [notices, participations, supplierId]);
  const joined = useMemo(() => new Set(participations.filter((participation) => participation.supplierId === supplierId).map((participation) => participation.activityId)), [participations, supplierId]);

  const open = opportunities.filter((opportunity) => opportunity.phase === "open");
  const active = open.filter((opportunity) => joined.has(opportunity.activityId)).length;
  const unread = myNotices.filter((notice) => !notice.readBy.includes(supplierId)).length;
  const firstName = (portal.account?.name ?? "").replace(/^(Engr\.|Dr\.|Atty\.)\s+/, "").split(" ")[0];

  return (
    <div className="space-y-6">
      <PageHeader title={`Welcome, ${firstName}`} description={`${profile.name} · ${profile.category}`} badges={<StatusBadge label={supplierStatusMeta(profile.status).label} tone={supplierStatusMeta(profile.status).tone} size="md" />} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Open opportunities" value={open.length} icon={Search} tone="brand" hint="Accepting participants" href={routes.portalOpportunities} />
        <StatCard label="Active participations" value={active} icon={Users} tone="info" hint="Joined, still open" href={routes.portalOpportunities} />
        <StatCard label="Bids submitted" value={receipts.length} icon={Receipt} tone="violet" hint="All time, with receipts" href={portal.can("portal.bid.view_own_receipt") ? routes.portalSubmissions : undefined} />
        <StatCard label="Unread notices" value={unread} icon={Bell} tone={unread > 0 ? "warning" : "neutral"} hint="Bulletins, results and reminders" href={routes.portalNotices} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <RegistrationCard profile={profile} readiness={readiness} />
        <CompletenessCard profile={profile} readiness={readiness} canEditProfile={portal.can("portal.profile.manage")} />
        <AttentionDocumentsCard readiness={readiness} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <OpenOpportunitiesCard opportunities={open} joined={joined} />
        <ReceiptsCard receipts={receipts} canView={portal.can("portal.bid.view_own_receipt")} />
      </div>

      <NoticesCard notices={myNotices} supplierId={supplierId} />

      <p className="flex items-center gap-1.5 text-xs text-slate-500">
        <CalendarClock className="size-3.5" aria-hidden />
        Dates and deadlines are shown in Philippine Standard Time.
      </p>
    </div>
  );
}

function PortalDashboard() {
  const portal = usePortal();

  if (!portal.profile) {
    return (
      <EmptyState
        icon={ShieldCheck}
        title="Your supplier record could not be found"
        description="Sign out and sign in again. If the problem continues, contact the BAC Secretariat."
      />
    );
  }

  return <DashboardBody portal={portal} profile={portal.profile} />;
}

export default function SupplierDashboardPage() {
  return (
    <RequirePortalPermission anyOf={["portal.notice.view"]}>
      <PortalDashboard />
    </RequirePortalPermission>
  );
}
