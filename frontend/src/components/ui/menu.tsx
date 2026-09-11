"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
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

/** Accessible dropdown menu that closes on outside click and Escape. */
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

  useEffect(() => {
    if (!open) {
      return;
    }

    function onPointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      {trigger({ open, toggle: () => setOpen((value) => !value) })}
      {open ? (
        <div role="menu" className={cn("absolute z-40 mt-2 animate-scale-in overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-popover", widthClass, align === "right" ? "right-0" : "left-0")}>
          {header ? <div className="border-b border-slate-100 px-4 py-3">{header}</div> : null}
          {items.map((item) => {
            const Icon = item.icon;
            const classes = cn(
              "flex w-full items-start gap-3 px-4 py-2 text-left text-sm transition-colors",
              item.danger ? "text-rose-600 hover:bg-rose-50" : "text-slate-700 hover:bg-slate-50 hover:text-slate-900",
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
              <Link key={item.label} href={item.href} role="menuitem" className={classes} onClick={() => setOpen(false)}>
                {content}
              </Link>
            ) : (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                className={classes}
                onClick={() => {
                  setOpen(false);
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
