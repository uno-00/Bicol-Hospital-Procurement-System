import type { ReactNode } from "react";
import { CircleCheck, CircleX } from "lucide-react";
import { cn } from "@/lib/cn";

export interface GateCheck {
  id: string;
  label: string;
  passed: boolean;
  detail?: ReactNode;
}

/** Eligibility gate shown before joining or bidding — failures are explained, never silently ignored. */
export function GateChecklist({ checks, className }: { checks: GateCheck[]; className?: string }) {
  return (
    <ul className={cn("space-y-2.5", className)}>
      {checks.map((check) => (
        <li key={check.id} className="flex items-start gap-2.5 text-sm">
          {check.passed ? (
            <CircleCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden />
          ) : (
            <CircleX className="mt-0.5 size-4 shrink-0 text-rose-600" aria-hidden />
          )}
          <span className="min-w-0">
            <span className={cn("font-medium", check.passed ? "text-slate-800" : "text-rose-800")}>{check.label}</span>
            <span className="sr-only">{check.passed ? " — passed" : " — not met"}</span>
            {check.detail ? <span className="mt-0.5 block text-xs text-slate-500">{check.detail}</span> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}
