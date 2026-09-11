"use client";

import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { BadgeCheck, FilePen, Hourglass, Scale, ScrollText } from "lucide-react";
import { MockBadge, StatusBadge } from "@/components/ui/badge";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { Alert } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { formatDate } from "@/lib/format";
import { useCollection } from "@/mock/hooks";
import { MOCK_LEGAL_SOURCE } from "@/mock/modules/admin/constants";
import type { Policy, PolicyCategory, PolicyDraft, PolicyValidation } from "@/mock/modules/admin/types";
import { adminCrumbs, policyValidation, scheduledVersion, VALIDATION_META, versionInForce } from "../lib";
import { DecisionTag, RowButton, ValidationBadge } from "../ui";
import { PolicyDrawer } from "./policy-drawer";
import { effectiveRange } from "./policy-helpers";

interface PolicyRow {
  policy: Policy;
  validation: PolicyValidation;
  draft?: PolicyDraft;
}

export function PoliciesView() {
  const searchParams = useSearchParams();
  const paramId = searchParams.get("policy");
  const [localId, setLocalId] = useState<string | null>(null);
  const [dismissedParam, setDismissedParam] = useState<string | null>(null);
  const policies = useCollection<Policy>("policies");
  const drafts = useCollection<PolicyDraft>("policyDrafts");

  const openId = localId ?? (paramId && paramId !== dismissedParam ? paramId : null);

  const rows = useMemo<PolicyRow[]>(
    () => policies.map((policy) => ({ policy, validation: policyValidation(policy), draft: drafts.find((draft) => draft.policyId === policy.id && draft.status === "draft") })),
    [policies, drafts],
  );

  const inForce = rows.filter((row) => row.policy.status === "in_force");
  const count = (validation: PolicyValidation) => inForce.filter((row) => row.validation === validation).length;
  const openDrafts = rows.filter((row) => row.draft).length;

  const columns: Column<PolicyRow>[] = [
    {
      key: "title",
      header: "Policy",
      sortValue: (row) => row.policy.title,
      cell: (row) => (
        <RowButton onClick={() => setLocalId(row.policy.id)} className="min-w-64">
          <span className="block font-medium text-slate-900 group-hover:text-brand-700 group-hover:underline">{row.policy.title}</span>
          <code className="text-xs text-slate-500">{row.policy.code}</code>
        </RowButton>
      ),
    },
    { key: "category", header: "Category", sortValue: (row) => row.policy.category, hideBelow: "lg", cell: (row) => <span className="whitespace-nowrap">{row.policy.category}</span> },
    {
      key: "version",
      header: "Version in force",
      sortValue: (row) => versionInForce(row.policy)?.effectiveFrom ?? "",
      hideBelow: "md",
      cell: (row) => {
        const current = versionInForce(row.policy);
        const scheduled = scheduledVersion(row.policy);

        if (row.policy.status === "retired") {
          return <span className="text-xs text-slate-500">Retired {formatDate(row.policy.retiredAt)}</span>;
        }

        return (
          <div className="min-w-40 text-sm">
            <p className="text-slate-800">{current ? `v${current.version} · ${effectiveRange(current)}` : "None"}</p>
            {scheduled ? <p className="text-xs text-sky-700">v{scheduled.version} scheduled from {formatDate(scheduled.effectiveFrom)}</p> : null}
          </div>
        );
      },
    },
    { key: "validation", header: "Validation", sortValue: (row) => row.validation, cell: (row) => <ValidationBadge validation={row.validation} /> },
    { key: "decision", header: "Open item", sortValue: (row) => row.policy.openDecision ?? "", hideBelow: "lg", cell: (row) => <DecisionTag code={row.policy.openDecision} /> },
    {
      key: "status",
      header: "Status",
      sortValue: (row) => (row.draft ? "a" : row.policy.status),
      cell: (row) => (
        <div className="flex flex-wrap gap-1">
          <StatusBadge label={row.policy.status === "in_force" ? "In force" : "Retired"} tone={row.policy.status === "in_force" ? "success" : "neutral"} />
          {row.draft ? <StatusBadge label={`Draft v${row.draft.version}`} tone="info" /> : null}
        </div>
      ),
    },
    { key: "updated", header: "Last change", sortValue: (row) => row.policy.updatedAt, hideBelow: "md", cell: (row) => <span className="whitespace-nowrap text-xs text-slate-500">{formatDate(row.policy.updatedAt)}</span> },
  ];

  const categories = Array.from(new Set(policies.map((policy) => policy.category))).sort() as PolicyCategory[];

  const filters: TableFilter<PolicyRow>[] = [
    { key: "category", label: "Category", options: categories.map((value) => ({ value, label: value })), predicate: (row, value) => row.policy.category === value },
    {
      key: "validation",
      label: "Validation",
      options: (Object.keys(VALIDATION_META) as PolicyValidation[]).map((value) => ({ value, label: VALIDATION_META[value].label })),
      predicate: (row, value) => row.validation === value,
    },
    {
      key: "status",
      label: "Status",
      options: [
        { value: "in_force", label: "In force" },
        { value: "draft", label: "Has a draft version" },
        { value: "retired", label: "Retired" },
      ],
      predicate: (row, value) => (value === "draft" ? row.draft !== undefined : row.policy.status === value),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Policies & rules"
        description="Effective-dated legal and reference policies read by the workflows: thresholds, day counts, quorum, documents and more. A change is always a new version; activation supersedes, never overwrites."
        breadcrumbs={adminCrumbs({ label: "Policies & rules" })}
      />

      <Alert tone="warning" title="Most values are pending validation">
        <span className="inline-flex flex-wrap items-center gap-1.5">
          Versions marked <MockBadge /> have the legal source “{MOCK_LEGAL_SOURCE}”.
        </span>{" "}
        The workflows apply their values today; each is replaced by a new version — never edited — once BRHMC and Legal confirm the value and its source (ADR-018).
      </Alert>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Policies in force" value={inForce.length} icon={ScrollText} tone="brand" hint={`${rows.length - inForce.length} retired`} />
        <StatCard label="Pending validation" value={count("mock")} icon={Hourglass} tone="warning" hint="No confirmed legal source yet" />
        <StatCard label="Under legal review" value={count("pending")} icon={Scale} tone="info" hint="Source cited, awaiting Legal" />
        <StatCard label="Validated" value={count("validated")} icon={BadgeCheck} tone="success" hint="Source confirmed" />
        <StatCard label="Drafts awaiting activation" value={openDrafts} icon={FilePen} tone="violet" hint="Not in force yet" />
      </div>

      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(row) => row.policy.id}
        searchText={(row) => `${row.policy.title} ${row.policy.code} ${row.policy.category} ${row.policy.openDecision ?? ""}`}
        searchPlaceholder="Search policies or codes…"
        filters={filters}
        initialSort={{ key: "status", direction: "asc" }}
        pageSize={15}
        emptyTitle="No policies configured"
        emptyDescription="Policy families are loaded with the platform. Each carries effective-dated versions."
        caption="Policies"
      />

      <PolicyDrawer
        policyId={openId}
        onClose={() => {
          setLocalId(null);
          setDismissedParam(paramId);
        }}
      />
    </div>
  );
}
