"use client";

import type { ReactNode } from "react";
import { Fingerprint, ShieldBan } from "lucide-react";
import { Badge, MockBadge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import { PERMISSIONS_BY_CODE } from "@/mock/access/permission-catalog";
import { OPEN_DECISIONS, SAMPLE_VALUE_LABEL } from "@/mock/modules/admin/constants";
import type { PolicyValidation } from "@/mock/modules/admin/types";
import { groupPermissions, VALIDATION_META } from "./lib";

/** Hover treatment for the title inside a RowButton: a quiet underline, no accent colour. */
export const ROW_TITLE_HOVER = "decoration-slate-300 underline-offset-2 group-hover:underline";

/** Step-up and "never for platform administrators" markers for one permission. */
export function PermissionMarkers({ code, className }: { code: string; className?: string }) {
  const def = PERMISSIONS_BY_CODE.get(code);

  if (!def || (!def.stepUp && !def.adminForbidden)) {
    return null;
  }

  return (
    <span className={cn("inline-flex flex-wrap gap-x-3 gap-y-1", className)}>
      {def.stepUp ? (
        <Badge icon={Fingerprint} title="Re-enter the password at the moment of acting (docs/10 §3)">
          Step-up
        </Badge>
      ) : null}
      {def.adminForbidden ? (
        <Badge icon={ShieldBan} title="Refused to any platform-administrator role (docs/10 §4)">
          Never for platform administrators
        </Badge>
      ) : null}
    </span>
  );
}

/** Permissions grouped by module, each with its code and markers. */
export function PermissionGroups({ codes, emptyText = "No permissions." }: { codes: string[]; emptyText?: string }) {
  const groups = groupPermissions(codes);

  if (groups.length === 0) {
    return <p className="text-sm text-slate-500">{emptyText}</p>;
  }

  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <section key={group.module}>
          <h3 className="flex items-baseline justify-between gap-2 text-[13px] font-medium text-slate-700">
            {group.label}
            <span className="text-xs font-normal tabular-nums text-slate-500">{group.permissions.length}</span>
          </h3>
          <ul className="mt-1.5 divide-y divide-slate-100 rounded-lg border border-slate-200">
            {group.permissions.map((permission) => (
              <li key={permission.code} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <span className="min-w-0">
                  <span className="block text-sm text-slate-800">{permission.label}</span>
                  <code className="text-xs text-slate-500">{permission.code}</code>
                </span>
                <PermissionMarkers code={permission.code} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Validation state of a policy version: Pending validation, Under legal review or Validated. */
export function ValidationBadge({ validation }: { validation: PolicyValidation }) {
  const meta = VALIDATION_META[validation];

  if (validation === "mock") {
    return (
      <span title={meta.description}>
        <MockBadge />
      </span>
    );
  }

  return (
    <Badge tone={meta.tone} dot title={meta.description}>
      {meta.label}
    </Badge>
  );
}

/** The legal source of a policy version, flagged while it awaits validation. */
export function LegalSource({ text, validation }: { text: string; validation: PolicyValidation }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className="text-slate-800">{text}</span>
      {validation === "mock" ? <MockBadge /> : null}
    </span>
  );
}

/** Marks a legal or reference value BRHMC has not confirmed yet. */
export function SampleValueMark() {
  return (
    <span title={SAMPLE_VALUE_LABEL}>
      <MockBadge />
    </span>
  );
}

/** "Open item A4" tag with the question it refers to. */
export function DecisionTag({ code }: { code: string | null }) {
  if (!code) {
    return <span className="text-xs text-slate-500">—</span>;
  }

  const decision = OPEN_DECISIONS[code];

  return (
    <span title={decision ? `${decision.title} — ${decision.owner} (${decision.source})` : undefined}>
      <MockBadge>Open item {code}</MockBadge>
    </span>
  );
}

export function DecisionNote({ code }: { code: string | null }) {
  if (!code) {
    return null;
  }

  const decision = OPEN_DECISIONS[code];

  return (
    <p className="text-xs text-slate-500">
      Open item <span className="font-semibold text-slate-700">{code}</span>
      {decision ? (
        <>
          {" "}
          — {decision.title}. Answer expected from {decision.owner}.
        </>
      ) : null}
    </p>
  );
}

/** Accessible on/off switch. */
export function Switch({ checked, onChange, disabled = false, label }: { checked: boolean; onChange: () => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50",
        checked ? "bg-brand-600" : "bg-slate-300",
      )}
    >
      <span className={cn("inline-block size-5 rounded-full bg-white shadow-sm transition-transform", checked ? "translate-x-5" : "translate-x-0.5")} aria-hidden />
    </button>
  );
}

/** A table cell button that opens a drawer — keeps rows keyboard-accessible without a URL. */
export function RowButton({ onClick, children, className }: { onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button type="button" onClick={onClick} className={cn("group rounded text-left focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-600", className)}>
      {children}
    </button>
  );
}

/** Before/after values of an audit event. */
export function ValuesTable({ values, emptyText }: { values?: Record<string, string>; emptyText: string }) {
  const entries = Object.entries(values ?? {});

  if (entries.length === 0) {
    return <p className="text-sm text-slate-500">{emptyText}</p>;
  }

  return (
    <dl className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
      {entries.map(([key, value]) => (
        <div key={key} className="grid grid-cols-3 gap-3 px-3 py-2">
          <dt className="text-[13px] text-slate-500">{key}</dt>
          <dd className="col-span-2 break-words text-slate-800">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
