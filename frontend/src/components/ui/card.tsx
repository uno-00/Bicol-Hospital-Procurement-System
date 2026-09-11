import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

export interface CardProps {
  title?: ReactNode;
  description?: ReactNode;
  icon?: LucideIcon;
  actions?: ReactNode;
  footer?: ReactNode;
  children?: ReactNode;
  className?: string;
  bodyClassName?: string;
  padded?: boolean;
  id?: string;
}

export function Card({ title, description, icon: Icon, actions, footer, children, className, bodyClassName, padded = true, id }: CardProps) {
  const hasHeader = title !== undefined || actions !== undefined;

  return (
    <section id={id} className={cn("min-w-0 rounded-xl border border-slate-200 bg-white shadow-card", className)}>
      {hasHeader ? (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex min-w-0 items-start gap-3">
            {Icon ? (
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                <Icon className="size-4" aria-hidden />
              </span>
            ) : null}
            <div className="min-w-0">
              {title !== undefined ? <h2 className="text-sm font-semibold text-slate-900">{title}</h2> : null}
              {description !== undefined ? <p className="mt-0.5 text-sm text-slate-500">{description}</p> : null}
            </div>
          </div>
          {actions !== undefined ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </header>
      ) : null}
      <div className={cn(padded ? "p-5" : "", bodyClassName)}>{children}</div>
      {footer !== undefined ? <footer className="border-t border-slate-100 bg-slate-50/60 px-5 py-3 rounded-b-xl">{footer}</footer> : null}
    </section>
  );
}

export function SectionHeader({ title, description, actions, className }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-3", className)}>
      <div>
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        {description !== undefined ? <p className="mt-0.5 text-sm text-slate-500">{description}</p> : null}
      </div>
      {actions !== undefined ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
