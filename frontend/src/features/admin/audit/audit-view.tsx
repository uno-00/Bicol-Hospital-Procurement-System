"use client";

import { useMemo, useState } from "react";
import { Download, FileClock, Loader2, ShieldAlert, ShieldCheck, ShieldX, Users, X } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DescriptionList } from "@/components/ui/data-display";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Alert } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { Drawer, Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { useToast } from "@/components/ui/toast";
import { formatDateTime, formatLabel, formatNumber } from "@/lib/format";
import { newId, nowIso, recordAudit } from "@/mock/actions";
import { DEMO_TODAY } from "@/mock/clock";
import { useMockState } from "@/mock/hooks";
import { ADMIN_AUDIT_DETAILS } from "@/mock/modules/admin/data-audit";
import { canSeeOffice, officeName } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import type { AuditEvent, Tone } from "@/mock/types";
import { adminCrumbs, auditModuleOf, canonicalEvent, downloadText, manilaDate, pseudoHash, toCsv, verifyAuditChain, type ChainResult } from "../lib";
import { RowButton, ValuesTable } from "../ui";

interface AuditRow {
  event: AuditEvent;
  module: string;
  date: string;
  outcome: "success" | "denied" | "failed";
}

const OUTCOME_META: Record<AuditRow["outcome"], { label: string; tone: Tone }> = {
  success: { label: "Recorded", tone: "success" },
  denied: { label: "Denied", tone: "danger" },
  failed: { label: "Failed", tone: "warning" },
};

const SECURITY_ACTIONS = ["identity.session.sign_in_failed", "identity.access.denied", "identity.user.locked"];

const BREAKS_SHOWN = 8;

function VerifyModal({ open, onClose, events }: { open: boolean; onClose: () => void; events: AuditEvent[] }) {
  if (!open) {
    return null;
  }

  return <VerifyBody onClose={onClose} events={events} />;
}

function VerifyBody({ onClose, events }: { onClose: () => void; events: AuditEvent[] }) {
  const toast = useToast();
  const { user } = useSession();
  const [status, setStatus] = useState<"idle" | "running" | "done">("idle");
  const [result, setResult] = useState<ChainResult | null>(null);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);

  async function run() {
    if (!user) return;

    setStatus("running");

    const outcome = await verifyAuditChain([...events]);
    const intact = outcome.breaks.length === 0;

    setResult(outcome);
    setCheckedAt(nowIso());
    setStatus("done");
    recordAudit(
      actorOf(user),
      "audit.chain.verified",
      "auditChain",
      "chain-main",
      intact
        ? `Verified the audit chain — ${formatNumber(outcome.count)} events, no breaks`
        : `Verified the audit chain — ${formatNumber(outcome.breaks.length)} break${outcome.breaks.length === 1 ? "" : "s"} found in ${formatNumber(outcome.count)} events`,
    );

    if (intact) {
      toast.success("Audit chain intact", `${formatNumber(outcome.count)} events verified — no breaks.`);
    } else {
      toast.error("Audit chain broken", `${formatNumber(outcome.breaks.length)} checkpointed event${outcome.breaks.length === 1 ? " is" : "s are"} missing or changed.`);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Verify audit chain integrity"
      description="Each event is linked to the one before it by a hash, so a deleted, inserted or altered event breaks the chain (ADR-014)."
      footer={
        status === "done" ? (
          <Button onClick={onClose}>Done</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose} disabled={status === "running"}>
              Cancel
            </Button>
            <Button icon={ShieldCheck} loading={status === "running"} onClick={run}>
              Run verification
            </Button>
          </>
        )
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          The check recomputes the SHA-256 hash of all {formatNumber(events.length)} events in order and compares the log with its last checkpoint. The result — intact or broken — is itself
          recorded in the audit trail.
        </p>
        {status === "running" ? (
          <p className="flex items-center gap-2 text-sm text-slate-600">
            <Loader2 className="size-4 animate-spin text-brand-600" aria-hidden /> Recomputing {formatNumber(events.length)} event hashes…
          </p>
        ) : null}
        {status === "done" && result ? (
          <>
            {result.breaks.length === 0 ? (
              <Alert tone="success" icon={ShieldCheck} title="Chain intact — no breaks found">
                {formatNumber(result.count)} events checked in order. The {formatNumber(result.checkpointCount)} events up to the last checkpoint match it exactly, and the{" "}
                {formatNumber(result.sinceCheckpoint)} recorded since are linked after it.
              </Alert>
            ) : (
              <Alert tone="danger" icon={ShieldX} title={`Chain broken — ${formatNumber(result.breaks.length)} problem${result.breaks.length === 1 ? "" : "s"} found`}>
                <p>These events from the last checkpoint are missing or no longer match their recorded content:</p>
                <ul className="mt-2 list-disc space-y-0.5 pl-5">
                  {result.breaks.slice(0, BREAKS_SHOWN).map((item, index) => (
                    <li key={`${item.eventId}-${index}`}>
                      {item.summary} — {item.kind === "missing" ? "deleted" : "changed"} ({formatDateTime(item.at)})
                    </li>
                  ))}
                </ul>
                {result.breaks.length > BREAKS_SHOWN ? <p className="mt-1">…and {formatNumber(result.breaks.length - BREAKS_SHOWN)} more.</p> : null}
                <p className="mt-2">Report this to the Data Protection Officer and the COA audit team before any further change is made.</p>
              </Alert>
            )}
            <DescriptionList
              columns={2}
              items={[
                { label: "Events verified", value: formatNumber(result.count) },
                { label: "Checked at", value: formatDateTime(checkedAt) },
                { label: "First event", value: formatDateTime(result.firstAt) },
                { label: "Latest event", value: formatDateTime(result.lastAt) },
                { label: "Last checkpoint", value: formatDateTime(result.checkpointAt), hint: `${formatNumber(result.checkpointCount)} events` },
                { label: "Recorded since", value: formatNumber(result.sinceCheckpoint) },
                { label: "Algorithm", value: result.algorithm, span: 2 },
                { label: "Head hash", value: <code className="break-all text-xs">{result.headHash}</code>, span: 2 },
              ]}
            />
          </>
        ) : null}
      </div>
    </Modal>
  );
}

function EventDrawer({ row, previous, onClose }: { row: AuditRow | null; previous: AuditEvent | null; onClose: () => void }) {
  const event = row?.event;
  const detail = event ? ADMIN_AUDIT_DETAILS[event.id] : undefined;

  return (
    <Drawer open={row !== null} onClose={onClose} width="lg" title={event?.summary ?? ""} description={event ? `${formatDateTime(event.at)} · ${event.actorName}` : undefined}>
      {event && row ? (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2">
            <StatusBadge label={OUTCOME_META[row.outcome].label} tone={OUTCOME_META[row.outcome].tone} />
            <Badge tone="neutral">{row.module}</Badge>
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700">{event.action}</code>
          </div>

          <DescriptionList
            columns={2}
            items={[
              { label: "When", value: formatDateTime(event.at), hint: event.at },
              { label: "Actor", value: event.actorName, hint: event.actorId },
              { label: "Record", value: event.entityLabel ?? event.entityId, hint: `${formatLabel(event.entityType)} · ${event.entityId}` },
              { label: "Office", value: event.officeId ? officeName(event.officeId) : "Agency-wide" },
              { label: "Reason", value: event.reason ? `“${event.reason}”` : "—", span: 2 },
              { label: "IP address", value: <code className="text-xs">{event.ipAddress ?? "—"}</code> },
              { label: "Request ID", value: <code className="text-xs">{detail?.requestId ?? "—"}</code> },
              ...(detail?.userAgent ? [{ label: "Device", value: detail.userAgent, span: 2 as const }] : []),
            ]}
          />

          <section className="grid gap-4 sm:grid-cols-2">
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Before</h3>
              <ValuesTable values={detail?.before} emptyText={detail ? "No earlier value — the record was created." : "Not captured for this event."} />
            </div>
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">After</h3>
              <ValuesTable values={detail?.after} emptyText={detail ? "No stored value change." : "Not captured for this event."} />
            </div>
          </section>
          {!detail ? <p className="text-xs text-slate-500">Field-level before and after values were not captured for this event. The summary above and the record’s own history describe the change.</p> : null}

          <section className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Chain link</h3>
            <p className="text-xs text-slate-600">Event fingerprint</p>
            <code className="block break-all text-[11px] text-slate-800">{pseudoHash(canonicalEvent(event))}</code>
            <p className="text-xs text-slate-600">Previous event fingerprint</p>
            <code className="block break-all text-[11px] text-slate-800">{previous ? pseudoHash(canonicalEvent(previous)) : "0".repeat(64)}</code>
            <p className="text-xs text-slate-500">Fingerprints of the canonical event record. “Verify chain integrity” recomputes the full SHA-256 chain and checks it against the last checkpoint (ADR-014).</p>
          </section>

          <p className="text-xs text-slate-500">Audit events are append-only. Nobody — including administrators and auditors — can edit or delete one; there is no code path for it.</p>
        </div>
      ) : null}
    </Drawer>
  );
}

export function AuditView() {
  const toast = useToast();
  const { user, can } = useSession();
  const state = useMockState();
  const [query, setQuery] = useState("");
  const [actorFilter, setActorFilter] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [moduleFilter, setModuleFilter] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  const rows = useMemo<AuditRow[]>(
    () =>
      state.audit
        .filter((event) => (user ? canSeeOffice(user, event.officeId) : false))
        .map((event) => ({ event, module: auditModuleOf(event), date: manilaDate(event.at), outcome: ADMIN_AUDIT_DETAILS[event.id]?.outcome ?? "success" })),
    [state.audit, user],
  );

  const chronological = useMemo(() => [...rows].sort((a, b) => a.event.at.localeCompare(b.event.at) || a.event.id.localeCompare(b.event.id)), [rows]);

  const actors = useMemo(() => Array.from(new Set(rows.map((row) => row.event.actorName))).sort(), [rows]);
  const actions = useMemo(() => Array.from(new Set(rows.map((row) => row.event.action))).sort(), [rows]);
  const modules = useMemo(() => Array.from(new Set(rows.map((row) => row.module))).sort(), [rows]);

  const rangeError = from && to && from > to ? "The start date is after the end date." : null;
  const needle = query.trim().toLowerCase();

  const filtered = rows.filter((row) => {
    if (actorFilter && row.event.actorName !== actorFilter) return false;
    if (actionFilter && row.event.action !== actionFilter) return false;
    if (moduleFilter && row.module !== moduleFilter) return false;
    if (!rangeError && from && row.date < from) return false;
    if (!rangeError && to && row.date > to) return false;

    if (needle) {
      const haystack = `${row.event.summary} ${row.event.entityLabel ?? ""} ${row.event.entityId} ${row.event.reason ?? ""} ${row.event.action}`.toLowerCase();

      if (!haystack.includes(needle)) return false;
    }

    return true;
  });

  const hasFilter = Boolean(query || actorFilter || actionFilter || moduleFilter || from || to);
  const todayCount = rows.filter((row) => row.date === DEMO_TODAY).length;
  const securityCount = rows.filter((row) => SECURITY_ACTIONS.includes(row.event.action)).length;
  const selectedRow = rows.find((row) => row.event.id === selectedId) ?? null;
  const selectedIndex = selectedRow ? chronological.findIndex((row) => row.event.id === selectedRow.event.id) : -1;
  const previousEvent = selectedIndex > 0 ? chronological[selectedIndex - 1].event : null;

  if (!user) {
    return null;
  }

  const actor = actorOf(user);

  function clearFilters() {
    setQuery("");
    setActorFilter("");
    setActionFilter("");
    setModuleFilter("");
    setFrom("");
    setTo("");
  }

  function exportCsv(reason: string): string | void {
    if (filtered.length === 0) {
      return "There are no events to export with the current filters.";
    }

    const header = ["Timestamp (Asia/Manila)", "Actor", "Actor ID", "Action", "Module", "Record type", "Record ID", "Record", "Summary", "Reason", "IP address", "Event fingerprint"];
    const body = filtered.map((row) => [
      formatDateTime(row.event.at),
      row.event.actorName,
      row.event.actorId,
      row.event.action,
      row.module,
      row.event.entityType,
      row.event.entityId,
      row.event.entityLabel ?? "",
      row.event.summary,
      row.event.reason ?? "",
      row.event.ipAddress ?? "",
      pseudoHash(canonicalEvent(row.event)),
    ]);
    const stamp = nowIso().slice(0, 10);

    downloadText(`brhmc-audit-trail-${stamp}.csv`, toCsv([header, ...body]));
    recordAudit(actor, "audit.trail.exported", "auditExports", newId("exp"), `Exported ${formatNumber(filtered.length)} audit events as CSV (step-up confirmed). Purpose: ${reason}`);
    toast.success("Audit trail exported", `${formatNumber(filtered.length)} events downloaded. The export itself is now in the audit trail.`);
  }

  const columns: Column<AuditRow>[] = [
    {
      key: "at",
      header: "When",
      sortValue: (row) => row.event.at,
      cell: (row) => <span className="whitespace-nowrap text-xs text-slate-600">{formatDateTime(row.event.at)}</span>,
    },
    {
      key: "summary",
      header: "Event",
      sortValue: (row) => row.event.summary,
      cell: (row) => (
        <RowButton onClick={() => setSelectedId(row.event.id)} className="min-w-72 max-w-xl">
          <span className="block text-slate-900 group-hover:text-brand-700 group-hover:underline">{row.event.summary}</span>
          <span className="block text-xs text-slate-500">
            <code>{row.event.action}</code>
            {row.event.reason ? ` · “${row.event.reason}”` : ""}
          </span>
        </RowButton>
      ),
    },
    { key: "actor", header: "Actor", sortValue: (row) => row.event.actorName, cell: (row) => <span className="whitespace-nowrap text-slate-700">{row.event.actorName}</span> },
    { key: "module", header: "Module", sortValue: (row) => row.module, hideBelow: "lg", cell: (row) => <span className="whitespace-nowrap text-slate-600">{row.module}</span> },
    {
      key: "record",
      header: "Record",
      sortValue: (row) => row.event.entityLabel ?? row.event.entityId,
      hideBelow: "md",
      cell: (row) => (
        <div className="max-w-56">
          <p className="truncate text-slate-700">{row.event.entityLabel ?? row.event.entityId}</p>
          <p className="truncate text-xs text-slate-500">{formatLabel(row.event.entityType)}</p>
        </div>
      ),
    },
    { key: "outcome", header: "Outcome", sortValue: (row) => row.outcome, cell: (row) => <StatusBadge label={OUTCOME_META[row.outcome].label} tone={OUTCOME_META[row.outcome].tone} /> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit trail"
        description="Append-only record of every material action: who did what, to which record, when and why. Nobody can edit or delete an entry."
        breadcrumbs={adminCrumbs({ label: "Audit trail" })}
        actions={
          <>
            {can("audit.chain.verify") ? (
              <Button variant="secondary" icon={ShieldCheck} onClick={() => setVerifyOpen(true)}>
                Verify chain integrity
              </Button>
            ) : null}
            {can("audit.trail.export") ? (
              <Button icon={Download} onClick={() => setExportOpen(true)} disabled={filtered.length === 0}>
                Export CSV
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Events" value={formatNumber(rows.length)} icon={FileClock} tone="brand" hint={hasFilter ? `${formatNumber(filtered.length)} match the filters` : "All modules"} />
        <StatCard label="Today" value={formatNumber(todayCount)} icon={FileClock} tone="info" hint="Since midnight, Manila time" />
        <StatCard label="Security events" value={formatNumber(securityCount)} icon={ShieldAlert} tone="warning" hint="Failed sign-ins, lockouts, denials" />
        <StatCard label="People recorded" value={formatNumber(actors.length)} icon={Users} tone="violet" hint="Distinct actors" />
      </div>

      <Card title="Search the audit trail" padded>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          <Field label="Search" htmlFor="audit-search" className="sm:col-span-2">
            <Input id="audit-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Summary, record, reason…" />
          </Field>
          <Field label="Actor" htmlFor="audit-actor">
            <Select id="audit-actor" value={actorFilter} onChange={(event) => setActorFilter(event.target.value)} options={actors.map((value) => ({ value, label: value }))} placeholder="Anyone" />
          </Field>
          <Field label="Module" htmlFor="audit-module">
            <Select id="audit-module" value={moduleFilter} onChange={(event) => setModuleFilter(event.target.value)} options={modules.map((value) => ({ value, label: value }))} placeholder="All modules" />
          </Field>
          <Field label="Action" htmlFor="audit-action" className="sm:col-span-2">
            <Select id="audit-action" value={actionFilter} onChange={(event) => setActionFilter(event.target.value)} options={actions.map((value) => ({ value, label: value }))} placeholder="Any action" />
          </Field>
          <Field label="From" htmlFor="audit-from" error={rangeError}>
            <Input id="audit-from" type="date" value={from} invalid={Boolean(rangeError)} onChange={(event) => setFrom(event.target.value)} />
          </Field>
          <Field label="To" htmlFor="audit-to">
            <Input id="audit-to" type="date" value={to} onChange={(event) => setTo(event.target.value)} />
          </Field>
          <div className="flex items-end sm:col-span-2 lg:col-span-4">
            {hasFilter ? (
              <Button variant="ghost" icon={X} onClick={clearFilters}>
                Clear filters
              </Button>
            ) : (
              <p className="text-xs text-slate-500">Results follow your office scope. Dates are in Manila time.</p>
            )}
          </div>
        </div>
      </Card>

      <DataTable
        rows={filtered}
        columns={columns}
        rowKey={(row) => row.event.id}
        initialSort={{ key: "at", direction: "desc" }}
        pageSize={15}
        emptyTitle={hasFilter ? "No events match these filters" : "No audit events yet"}
        emptyDescription={hasFilter ? "Widen the date range or clear a filter." : "Every material action appears here as it happens."}
        emptyAction={
          hasFilter ? (
            <Button variant="secondary" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          ) : undefined
        }
        caption="Audit events"
      />

      <EventDrawer row={selectedRow} previous={previousEvent} onClose={() => setSelectedId(null)} />
      <VerifyModal open={verifyOpen} onClose={() => setVerifyOpen(false)} events={state.audit} />
      <ConfirmDialog
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Export the audit trail?"
        confirmLabel="Export CSV"
        stepUp
        requireReason
        reasonLabel="Purpose of the export"
        reasonPlaceholder="e.g. COA audit request, internal review. It is recorded with the export."
        message={
          <p>
            {formatNumber(filtered.length)} event{filtered.length === 1 ? "" : "s"} matching the current filters will be downloaded as a CSV file. The export is itself recorded in the audit trail.
          </p>
        }
        onConfirm={({ reason }) => exportCsv(reason)}
      />
    </div>
  );
}
