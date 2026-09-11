"use client";

import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/mock/hooks";

const PRINT_CSS = `@media print {
  body > *:not(.bpms-print-root) { display: none !important; }
  .bpms-print-root { display: block !important; padding: 0 14mm; color: #0f172a; }
}`;

/**
 * Shows an official document as an on-screen "sheet" and keeps a print-only
 * copy at the top of the page, so Print outputs the document alone — without
 * the navigation, the page around it or any open dialog. Mount one at a time.
 */
export function PrintableSheet({ children, watermark }: { children: ReactNode; watermark?: string }) {
  const hydrated = useHydrated();

  return (
    <>
      <div className="relative overflow-hidden rounded-lg border border-slate-300 bg-white px-5 py-8 shadow-sm sm:px-10">
        {watermark ? (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
            <span className="-rotate-12 select-none text-5xl font-bold uppercase tracking-widest text-slate-200/80 sm:text-6xl">{watermark}</span>
          </span>
        ) : null}
        <div className="relative">{children}</div>
      </div>
      {hydrated
        ? createPortal(
            <div className="bpms-print-root hidden">
              <style>{PRINT_CSS}</style>
              {children}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

export function PrintButton({ label = "Print", disabled = false }: { label?: string; disabled?: boolean }) {
  return (
    <Button variant="secondary" size="sm" icon={Printer} disabled={disabled} onClick={() => window.print()}>
      {label}
    </Button>
  );
}
