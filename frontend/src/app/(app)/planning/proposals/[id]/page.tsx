"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { ApiError } from "@/lib/api/client";
import { planningApi, type PlanningSection, type ProjectProposal } from "@/lib/api/planning";
import { StatusBadge } from "@/components/status-badge";
import { useAuth } from "@/lib/auth/auth-context";
import { formatLabel, formatMoney } from "@/lib/format";

const SECTION_PERMISSIONS: Record<string, string> = {
  hgdg: "planning.hgdg.manage",
  market_scoping: "planning.market_scoping.manage",
  tor: "planning.tor.manage",
  wfp: "planning.wfp.manage",
};

function sectionPrimaryField(sectionType: string): "summary" | "scope" {
  return sectionType === "tor" ? "scope" : "summary";
}

function sectionFieldValue(section: PlanningSection): string {
  const field = sectionPrimaryField(section.section_type);
  const value = section.content?.[field];
  return typeof value === "string" ? value : "";
}

export default function ProposalDetailPage() {
  const params = useParams<{ id: string }>();
  const { hasPermission } = useAuth();
  const proposalId = params.id;

  const [proposal, setProposal] = useState<ProjectProposal | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [transitionReason, setTransitionReason] = useState("");
  const [sectionDrafts, setSectionDrafts] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await planningApi.getProposal(proposalId);
      setProposal(data);
      setSectionDrafts(
        Object.fromEntries(
          data.planning_sections.map((section) => [
            section.section_type,
            sectionFieldValue(section),
          ]),
        ),
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load proposal.");
    } finally {
      setLoading(false);
    }
  }, [proposalId]);

  useEffect(() => {
    load();
  }, [load]);

  const permittedActions = useMemo(
    () => proposal?.workflow.permitted_actions.filter((action) => action.permitted) ?? [],
    [proposal],
  );

  async function handleTransition(transitionCode: string) {
    if (proposal === null) {
      return;
    }

    setBusy(transitionCode);
    setError(null);
    try {
      setProposal(
        await planningApi.transitionProposal(
          proposal.id,
          transitionCode,
          proposal.workflow.record_version,
          transitionReason || undefined,
        ),
      );
      setTransitionReason("");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Transition failed.");
    } finally {
      setBusy(null);
    }
  }

  async function handleSaveSection(section: PlanningSection) {
    if (proposal === null) {
      return;
    }

    const field = sectionPrimaryField(section.section_type);
    const draft = sectionDrafts[section.section_type] ?? "";

    setBusy(`section-${section.section_type}`);
    setError(null);
    try {
      await planningApi.updateSection(
        proposal.id,
        section.section_type,
        { [field]: draft },
        section.record_version,
      );
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save section.");
    } finally {
      setBusy(null);
    }
  }

  async function handleSaveAllSections(event: FormEvent) {
    event.preventDefault();
    if (proposal === null) {
      return;
    }

    for (const section of proposal.planning_sections) {
      const permission = SECTION_PERMISSIONS[section.section_type];
      if (permission !== undefined && hasPermission(permission)) {
        await handleSaveSection(section);
      }
    }
  }

  if (loading) {
    return <p className="text-sm text-zinc-600">Loading proposal…</p>;
  }

  if (proposal === null) {
    return <p className="text-sm text-red-700">Proposal not found.</p>;
  }

  return (
    <div className="space-y-8">
      <div>
        <Link
          href={`/planning/budget-calls/${proposal.budget_call_id}`}
          className="text-sm text-teal-700 hover:underline"
        >
          ← Back to budget call
        </Link>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-teal-700">{proposal.business_number}</p>
            <h2 className="text-2xl font-semibold">{proposal.title}</h2>
            {proposal.objective !== null && (
              <p className="mt-2 max-w-2xl text-sm text-zinc-600">{proposal.objective}</p>
            )}
          </div>
          <StatusBadge status={proposal.workflow.current_state} />
        </div>
      </div>

      {error !== null && (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}

      <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
        <h3 className="font-medium">Summary</h3>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-zinc-500">Estimated amount</dt>
            <dd className="font-medium">{formatMoney(proposal.total_estimated_amount)}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">Structure</dt>
            <dd className="font-medium capitalize">{formatLabel(proposal.structure_type)}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">Target year</dt>
            <dd className="font-medium">
              {proposal.target_implementation_year ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-zinc-500">MYCA required</dt>
            <dd className="font-medium">{proposal.requires_myca ? "Yes" : "No"}</dd>
          </div>
        </dl>
      </section>

      <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-medium">Submission readiness</h3>
            <p className="text-sm text-zinc-600">
              All planning sections must be complete before submit.
            </p>
          </div>
          <StatusBadge
            status={proposal.submission_readiness.is_complete ? "approved" : "draft"}
          />
        </div>
        {!proposal.submission_readiness.is_complete && (
          <ul className="mt-3 list-inside list-disc text-sm text-amber-800">
            {proposal.submission_readiness.missing_items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        )}
      </section>

      <form onSubmit={handleSaveAllSections} className="space-y-4">
        <h3 className="text-lg font-medium">Planning sections</h3>
        {proposal.planning_sections.map((section) => {
          const permission = SECTION_PERMISSIONS[section.section_type];
          const canEdit = permission !== undefined && hasPermission(permission);
          const field = sectionPrimaryField(section.section_type);

          return (
            <div
              key={section.id}
              className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-medium capitalize">{formatLabel(section.section_type)}</h4>
                <StatusBadge status={section.status} />
              </div>
              <label className="mt-3 block text-sm">
                {field === "scope" ? "Scope" : "Summary"}
                <textarea
                  value={sectionDrafts[section.section_type] ?? ""}
                  onChange={(e) =>
                    setSectionDrafts((current) => ({
                      ...current,
                      [section.section_type]: e.target.value,
                    }))
                  }
                  rows={4}
                  disabled={!canEdit}
                  className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 disabled:bg-zinc-50"
                />
              </label>
              {canEdit && (
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => handleSaveSection(section)}
                  className="mt-3 rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-50 disabled:opacity-60"
                >
                  {busy === `section-${section.section_type}` ? "Saving…" : "Save section"}
                </button>
              )}
            </div>
          );
        })}
        {proposal.planning_sections.some((section) => {
          const permission = SECTION_PERMISSIONS[section.section_type];
          return permission !== undefined && hasPermission(permission);
        }) && (
          <button
            type="submit"
            disabled={busy !== null}
            className="rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
          >
            Save all editable sections
          </button>
        )}
      </form>

      {permittedActions.length > 0 && (
        <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
          <h3 className="font-medium">Workflow actions</h3>
          <label className="mt-3 block text-sm">
            Reason (optional, for return/reject)
            <input
              type="text"
              value={transitionReason}
              onChange={(e) => setTransitionReason(e.target.value)}
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2"
            />
          </label>
          <div className="mt-4 flex flex-wrap gap-2">
            {permittedActions.map((action) => (
              <button
                key={action.code}
                type="button"
                disabled={busy !== null}
                onClick={() => handleTransition(action.code)}
                className={`rounded-md px-4 py-2 text-sm font-medium disabled:opacity-60 ${
                  action.code === "reject"
                    ? "bg-red-700 text-white hover:bg-red-800"
                    : action.code === "return"
                      ? "border border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100"
                      : "bg-teal-700 text-white hover:bg-teal-800"
                }`}
              >
                {busy === action.code ? "Working…" : formatLabel(action.code)}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
