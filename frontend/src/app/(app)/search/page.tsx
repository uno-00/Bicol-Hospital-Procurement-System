"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { ChevronRight, SearchX } from "lucide-react";
import { FullPageLoader } from "@/components/access/guards";
import { StatusBadge } from "@/components/ui/badge";
import { RefCode } from "@/components/ui/data-display";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { apiGet } from "@/lib/api/client";
import { useMockState } from "@/mock/hooks";
import { searchRecords, type SearchHit } from "@/mock/registry";
import { actorOf, useSession } from "@/mock/session";

const BACKEND_TYPES: Record<string, { entity: string; module: string }> = {
  budget_call: { entity: "Budget call", module: "Planning" },
  project_proposal: { entity: "Project proposal", module: "Planning" },
  purchase_request: { entity: "Purchase request", module: "Procurement" },
  procurement_activity: { entity: "Procurement activity", module: "Procurement" },
  caf: { entity: "Certificate of Availability of Funds", module: "Budget" },
  contract: { entity: "Contract", module: "Award & Contracts" },
  supplier: { entity: "Supplier", module: "Suppliers" },
};

/** Connected mode: the backend search (FR-PLT-007). Null while not connected or not yet answered. */
function useBackendSearch(query: string): SearchHit[] | null {
  const [result, setResult] = useState<{ query: string; hits: SearchHit[] } | null>(null);

  useEffect(() => {
    if (!PROCUREMENT_FROM_API || query.trim().length < 2) {
      return;
    }

    let live = true;

    apiGet<{ results: Array<{ type: string; id: string; number: string | null; title: string; path: string }> }>(`/search?q=${encodeURIComponent(query.trim())}`)
      .then((data) => {
        if (live) {
          setResult({
            query,
            hits: (data.results ?? []).map((row) => ({
              key: `${row.type}-${row.id}`,
              title: row.title || row.number || row.id,
              reference: row.number ?? undefined,
              href: row.path,
              entityLabel: BACKEND_TYPES[row.type]?.entity ?? row.type,
              moduleLabel: BACKEND_TYPES[row.type]?.module ?? "Records",
            })),
          });
        }
      })
      .catch(() => live && setResult({ query, hits: [] }));

    return () => {
      live = false;
    };
  }, [query]);

  return result && result.query === query ? result.hits : null;
}

function SearchResults() {
  const params = useSearchParams();
  const query = params.get("q") ?? "";
  const { user } = useSession();
  const state = useMockState();

  const local = useMemo(() => (user ? searchRecords(state, actorOf(user), query) : []), [state, user, query]);
  const backend = useBackendSearch(query);
  // The backend search comes first (it applies permissions and scope on the server); records it does not
  // index are still found in the records loaded for this user.
  const hits = useMemo(() => {
    if (!backend) {
      return local;
    }

    const seen = new Set(backend.map((hit) => hit.href));

    return [...backend, ...local.filter((hit) => !seen.has(hit.href))];
  }, [backend, local]);

  const groups = useMemo(() => {
    const map = new Map<string, SearchHit[]>();

    for (const hit of hits) {
      map.set(hit.moduleLabel, [...(map.get(hit.moduleLabel) ?? []), hit]);
    }

    return Array.from(map.entries());
  }, [hits]);

  return (
    <div>
      <PageHeader
        title={query ? `Results for “${query}”` : "Search"}
        description={query ? `${hits.length} record${hits.length === 1 ? "" : "s"} you are allowed to see.` : "Type at least two characters in the search bar."}
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Search" }]}
      />
      {hits.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white">
          <EmptyState icon={SearchX} title="No matching records" description="Try a reference number (e.g. PB-2027-0001 or CON-2027-0001), a title keyword, or a supplier name. Results only include records within your role and office scope." />
        </div>
      ) : (
        <div className="stagger space-y-6">
          {groups.map(([moduleLabel, items]) => (
            <section key={moduleLabel} aria-label={moduleLabel}>
              <h2 className="mb-2 flex items-baseline gap-1.5 text-sm font-medium text-slate-700">
                {moduleLabel}
                <span className="text-xs font-normal text-slate-500 tabular-nums">{items.length}</span>
              </h2>
              <ul className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                {items.map((hit) => (
                  <li key={hit.key}>
                    <Link href={hit.href} className="row-link group flex items-center gap-3 px-5 py-3">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-900">{hit.title}</span>
                        <span className="block text-xs text-slate-500">
                          {hit.entityLabel}
                          {hit.reference ? (
                            <>
                              {" · "}
                              <RefCode>{hit.reference}</RefCode>
                            </>
                          ) : null}
                        </span>
                      </span>
                      {hit.statusLabel ? <StatusBadge label={hit.statusLabel} tone={hit.statusTone} /> : null}
                      <ChevronRight className="size-4 shrink-0 text-slate-300 transition-[color,transform] duration-150 group-hover:translate-x-0.5 group-hover:text-slate-500" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<FullPageLoader />}>
      <SearchResults />
    </Suspense>
  );
}
