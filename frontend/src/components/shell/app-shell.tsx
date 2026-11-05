"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Bell, CheckCheck, KeyRound, ListTodo, LogOut, Menu as MenuIcon, Search, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { IconButton } from "@/components/ui/button";
import { Avatar } from "@/components/ui/data-display";
import { Menu } from "@/components/ui/menu";
import { TONE_DOT } from "@/components/ui/tone";
import { visibleNav, type NavItem } from "@/config/nav";
import { BACKEND_ON } from "@/config/env";
import { routes, safeInternalPath } from "@/config/routes";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/format";
import { SCOPE_LABELS } from "@/mock/access/roles";
import { markNotificationRead, markNotificationsRead } from "@/mock/actions";
import { useNotificationsFor } from "@/mock/hooks";
import { signOut, useSession } from "@/mock/session";
import { BrandMark } from "./brand";
import { PlanningBackendSync } from "./planning-backend-sync";
import { SignatureMethodNote } from "./signature-method-note";

function isActive(pathname: string, item: NavItem): boolean {
  const prefixes = [item.href, ...(item.match ?? [])];

  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { canAny } = useSession();
  const sections = useMemo(() => visibleNav(canAny), [canAny]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 shrink-0 items-center border-b border-slate-100 px-5">
        <Link href={routes.dashboard} onClick={onNavigate} className="rounded-lg focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-600">
          <BrandMark />
        </Link>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-4 scroll-thin" aria-label="Main navigation">
        {sections.map((section) => (
          <div key={section.id} className="mb-4">
            <p className="px-2.5 pb-1 text-xs font-medium text-slate-500">{section.label}</p>
            <ul className="space-y-px">
              {section.items.map((item) => {
                const active = isActive(pathname, item);
                const Icon = item.icon;

                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group flex h-8 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-600",
                        active ? "bg-slate-100 text-slate-900" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
                      )}
                    >
                      <Icon className={cn("size-4 shrink-0", active ? "text-brand-600" : "text-slate-400 group-hover:text-slate-600")} aria-hidden />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  );
}

function GlobalSearch() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);

      if (event.key === "/" && !typing) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);

    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();

    if (query.trim().length >= 2) {
      router.push(routes.search(query.trim()));
    }
  }

  return (
    <form onSubmit={submit} role="search" className="relative w-full max-w-md">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
      <input
        ref={inputRef}
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search proposals, PRs, activities, contracts, suppliers…"
        aria-label="Search records"
        className="h-9 w-full rounded-lg border-0 bg-slate-100/80 pl-9 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-brand-600"
      />
      <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-slate-300 bg-white px-1.5 text-[10px] font-medium text-slate-500 sm:block">/</kbd>
    </form>
  );
}

