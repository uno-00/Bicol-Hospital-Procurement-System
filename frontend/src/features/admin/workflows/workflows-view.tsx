"use client";

import { useMemo, useState } from "react";
import { ArrowRight, ChevronDown, ChevronRight, Fingerprint, GitBranch, Inbox, Search, ShieldBan } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { TH_CLASS, THEAD_CLASS } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { ADMIN_FORBIDDEN_PERMISSIONS, permissionLabel, STEP_UP_PERMISSIONS } from "@/mock/access/permission-catalog";
import { roleName } from "@/mock/access/roles";
import { useMockState } from "@/mock/hooks";
import { RECORD_SOURCES } from "@/mock/modules";
import { ADMIN_WORKFLOWS } from "@/mock/modules/admin/workflows";
import type { MockRecord } from "@/mock/types";
import { actionLabel, stateMeta, type WorkflowDef } from "@/mock/workflow";
import { adminCrumbs } from "../lib";

interface CatalogueEntry {
  workflow: WorkflowDef;
  moduleLabel: string;
  entityLabel: string;
  inWorkQueue: boolean;
}

/** Every workflow registered by a module, plus the Administration workflows kept out of the work queue. */
const CATALOGUE: CatalogueEntry[] = (() => {
  const entries = new Map<string, CatalogueEntry>();

  for (const source of RECORD_SOURCES) {
    if (source.workflow && !entries.has(source.workflow.id)) {
      entries.set(source.workflow.id, { workflow: source.workflow, moduleLabel: source.moduleLabel, entityLabel: source.entityLabel, inWorkQueue: true });
    }
  }

  for (const extra of ADMIN_WORKFLOWS) {
    if (!entries.has(extra.workflow.id)) {
      entries.set(extra.workflow.id, { workflow: extra.workflow as unknown as WorkflowDef, moduleLabel: extra.moduleLabel, entityLabel: extra.entityLabel, inWorkQueue: false });
    }
  }

  return Array.from(entries.values()).sort((a, b) => a.moduleLabel.localeCompare(b.moduleLabel) || a.workflow.name.localeCompare(b.workflow.name));
})();

