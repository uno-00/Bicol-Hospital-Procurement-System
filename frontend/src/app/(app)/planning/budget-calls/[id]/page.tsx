"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ApiError } from "@/lib/api/client";
import {
  planningApi,
  type Bp202WfpPackage,
  type BudgetCall,
  type IndicativePpmp,
} from "@/lib/api/planning";
import { StatusBadge } from "@/components/status-badge";
import { useAuth } from "@/lib/auth/auth-context";
import { formatMoney } from "@/lib/format";

export default function BudgetCallDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { session, hasPermission } = useAuth();
  const budgetCallId = params.id;

  const [call, setCall] = useState<BudgetCall | null>(null);
  const [ppmpVersions, setPpmpVersions] = useState<IndicativePpmp[]>([]);
  const [bp202Package, setBp202Package] = useState<Bp202WfpPackage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [showProposalForm, setShowProposalForm] = useState(false);
  const [proposalTitle, setProposalTitle] = useState("");
  const [proposalAmount, setProposalAmount] = useState("100000");
  const [proposalObjective, setProposalObjective] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [callData, ppmpData, bp202Data] = await Promise.all([
        planningApi.getBudgetCall(budgetCallId),
        planningApi.listPpmp(budgetCallId),
        planningApi.getBp202Wfp(budgetCallId),
      ]);
      setCall(callData);
      setPpmpVersions(ppmpData);
      setBp202Package(bp202Data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load budget call.");
    } finally {
      setLoading(false);
    }
  }, [budgetCallId]);

  useEffect(() => {
    load();
  }, [load]);

  async function runAction(key: string, action: () => Promise<void>) {
    setBusy(key);
    setError(null);
    try {
      await action();
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Action failed.");
    } finally {
      setBusy(null);
    }
  }

  async function handleOpenClose() {
    if (call === null) {
      return;
    }

    if (call.status === "draft") {
      await runAction("open", async () => {
        setCall(await planningApi.openBudgetCall(call.id, call.record_version));
      });
      return;
    }

    if (call.status === "open") {
      await runAction("close", async () => {
        setCall(await planningApi.closeBudgetCall(call.id, call.record_version));
      });
    }
  }

  async function handleCreateProposal(event: FormEvent) {
    event.preventDefault();
    if (call === null || session === null) {
      return;
    }

    setBusy("proposal");
    setError(null);
    try {
      const proposal = await planningApi.createProposal({
        budget_call_id: call.id,
        office_id: session.user.office_id ?? undefined,
        structure_type: "single",
        title: proposalTitle,
        objective: proposalObjective || undefined,
        total_estimated_amount: Number(proposalAmount),
        target_implementation_year: call.fiscal_year,
        sections: {
          hgdg: { summary: "Draft HGDG assessment" },
          market_scoping: { summary: "Draft market scoping" },
          tor: { scope: "Draft terms of reference" },
          wfp: { summary: "Draft work and financial plan" },
        },
      });
      router.push(`/planning/proposals/${proposal.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to create proposal.");
      setBusy(null);
    }
  }

  async function handleCreatePpmp(scope: "division" | "agency") {
    if (call === null || session === null) {
      return;
    }

    await runAction(`ppmp-${scope}`, async () => {
      await planningApi.createPpmp({
        budget_call_id: call.id,
        scope,
        office_id:
          scope === "division" && session.user.office_id !== null
            ? session.user.office_id
            : undefined,
      });
    });
  }

  async function handleConsolidate(ppmp: IndicativePpmp) {
    await runAction(`consolidate-${ppmp.id}`, async () => {
      await planningApi.consolidatePpmp(ppmp.id, ppmp.record_version);
    });
  }

  async function handleGenerateBp202() {
    await runAction("bp202", async () => {
      setBp202Package(await planningApi.generateBp202Wfp(budgetCallId));
    });
  }

  if (loading) {
    return <p className="text-sm text-zinc-600">Loading budget call…</p>;
  }

  if (call === null) {
    return <p className="text-sm text-red-700">Budget call not found.</p>;
  }

  return (
    <div className="space-y-8">
      <div>
        <Link
          href="/planning/budget-calls"
          className="text-sm text-teal-700 hover:underline"
        >
          ← Back to budget calls
        </Link>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold">
              FY {call.fiscal_year} — {call.title}
            </h2>
            {call.instructions !== null && (
              <p className="mt-2 max-w-2xl text-sm text-zinc-600">{call.instructions}</p>
            )}
          </div>
          <StatusBadge status={call.status} />
        </div>
      </div>

      {error !== null && (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}

      <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
        <h3 className="font-medium">Call controls</h3>
        <p className="mt-1 text-sm text-zinc-600">
          {call.opens_at !== null && <>Opened {new Date(call.opens_at).toLocaleString()}. </>}
          {call.closes_at !== null && <>Closed {new Date(call.closes_at).toLocaleString()}.</>}
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          {call.status === "draft" && hasPermission("planning.budget_call.open") && (
            <button
              type="button"
              disabled={busy !== null}
              onClick={handleOpenClose}
              className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              {busy === "open" ? "Opening…" : "Open call"}
            </button>
          )}
          {call.status === "open" && hasPermission("planning.budget_call.close") && (
            <button
              type="button"
              disabled={busy !== null}
              onClick={handleOpenClose}
              className="rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-50 disabled:opacity-60"
            >
              {busy === "close" ? "Closing…" : "Close call"}
            </button>
          )}
          {call.status === "open" && hasPermission("planning.proposal.create") && (
            <button
              type="button"
              onClick={() => setShowProposalForm((value) => !value)}
              className="rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
            >
              New proposal
            </button>
          )}
        </div>

        {showProposalForm && (
          <form onSubmit={handleCreateProposal} className="mt-5 space-y-4 border-t border-zinc-100 pt-5">
            <h4 className="text-sm font-medium">Create project proposal</h4>
            <label className="block text-sm">
              Title
              <input
                type="text"
                value={proposalTitle}
                onChange={(e) => setProposalTitle(e.target.value)}
                className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2"
                required
              />
            </label>
            <label className="block text-sm">
              Objective
              <textarea
                value={proposalObjective}
                onChange={(e) => setProposalObjective(e.target.value)}
                rows={2}
                className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2"
              />
            </label>
            <label className="block text-sm">
              Estimated amount (PHP)
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={proposalAmount}
                onChange={(e) => setProposalAmount(e.target.value)}
                className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2"
                required
              />
            </label>
            <button
              type="submit"
              disabled={busy === "proposal"}
              className="rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
            >
              {busy === "proposal" ? "Creating…" : "Create & open proposal"}
            </button>
          </form>
        )}
      </section>

      {hasPermission("planning.ppmp.view") && (
        <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-medium">Indicative PPMP</h3>
              <p className="text-sm text-zinc-600">
                Consolidate approved proposals into division or agency PPMP versions.
              </p>
            </div>
            {hasPermission("planning.ppmp.consolidate") && (
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => handleCreatePpmp("division")}
                  className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-50 disabled:opacity-60"
                >
                  New division PPMP
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => handleCreatePpmp("agency")}
                  className="rounded-md bg-teal-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  New agency PPMP
                </button>
              </div>
            )}
          </div>

          {ppmpVersions.length === 0 ? (
            <p className="mt-4 text-sm text-zinc-500">No PPMP versions yet.</p>
          ) : (
            <div className="mt-4 space-y-4">
              {ppmpVersions.map((ppmp) => (
                <div
                  key={ppmp.id}
                  className="rounded-lg border border-zinc-100 bg-zinc-50 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-medium capitalize">
                        {ppmp.scope} PPMP
                        {ppmp.office_name !== null && ` — ${ppmp.office_name}`}
                      </p>
                      <p className="text-sm text-zinc-600">
                        {ppmp.items.length} items · {formatMoney(ppmp.totals.amount)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={ppmp.status} />
                      {ppmp.status === "draft" &&
                        hasPermission("planning.ppmp.consolidate") && (
                          <button
                            type="button"
                            disabled={busy !== null}
                            onClick={() => handleConsolidate(ppmp)}
                            className="rounded-md bg-teal-700 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
                          >
                            {busy === `consolidate-${ppmp.id}` ? "Consolidating…" : "Consolidate"}
                          </button>
                        )}
                    </div>
                  </div>
                  {ppmp.items.length > 0 && (
                    <ul className="mt-3 space-y-1 text-sm text-zinc-700">
                      {ppmp.items.slice(0, 5).map((item) => (
                        <li key={item.id}>
                          {item.line_number}. {item.description} — {formatMoney(item.amount)}
                        </li>
                      ))}
                      {ppmp.items.length > 5 && (
                        <li className="text-zinc-500">
                          + {ppmp.items.length - 5} more items
                        </li>
                      )}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {hasPermission("planning.bp202.generate") && (
        <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-medium">BP202 / WFP package</h3>
              <p className="text-sm text-zinc-600">
                Generated from a consolidated agency PPMP.
              </p>
            </div>
            {bp202Package === null && (
              <button
                type="button"
                disabled={busy !== null}
                onClick={handleGenerateBp202}
                className="rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {busy === "bp202" ? "Generating…" : "Generate package"}
              </button>
            )}
          </div>

          {bp202Package === null ? (
            <p className="mt-4 text-sm text-zinc-500">No BP202/WFP package yet.</p>
          ) : (
            <div className="mt-4 grid gap-6 lg:grid-cols-2">
              <div>
                <div className="mb-2 flex items-center gap-2">
                  <h4 className="text-sm font-medium">BP202 lines</h4>
                  <StatusBadge status={bp202Package.status} />
                </div>
                <p className="mb-2 text-sm text-zinc-600">
                  Total: {formatMoney(bp202Package.totals.bp202_amount)}
                </p>
                <ul className="space-y-1 text-sm">
                  {bp202Package.bp202_lines.map((line) => (
                    <li key={line.id}>
                      {line.line_number}. {line.description} — {formatMoney(line.amount)}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h4 className="mb-2 text-sm font-medium">WFP lines</h4>
                <p className="mb-2 text-sm text-zinc-600">
                  Total: {formatMoney(bp202Package.totals.wfp_amount)}
                </p>
                <ul className="space-y-1 text-sm">
                  {bp202Package.wfp_lines.map((line) => (
                    <li key={line.id}>
                      FY {line.fiscal_year}: {line.description} — {formatMoney(line.amount)}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