function NotificationsBell() {
  const router = useRouter();
  const { user } = useSession();
  const notifications = useNotificationsFor(user?.id, user?.roleCodes ?? []);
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

  if (!user) {
    return null;
  }

  const unread = notifications.filter((item) => !item.readBy.includes(user.id));

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="relative inline-flex size-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-600"
        aria-label={`Notifications${unread.length > 0 ? `, ${unread.length} unread` : ""}`}
        aria-expanded={open}
      >
        <Bell className="size-5" aria-hidden />
        {unread.length > 0 ? (
          <span className="absolute right-1 top-1 flex min-w-4 animate-scale-in items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-semibold leading-4 text-white">{unread.length > 9 ? "9+" : unread.length}</span>
        ) : null}
      </button>
      {open ? (
        <div className="absolute right-0 z-40 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] origin-top-right animate-scale-in overflow-hidden rounded-lg border border-slate-200 bg-white shadow-popover">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="text-sm font-semibold text-slate-900">Notifications</p>
            {unread.length > 0 ? (
              <button
                type="button"
                onClick={() => markNotificationsRead(unread.map((item) => item.id), user.id)}
                className="inline-flex items-center gap-1 rounded text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                <CheckCheck className="size-3.5" /> Mark all read
              </button>
            ) : null}
          </div>
          <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto scroll-thin">
            {notifications.slice(0, 7).map((item) => {
              const isUnread = !item.readBy.includes(user.id);

              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      markNotificationRead(item.id, user.id);
                      setOpen(false);

                      if (item.href) {
                        router.push(safeInternalPath(item.href));
                      }
                    }}
                    className={cn("focus-inset flex w-full gap-3 px-4 py-3 text-left hover:bg-slate-50", isUnread && "bg-slate-50/80")}
                  >
                    <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", isUnread ? TONE_DOT[item.tone] : "bg-transparent")} aria-hidden />
                    <span className="min-w-0">
                      <span className={cn("block text-sm", isUnread ? "font-semibold text-slate-900" : "font-medium text-slate-700")}>{item.title}</span>
                      <span className="mt-0.5 line-clamp-2 block text-xs text-slate-500">{item.body}</span>
                      <span className="mt-1 block text-xs text-slate-500">{formatRelative(item.at)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
            {notifications.length === 0 ? <li className="px-4 py-8 text-center text-sm text-slate-500">You&apos;re all caught up.</li> : null}
          </ul>
          <Link
            href={routes.notifications}
            onClick={() => setOpen(false)}
            className="focus-inset block border-t border-slate-100 px-4 py-2.5 text-center text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900"
          >
            View all notifications
          </Link>
        </div>
      ) : null}
    </div>
  );
}

function UserMenu() {
  const router = useRouter();
  const { user } = useSession();

  if (!user) {
    return null;
  }

  return (
    <Menu
      widthClass="w-72"
      header={
        <div className="flex items-start gap-3">
          <Avatar name={user.name} size="md" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900">{user.name}</p>
            <p className="truncate text-xs text-slate-500">{user.title}</p>
            <p className="truncate text-xs text-slate-500">
              {user.office.shortName} · {SCOPE_LABELS[user.scope]}
            </p>
            <p className="truncate text-xs text-slate-500">{user.email}</p>
            <div className="mt-2 flex flex-wrap gap-1">
              {user.roles.map((role) => (
                <Badge key={role.code} tone={role.tone}>
                  {role.name}
                </Badge>
              ))}
            </div>
          </div>
        </div>
      }
      items={[
        { label: "My work queue", icon: ListTodo, href: routes.workQueue },
        { label: "Notifications", icon: Bell, href: routes.notifications },
        ...(BACKEND_ON ? [{ label: "Change password", icon: KeyRound, href: routes.accountPassword }] : []),
        {
          label: "Sign out",
          icon: LogOut,
          danger: true,
          onSelect: () => {
            signOut();
            router.replace(routes.home);
          },
        },
      ]}
      trigger={({ open, toggle }) => (
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-haspopup="menu"
          className="flex items-center gap-2.5 rounded-lg py-1 pl-1 pr-2 hover:bg-slate-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-600"
        >
          <Avatar name={user.name} size="sm" />
          <span className="hidden text-left leading-tight md:block">
            <span className="block max-w-44 truncate text-sm font-medium text-slate-800">{user.name}</span>
            <span className="block max-w-44 truncate text-xs text-slate-500">{user.primaryRole.name}</span>
          </span>
        </button>
      )}
    />
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#f6f8fa]">
      <div className="flex">
        <aside className="no-print hidden border-r border-slate-200 bg-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-60 lg:shrink-0 lg:flex-col">
          <SidebarContent />
        </aside>

        {mobileOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
            <div className="absolute inset-0 animate-fade-in bg-slate-900/40" onClick={() => setMobileOpen(false)} aria-hidden />
            <div className="relative flex h-full w-72 max-w-[85vw] animate-slide-in-left flex-col bg-white shadow-popover">
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close navigation"
              >
                <X className="size-5" />
              </button>
              <SidebarContent onNavigate={() => setMobileOpen(false)} />
            </div>
          </div>
        ) : null}

        <div className="flex min-h-screen min-w-0 flex-1 flex-col">
          <header className="no-print sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6 lg:px-8">
            <IconButton icon={MenuIcon} label="Open navigation" className="lg:hidden" onClick={() => setMobileOpen(true)} />
            <GlobalSearch />
            <div className="ml-auto flex items-center gap-1.5">
              <NotificationsBell />
              <UserMenu />
            </div>
          </header>
          <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
            <PlanningBackendSync />
            <div key={pathname} className="animate-page-in">
              {children}
            </div>
            <SignatureMethodNote />
          </main>
          <footer className="no-print border-t border-slate-200 px-4 py-4 text-center text-xs text-slate-500 sm:px-6 lg:px-8">
            Bicol Regional Hospital and Medical Center · Procurement Management System
          </footer>
        </div>
      </div>
    </div>
  );
}
