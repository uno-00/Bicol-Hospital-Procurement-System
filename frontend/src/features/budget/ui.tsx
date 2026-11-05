"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Lock } from "lucide-react";
import { Badge, MockBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HelpDisclosure } from "@/components/ui/feedback";
import { useCanOpen } from "@/lib/access/can-open";
import { cn } from "@/lib/cn";
import { percentOf } from "@/lib/decimal";
import { formatMoney, formatMoneyCompact } from "@/lib/format";
import type { Balance } from "@/mock/modules/budget/balances";
import { LEDGER_TYPE_META, PENDING_VALIDATION_NOTE } from "@/mock/modules/budget/constants";
import type { Fund, FundClassCode, LedgerEntryType } from "@/mock/modules/budget/types";
import { useSession } from "@/mock/session";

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
        {question ? <span> · {question}</span> : null}
      </span>
    </p>
  );
}

/** Fund class code (MOOE, CO, RHI): a category, shown as quiet text rather than a pill. */
export function FundClassBadge({ code, className }: { code: FundClassCode | undefined; className?: string }) {
  return <span className={cn("text-xs font-medium tabular-nums text-slate-600", className)}>{code ?? "—"}</span>;
}

export function fundTitle(funds: Fund[], fundId: string): string {
  return funds.find((fund) => fund.id === fundId)?.title ?? "Unknown fund";
}

export function fundCode(funds: Fund[], fundId: string): FundClassCode | undefined {
  return funds.find((fund) => fund.id === fundId)?.classCode;
}

export function AmountLockedBadge() {
  return (
    <Badge tone="neutral" icon={Lock}>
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

/** Committed is the settled (accent) side; reserved a lighter accent; what is left stays slate. */
export const BALANCE_COLORS = { committed: "#146a60", reserved: "#43bea9", available: "#e2e8f0" };

/** Chart colours for the same buckets, plus the fund reserve not yet allocated to a division. */
export const BALANCE_CHART_COLORS = { committed: "#146a60", reserved: "#43bea9", available: "#e2e8f0", unallocated: "#f1f5f9" };

/** Committed + reserved over the allocated amount; the rest of the track is available. */
export function BalanceBar({ balance, className, height = "h-2.5" }: { balance: Balance; className?: string; height?: string }) {
  const committed = Math.min(100, Math.max(0, percentOf(balance.committed, balance.allocated)));
  const reserved = Math.min(100 - committed, Math.max(0, percentOf(balance.reserved, balance.allocated)));
  const used = committed + reserved;

  return (
    <div
      className={cn("flex w-full overflow-hidden rounded-full bg-slate-100 ring-1 ring-inset ring-slate-200", height, className)}
      role="img"
      aria-label={`Committed ${formatMoney(balance.committed)}, reserved ${formatMoney(balance.reserved)}, available ${formatMoney(balance.available)}`}
    >
      {used > 0 ? (
        <span className="flex h-full animate-grow-x overflow-hidden rounded-full" style={{ width: `${used}%` }}>
          <span className="h-full" style={{ width: `${(committed / used) * 100}%`, backgroundColor: BALANCE_COLORS.committed }} />
          <span className="h-full flex-1" style={{ backgroundColor: BALANCE_COLORS.reserved }} />
        </span>
      ) : null}
    </div>
  );
}

export function BalanceLegend({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600", className)}>
      <span className="inline-flex items-center gap-1.5">
        <span className="size-2 rounded-full" style={{ backgroundColor: BALANCE_COLORS.committed }} /> Committed (CAF issued)
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="size-2 rounded-full" style={{ backgroundColor: BALANCE_COLORS.reserved }} /> Reserved (PR approved)
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="size-2 rounded-full ring-1 ring-inset ring-slate-300" style={{ backgroundColor: BALANCE_COLORS.available }} /> Available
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
        <dd className="font-semibold tabular-nums text-slate-900">{format(balance.available)}</dd>
      </div>
    </dl>
  );
}

/** Share of the allocation already committed or reserved, for display. */
export function utilisationPercent(balance: Balance): number {
  return Math.max(0, percentOf(balance.committed, balance.allocated) + percentOf(balance.reserved, balance.allocated));
}

/** A related record's reference, linked: slate, underlined on hover (the same treatment as the traceability list). */
export function RecordLink({ href, children, muted = false, className }: { href: string; children: ReactNode; muted?: boolean; className?: string }) {
  const canOpen = useCanOpen();

  if (!canOpen(href)) {
    return <span className={cn("font-medium tabular-nums", muted ? "text-slate-600" : "text-slate-900", className)}>{children}</span>;
  }

  return (
    <Link href={href} className={cn("rounded font-medium tabular-nums underline-offset-4 hover:underline", muted ? "text-slate-600 hover:text-slate-900" : "text-slate-900", className)}>
      {children}
    </Link>
  );
}

/**
 * The rows of a "Linked records" card. Pass `continued` when the rows follow a
 * <TraceabilityChain variant="list"/> in the same card, so they read as one list.
 */
export function LinkedList({ children, continued = false }: { children: ReactNode; continued?: boolean }) {
  return <ul className={cn("divide-y divide-slate-100 text-sm", continued ? "-mb-2 mt-2 border-t border-slate-100" : "-my-2")}>{children}</ul>;
}

/** One labelled row of a "Linked records" list. */
export function RelatedLink({ label, reference, href }: { label: string; reference: ReactNode; href?: string }) {
  return (
    <li className="flex items-center justify-between gap-3 py-2">
      <span className="text-slate-500">{label}</span>
      {href ? <RecordLink href={href}>{reference}</RecordLink> : <span className="text-right font-medium tabular-nums text-slate-900">{reference}</span>}
    </li>
  );
}

/** FR-BUD-009: the Supplemental APP route is not built until BRHMC confirms its rules. */
export function SupplementalAppCard({ className }: { className?: string }) {
  const { can } = useSession();

  return (
    <HelpDisclosure title="How procurement is added after the Final APP is locked" className={className}>
      <div className="space-y-3">
        <p>
          The legal trigger and approval route for a Supplemental APP are awaiting BRHMC confirmation (decision register item 12, question B5). Until they are confirmed, additions after lock are made
          through a controlled Final APP revision consolidated from approved Final PPMPs.
        </p>
        <PendingNote>Trigger conditions, approving authority and posting requirements.</PendingNote>
        {can("budget.supplemental_app.initiate") ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" size="sm" disabled title="Available once BRHMC confirms the Supplemental APP rules">
              Start a Supplemental APP
            </Button>
            <span className="text-xs text-slate-500">Available once the rules are confirmed.</span>
          </div>
        ) : null}
      </div>
    </HelpDisclosure>
  );
}
