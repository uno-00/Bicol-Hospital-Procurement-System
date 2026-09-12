import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Tone } from "@/mock/types";
import { TONE_BADGE, TONE_DOT, TONE_TEXT } from "./tone";

export interface BadgeProps {
  tone?: Tone;
  children: ReactNode;
  icon?: LucideIcon;
  dot?: boolean;
  size?: "sm" | "md";
  className?: string;
  title?: string;
}

/**
 * A pill is reserved for status. Neutral labels without a dot are categories and
 * render as plain text. Any other tone keeps a neutral pill and shows its meaning
 * with a small dot (or a coloured icon for attention and blocked states).
 */
export function Badge({ tone = "neutral", children, icon: Icon, dot = false, size = "sm", className, title }: BadgeProps) {
  if (tone === "neutral" && !dot) {
    return (
      <span title={title} className={cn("inline-flex items-center gap-1 whitespace-nowrap font-medium text-slate-600", size === "sm" ? "text-xs" : "text-sm", className)}>
        {Icon ? <Icon className="size-3.5 text-slate-400" aria-hidden /> : null}
        {children}
      </span>
    );
  }

  const attention = tone === "warning" || tone === "danger";
  const showDot = !Icon && (dot || tone !== "neutral");

  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md font-medium ring-1 ring-inset",
        size === "sm" ? "px-1.5 py-0.5 text-xs" : "px-2 py-1 text-sm",
        TONE_BADGE[tone],
        className,
      )}
    >
      {showDot ? <span className={cn("size-1.5 shrink-0 rounded-full", TONE_DOT[tone])} aria-hidden /> : null}
      {Icon ? <Icon className={cn("size-3.5", attention ? TONE_TEXT[tone] : "text-slate-400")} aria-hidden /> : null}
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
    <span className="inline-flex items-center rounded-md border border-dashed border-slate-300 bg-white px-1.5 py-px text-xs font-medium text-slate-500">
      {children}
    </span>
  );
}
