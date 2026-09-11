"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, Info, Lock, Route } from "lucide-react";
import { Badge, MockBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { cn } from "@/lib/cn";
import { percentOf } from "@/lib/decimal";
import { formatMoney, formatMoneyCompact } from "@/lib/format";
import type { Balance } from "@/mock/modules/budget/balances";
import { LEDGER_TYPE_META, PENDING_VALIDATION_NOTE } from "@/mock/modules/budget/constants";
import type { Fund, FundClassCode, LedgerEntryType } from "@/mock/modules/budget/types";
import { useSession } from "@/mock/session";
import type { Tone } from "@/mock/types";

/** Marks a value BRHMC still has to confirm (legal references, numbering, chart of accounts). */
export function PendingValue({ question, className }: { question?: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 align-middle", className)} title={`${PENDING_VALIDATION_NOTE}${question ? ` (${question})` : ""}`}>
      <MockBadge />
    </span>
  );
}

export function PendingNote({ children, question, className }: { children?: ReactNode; question?: string; className?: string }) {
  return (
    <p className={cn("flex items-start gap-2 text-xs text-slate-500", className)}>
      <MockBadge />
      <span>
        {children ?? PENDING_VALIDATION_NOTE}
        {question ? <span className="text-slate-400"> · {question}</span> : null}
      </span>
    </p>
  );
}

const CLASS_TONE: Record<FundClassCode, Tone> = { MOOE: "brand", CO: "violet", RHI: "warning" };

export function FundClassBadge({ code }: { code: FundClassCode | undefined }) {
  if (!code) {
    return <Badge tone="neutral">—</Badge>;
  }

  return <Badge tone={CLASS_TONE[code]}>{code}</Badge>;
}

export function fundTitle(funds: Fund[], fundId: string): string {
  return funds.find((fund) => fund.id === fundId)?.title ?? "Unknown fund";
}

export function fundCode(funds: Fund[], fundId: string): FundClassCode | undefined {
  return funds.find((fund) => fund.id === fundId)?.classCode;
}

export function AmountLockedBadge() {
  return (
    <Badge tone="success" icon={Lock}>
      Amount locked
    </Badge>
  );
}

export function LedgerTypeBadge({ type }: { type: LedgerEntryType }) {
  const meta = LEDGER_TYPE_META[type];

  return (
    <Badge tone={meta.tone} title={meta.description}>
      {meta.label}
    </Badge>
  );
}

export const BALANCE_COLORS = { committed: "#168375", reserved: "#38bdf8", available: "#d7f5ee" };

/** Chart colours for the same buckets (the available track colour is too light for a chart mark). */
export const BALANCE_CHART_COLORS = { committed: "#168375", reserved: "#38bdf8", available: "#7ad8c6", unallocated: "#cbd5e1" };

/** Committed + reserved over the allocated amount; the rest of the track is available. */
export function BalanceBar({ balance, className, height = "h-2.5" }: { balance: Balance; className?: string; height?: string }) {
  const committed = Math.max(0, percentOf(balance.committed, balance.allocated));
  const reserved = Math.max(0, percentOf(balance.reserved, balance.allocated));

  return (
    <div
      className={cn("flex w-full overflow-hidden rounded-full bg-brand-50 ring-1 ring-inset ring-brand-100", height, className)}
      role="img"
      aria-label={`Committed ${formatMoney(balance.committed)}, reserved ${formatMoney(balance.reserved)}, available ${formatMoney(balance.available)}`}
    >
      <span className="h-full" style={{ width: `${Math.min(100, committed)}%`, backgroundColor: BALANCE_COLORS.committed }} />
      <span className="h-full" style={{ width: `${Math.min(100 - Math.min(100, committed), reserved)}%`, backgroundColor: BALANCE_COLORS.reserved }} />
    </div>
  );
}

export function BalanceLegend({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600", className)}>
      <span className="inline-flex items-center gap-1.5">
        <span className="size-2.5 rounded-full" style={{ backgroundColor: BALANCE_COLORS.committed }} /> Committed (CAF issued)
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="size-2.5 rounded-full" style={{ backgroundColor: BALANCE_COLORS.reserved }} /> Reserved (PR approved)
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="size-2.5 rounded-full ring-1 ring-inset ring-brand-200" style={{ backgroundColor: BALANCE_COLORS.available }} /> Available
      </span>
    </div>
  );
}

export function BalanceFigures({ balance, compact = false }: { balance: Balance; compact?: boolean }) {
  const format = compact ? formatMoneyCompact : formatMoney;

  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-4">
      <div>
        <dt className="text-slate-500">Allocated</dt>
        <dd className="font-semibold tabular-nums text-slate-900">{format(balance.allocated)}</dd>
      </div>
      <div>
        <dt className="text-slate-500">Committed</dt>
        <dd className="font-semibold tabular-nums text-slate-900">{format(balance.committed)}</dd>
      </div>
      <div>
        <dt className="text-slate-500">Reserved</dt>
        <dd className="font-semibold tabular-nums text-slate-900">{format(balance.reserved)}</dd>
      </div>
      <div>
        <dt className="text-slate-500">Available</dt>
        <dd className="font-semibold tabular-nums text-emerald-700">{format(balance.available)}</dd>
      </div>
    </dl>
  );
}

/** Share of the allocation already committed or reserved, for display. */
export function utilisationPercent(balance: Balance): number {
  return Math.max(0, percentOf(balance.committed, balance.allocated) + percentOf(balance.reserved, balance.allocated));
}

/** A labelled link row for "Related records" cards. */
export function RelatedLink({ label, reference, href }: { label: string; reference: string; href?: string }) {
  return (
    <li className="flex items-center justify-between gap-3 py-2 text-sm">
      <span className="text-slate-500">{label}</span>
      {href ? (
        <Link href={href} className="inline-flex items-center gap-1 text-right font-medium text-brand-700 hover:underline">
          {reference} <ArrowRight className="size-3.5 shrink-0" aria-hidden />
        </Link>
      ) : (
        <span className="text-right font-medium text-slate-900">{reference}</span>
      )}
    </li>
  );
}

/** FR-BUD-009: the Supplemental APP route is not built until BRHMC confirms its rules. */
export function SupplementalAppCard() {
  const { can } = useSession();

  return (
    <Card title="Supplemental APP" description="Adding procurement after the Final APP is locked." icon={Route}>
      <div className="space-y-4">
        <Alert tone="info" icon={Info} title="Route pending BRHMC rules">
          <p>
            The legal trigger and the approval route for a Supplemental APP have not yet been confirmed by BRHMC (decision register item 12, question B5). Until they are, additions after lock are made through a
            controlled Final APP revision consolidated from approved Final PPMPs.
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            <MockBadge /> Trigger conditions, approving authority and posting requirements.
          </p>
        </Alert>
        {can("budget.supplemental_app.initiate") ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" size="sm" disabled title="Available once BRHMC confirms the Supplemental APP rules">
              Start a Supplemental APP
            </Button>
            <span className="text-xs text-slate-500">Available once the rules are confirmed.</span>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
