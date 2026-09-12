"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DescriptionList, RefCode } from "@/components/ui/data-display";
import { DataTable, TH_CLASS, THEAD_CLASS, type Column, type TableFilter } from "@/components/ui/data-table";
import { HelpDisclosure } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/form";
import { Drawer, Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { HistoryTimeline } from "@/components/workflow/history";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import { useCollection } from "@/mock/hooks";
import type { NumberingScheme } from "@/mock/modules/admin/types";
import { actorOf, useSession } from "@/mock/session";
import type { Tone } from "@/mock/types";
import { numberPreview, renderSchemeNumber, templateError, TEMPLATE_TOKENS } from "../lib";
import { updateAdminRecord } from "../store";
import { ROW_TITLE_HOVER, RowButton } from "../ui";

const RESET_LABELS: Record<NumberingScheme["resetPeriod"], string> = {
  fiscal_year: "Every fiscal year",
  activity: "Per procurement activity",
  none: "Never",
};

function schemeStatus(status: NumberingScheme["status"]): { label: string; tone: Tone } {
  return status === "active" ? { label: "Active", tone: "success" } : { label: "Suspended", tone: "danger" };
}

function EditFormatModal({ scheme, open, onClose }: { scheme: NumberingScheme; open: boolean; onClose: () => void }) {
  if (!open) {
    return null;
  }

  return <EditFormatBody scheme={scheme} onClose={onClose} />;
}

function EditFormatBody({ scheme, onClose }: { scheme: NumberingScheme; onClose: () => void }) {
  const toast = useToast();
  const { user } = useSession();
  const [template, setTemplate] = useState(scheme.formatTemplate);
  const [prefix, setPrefix] = useState(scheme.prefix);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (!user) {
    return null;
  }

  const actor = actorOf(user);
  const formatProblem = templateError(template, scheme.resetPeriod);
  const current = numberPreview(scheme);
  const preview = formatProblem ? null : numberPreview({ ...scheme, formatTemplate: template.trim(), prefix: prefix.trim() }, current.scopeKey);

  function save() {
    const found: Record<string, string> = {};

    if (formatProblem) found.template = formatProblem;
    if (template.includes("{prefix}") && prefix.trim() === "") found.prefix = "The format uses {prefix} — enter a prefix.";
    if (reason.trim().length < 5) found.reason = "Give the reason for the change (at least 5 characters).";
    if (template.trim() === scheme.formatTemplate && prefix.trim() === scheme.prefix) found.template = "Nothing has changed.";

    setErrors(found);

    if (Object.keys(found).length > 0) {
      return;
    }

    updateAdminRecord<NumberingScheme>(
      "numberingSchemes",
      scheme.id,
      { formatTemplate: template.trim(), prefix: prefix.trim() },
      actor,
      `Changed the ${scheme.name} format: ${renderSchemeNumber(scheme.formatTemplate, scheme.prefix, 1, "2026", scheme.sampleTokens)} → ${renderSchemeNumber(template.trim(), prefix.trim(), 1, "2026", scheme.sampleTokens)}`,
      { historyAction: `Format changed: ${scheme.formatTemplate} → ${template.trim()}`, reason: reason.trim(), auditAction: "policy.numbering.updated" },
    );
    toast.success("Numbering format updated", `The next record will be numbered ${preview?.next ?? ""}.`);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Change the format — ${scheme.name}`}
      description="Numbers already issued keep their format. The change applies from the next number; the counter is not reset."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>Save format</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Format" htmlFor="scheme-template" required error={errors.template ?? formatProblem} hint={`Tokens: ${TEMPLATE_TOKENS.join(" ")}`}>
          <Input id="scheme-template" className="font-mono" value={template} invalid={Boolean(errors.template ?? formatProblem)} onChange={(event) => setTemplate(event.target.value)} />
        </Field>
        <Field label="Prefix" htmlFor="scheme-prefix" error={errors.prefix}>
          <Input id="scheme-prefix" className="font-mono" value={prefix} invalid={Boolean(errors.prefix)} onChange={(event) => setPrefix(event.target.value)} />
        </Field>
        <dl className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-[13px] text-slate-500">Next number today</dt>
            <dd className="mt-0.5 text-slate-800">
              <RefCode>{current.next}</RefCode>
            </dd>
          </div>
          <div>
            <dt className="text-[13px] text-slate-500">Next number after the change</dt>
            <dd className="mt-0.5 font-semibold text-slate-900">{preview ? <RefCode>{preview.next}</RefCode> : "—"}</dd>
          </div>
        </dl>
        <Field label="Reason" htmlFor="scheme-reason" required error={errors.reason}>
          <Input id="scheme-reason" value={reason} invalid={Boolean(errors.reason)} onChange={(event) => setReason(event.target.value)} placeholder="e.g. Match the approved form (B1)" />
        </Field>
      </div>
    </Modal>
  );
}

export function NumberingTab({ initialSchemeId }: { initialSchemeId: string | null }) {
  const { can } = useSession();
  const schemes = useCollection<NumberingScheme>("numberingSchemes");
  const [openId, setOpenId] = useState<string | null>(initialSchemeId);
  const [editOpen, setEditOpen] = useState(false);

  const open = schemes.find((scheme) => scheme.id === openId) ?? null;
  const canManage = can("policy.numbering.manage");

  const columns: Column<NumberingScheme>[] = [
    {
      key: "name",
      header: "Scheme",
      sortValue: (scheme) => scheme.name,
      cell: (scheme) => (
        <RowButton onClick={() => setOpenId(scheme.id)} className="min-w-56">
          <span className={cn("block font-medium text-slate-900", ROW_TITLE_HOVER)}>{scheme.name}</span>
          <code className="text-xs text-slate-500">{scheme.code}</code>
        </RowButton>
      ),
    },
    {
      key: "status",
      header: "Status",
      sortValue: (scheme) => scheme.status,
      cell: (scheme) => <StatusBadge label={schemeStatus(scheme.status).label} tone={schemeStatus(scheme.status).tone} />,
    },
    {
      key: "next",
      header: "Next number",
      cell: (scheme) =>
        scheme.status === "active" ? <RefCode className="font-medium text-slate-900">{numberPreview(scheme).next}</RefCode> : <span className="text-xs text-slate-500">Not issuing</span>,
    },
    {
      key: "last",
      header: "Last issued",
      hideBelow: "md",
      cell: (scheme) => {
        const preview = numberPreview(scheme);

        return preview.last ? <RefCode className="text-slate-600">{preview.last}</RefCode> : <span className="text-xs text-slate-500">None yet</span>;
      },
    },
    { key: "format", header: "Format", hideBelow: "lg", cell: (scheme) => <code className="whitespace-nowrap text-xs text-slate-700">{scheme.formatTemplate}</code> },
    { key: "module", header: "Module", sortValue: (scheme) => scheme.moduleLabel, hideBelow: "xl", cell: (scheme) => scheme.moduleLabel },
    { key: "reset", header: "Restarts", sortValue: (scheme) => RESET_LABELS[scheme.resetPeriod], hideBelow: "xl", cell: (scheme) => <span className="whitespace-nowrap text-slate-600">{RESET_LABELS[scheme.resetPeriod]}</span> },
  ];

  const modules = Array.from(new Set(schemes.map((scheme) => scheme.moduleLabel))).sort();
  const filters: TableFilter<NumberingScheme>[] = [
    { key: "module", label: "Module", options: modules.map((value) => ({ value, label: value })), predicate: (scheme, value) => scheme.moduleLabel === value },
    {
      key: "status",
      label: "Status",
      options: [
        { value: "active", label: "Active" },
        { value: "suspended", label: "Suspended" },
      ],
      predicate: (scheme, value) => scheme.status === value,
    },
  ];

  return (
    <div className="space-y-4">
      <HelpDisclosure title="How numbers are issued">
        Numbers are issued by the server inside the same transaction that creates the record, so two people can never receive the same number (FR-PLT-005). The preview shows what the next record
        would receive; nothing is reserved by looking.
      </HelpDisclosure>

      <DataTable
        rows={schemes}
        columns={columns}
        rowKey={(scheme) => scheme.id}
        searchText={(scheme) => `${scheme.name} ${scheme.code} ${scheme.formatTemplate} ${scheme.moduleLabel}`}
        searchPlaceholder="Search numbering schemes…"
        filters={filters}
        initialSort={{ key: "name", direction: "asc" }}
        pageSize={12}
        emptyTitle="No numbering schemes"
        caption="Numbering schemes"
      />

      <Drawer open={open !== null} onClose={() => setOpenId(null)} width="lg" title={open?.name ?? ""} description={open ? `${open.moduleLabel} · ${open.code}` : undefined}>
        {open ? (
          <div className="space-y-6">
            <DescriptionList
              columns={2}
              items={[
                { label: "Format", value: <code className="text-sm">{open.formatTemplate}</code> },
                { label: "Prefix", value: open.prefix ? <code className="text-sm">{open.prefix}</code> : "—" },
                { label: "Restarts", value: RESET_LABELS[open.resetPeriod] },
                { label: "Status", value: <StatusBadge label={schemeStatus(open.status).label} tone={schemeStatus(open.status).tone} /> },
                { label: "Next number", value: open.status === "active" ? <RefCode className="font-semibold">{numberPreview(open).next}</RefCode> : "Not issuing" },
                { label: "Last change", value: formatDateTime(open.updatedAt) },
                ...(open.note ? [{ label: "Note", value: open.note, span: 2 as const }] : []),
              ]}
            />

            {canManage && open.status === "active" ? (
              <Button variant="secondary" icon={Pencil} onClick={() => setEditOpen(true)}>
                Change format
              </Button>
            ) : null}

            <section>
              <h3 className="text-sm font-semibold text-slate-900">Counters</h3>
              {open.counters.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">No number has been issued under this scheme.</p>
              ) : (
                <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200 scroll-thin">
                  <table className="min-w-full divide-y divide-slate-100 text-sm">
                    <thead className={THEAD_CLASS}>
                      <tr>
                        <th scope="col" className={TH_CLASS}>
                          {open.resetPeriod === "fiscal_year" ? "Fiscal year" : open.resetPeriod === "activity" ? "Activity" : "Scope"}
                        </th>
                        <th scope="col" className={TH_CLASS}>
                          Last issued
                        </th>
                        <th scope="col" className={TH_CLASS}>
                          Next
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {open.counters.map((counter) => {
                        const preview = numberPreview(open, counter.scopeKey);

                        return (
                          <tr key={counter.scopeKey} className="align-top">
                            <td className="px-4 py-2 tabular-nums text-slate-700">{counter.scopeKey}</td>
                            <td className="px-4 py-2">
                              <RefCode className="text-slate-700">{preview.last ?? "—"}</RefCode>
                              <span className="block text-xs text-slate-500">{counter.lastIssuedAt ? formatDateTime(counter.lastIssuedAt) : ""}</span>
                            </td>
                            <td className="px-4 py-2">
                              <RefCode className="font-medium text-slate-900">{preview.next}</RefCode>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section>
              <h3 className="mb-3 text-sm font-semibold text-slate-900">History</h3>
              <HistoryTimeline history={open.history} />
            </section>
          </div>
        ) : null}
      </Drawer>

      {open ? <EditFormatModal scheme={open} open={editOpen} onClose={() => setEditOpen(false)} /> : null}
    </div>
  );
}
