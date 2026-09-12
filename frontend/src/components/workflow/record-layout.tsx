import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Standard record (detail) page body, below the PageHeader:
 * - `lifecycle`: an optional slim strip (e.g. <LifecycleStepper/>) with no card title;
 * - `tabs`: full-width tab strip;
 * - `actions`: the "Next step" card — first on phones, top of the right column on desktop;
 * - `children`: the main column (tab content);
 * - `aside`: everything else for the right column (e.g. a single "Linked records" card).
 */
export function RecordLayout({
  lifecycle,
  tabs,
  actions,
  aside,
  children,
}: {
  lifecycle?: ReactNode;
  tabs?: ReactNode;
  actions?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  const bodyRow = tabs ? "lg:row-start-2" : "lg:row-start-1";
  const asideRow = tabs ? (actions ? "lg:row-start-3" : "lg:row-start-2") : actions ? "lg:row-start-2" : "lg:row-start-1";

  return (
    <div className="space-y-6">
      {lifecycle ? <div className="rounded-lg border border-slate-200 bg-white px-5 py-4">{lifecycle}</div> : null}
      <div className="grid gap-6 lg:grid-cols-3">
        {actions ? <div className={cn("order-first min-w-0 space-y-6 lg:order-none lg:col-start-3", bodyRow)}>{actions}</div> : null}
        {tabs ? <div className="min-w-0 lg:col-span-3 lg:row-start-1">{tabs}</div> : null}
        <div className={cn("min-w-0 space-y-6 lg:col-span-2 lg:col-start-1 lg:row-span-2", bodyRow)}>{children}</div>
        {aside ? <div className={cn("min-w-0 space-y-6 lg:col-start-3", asideRow)}>{aside}</div> : null}
      </div>
    </div>
  );
}
