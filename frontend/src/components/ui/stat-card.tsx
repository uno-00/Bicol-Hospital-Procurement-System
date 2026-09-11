import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Tone } from "@/mock/types";
import { TONE_ICON } from "./tone";

export interface StatCardProps {
  label: string;
  value: ReactNode;
  icon?: LucideIcon;
  tone?: Tone;
  hint?: ReactNode;
  trend?: { value: string; direction: "up" | "down" | "flat"; positive?: boolean };
  href?: string;
  className?: string;
}

export function StatCard({ label, value, icon: Icon, tone = "brand", hint, trend, href, className }: StatCardProps) {
  const content = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        {Icon ? (
          <span className={cn("flex size-9 items-center justify-center rounded-lg", TONE_ICON[tone])}>
            <Icon className="size-5" aria-hidden />
          </span>
        ) : null}
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">{value}</p>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
        {trend ? (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 font-medium",
              trend.direction === "flat" ? "text-slate-500" : (trend.positive ?? trend.direction === "up") ? "text-emerald-600" : "text-rose-600",
            )}
          >
            {trend.direction === "up" ? <ArrowUpRight className="size-3.5" /> : trend.direction === "down" ? <ArrowDownRight className="size-3.5" /> : <ArrowRight className="size-3.5" />}
            {trend.value}
          </span>
        ) : null}
        {hint ? <span>{hint}</span> : null}
      </div>
    </>
  );

  const classes = cn("block rounded-xl border border-slate-200 bg-white p-5 shadow-card", className);

  if (href) {
    return (
      <Link href={href} className={cn(classes, "transition hover:border-brand-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50")}>
        {content}
      </Link>
    );
  }

  return <div className={classes}>{content}</div>;
}
