"use client";

import { CheckCircle2, CircleDashed, Clock, Copy, LockKeyhole, Users, XCircle } from "lucide-react";
import { Badge, MockBadge, StatusBadge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import { DEMO_NOW, toDate } from "@/mock/clock";
import { supplierById } from "@/mock/directory";
import { SAMPLE_QUORUM, SAMPLE_VALUE_NOTE } from "@/mock/modules/bidding/constants";
import { STANDING_LABELS, presentCount, type BidderStanding } from "@/mock/modules/bidding/rules";
import type { BidOpening, ItemResult } from "@/mock/modules/bidding/types";
import type { Tone } from "@/mock/types";

/* Countdown ------------------------------------------------------------- */

export interface Countdown {
  passed: boolean;
  days: number;
  hours: number;
  minutes: number;
  label: string;
  tone: Tone;
}

/** Time remaining to a deadline, measured from the demo clock (never the real clock during render). */
export function countdownTo(targetIso: string, nowMs: number = DEMO_NOW.getTime()): Countdown {
  const diff = toDate(targetIso).getTime() - nowMs;

  if (diff <= 0) {
    return { passed: true, days: 0, hours: 0, minutes: 0, label: "Deadline passed", tone: "neutral" };
  }

  const totalMinutes = Math.floor(diff / 60_000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  const label = days > 0 ? `in ${days} day${days === 1 ? "" : "s"}${days < 3 && hours > 0 ? ` ${hours} h` : ""}` : hours > 0 ? `in ${hours} h ${minutes} min` : `in ${minutes} min`;
  const tone: Tone = days < 4 ? "warning" : "neutral";

  return { passed: false, days, hours, minutes, label, tone };
}

/** Plain text while the deadline is comfortably ahead; amber when it is close (or overdue, with passedTone="warning"). */
export function CountdownChip({
  target,
  nowMs,
  passedLabel = "Deadline passed",
  passedTone = "neutral",
}: {
  target: string;
  nowMs?: number;
  passedLabel?: string;
  passedTone?: Tone;
}) {
  const countdown = countdownTo(target, nowMs);

  return (
    <Badge tone={countdown.passed ? passedTone : countdown.tone} icon={Clock} title={formatDateTime(target)}>
      {countdown.passed ? passedLabel : countdown.label}
    </Badge>
  );
}

/* Sealed information ---------------------------------------------------- */

export const SEALED_TOOLTIP = "Sealed — unreadable until the authorised opening";

/** Shown wherever a bid amount would appear before the authorised opening. */
export function SealedAmount({ compact = false }: { compact?: boolean }) {
  return (
    <span
      title={SEALED_TOOLTIP}
      aria-label={SEALED_TOOLTIP}
      className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-slate-500"
    >
      <LockKeyhole className="size-3.5 text-slate-400" aria-hidden />
      {compact ? "Sealed" : "Sealed — unreadable"}
    </span>
  );
}

export function ReceiptHash({ hash, className }: { hash: string; className?: string }) {
  const toast = useToast();

  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700" title={`SHA-256 ${hash}`}>
        {hash.slice(0, 10)}…{hash.slice(-6)}
      </code>
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          void navigator.clipboard?.writeText(hash).then(
            () => toast.info("Receipt hash copied", "Paste it to compare with the supplier's receipt."),
            () => toast.warning("Copy not available", "Select the hash text to copy it manually."),
          );
        }}
        className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        aria-label="Copy full receipt hash"
        title="Copy full receipt hash"
      >
        <Copy className="size-3.5" aria-hidden />
      </button>
    </span>
  );
}

export function SupplierLabel({ supplierId, showTrade = true }: { supplierId: string; showTrade?: boolean }) {
  const supplier = supplierById(supplierId);

  return (
    <span className="min-w-0">
      <span className="block font-medium text-slate-900">{supplier?.name ?? supplierId}</span>
      {showTrade && supplier && (supplier.city || supplier.province) ? <span className="block text-xs text-slate-500">{[supplier.city, supplier.province].filter(Boolean).join(", ")}</span> : null}
    </span>
  );
}

/* Quorum ---------------------------------------------------------------- */

export function QuorumChip({ opening }: { opening: Pick<BidOpening, "attendance" | "status"> }) {
  const present = presentCount(opening);

  if (present === 0 && (opening.status === "scheduled" || opening.status === "intake_closed")) {
    return (
      <Badge tone="neutral" icon={Users}>
        Not yet recorded
      </Badge>
    );
  }

  const met = present >= SAMPLE_QUORUM.required;

  return (
    <Badge tone={met ? "success" : "warning"} icon={Users}>
      {present} of {SAMPLE_QUORUM.of} · {met ? "quorum met" : "no quorum"}
    </Badge>
  );
}

export function SampleValueNote({ decision, className }: { decision: string; className?: string }) {
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-1.5 text-xs text-slate-500", className)}>
      <MockBadge />
      <span>
        {SAMPLE_VALUE_NOTE} ({decision})
      </span>
    </span>
  );
}

/* Evaluation results ----------------------------------------------------- */

const STANDING_TONES: Record<BidderStanding, Tone> = {
  pending: "info",
  failed_completeness: "danger",
  ineligible: "danger",
  failed_technical: "danger",
  failed_financial: "danger",
  over_abc: "danger",
  responsive: "success",
};

export function StandingBadge({ standing }: { standing: BidderStanding }) {
  return <StatusBadge label={STANDING_LABELS[standing]} tone={STANDING_TONES[standing]} />;
}

export function ResultIcon({ result, className }: { result: ItemResult | "complete" | "incomplete"; className?: string }) {
  if (result === "pass" || result === "complete") {
    return <CheckCircle2 className={cn("size-4 text-slate-400", className)} aria-label="Passed" />;
  }

  if (result === "fail" || result === "incomplete") {
    return <XCircle className={cn("size-4 text-red-600", className)} aria-label="Failed" />;
  }

  return <CircleDashed className={cn("size-4 text-slate-300", className)} aria-label="Pending" />;
}

export function ResultBadge({ result }: { result: ItemResult }) {
  if (result === "pass") return <StatusBadge label="Pass" tone="success" />;
  if (result === "fail") return <StatusBadge label="Fail" tone="danger" />;

  return <StatusBadge label="Pending" tone="neutral" />;
}
