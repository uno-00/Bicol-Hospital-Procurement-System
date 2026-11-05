"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import { useCanOpen } from "@/lib/access/can-open";
import { cn } from "@/lib/cn";
import type { Tone } from "@/mock/types";
import { TONE_DOT } from "./tone";

export interface StatCardProps {
  label: string;
  value: ReactNode;
  /** Accepted for compatibility; key figures are typographic and no longer show an icon. */
  icon?: LucideIcon;
  tone?: Tone;
  hint?: ReactNode;
  trend?: { value: string; direction: "up" | "down" | "flat"; positive?: boolean };
  href?: string;
  className?: string;
}

/**
 * Key-figure tile. A grid made only of these renders as one flat strip (globals.css).
 * Attention tones (warning, danger) add a small dot, but not when the value is zero.
 */
export function StatCard({ label, value, tone = "brand", hint, trend, href, className }: StatCardProps) {
  const canOpen = useCanOpen();
  const attention = (tone === "warning" || tone === "danger") && !(typeof value === "number" && value === 0);

  const content = (
    <>
      <p className="flex min-w-0 items-center gap-1.5 text-[13px] text-slate-500">
        {attention ? <span className={cn("size-1.5 shrink-0 rounded-full", TONE_DOT[tone])} aria-hidden /> : null}
        <span className="truncate">{label}</span>
      </p>
      <p className="mt-1 text-xl font-semibold tracking-tight text-slate-900 tabular-nums">{value}</p>
      {trend || hint ? (
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          {trend ? (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 font-medium",
                trend.direction === "flat" ? "text-slate-500" : (trend.positive ?? trend.direction === "up") ? "text-brand-700" : "text-red-600",
              )}
            >
              {trend.direction === "up" ? <ArrowUpRight className="size-3.5" /> : trend.direction === "down" ? <ArrowDownRight className="size-3.5" /> : <ArrowRight className="size-3.5" />}
              {trend.value}
            </span>
          ) : null}
          {hint ? <span className="min-w-0">{hint}</span> : null}
        </div>
      ) : null}
    </>
  );

  const classes = cn("block rounded-lg border border-slate-200 bg-white px-4 py-3.5", className);

  if (href && canOpen(href)) {
    return (
      <Link
        data-stat-card
        href={href}
        className={cn(classes, "lift hover:border-slate-300 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-600")}
      >
        {content}
      </Link>
    );
  }

  return (
    <div data-stat-card className={classes}>
      {content}
    </div>
  );
}
