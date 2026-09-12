import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";

export interface Crumb {
  label: string;
  href?: string;
}

export interface PageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  breadcrumbs?: Crumb[];
  actions?: ReactNode;
  /** Status first, then any conditions; rendered at the start of the meta row, never beside the title. */
  badges?: ReactNode;
  meta?: ReactNode;
}

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-2">
      <ol className="flex flex-wrap items-center gap-1 text-xs text-slate-500">
        {items.map((crumb, index) => (
          <li key={`${crumb.label}-${index}`} className="flex items-center gap-1">
            {index > 0 ? <ChevronRight className="size-3 text-slate-400" aria-hidden /> : null}
            {crumb.href ? (
              <Link href={crumb.href} className="rounded hover:text-slate-900 hover:underline hover:underline-offset-2">
                {crumb.label}
              </Link>
            ) : (
              <span aria-current={index === items.length - 1 ? "page" : undefined} className="text-slate-600">
                {crumb.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Title alone on its row; status and facts in one meta row; actions drop below the title on phones. */
export function PageHeader({ title, description, breadcrumbs, actions, badges, meta }: PageHeaderProps) {
  const hasMeta = badges !== undefined || meta !== undefined;

  return (
    <div className="mb-6">
      {breadcrumbs && breadcrumbs.length > 0 ? <Breadcrumbs items={breadcrumbs} /> : null}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl/7 font-semibold tracking-tight text-balance text-slate-900 sm:text-2xl/8">{title}</h1>
          {hasMeta ? (
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-slate-600">
              {badges}
              {meta}
            </div>
          ) : null}
          {description !== undefined ? <p className="mt-2 max-w-[68ch] text-sm text-pretty text-slate-600">{description}</p> : null}
        </div>
        {actions !== undefined ? <div className="flex flex-wrap items-center gap-2 sm:shrink-0">{actions}</div> : null}
      </div>
    </div>
  );
}

/** One fact in the PageHeader meta row. `icon` is accepted for compatibility but not shown. */
export function MetaItem({ children }: { icon?: React.ComponentType<{ className?: string }>; children: ReactNode }) {
  return <span className="inline-flex min-w-0 items-center gap-1">{children}</span>;
}
