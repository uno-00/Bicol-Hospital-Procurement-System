import type { ReactNode } from "react";
import { MockBadge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import { SAMPLE_VALUE_NOTE } from "@/mock/modules/bac/rules";

/** Inline marker for a legal value or rule BRHMC has not confirmed yet. */
export function SampleTag({ label = "Pending validation", title = SAMPLE_VALUE_NOTE }: { label?: string; title?: string }) {
  return (
    <span title={title} className="inline-flex">
      <MockBadge>{label}</MockBadge>
    </span>
  );
}

/** A line of explanatory text carrying the neutral "Pending validation" status. */
export function SampleNote({ children, note = SAMPLE_VALUE_NOTE, className }: { children?: ReactNode; note?: string; className?: string }) {
  return (
    <p className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500", className)}>
      <MockBadge />
      {children ? <span className="text-slate-600">{children}</span> : null}
      <span className="italic">{note}</span>
    </p>
  );
}