function WorkflowCard({ entry, expanded, onToggle, counts }: { entry: CatalogueEntry; expanded: boolean; onToggle: () => void; counts: Map<string, number> }) {
  const { workflow } = entry;
  const stepUps = workflow.actions.filter((action) => STEP_UP_PERMISSIONS.has(action.permission)).length;
  const total = Array.from(counts.values()).reduce((sum, value) => sum + value, 0);

  return (
    <section className="rounded-lg border border-slate-200 bg-white">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="flex w-full items-start gap-3 rounded-lg px-5 py-4 text-left hover:bg-slate-50/60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-600"
      >
        {expanded ? <ChevronDown className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden /> : <ChevronRight className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden />}
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-sm font-semibold text-slate-900">{workflow.name}</span>
            <Badge>{entry.moduleLabel}</Badge>
            {entry.inWorkQueue ? <Badge icon={Inbox}>In work queue</Badge> : null}
          </span>
          <span className="mt-0.5 block text-xs text-slate-500">
            <code>{workflow.id}</code> · {entry.entityLabel} · {Object.keys(workflow.states).length} states · {workflow.actions.length} transitions
            {stepUps > 0 ? ` · ${stepUps} with step-up` : ""} · {total} record{total === 1 ? "" : "s"}
          </span>
        </span>
      </button>

      {expanded ? (
        <div className="space-y-5 border-t border-slate-100 px-5 py-5">
          <div>
            <h3 className="text-[13px] font-medium text-slate-700">States</h3>
            <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
              {Object.entries(workflow.states).map(([code, state]) => (
                <li key={code} className="px-3 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <StatusBadge label={state.label} tone={state.tone} />
                      {state.terminal ? <span className="text-xs text-slate-500">End state</span> : null}
                    </span>
                    <span className="text-xs tabular-nums text-slate-500" title="Records currently in this state">
                      {counts.get(code) ?? 0}
                    </span>
                  </div>
                  {state.description ? <p className="mt-1 text-xs text-slate-600">{state.description}</p> : null}
                  <code className="text-xs text-slate-500">{code}</code>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-[13px] font-medium text-slate-700">Transitions</h3>
            {workflow.actions.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">No transitions defined.</p>
            ) : (
              <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200 scroll-thin">
                <table className="min-w-full divide-y divide-slate-100 text-sm">
                  <thead className={THEAD_CLASS}>
                    <tr>
                      <th scope="col" className={TH_CLASS}>
                        Action
                      </th>
                      <th scope="col" className={TH_CLASS}>
                        From → to
                      </th>
                      <th scope="col" className={TH_CLASS}>
                        Permission
                      </th>
                      <th scope="col" className={TH_CLASS}>
                        Reason
                      </th>
                      <th scope="col" className={TH_CLASS}>
                        Segregation of duties
                      </th>
                      <th scope="col" className={TH_CLASS}>
                        Gate &amp; notice
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {workflow.actions.map((action) => {
                      const target = stateMeta(workflow, action.to);
                      const stepUp = STEP_UP_PERMISSIONS.has(action.permission);
                      const forbidden = ADMIN_FORBIDDEN_PERMISSIONS.has(action.permission);

                      return (
                        <tr key={action.code} className="align-top">
                          <td className="px-4 py-2.5">
                            <p className="font-medium text-slate-900">{action.label}</p>
                            <code className="text-xs text-slate-500">{action.code}</code>
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="flex min-w-48 flex-wrap items-center gap-1">
                              {action.from.map((from) => {
                                const meta = stateMeta(workflow, from);

                                return <StatusBadge key={from} label={meta.label} tone={meta.tone} />;
                              })}
                              <ArrowRight className="size-3.5 text-slate-400" aria-hidden />
                              <StatusBadge label={target.label} tone={target.tone} />
                            </div>
                          </td>
                          <td className="px-4 py-2.5">
                            <p className="min-w-44 text-slate-800">{permissionLabel(action.permission)}</p>
                            <code className="text-xs text-slate-500">{action.permission}</code>
                            {stepUp || forbidden ? (
                              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                                {stepUp ? <Badge icon={Fingerprint}>Step-up</Badge> : null}
                                {forbidden ? <Badge icon={ShieldBan}>Never for platform admin</Badge> : null}
                              </div>
                            ) : null}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-slate-600">{action.requiresReason ? (action.reasonLabel ?? "Required") : "—"}</td>
                          <td className="px-4 py-2.5 text-xs text-slate-600">
                            {action.forbidSameActorAs && action.forbidSameActorAs.length > 0
                              ? `Not the person who performed: ${action.forbidSameActorAs.map((code) => actionLabel(workflow, code)).join(", ")}`
                              : "—"}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-slate-600">
                            <p>{action.guard ? "Business gate checked before acting" : "No gate"}</p>
                            {action.notify ? <p className="mt-1 text-slate-500">Notifies: {action.notify.roleCodes.map((code) => roleName(code)).join(", ")}</p> : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}

export function WorkflowsView() {
  const state = useMockState();
  const [query, setQuery] = useState("");
  const [moduleFilter, setModuleFilter] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(CATALOGUE.slice(0, 1).map((entry) => entry.workflow.id)));

  const counts = useMemo(() => {
    const result = new Map<string, Map<string, number>>();

    for (const entry of CATALOGUE) {
      const byState = new Map<string, number>();
      const records = (state.collections[entry.workflow.collection] ?? []) as unknown as MockRecord[];

      for (const record of records) {
        byState.set(record.status, (byState.get(record.status) ?? 0) + 1);
      }

      result.set(entry.workflow.id, byState);
    }

    return result;
  }, [state.collections]);

  const modules = Array.from(new Set(CATALOGUE.map((entry) => entry.moduleLabel))).sort();
  const needle = query.trim().toLowerCase();
  const shown = CATALOGUE.filter((entry) => {
    if (moduleFilter && entry.moduleLabel !== moduleFilter) return false;
    if (!needle) return true;

    const text = [entry.workflow.name, entry.workflow.id, entry.entityLabel, entry.moduleLabel, ...Object.values(entry.workflow.states).map((item) => item.label), ...entry.workflow.actions.map((action) => `${action.label} ${action.permission}`)]
      .join(" ")
      .toLowerCase();

    return text.includes(needle);
  });

  const totalStates = CATALOGUE.reduce((sum, entry) => sum + Object.keys(entry.workflow.states).length, 0);
  const totalActions = CATALOGUE.reduce((sum, entry) => sum + entry.workflow.actions.length, 0);
  const stepUpActions = CATALOGUE.reduce((sum, entry) => sum + entry.workflow.actions.filter((action) => STEP_UP_PERMISSIONS.has(action.permission)).length, 0);

  function toggle(id: string) {
    setExpanded((current) => {
      const next = new Set(current);

      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }

      return next;
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Workflows"
        description="Read-only catalogue of every workflow’s states, transitions, permissions and controls."
        breadcrumbs={adminCrumbs({ label: "Workflows" })}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Workflows" value={CATALOGUE.length} tone="neutral" hint={`${modules.length} module${modules.length === 1 ? "" : "s"}`} />
        <StatCard label="States" value={totalStates} tone="neutral" hint="Across all workflows" />
        <StatCard label="Transitions" value={totalActions} tone="neutral" hint="Each one permission-checked" />
        <StatCard label="With step-up" value={stepUpActions} tone="neutral" hint="Password re-confirmed" />
      </div>

      <Card padded>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Search" htmlFor="workflow-search" className="sm:col-span-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
              <Input id="workflow-search" type="search" className="pl-9" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Workflow, state, action or permission…" />
            </div>
          </Field>
          <Field label="Module" htmlFor="workflow-module">
            <Select id="workflow-module" value={moduleFilter} onChange={(event) => setModuleFilter(event.target.value)} options={modules.map((value) => ({ value, label: value }))} placeholder="All modules" />
          </Field>
        </div>
      </Card>

      {shown.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white">
          <EmptyState icon={GitBranch} title="No workflows match" description="Try another search term or module. Workflows appear here as modules register them." />
        </div>
      ) : (
        <div className="space-y-3">
          {shown.map((entry) => (
            <WorkflowCard key={entry.workflow.id} entry={entry} expanded={expanded.has(entry.workflow.id)} onToggle={() => toggle(entry.workflow.id)} counts={counts.get(entry.workflow.id) ?? new Map()} />
          ))}
        </div>
      )}

      <p className="text-xs text-slate-500">
        Definitions are versioned with the system and cannot be edited here. Every transition runs on the server inside one transaction and records one hash-chained audit event.
      </p>
    </div>
  );
}
