"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { ApiError } from "@/lib/api/client";
import { planningApi, type BudgetCall } from "@/lib/api/planning";
import { StatusBadge } from "@/components/status-badge";
import { useAuth } from "@/lib/auth/auth-context";

export default function BudgetCallsPage() {
  const { hasPermission } = useAuth();
  const [calls, setCalls] = useState<BudgetCall[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [fiscalYear, setFiscalYear] = useState(new Date().getFullYear() + 1);
  const [title, setTitle] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function loadCalls() {
    setLoading(true);
    setError(null);
    try {
      setCalls(await planningApi.listBudgetCalls());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load budget calls.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCalls();
  }, []);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    try {
      await planningApi.createBudgetCall({ fiscal_year: fiscalYear, title });
      setShowForm(false);
      setTitle("");
      await loadCalls();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to create budget call.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold">Budget Calls</h2>
          <p className="text-sm text-zinc-600">
            Open a call to accept project proposals for a fiscal year.
          </p>
        </div>
        {hasPermission("planning.budget_call.create") && (
          <button
            type="button"
            onClick={() => setShowForm((value) => !value)}
            className="rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
          >
            New Budget Call
          </button>
        )}
      </div>

      {error !== null && (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm"
        >
          <h3 className="font-medium">Create Budget Call</h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="text-sm">
              Fiscal year
              <input
                type="number"
                value={fiscalYear}
                onChange={(e) => setFiscalYear(Number(e.target.value))}
                className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2"
                required
              />
            </label>
            <label className="text-sm sm:col-span-2">
              Title
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2"
                required
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="mt-4 rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
          >
            {submitting ? "Creating…" : "Create"}
          </button>
        </form>
      )}

      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm">
        <table className="min-w-full text-sm">
          <thead className="bg-zinc-50 text-left text-zinc-600">
            <tr>
              <th className="px-4 py-3 font-medium">Fiscal year</th>
              <th className="px-4 py-3 font-medium">Title</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium" />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-zinc-500">
                  Loading…
                </td>
              </tr>
            ) : calls.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-zinc-500">
                  No budget calls yet.
                </td>
              </tr>
            ) : (
              calls.map((call) => (
                <tr key={call.id} className="border-t border-zinc-100">
                  <td className="px-4 py-3">{call.fiscal_year}</td>
                  <td className="px-4 py-3 font-medium">{call.title}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={call.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/planning/budget-calls/${call.id}`}
                      className="text-teal-700 hover:underline"
                    >
                      View
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
