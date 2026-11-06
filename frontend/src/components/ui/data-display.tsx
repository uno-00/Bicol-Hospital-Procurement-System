import type { ReactNode } from "react";
import { Check, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatDate, formatDateTime, formatMoney, formatMoneyCompact, initials } from "@/lib/format";
import type { Tone } from "@/mock/types";
import { TONE_DOT, TONE_ICON } from "./tone";

export interface DescriptionItem {
  label: string;
  value: ReactNode;
  span?: 1 | 2 | 3 | 4;
  hint?: ReactNode;
}

const COLUMN_CLASSES = { 1: "sm:grid-cols-1", 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "sm:grid-cols-2 lg:grid-cols-4" };
const SPAN_CLASSES = { 1: "", 2: "sm:col-span-2", 3: "sm:col-span-3", 4: "sm:col-span-2 lg:col-span-4" };

export function DescriptionList({ items, columns = 2, className }: { items: DescriptionItem[]; columns?: 1 | 2 | 3 | 4; className?: string }) {
  return (
    <dl className={cn("grid grid-cols-1 gap-x-6 gap-y-5", COLUMN_CLASSES[columns], className)}>
      {items.map((item) => (
        <div key={item.label} className={SPAN_CLASSES[item.span ?? 1]}>
          <dt className="text-[13px] text-slate-500">{item.label}</dt>
          <dd className="mt-0.5 text-sm text-slate-900">{item.value ?? "—"}</dd>
          {item.hint ? <p className="mt-0.5 text-xs text-slate-500">{item.hint}</p> : null}
        </div>
      ))}
    </dl>
  );
}

export function Money({ value, compact = false, className }: { value: string | number | null | undefined; compact?: boolean; className?: string }) {
  return <span className={cn("tabular-nums", className)}>{compact ? formatMoneyCompact(value) : formatMoney(value)}</span>;
}

/** Human-facing record number (PR, CAF, NOA…): the sans face with tabular figures, never mono. */
export function RefCode({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("whitespace-nowrap tabular-nums", className)}>{children}</span>;
}

export function Avatar({ name, size = "md", className }: { name: string; size?: "xs" | "sm" | "md" | "lg"; className?: string }) {
  const sizes = { xs: "size-6 text-[10px]", sm: "size-8 text-xs", md: "size-9 text-sm", lg: "size-12 text-base" };

  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full bg-slate-100 font-semibold text-slate-600 ring-1 ring-inset ring-slate-200", sizes[size], className)}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}

export interface TimelineItem {
  id: string;
  title: ReactNode;
  description?: ReactNode;
  at?: string;
  meta?: ReactNode;
  tone?: Tone;
  icon?: LucideIcon;
}

export function Timeline({ items, emptyText = "No activity yet." }: { items: TimelineItem[]; emptyText?: string }) {
  if (items.length === 0) {
    return <p className="text-sm text-slate-500">{emptyText}</p>;
  }

  return (
    <ol className="relative space-y-5">
      {items.map((item, index) => {
        const Icon = item.icon;
        const tone = item.tone ?? "neutral";

        return (
          <li key={item.id} className="relative flex gap-3">
            {index < items.length - 1 ? <span className="absolute left-[15px] top-8 h-[calc(100%-4px)] w-px bg-slate-200" aria-hidden /> : null}
            <span className={cn("relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full ring-4 ring-white", TONE_ICON[tone])}>
              {Icon ? <Icon className="size-4" aria-hidden /> : <span className={cn("size-2 rounded-full", TONE_DOT[tone])} />}
            </span>
            <div className="min-w-0 flex-1 pb-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <p className="text-sm font-medium text-slate-900">{item.title}</p>
                {item.at ? <time className="text-xs text-slate-500">{/^\d{4}-\d{2}-\d{2}$/.test(item.at) ? formatDate(item.at) : formatDateTime(item.at)}</time> : null}
              </div>
              {item.meta ? <div className="mt-0.5 text-xs text-slate-500">{item.meta}</div> : null}
              {item.description ? <div className="mt-1.5 text-sm text-slate-600">{item.description}</div> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export interface StepDef {
  id: string;
  label: string;
  description?: string;
}

/** Horizontal progress stepper (vertical on small screens). */
export function Stepper({ steps, current, failed = false, className }: { steps: StepDef[]; current: number; failed?: boolean; className?: string }) {
  return (
    <ol className={cn("flex flex-col gap-3 md:flex-row md:items-start md:gap-0", className)}>
      {steps.map((step, index) => {
        const done = index < current;
        const active = index === current;

        return (
          <li key={step.id} className="relative flex items-start gap-3 md:flex-1 md:flex-col md:items-center md:gap-2 md:text-center">
            {index < steps.length - 1 ? (
              <span className={cn("absolute left-[13px] top-7 h-[calc(100%-8px)] w-0.5 md:left-[calc(50%+16px)] md:top-[13px] md:h-0.5 md:w-[calc(100%-32px)]", done ? "bg-brand-500" : "bg-slate-200")} aria-hidden />
            ) : null}
            <span
              className={cn(
                "relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                done && "bg-brand-600 text-white",
                active && !failed && "bg-white text-brand-700 ring-2 ring-brand-600",
                active && failed && "bg-red-600 text-white",
                !done && !active && "bg-white text-slate-400 ring-1 ring-slate-300",
              )}
              aria-current={active ? "step" : undefined}
            >
              {done ? <Check className="size-4" aria-hidden /> : index + 1}
            </span>
            <span className="min-w-0 md:px-1">
              <span className={cn("block text-xs font-semibold", active ? (failed ? "text-red-700" : "text-brand-800") : done ? "text-slate-800" : "text-slate-500")}>{step.label}</span>
              {step.description ? <span className="mt-0.5 block text-xs leading-snug text-slate-500">{step.description}</span> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function KeyFigure({ label, value, tone = "neutral", className }: { label: string; value: ReactNode; tone?: Tone; className?: string }) {
  return (
    <div className={cn("rounded-md bg-slate-50 px-3 py-2.5", className)}>
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={cn("mt-0.5 text-lg font-semibold tabular-nums", tone === "danger" ? "text-red-700" : tone === "success" ? "text-brand-700" : tone === "warning" ? "text-amber-700" : "text-slate-900")}>{value}</p>
    </div>
  );
}
