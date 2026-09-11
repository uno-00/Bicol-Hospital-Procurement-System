import { Hospital } from "lucide-react";
import { cn } from "@/lib/cn";

export function BrandMark({ subtitle = "Procurement Management", inverted = false, className }: { subtitle?: string; inverted?: boolean; className?: string }) {
  return (
    <span className={cn("flex items-center gap-3", className)}>
      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl shadow-sm", inverted ? "bg-white/15 text-white ring-1 ring-white/25" : "bg-brand-600 text-white")}>
        <Hospital className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 leading-tight">
        <span className={cn("block text-sm font-bold tracking-tight", inverted ? "text-white" : "text-slate-900")}>BRHMC BPMS</span>
        <span className={cn("block truncate text-xs", inverted ? "text-brand-100" : "text-slate-500")}>{subtitle}</span>
      </span>
    </span>
  );
}
