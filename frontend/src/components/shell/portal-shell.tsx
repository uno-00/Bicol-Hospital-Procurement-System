"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Bell, Building2, FileStack, FolderOpen, LayoutDashboard, LogOut, Receipt, Search } from "lucide-react";
import { FullPageLoader } from "@/components/access/guards";
import { Alert } from "@/components/ui/feedback";
import { Avatar } from "@/components/ui/data-display";
import { Menu } from "@/components/ui/menu";
import { routes } from "@/config/routes";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { portalSignOut } from "@/lib/api/portal-sync";
import { cn } from "@/lib/cn";
import { supplierSignOut, useSupplierSession } from "@/mock/supplier-session";
import { BrandMark } from "./brand";

const PORTAL_NAV = [
  { href: routes.portal, label: "Dashboard", icon: LayoutDashboard, permission: "portal.notice.view", exact: true },
  { href: routes.portalOpportunities, label: "Opportunities", icon: Search, permission: "portal.opportunity.view" },
  { href: routes.portalSubmissions, label: "My bids & receipts", icon: Receipt, permission: "portal.bid.view_own_receipt" },
  { href: routes.portalDocuments, label: "Documents", icon: FolderOpen, permission: "portal.document.view" },
  { href: routes.portalProfile, label: "Company profile", icon: Building2, permission: "portal.profile.manage" },
  { href: routes.portalNotices, label: "Notices", icon: Bell, permission: "portal.notice.view" },
];

export function RequireSupplierSession({ children }: { children: ReactNode }) {
  const { status } = useSupplierSession();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === "signed_out") {
      router.replace(`${routes.portalLogin}?next=${encodeURIComponent(pathname)}`);
    }
  }, [status, router, pathname]);

  if (status !== "signed_in") {
    return <FullPageLoader label={status === "signed_out" ? "Redirecting to supplier sign in…" : "Loading…"} />;
  }

  return <>{children}</>;
}

const STATUS_NOTICE: Record<string, { tone: "warning" | "danger" | "info"; title: string; body: string }> = {
  pending: { tone: "info", title: "Registration under review", body: "The BAC Secretariat is reviewing your registration. You can complete your profile and documents, but you cannot join opportunities or submit bids until you are approved." },
  returned: { tone: "warning", title: "Registration returned for correction", body: "Please correct the items the BAC Secretariat flagged in your documents or profile and resubmit your registration." },
  suspended: { tone: "danger", title: "Account suspended", body: "Your company cannot join opportunities or submit bids while suspended. Contact the BAC Secretariat for details." },
  blacklisted: { tone: "danger", title: "Company blacklisted", body: "Your company is barred from participating in procurement. Contact the BAC Secretariat for details." },
};

export function PortalShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { account, can } = useSupplierSession();

  if (!account) {
    return null;
  }

  const notice = STATUS_NOTICE[account.supplier.status];

  return (
    <div className="min-h-screen bg-[#f6f8fa]">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
          <Link href={routes.portal}>
            <BrandMark subtitle="Supplier Portal" />
          </Link>
          <div className="ml-auto">
            <Menu
              widthClass="w-72"
              header={
                <div>
                  <p className="text-sm font-semibold text-slate-900">{account.name}</p>
                  <p className="text-xs text-slate-500">{account.position}</p>
                  <p className="mt-1 text-xs text-slate-500">{account.supplier.name}</p>
                </div>
              }
              items={[
                {
                  label: "Sign out",
                  icon: LogOut,
                  danger: true,
                  onSelect: () => {
                    if (PROCUREMENT_FROM_API) {
                      void portalSignOut().finally(() => router.replace(routes.portalLogin));

                      return;
                    }

                    supplierSignOut();
                    router.replace(routes.portalLogin);
                  },
                },
              ]}
              trigger={({ open, toggle }) => (
                <button type="button" onClick={toggle} aria-expanded={open} className="flex items-center gap-2.5 rounded-lg py-1 pl-1 pr-2 hover:bg-slate-100">
                  <Avatar name={account.name} size="sm" />
                  <span className="hidden text-left leading-tight sm:block">
                    <span className="block max-w-56 truncate text-sm font-medium text-slate-800">{account.supplier.name}</span>
                    <span className="block text-xs text-slate-500">{account.name}</span>
                  </span>
                </button>
              )}
            />
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 sm:px-6 lg:px-8 scroll-thin" aria-label="Portal">
          {PORTAL_NAV.filter((item) => can(item.permission)).map((item) => {
            const active = item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-sm font-medium transition-colors",
                  active ? "border-brand-600 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-800",
                )}
              >
                <Icon className="size-4" aria-hidden />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {notice ? (
          <Alert tone={notice.tone} title={notice.title} className="mb-6" icon={FileStack}>
            {notice.body}
          </Alert>
        ) : null}
        <div key={pathname} className="animate-page-in">
          {children}
        </div>
      </main>
    </div>
  );
}
