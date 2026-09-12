"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

export interface MenuItem {
  label: string;
  icon?: LucideIcon;
  href?: string;
  onSelect?: () => void;
  danger?: boolean;
  description?: string;
}

/**
 * Accessible dropdown menu: opens on the trigger, focuses its first item, moves with
 * the arrow keys, and closes on outside click, Escape or selection (returning focus).
 */
export function Menu({
  trigger,
  items,
  align = "right",
  header,
  widthClass = "w-56",
}: {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode;
  items: MenuItem[];
  align?: "left" | "right";
  header?: ReactNode;
  widthClass?: string;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);

    if (returnFocus) {
      containerRef.current?.querySelector<HTMLElement>("button, a[href]")?.focus();
    }
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }

    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true });

    function onPointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        close(false);
      }
    }

    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        close(true);
      }
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, close]);

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const entries = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    const index = entries.indexOf(document.activeElement as HTMLElement);
    const next =
      event.key === "ArrowDown" ? (index + 1) % entries.length : event.key === "ArrowUp" ? (index - 1 + entries.length) % entries.length : event.key === "Home" ? 0 : event.key === "End" ? entries.length - 1 : -1;

    if (event.key === "Tab") {
      close(false);
      return;
    }

    if (next >= 0 && entries.length > 0) {
      event.preventDefault();
      entries[next].focus();
    }
  }

  return (
    <div ref={containerRef} className="relative">
      {trigger({ open, toggle: () => setOpen((value) => !value) })}
      {open ? (
        <div
          ref={menuRef}
          role="menu"
          onKeyDown={onMenuKeyDown}
          className={cn(
            "absolute z-40 mt-2 animate-scale-in overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-popover",
            widthClass,
            align === "right" ? "right-0 origin-top-right" : "left-0 origin-top-left",
          )}
        >
          {header ? <div className="border-b border-slate-100 px-4 py-3">{header}</div> : null}
          {items.map((item) => {
            const Icon = item.icon;
            const classes = cn(
              "focus-inset flex w-full items-start gap-3 px-4 py-2 text-left text-sm transition-colors focus-visible:bg-slate-50",
              item.danger ? "text-red-600 hover:bg-red-50" : "text-slate-700 hover:bg-slate-50 hover:text-slate-900",
            );
            const content = (
              <>
                {Icon ? <Icon className="mt-0.5 size-4 shrink-0 opacity-70" aria-hidden /> : null}
                <span>
                  <span className="block font-medium">{item.label}</span>
                  {item.description ? <span className="block text-xs text-slate-500">{item.description}</span> : null}
                </span>
              </>
            );

            return item.href ? (
              <Link key={item.label} href={item.href} role="menuitem" tabIndex={-1} className={classes} onClick={() => close(false)}>
                {content}
              </Link>
            ) : (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                tabIndex={-1}
                className={classes}
                onClick={() => {
                  close(true);
                  item.onSelect?.();
                }}
              >
                {content}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
