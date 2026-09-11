"use client";

import { cn } from "@/lib/cn";
import type { ItemResult } from "@/mock/modules/bidding/types";

const OPTIONS: Array<{ id: ItemResult; label: string }> = [
  { id: "pass", label: "Pass" },
  { id: "fail", label: "Fail" },
  { id: "pending", label: "Pending" },
];

/** Pass / Fail / Pending choice for one checklist line. */
export function ResultPicker({ value, onChange, label }: { value: ItemResult; onChange: (value: ItemResult) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex shrink-0 rounded-lg bg-slate-100 p-0.5">
      {OPTIONS.map((option) => {
        const selected = option.id === value;

        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.id)}
            className={cn(
              "rounded-md px-2.5 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50",
              selected && option.id === "pass" && "bg-emerald-600 text-white shadow-sm",
              selected && option.id === "fail" && "bg-rose-600 text-white shadow-sm",
              selected && option.id === "pending" && "bg-white text-slate-900 shadow-sm",
              !selected && "text-slate-600 hover:text-slate-900",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
