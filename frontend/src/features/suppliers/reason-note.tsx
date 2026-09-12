import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * A recorded reason (return, rejection, suspension, blacklisting). The surface
 * stays neutral; the left edge carries the meaning because the status pill
 * already shows it.
 */
export function ReasonNote({ tone, heading, children, className }: { tone: "warning" | "danger"; heading: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-r-md border-l-2 bg-slate-50 px-3 py-2.5 text-sm text-slate-800", tone === "danger" ? "border-red-400" : "border-amber-400", className)}>
      <p className="text-xs font-medium text-slate-500">{heading}</p>
      <div className="mt-1">{children}</div>
    </div>
  );
}
