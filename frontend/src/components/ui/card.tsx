import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

export interface CardProps {
  title?: ReactNode;
  description?: ReactNode;
  /** Accepted for compatibility; card headers are typographic and no longer show an icon. */
  icon?: LucideIcon;
  actions?: ReactNode;
  footer?: ReactNode;
  children?: ReactNode;
  className?: string;
  bodyClassName?: string;
  padded?: boolean;
  id?: string;
}

/** Flat surface: hairline border, title and actions on one line, no decoration. */
export function Card({ title, description, actions, footer, children, className, bodyClassName, padded = true, id }: CardProps) {
  const hasHeader = title !== undefined || actions !== undefined;

  return (
    <section id={id} className={cn("min-w-0 rounded-lg border border-slate-200 bg-white", className)}>
      {hasHeader ? (
        <header className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
          <div className="min-w-0 flex-1">
            {title !== undefined ? <h2 className="text-[15px]/6 font-semibold text-slate-900">{title}</h2> : null}
            {description !== undefined ? <p className="mt-0.5 text-[13px]/5 text-slate-500">{description}</p> : null}
          </div>
          {actions !== undefined ? <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">{actions}</div> : null}
        </header>
      ) : null}
      <div className={cn(padded ? "p-5" : "", bodyClassName)}>{children}</div>
      {footer !== undefined ? <footer className="rounded-b-lg border-t border-slate-100 bg-slate-50/60 px-5 py-3">{footer}</footer> : null}
    </section>
  );
}

export function SectionHeader({ title, description, actions, className }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-3", className)}>
      <div>
        <h2 className="text-[15px]/6 font-semibold text-slate-900">{title}</h2>
        {description !== undefined ? <p className="mt-0.5 text-[13px]/5 text-slate-500">{description}</p> : null}
      </div>
      {actions !== undefined ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
