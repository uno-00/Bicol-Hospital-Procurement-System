import Link from "next/link";
import type { ReactNode } from "react";
import { buttonClasses } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { BrandMark } from "./brand";

export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6 lg:px-8">
          <Link href={routes.publicOpportunities} className="rounded-lg focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-600">
            <BrandMark subtitle="Procurement Management System" />
          </Link>
          <nav className="ml-auto flex items-center gap-1 text-sm font-medium" aria-label="Public">
            <Link href={routes.publicOpportunities} className="hidden rounded-lg px-3 py-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900 sm:block">
              Bid opportunities
            </Link>
            <Link href={routes.portalLogin} className="hidden rounded-lg px-3 py-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900 sm:block">
              Supplier portal
            </Link>
            <Link href={routes.home} className={buttonClasses("primary", "sm", "ml-2")}>
              Staff sign in
            </Link>
          </nav>
        </div>
      </header>
      <div className="flex-1 animate-page-in">{children}</div>
      <footer className="border-t border-slate-200 bg-slate-50">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>Bicol Regional Hospital and Medical Center · Procurement Management System</p>
          <p>Procurement under Republic Act No. 12009</p>
        </div>
      </footer>
    </div>
  );
}
