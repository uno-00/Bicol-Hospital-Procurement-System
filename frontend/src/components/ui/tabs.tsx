"use client";

import { useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { CheckCircle2, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

export interface TabDef {
  id: string;
  label: string;
  count?: number;
  icon?: LucideIcon;
  /** Completion of the part the tab holds: true shows a check, false leaves the tab plain, undefined means not tracked. */
  done?: boolean;
}

const EDGE_FADE = 24;

/**
 * Tab strip with one underline that slides to the selected tab, arrow-key
 * navigation (roving tabindex) and soft edge fades when tabs overflow.
 * Measurements write straight to the DOM, so no re-render is needed.
 */
export function Tabs({ tabs, value, onChange, className }: { tabs: TabDef[]; value: string; onChange: (id: string) => void; className?: string }) {
  const listRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const placedRef = useRef(false);

  useLayoutEffect(() => {
    const list = listRef.current;
    const indicator = indicatorRef.current;

    if (!list || !indicator) {
      return;
    }

    function update() {
      if (!list || !indicator) {
        return;
      }

      const selected = list.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');

      if (selected) {
        if (!placedRef.current) {
          indicator.style.transition = "none";
        }

        indicator.style.width = `${selected.offsetWidth}px`;
        indicator.style.transform = `translateX(${selected.offsetLeft}px)`;
        indicator.style.opacity = "1";

        if (!placedRef.current) {
          placedRef.current = true;
          requestAnimationFrame(() => {
            indicator.style.transition = "";
          });
        }
      }

      const atStart = list.scrollLeft <= 1;
      const atEnd = list.scrollLeft + list.clientWidth >= list.scrollWidth - 1;
      const mask = atStart && atEnd ? "" : `linear-gradient(to right, ${atStart ? "#000" : "transparent"} 0, #000 ${atStart ? 0 : EDGE_FADE}px, #000 calc(100% - ${atEnd ? 0 : EDGE_FADE}px), ${atEnd ? "#000" : "transparent"} 100%)`;
      list.style.maskImage = mask;
      list.style.webkitMaskImage = mask;
    }

    // Keep the selected tab in view by scrolling the strip only (never the page).
    const selected = list.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');

    if (selected) {
      const start = selected.offsetLeft;
      const end = start + selected.offsetWidth;

      if (start < list.scrollLeft) {
        list.scrollLeft = Math.max(0, start - EDGE_FADE);
      } else if (end > list.scrollLeft + list.clientWidth) {
        list.scrollLeft = end - list.clientWidth + EDGE_FADE;
      }
    }

    update();
    const observer = new ResizeObserver(update);
    observer.observe(list);
    list.addEventListener("scroll", update, { passive: true });

    return () => {
      observer.disconnect();
      list.removeEventListener("scroll", update);
    };
  }, [value, tabs]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = tabs.findIndex((tab) => tab.id === value);
    const lastIndex = tabs.length - 1;
    const next =
      event.key === "ArrowRight" ? (index + 1) % tabs.length : event.key === "ArrowLeft" ? (index - 1 + tabs.length) % tabs.length : event.key === "Home" ? 0 : event.key === "End" ? lastIndex : -1;

    if (next < 0) {
      return;
    }

    event.preventDefault();
    onChange(tabs[next].id);
    requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>(`[data-tab-id="${tabs[next].id}"]`)?.focus());
  }

  return (
    <div className={cn("border-b border-slate-200", className)}>
      <div ref={listRef} role="tablist" onKeyDown={onKeyDown} className="relative -mb-px flex gap-1 overflow-x-auto scroll-thin">
        {tabs.map((tab) => {
          const selected = tab.id === value;
          const Icon = tab.icon;

          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              data-tab-id={tab.id}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(tab.id)}
              className={cn(
                "focus-inset inline-flex shrink-0 items-center gap-2 border-b-2 border-transparent px-3 py-2.5 text-sm font-medium transition-colors duration-200",
                selected ? "text-slate-900" : "text-slate-500 hover:text-slate-800",
              )}
            >
              {Icon ? <Icon className="size-4" aria-hidden /> : null}
              {tab.label}
              {tab.done === true ? <CheckCircle2 className="size-4 text-emerald-600" aria-label="Complete" /> : null}
              {tab.count !== undefined ? (
                <span className={cn("rounded-md px-1.5 py-px text-[11px] font-semibold tabular-nums transition-colors", selected ? "bg-slate-200/80 text-slate-700" : "bg-slate-100 text-slate-500")}>{tab.count}</span>
              ) : null}
            </button>
          );
        })}
        <span
          ref={indicatorRef}
          aria-hidden
          className="pointer-events-none absolute bottom-0 left-0 h-0.5 w-0 rounded-full bg-brand-600 opacity-0 transition-[transform,width] duration-[250ms] ease-[cubic-bezier(0.16,1,0.3,1)]"
        />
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
