"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth/auth-context";

const NAV_ITEMS = [
  { href: "/planning/budget-calls", label: "Budget Calls", permission: "planning.budget_call.view" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { session, logout, hasPermission } = useAuth();

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">
              BRHMC BPMS
            </p>
            <h1 className="text-lg font-semibold">Planning Module</h1>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <span className="text-zinc-600">{session?.user.name}</span>
            <button
              type="button"
              onClick={() => logout()}
              className="rounded-md border border-zinc-300 px-3 py-1.5 hover:bg-zinc-50"
            >
              Log out
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-6xl gap-6 px-4 py-6">
        <aside className="w-52 shrink-0">
          <nav className="space-y-1">
            {NAV_ITEMS.filter((item) => hasPermission(item.permission)).map((item) => {
              const active = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`block rounded-md px-3 py-2 text-sm font-medium ${
                    active
                      ? "bg-teal-700 text-white"
                      : "text-zinc-700 hover:bg-white hover:text-teal-800"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </aside>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
