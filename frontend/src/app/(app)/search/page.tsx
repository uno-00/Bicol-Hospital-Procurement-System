"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo } from "react";
import { ChevronRight, SearchX } from "lucide-react";
import { FullPageLoader } from "@/components/access/guards";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { useMockState } from "@/mock/hooks";
import { searchRecords, type SearchHit } from "@/mock/registry";
import { actorOf, useSession } from "@/mock/session";

function SearchResults() {
  const params = useSearchParams();
  const query = params.get("q") ?? "";
  const { user } = useSession();
  const state = useMockState();

  const hits = useMemo(() => (user ? searchRecords(state, actorOf(user), query) : []), [state, user, query]);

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
        <div className="rounded-xl border border-slate-200 bg-white shadow-card">
          <EmptyState icon={SearchX} title="No matching records" description="Try a reference number (e.g. PR-2026-0041), a title keyword, or a supplier name. Results only include records within your role and office scope." />
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map(([moduleLabel, items]) => (
            <section key={moduleLabel}>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                {moduleLabel} <span className="text-slate-400">({items.length})</span>
              </h2>
              <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
                {items.map((hit) => (
                  <li key={hit.key}>
                    <Link href={hit.href} className="flex items-center gap-3 px-5 py-3.5 hover:bg-slate-50">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-900">{hit.title}</span>
                        <span className="block text-xs text-slate-500">
                          {hit.entityLabel}
                          {hit.reference ? ` · ${hit.reference}` : ""}
                        </span>
                      </span>
                      {hit.statusLabel ? <StatusBadge label={hit.statusLabel} tone={hit.statusTone} /> : null}
                      <ChevronRight className="size-4 text-slate-300" aria-hidden />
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
