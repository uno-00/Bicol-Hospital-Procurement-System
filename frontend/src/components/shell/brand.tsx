import { cn } from "@/lib/cn";

/** Text wordmark: a short accent rule, the hospital's initials and the system name. */
export function BrandMark({ subtitle = "Procurement Management", inverted = false, className }: { subtitle?: string; inverted?: boolean; className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <span className={cn("h-7 w-1 shrink-0 rounded-full", inverted ? "bg-brand-400" : "bg-brand-600")} aria-hidden />
      <span className="min-w-0 leading-tight">
        <span className={cn("block text-[15px] font-semibold tracking-tight", inverted ? "text-white" : "text-slate-900")}>BRHMC</span>
        <span className={cn("block truncate text-xs", inverted ? "text-white/60" : "text-slate-500")}>{subtitle}</span>
      </span>
    </span>
  );
}
