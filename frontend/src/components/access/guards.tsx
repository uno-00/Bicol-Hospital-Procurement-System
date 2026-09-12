"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Loader2, ShieldX } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { permissionLabel } from "@/mock/access/permission-catalog";
import { useSession } from "@/mock/session";

/** Appears only after 300 ms, so quick loads don't flash a spinner. */
export function FullPageLoader({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex min-h-[60vh] animate-[fade-in_200ms_ease-out_300ms_both] flex-col items-center justify-center gap-3 text-sm text-slate-500" aria-busy="true">
      <Loader2 className="size-6 animate-spin text-brand-600" aria-hidden />
      {label}
    </div>
  );
}

/** Sends signed-out visitors to the sign-in page, then back here afterwards. */
export function RequireSession({ children }: { children: ReactNode }) {
  const { status } = useSession();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === "signed_out") {
      router.replace(`/?next=${encodeURIComponent(pathname)}`);
    }
  }, [status, router, pathname]);

  if (status !== "signed_in") {
    return <FullPageLoader label={status === "signed_out" ? "Redirecting to sign in…" : "Loading…"} />;
  }

  return <>{children}</>;
}

export function AccessDenied({ required = [], title = "You don't have access to this page" }: { required?: string[]; title?: string }) {
  const { user } = useSession();

  return (
    <div className="mx-auto max-w-xl py-16 text-center">
      <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-red-50 text-red-600">
        <ShieldX className="size-7" aria-hidden />
      </span>
      <h1 className="mt-4 text-xl font-semibold text-slate-900">{title}</h1>
      <p className="mt-2 text-sm text-slate-600">
        {user ? (
          <>
            You are signed in as <span className="font-medium text-slate-800">{user.name}</span> ({user.roles.map((role) => role.name).join(", ")}).{" "}
          </>
        ) : null}
        This page needs a permission your role does not include. The system checks this on the server too, so the page cannot be opened another way.
      </p>
      {required.length > 0 ? (
        <div className="mx-auto mt-5 max-w-md rounded-lg border border-slate-200 bg-white p-4 text-left">
          <p className="text-[13px] font-medium text-slate-500">Requires one of</p>
          <ul className="mt-2 space-y-1.5 text-sm">
            {required.map((code) => (
              <li key={code} className="flex flex-col">
                <span className="text-slate-800">{permissionLabel(code)}</span>
                <code className="text-xs text-slate-500">{code}</code>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="mt-5 text-sm text-slate-500">If you need access, ask the System Administrator to review your role.</p>
      <Link href="/dashboard" className={buttonClasses("secondary", "md", "mt-6")}>
        Back to dashboard
      </Link>
    </div>
  );
}

/** Wrap every page: shows AccessDenied when the user lacks all of the permissions. */
export function RequirePermission({ anyOf, children }: { anyOf: string[]; children: ReactNode }) {
  const { status, canAny } = useSession();

  if (status !== "signed_in") {
    return <FullPageLoader />;
  }

  if (!canAny(anyOf)) {
    return <AccessDenied required={anyOf} />;
  }

  return <>{children}</>;
}

/** Render children only when the user holds any of the permissions. */
export function Can({ anyOf, children, fallback = null }: { anyOf: string[]; children: ReactNode; fallback?: ReactNode }) {
  const { canAny } = useSession();

  return <>{canAny(anyOf) ? children : fallback}</>;
}
