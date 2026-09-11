import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Tone } from "@/mock/types";
import { TONE_BADGE, TONE_DOT } from "./tone";

export interface BadgeProps {
  tone?: Tone;
  children: ReactNode;
  icon?: LucideIcon;
  dot?: boolean;
  size?: "sm" | "md";
  className?: string;
  title?: string;
}

export function Badge({ tone = "neutral", children, icon: Icon, dot = false, size = "sm", className, title }: BadgeProps) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-medium ring-1 ring-inset",
        size === "sm" ? "px-2 py-0.5 text-xs" : "px-2.5 py-1 text-sm",
        TONE_BADGE[tone],
        className,
      )}
    >
      {dot ? <span className={cn("size-1.5 rounded-full", TONE_DOT[tone])} aria-hidden /> : null}
      {Icon ? <Icon className="size-3.5" aria-hidden /> : null}
      {children}
    </span>
  );
}

/** Status pill with a leading dot — use for every record status. */
export function StatusBadge({ label, tone = "neutral", size = "sm", className }: { label: string; tone?: Tone; size?: "sm" | "md"; className?: string }) {
  return (
    <Badge tone={tone} dot size={size} className={className}>
      {label}
    </Badge>
  );
}

/** Marks values awaiting validation and externally performed actions (e.g. "Recorded by staff"). */
export function MockBadge({ children = "Pending validation" }: { children?: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-inset ring-slate-300">
      {children}
    </span>
  );
}
