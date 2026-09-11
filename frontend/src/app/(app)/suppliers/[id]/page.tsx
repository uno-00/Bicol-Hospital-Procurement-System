"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useRef, useState } from "react";
import { Building2, CalendarDays, Eye, FileText, Globe, Hash, IdCard, Lock, Mail, MapPin, Phone, ShieldCheck, Star, UserCheck, UserRound } from "lucide-react";
import { AccessDenied, RequirePermission } from "@/components/access/guards";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { DescriptionList, KeyFigure, Timeline, type TimelineItem } from "@/components/ui/data-display";
import { Alert, EmptyState, ProgressBar } from "@/components/ui/feedback";
import { MetaItem, PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { routes } from "@/config/routes";
import { DocumentChecklist } from "@/features/suppliers/document-checklist";
import { SampleChecklistNote, SampleValue } from "@/features/suppliers/disclosure";
import { GateChecklist } from "@/features/suppliers/gate-checklist";
import { PARTICIPATION_META, ratingLabel, shortHash, supplierStatusMeta } from "@/features/suppliers/labels";
import { activeSubmission } from "@/features/suppliers/opportunities";
import { effectiveParticipationStatus } from "@/features/suppliers/participation";
import { SupplierStatusPanel } from "@/features/suppliers/supplier-status-panel";
import { formatDate, formatDateTime, pluralize } from "@/lib/format";
import { recordAudit } from "@/mock/actions";
import { SUPPLIER_ACCOUNTS } from "@/mock/directory";
import { useCollection, useRecord } from "@/mock/hooks";
import { documentReadiness, participationBlocker } from "@/mock/modules/suppliers/rules";
import type { BidSubmissionRecord, ParticipationStatus, SupplierParticipation, SupplierProfile } from "@/mock/modules/suppliers/types";
import { ELIGIBILITY_ACTION_CODES, supplierRegistrationWorkflow } from "@/mock/modules/suppliers/workflows";
import { canSeeOffice } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import { spineByActivity, type SpineProject } from "@/mock/spine";

const TAB_PERMISSION: Record<string, string | null> = {
  profile: null,
  documents: "supplier.document.view",
  eligibility: null,
  participation: "supplier.participation.view",
  performance: null,
  ownership: "supplier.beneficial_ownership.view",
  history: null,
};

function ProfileTab({ profile }: { profile: SupplierProfile }) {
  return (
    <div className="space-y-6">
      <Card title="Company identity" icon={Building2}>
        <DescriptionList
          columns={3}
          items={[
            { label: "Legal name", value: profile.name, span: 2 },
            { label: "Trade name", value: profile.tradeName ?? "—" },
            { label: "Organization type", value: profile.organizationType },
            { label: "SEC / DTI / CDA registration", value: profile.secDtiNo },
            { label: "TIN", value: profile.tin },
            { label: "PhilGEPS registration", value: profile.philgepsRef },
            { label: "Year established", value: profile.yearEstablished },
            { label: "Website", value: profile.website ?? "—" },
          ]}
        />
      </Card>
      <Card title="Business" icon={FileText}>
        <DescriptionList
          columns={2}
          items={[
            { label: "Category", value: profile.category },
            { label: "Line of business", value: profile.lineOfBusiness },
            { label: "Principal office", value: `${profile.address}, ${profile.city}, ${profile.province}`, span: 2 },
          ]}
        />
      </Card>
      <Card title="Registration" icon={UserCheck}>
        <DescriptionList
          columns={3}
          items={[
            { label: "Registration no.", value: profile.number },
            { label: "Submitted", value: formatDateTime(profile.submittedAt) },
            { label: "Review started", value: formatDateTime(profile.reviewStartedAt) },
            { label: "Approved", value: formatDateTime(profile.approvedAt) },
            { label: "Resubmitted", value: formatDateTime(profile.resubmittedAt) },
            { label: "Profile version", value: `v${profile.profileVersion}` },
          ]}
        />
      </Card>
    </div>
  );
}

function DocumentsTab({ profile }: { profile: SupplierProfile }) {
  const { user, can } = useSession();
  const readiness = useMemo(() => documentReadiness(profile), [profile]);
  const validatable = ["under_review", "approved", "suspended", "blacklisted"].includes(profile.status);
  const canValidate = can("supplier.document.validate") && validatable;
  const canUpload = can("supplier.document.validate") && can("document.version.upload") && profile.status !== "rejected";

  return (
    <div className="space-y-6">
      <SampleChecklistNote />
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <KeyFigure label="Valid" value={`${readiness.valid.length + readiness.expiring.length} / ${readiness.total}`} tone="success" />
        <KeyFigure label="Awaiting validation" value={readiness.pending.length} tone={readiness.pending.length > 0 ? "warning" : "neutral"} />
        <KeyFigure label="Needs correction" value={readiness.needsCorrection.length} tone={readiness.needsCorrection.length > 0 ? "warning" : "neutral"} />
        <KeyFigure label="Expired" value={readiness.expired.length} tone={readiness.expired.length > 0 ? "danger" : "neutral"} />
        <KeyFigure label="Missing" value={readiness.missing.length} tone={readiness.missing.length > 0 ? "danger" : "neutral"} />
      </div>
      {can("supplier.document.validate") && profile.status === "pending" ? (
        <Alert tone="info" title="Start the review to validate documents">
          Use <span className="font-medium">Start review</span> in the side panel. The supplier is told that the review has begun.
        </Alert>
      ) : null}
      {profile.status === "returned" ? (
        <Alert tone="warning" title="With the supplier for correction">
          Corrected versions appear here as the supplier uploads them. Validate them after the supplier resubmits.
        </Alert>
      ) : null}
      <DocumentChecklist profile={profile} mode="staff" canUpload={canUpload} canValidate={canValidate} actor={user ? actorOf(user) : null} />
    </div>
  );
}

function EligibilityTab({ profile }: { profile: SupplierProfile }) {
  const meta = supplierStatusMeta(profile.status);
  const blocker = participationBlocker(profile);
  const readiness = documentReadiness(profile);
  const events: TimelineItem[] = [...profile.history]
    .filter((entry) => entry.actionCode && (ELIGIBILITY_ACTION_CODES.has(entry.actionCode) || entry.actionCode === "approve"))
    .reverse()
    .map((entry) => ({
      id: entry.id,
      title: entry.actionCode === "approve" ? "Registration approved" : entry.action,
      at: entry.at,
      tone: entry.toStatus === "approved" ? "success" : "danger",
      meta: `${entry.actorName}${entry.actorRole ? ` · ${entry.actorRole}` : ""}`,
      description: entry.reason ? <blockquote className="rounded-lg border-l-2 border-slate-300 bg-slate-50 px-3 py-2 text-slate-700">“{entry.reason}”</blockquote> : entry.note,
    }));

  return (
    <div className="space-y-6">
      <Card title="Current standing" icon={ShieldCheck}>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge label={meta.label} tone={meta.tone} size="md" />
            {profile.status === "suspended" ? <span className="text-sm text-slate-600">Since {formatDate(profile.suspendedAt)}</span> : null}
            {profile.status === "blacklisted" && profile.blacklistUntil ? (
              <span className="text-sm text-slate-600">
                Until <SampleValue question="A10">{formatDate(profile.blacklistUntil)}</SampleValue>
              </span>
            ) : null}
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Eligibility gate for new opportunities</p>
            <GateChecklist
              checks={[
                { id: "approved", label: "Registration approved", passed: profile.status === "approved" || profile.status === "suspended" || profile.status === "blacklisted" },
                { id: "standing", label: "Not suspended or blacklisted", passed: profile.status !== "suspended" && profile.status !== "blacklisted" },
                {
                  id: "documents",
                  label: "Required documents present, current and not flagged",
                  passed: readiness.missing.length + readiness.expired.length + readiness.needsCorrection.length === 0,
                  detail: readiness.expired.length > 0 ? `Expired: ${readiness.expired.map((item) => item.requirement.shortLabel).join(", ")}` : undefined,
                },
              ]}
            />
            <p className={blocker ? "mt-3 text-sm text-rose-700" : "mt-3 text-sm text-emerald-700"}>{blocker ?? "The supplier may join open opportunities. Each opportunity still applies its own eligibility requirements."}</p>
          </div>
        </div>
      </Card>
      <Card title="Eligibility history" description="Approval, suspensions, blacklisting and reinstatements, with the recorded reasons.">
        <Timeline items={events} emptyText="No eligibility changes recorded." />
      </Card>
    </div>
  );
}

interface ParticipationRow {
  participation: SupplierParticipation;
  project?: SpineProject;
  submission?: BidSubmissionRecord;
  status: ParticipationStatus;
}

function ParticipationTab({ profile }: { profile: SupplierProfile }) {
  const participations = useCollection<SupplierParticipation>("supplierParticipations");
  const submissions = useCollection<BidSubmissionRecord>("bidSubmissions");

  const rows = useMemo<ParticipationRow[]>(
    () =>
      participations
        .filter((participation) => participation.supplierId === profile.id)
        .map((participation) => {
          const submission = activeSubmission(submissions, participation.supplierId, participation.activityId);

          return { participation, project: spineByActivity(participation.activityId), submission, status: effectiveParticipationStatus(participation, submission) };
        }),
    [participations, submissions, profile.id],
  );

  const bids = rows.filter((row) => row.submission || row.participation.receiptNo).length;
  const awarded = rows.filter((row) => row.status === "awarded").length;
  const decided = rows.filter((row) => ["awarded", "not_awarded", "disqualified"].includes(row.status)).length;

  const columns: Column<ParticipationRow>[] = [
    {
      key: "procurement",
      header: "Procurement",
      sortValue: (row) => row.participation.activityRef,
      cell: (row) => (
        <div className="min-w-60">
          <p className="font-medium text-slate-900">{row.project?.title ?? row.participation.activityRef}</p>
          <p className="text-xs text-slate-500">{row.participation.activityRef}</p>
        </div>
      ),
    },
    { key: "joined", header: "Joined", sortValue: (row) => row.participation.joinedAt, cell: (row) => <span className="whitespace-nowrap text-xs">{formatDate(row.participation.joinedAt)}</span>, hideBelow: "md" },
    {
      key: "status",
      header: "Status",
      sortValue: (row) => PARTICIPATION_META[row.status].label,
      cell: (row) => <StatusBadge label={PARTICIPATION_META[row.status].label} tone={PARTICIPATION_META[row.status].tone} />,
    },
    {
      key: "receipt",
      header: "Bid receipt",
      sortValue: (row) => row.submission?.submittedAt ?? row.participation.submittedAt ?? "",
      cell: (row) => {
        const receiptNo = row.submission?.receiptNo ?? row.participation.receiptNo;
        const at = row.submission?.submittedAt ?? row.participation.submittedAt;

        return receiptNo ? (
          <div className="text-xs">
            <p className="font-medium text-slate-800">{receiptNo}</p>
            <p className="text-slate-500">{formatDateTime(at)}</p>
            <p className="font-mono text-[11px] text-slate-400">{shortHash(row.submission?.receiptHash ?? row.participation.receiptHash)}</p>
          </div>
        ) : (
          <span className="text-xs text-slate-400">No bid</span>
        );
      },
      hideBelow: "lg",
    },
    { key: "outcome", header: "Outcome", cell: (row) => <span className="text-xs text-slate-600">{row.participation.outcome ?? "—"}</span>, hideBelow: "md" },
  ];

  const filters: TableFilter<ParticipationRow>[] = [
    {
      key: "status",
      label: "Status",
      options: Object.entries(PARTICIPATION_META).map(([value, meta]) => ({ value, label: meta.label })),
      predicate: (row, value) => row.status === value,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-4">
        <KeyFigure label="Opportunities joined" value={rows.length} />
        <KeyFigure label="Bids submitted" value={bids} />
        <KeyFigure label="Awards" value={awarded} tone={awarded > 0 ? "success" : "neutral"} />
        <KeyFigure label="Success rate" value={decided > 0 ? `${Math.round((awarded / decided) * 100)}%` : "—"} />
      </div>
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(row) => row.participation.id}
        rowHref={(row) => routes.activity(row.participation.activityId)}
        searchText={(row) => `${row.participation.activityRef} ${row.project?.title ?? ""} ${row.participation.receiptNo ?? ""}`}
        searchPlaceholder="Search procurement or receipt…"
        filters={filters}
        initialSort={{ key: "joined", direction: "desc" }}
        emptyTitle="No participation yet"
        emptyDescription="Opportunities this supplier joins through the portal appear here."
        caption="Supplier participation"
      />
      <p className="flex items-center gap-1.5 text-xs text-slate-500">
        <Lock className="size-3.5" aria-hidden /> Bid contents stay sealed until the authorised opening. This view shows submission metadata only.
      </p>
    </div>
  );
}

function PerformanceTab({ profile }: { profile: SupplierProfile }) {
  const ratings = [...profile.performance].sort((a, b) => b.ratedAt.localeCompare(a.ratedAt));

  if (ratings.length === 0) {
    return (
      <Card>
        <EmptyState icon={Star} title="No performance ratings yet" description="End users rate the supplier after deliveries are accepted and when a contract is closed out." />
      </Card>
    );
  }

  const average = Math.round((ratings.reduce((total, rating) => total + rating.overall, 0) / ratings.length) * 10) / 10;

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-3">
        <KeyFigure label="Average rating" value={ratingLabel(average)} tone={average >= 4 ? "success" : average >= 3 ? "warning" : "danger"} />
        <KeyFigure label="Contracts rated" value={ratings.length} />
        <KeyFigure label="Latest rating" value={formatDate(ratings[0].ratedAt)} />
      </div>
      {ratings.map((rating) => (
        <Card
          key={rating.id}
          title={rating.projectTitle}
          description={`${rating.contractNo} · ${rating.period}`}
          actions={
            <div className="flex items-center gap-2">
              {rating.interim ? <Badge tone="info">Interim</Badge> : null}
              <Badge tone={rating.overall >= 4 ? "success" : rating.overall >= 3 ? "warning" : "danger"}>{ratingLabel(rating.overall)}</Badge>
            </div>
          }
          footer={
            <p className="text-xs text-slate-500">
              Rated by {rating.ratedBy} on {formatDate(rating.ratedAt)}
              {rating.contractId ? (
                <>
                  {" · "}
                  <Link href={routes.contract(rating.contractId)} className="font-medium text-brand-700 hover:underline">
                    Open contract
                  </Link>
                </>
              ) : null}
            </p>
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            {(
              [
                ["Quality", rating.quality],
                ["Timeliness", rating.timeliness],
                ["Compliance", rating.compliance],
                ["Responsiveness", rating.responsiveness],
              ] as const
            ).map(([label, value]) => (
              <ProgressBar key={label} label={`${label} · ${value.toFixed(1)}`} value={value} max={5} tone={value >= 4 ? "success" : value >= 3 ? "warning" : "danger"} />
            ))}
          </div>
          <p className="mt-4 text-sm text-slate-600">{rating.remarks}</p>
        </Card>
      ))}
    </div>
  );
}

function OwnershipTab({ profile }: { profile: SupplierProfile }) {
  const { user } = useSession();
  const [revealed, setRevealed] = useState(false);
  const logged = useRef(false);
  const total = profile.beneficialOwners.reduce((sum, owner) => sum + Number(owner.ownershipPercent), 0);

  function reveal() {
    if (user && !logged.current) {
      recordAudit(actorOf(user), "suppliers.beneficial_ownership.viewed", "suppliers", profile.id, `Viewed beneficial ownership of ${profile.number}`);
      logged.current = true;
    }

    setRevealed(true);
  }

  if (!revealed) {
    return (
      <Card>
        <EmptyState
          icon={Lock}
          title="Restricted information"
          description="Beneficial ownership is sensitive personal data. It is shown only to authorised staff for conflict-of-interest checks, and every access is recorded in the audit trail."
          action={
            <Button icon={Eye} onClick={reveal}>
              Show beneficial ownership
            </Button>
          }
        />
      </Card>
    );
  }

  return (
    <Card
      title="Beneficial ownership declaration"
      description={`Declared ${formatDate(profile.beneficialOwnershipDeclaredAt)} · ${profile.beneficialOwners.length} person${profile.beneficialOwners.length === 1 ? "" : "s"} · ${total.toFixed(2)}% of ownership declared`}
      icon={Lock}
      padded={false}
      footer={<p className="text-xs text-slate-500">Restricted information, encrypted at rest. Which fields are collected is pending confirmation by BRHMC and the Data Protection Officer (F3).</p>}
    >
      {profile.beneficialOwners.length === 0 ? (
        <EmptyState icon={UserRound} title="No beneficial owners declared" compact />
      ) : (
        <div className="overflow-x-auto scroll-thin">
          <table className="min-w-full divide-y divide-slate-100 text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                {["Name", "Ownership", "Nature of control", "Position", "TIN", "Relationship to BRHMC officials"].map((header) => (
                  <th key={header} scope="col" className="whitespace-nowrap px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {profile.beneficialOwners.map((owner) => (
                <tr key={owner.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{owner.name}</p>
                    <p className="text-xs text-slate-500">{owner.nationality}</p>
                  </td>
                  <td className="px-4 py-3 tabular-nums">{Number(owner.ownershipPercent).toFixed(2)}%</td>
                  <td className="px-4 py-3">{owner.control}</td>
                  <td className="px-4 py-3">{owner.position}</td>
                  <td className="px-4 py-3 font-mono text-xs">{owner.tinMasked}</td>
                  <td className="px-4 py-3">{owner.relationshipToBrhmc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function SupplierDetailContent() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const { user, can } = useSession();
  const profile = useRecord<SupplierProfile>("suppliers", id);
  const requested = params.get("tab") ?? "profile";
  const [tab, setTab] = useState(requested in TAB_PERMISSION ? requested : "profile");
  const readiness = useMemo(() => (profile ? documentReadiness(profile) : null), [profile]);

  if (!user) {
    return null;
  }

  if (!profile || !readiness) {
    return (
      <Card>
        <EmptyState
          icon={Building2}
          title="Supplier not found"
          description="The supplier record may have been removed, or the link is incorrect."
          action={
            <LinkButton href={routes.suppliers} variant="secondary">
              Back to the supplier registry
            </LinkButton>
          }
        />
      </Card>
    );
  }

  if (!canSeeOffice(user, profile.officeId)) {
    return <AccessDenied required={["supplier.record.view"]} />;
  }

  const allowed = (tabId: string) => {
    const permission = TAB_PERMISSION[tabId];

    return permission === null || permission === undefined || can(permission);
  };
  const activeTab = allowed(tab) ? tab : "profile";
  const meta = supplierStatusMeta(profile.status);
  const account = SUPPLIER_ACCOUNTS.find((candidate) => candidate.supplierId === profile.id);
  const flagged = readiness.expired.length + readiness.missing.length + readiness.needsCorrection.length;

  const tabs = [
    { id: "profile", label: "Profile" },
    { id: "documents", label: "Documents", count: readiness.total },
    { id: "eligibility", label: "Eligibility" },
    { id: "participation", label: "Participation" },
    { id: "performance", label: "Performance", count: profile.performance.length },
    { id: "ownership", label: "Beneficial ownership" },
    { id: "history", label: "History", count: profile.history.length },
  ].filter((candidate) => allowed(candidate.id));

  return (
    <div className="space-y-6">
      <PageHeader
        title={profile.name}
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Supplier registry", href: routes.suppliers }, { label: profile.tradeName ?? profile.name }]}
        badges={
          <>
            <StatusBadge label={meta.label} tone={meta.tone} size="md" />
            <Badge tone="neutral">{profile.category}</Badge>
          </>
        }
        description={profile.lineOfBusiness}
        meta={
          <>
            <MetaItem icon={Hash}>{profile.number}</MetaItem>
            <MetaItem icon={IdCard}>TIN {profile.tin}</MetaItem>
            <MetaItem icon={MapPin}>
              {profile.city}, {profile.province}
            </MetaItem>
            <MetaItem icon={CalendarDays}>{profile.approvedAt ? `Approved ${formatDate(profile.approvedAt)}` : `Submitted ${formatDate(profile.submittedAt)}`}</MetaItem>
          </>
        }
        actions={
          can("supplier.registration.review") ? (
            <LinkButton href={routes.supplierRegistrations} variant="secondary" icon={UserCheck}>
              Registration reviews
            </LinkButton>
          ) : undefined
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Tabs tabs={tabs} value={activeTab} onChange={setTab} />
          {activeTab === "profile" ? <ProfileTab profile={profile} /> : null}
          {activeTab === "documents" ? <DocumentsTab profile={profile} /> : null}
          {activeTab === "eligibility" ? <EligibilityTab profile={profile} /> : null}
          {activeTab === "participation" ? <ParticipationTab profile={profile} /> : null}
          {activeTab === "performance" ? <PerformanceTab profile={profile} /> : null}
          {activeTab === "ownership" ? <OwnershipTab profile={profile} /> : null}
          {activeTab === "history" ? (
            <div className="space-y-6">
              <Card title="Workflow history" description="Every registration, validation and eligibility step, newest first.">
                <HistoryTimeline history={profile.history} workflow={supplierRegistrationWorkflow} />
              </Card>
              {can("audit.trail.view") ? (
                <Card title="Audit events">
                  <AuditTrailPanel entityType="suppliers" entityId={profile.id} />
                </Card>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="space-y-6">
          <SupplierStatusPanel profile={profile} />
          <Card title="Key facts">
            <DescriptionList
              columns={1}
              items={[
                { label: "PhilGEPS registration", value: profile.philgepsRef },
                { label: "Organization", value: `${profile.organizationType} · est. ${profile.yearEstablished}` },
                {
                  label: "Documents",
                  value: (
                    <span className={flagged > 0 ? "text-rose-700" : "text-emerald-700"}>
                      {readiness.valid.length + readiness.expiring.length} of {pluralize(readiness.total, "required document")} valid
                    </span>
                  ),
                  hint: flagged > 0 ? `${flagged} expired, missing or flagged for correction` : readiness.pending.length > 0 ? `${readiness.pending.length} awaiting validation` : undefined,
                },
                { label: "Last updated", value: formatDateTime(profile.updatedAt) },
              ]}
            />
          </Card>
          <Card title="Contact" padded>
            <ul className="space-y-2.5 text-sm text-slate-700">
              <li className="flex items-start gap-2">
                <UserRound className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden />
                <span>
                  {profile.contactName}
                  <span className="block text-xs text-slate-500">{profile.contactPosition}</span>
                </span>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="size-4 shrink-0 text-slate-400" aria-hidden />
                <span className="truncate">{profile.email}</span>
              </li>
              <li className="flex items-center gap-2">
                <Phone className="size-4 shrink-0 text-slate-400" aria-hidden />
                {profile.phone}
              </li>
              {profile.website ? (
                <li className="flex items-center gap-2">
                  <Globe className="size-4 shrink-0 text-slate-400" aria-hidden />
                  {profile.website}
                </li>
              ) : null}
            </ul>
            <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
              {account ? `Supplier portal account: ${account.email} (${account.name}). Separate from staff accounts.` : `Portal account ${profile.email} is activated once the registration is verified. Separate from staff accounts.`}
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function SupplierDetailPage() {
  return (
    <RequirePermission anyOf={["supplier.record.view"]}>
      <Suspense fallback={null}>
        <SupplierDetailContent />
      </Suspense>
    </RequirePermission>
  );
}
