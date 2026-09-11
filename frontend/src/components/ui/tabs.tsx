"use client";

import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

export interface TabDef {
  id: string;
  label: string;
  count?: number;
  icon?: LucideIcon;
}

export function Tabs({ tabs, value, onChange, className }: { tabs: TabDef[]; value: string; onChange: (id: string) => void; className?: string }) {
  return (
    <div className={cn("border-b border-slate-200", className)}>
      <div role="tablist" className="-mb-px flex gap-1 overflow-x-auto scroll-thin">
        {tabs.map((tab) => {
          const selected = tab.id === value;
          const Icon = tab.icon;

          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onChange(tab.id)}
              className={cn(
                "inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40",
                selected ? "border-brand-600 text-brand-700" : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800",
              )}
            >
              {Icon ? <Icon className="size-4" aria-hidden /> : null}
              {tab.label}
              {tab.count !== undefined ? (
                <span className={cn("rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums", selected ? "bg-brand-100 text-brand-700" : "bg-slate-100 text-slate-600")}>{tab.count}</span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Segmented control for small filters (e.g. All / Unread). */
export function Segmented({ options, value, onChange }: { options: Array<{ id: string; label: string }>; value: string; onChange: (id: string) => void }) {
  return (
    <div className="inline-flex rounded-lg bg-slate-100 p-0.5" role="radiogroup">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="radio"
          aria-checked={option.id === value}
          onClick={() => onChange(option.id)}
          className={cn("rounded-md px-3 py-1.5 text-sm font-medium transition", option.id === value ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800")}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
