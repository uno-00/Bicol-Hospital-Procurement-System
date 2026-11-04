"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { FullPageLoader } from "@/components/access/guards";
import { AccountSelect, type AccountOptionGroup } from "@/components/auth/account-select";
import { LoginHero } from "@/components/auth/login-hero";
import { BrandMark } from "@/components/shell/brand";
import { Button } from "@/components/ui/button";
import { DEMO_PASSWORD } from "@/components/ui/confirm-dialog";
import { Avatar } from "@/components/ui/data-display";
import { Field, Input } from "@/components/ui/form";
import { BACKEND_ON } from "@/config/env";
import { routes } from "@/config/routes";
import { ApiError, apiGet, apiPost, errorMessage } from "@/lib/api/client";
import { roleByCode, SCOPE_LABELS } from "@/mock/access/roles";
import { officeName, USERS } from "@/mock/people";
import { loadServerAccount, loadServerPermissions, signInAs, useSession } from "@/mock/session";
import type { DemoUser } from "@/mock/types";

const ACCOUNT_GROUPS: Array<{ title: string; userIds: string[] }> = [
  { title: "Full access", userIds: ["u-solano"] },
  { title: "Requesting offices", userIds: ["u-villanueva", "u-morales", "u-umali", "u-castillo", "u-banez"] },
  { title: "Planning & budget", userIds: ["u-mercado", "u-ramos", "u-aquino"] },
  { title: "Procurement & BAC", userIds: ["u-deguzman", "u-bautista", "u-navarro", "u-reyes", "u-salvador", "u-mendoza", "u-villareal"] },
  { title: "Leadership & oversight", userIds: ["u-lim", "u-cruz", "u-tan", "u-dizon"] },
];

/** Addresses from the original backend seed (project README), still accepted. */
const LEGACY_EMAILS: Record<string, string> = {
  "superadmin@bpms.local": "c.solano@bpms.local",
  "admin@bpms.local": "k.dizon@bpms.local",
  "planner@bpms.local": "l.mercado@bpms.local",
  "planningreviewer@bpms.local": "l.mercado@bpms.local",
  "proponent@bpms.local": "a.villanueva@bpms.local",
  "divisionhead@bpms.local": "r.castillo@bpms.local",
};

function findUser(email: string): DemoUser | undefined {
  const normalized = email.trim().toLowerCase();
  const target = LEGACY_EMAILS[normalized] ?? normalized;

  return USERS.find((candidate) => candidate.email.toLowerCase() === target);
}

function roleOf(user: DemoUser) {
  return roleByCode(user.roleCodes[0]);
}

/** Role accounts for the dropdown, grouped by area of work. */
const ACCOUNT_OPTIONS: AccountOptionGroup[] = ACCOUNT_GROUPS.map((group) => ({
  label: group.title,
  options: group.userIds
    .map((userId) => USERS.find((candidate) => candidate.id === userId))
    .filter((user): user is DemoUser => user !== undefined)
    .map((user) => ({ value: user.id, label: `${user.name} — ${roleOf(user)?.name ?? ""}` })),
}));

/** Staff sign-in — served at "/" and "/login". `next` is already a safe internal path. */
export function StaffLogin({ next, heroIndex }: { next: string; heroIndex: number }) {
  const { status } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accountId, setAccountId] = useState("");

  useEffect(() => {
    if (status === "signed_in") {
      window.location.replace(next);
    }
  }, [status, next]);

  function selectAccount(userId: string) {
    setAccountId(userId);

    const user = USERS.find((candidate) => candidate.id === userId);

    if (user) {
      setEmail(user.email);
      setPassword(DEMO_PASSWORD);
      setError(null);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    if (email.trim() === "" || password === "") {
      setError("Enter your email address and password.");
      return;
    }

    let user: { id: string; status?: string } | undefined = findUser(email);

    if (BACKEND_ON) {
      // The backend checks the password and starts the server session.
      try {
        await apiPost("/auth/login", { email: email.trim(), password });
      } catch (failure) {
        setError(failure instanceof ApiError && failure.status === 422 ? "The email address or password is incorrect." : errorMessage(failure));
        return;
      }

      if (!user) {
        // An account an administrator created on the server: its profile comes from the server.
        const serverId = await loadServerAccount();

        if (!serverId) {
          setError("This account has no office or role the screens recognise yet. Ask the system administrator.");
          return;
        }

        user = { id: serverId };
      }

      // The buttons follow what the server allows this account.
      await loadServerPermissions(user.id);

      // A one-time password from an administrator is changed before anything else.
      const me = await apiGet<{ user?: { must_change_password?: boolean } }>("/auth/me").catch(() => null);

      if (me?.user?.must_change_password) {
        setError(null);
        signInAs(user.id);
        window.location.assign(routes.accountPassword);
        return;
      }
    } else if (!user || user.status !== "active" || password.trim() !== DEMO_PASSWORD) {
      setError("The email address or password is incorrect.");
      return;
    }

    setError(null);
    signInAs(user!.id);
    window.location.assign(next);
  }

  if (status === "signed_in") {
    return <FullPageLoader label="Signing you in…" />;
  }

  const selected = findUser(email);
  const chosen = USERS.find((candidate) => candidate.id === accountId);
  const chosenRole = chosen ? roleOf(chosen) : undefined;

  return (
    <div className="min-h-screen bg-[#f4f7f8] lg:grid lg:grid-cols-[minmax(0,11fr)_minmax(0,9fr)]">
      <LoginHero heroIndex={heroIndex} />

      <main className="relative flex flex-col px-4 py-10 sm:px-8 lg:col-start-2 lg:min-h-screen lg:justify-center lg:px-12 xl:px-16">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(34,162,143,0.08),transparent_50%)]" aria-hidden />

        <div className="relative mx-auto w-full max-w-md animate-page-in">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_24px_48px_-28px_rgba(15,23,42,0.18)] sm:p-8">
            <div className="mb-6 hidden lg:block">
              <BrandMark subtitle="Procurement Management System" />
            </div>

            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Sign in to BPMS</h2>
            <p className="mt-1 text-sm text-slate-500">Use your hospital account to access planning, procurement and budget workflows.</p>

            <form onSubmit={(event) => void handleSubmit(event)} className="mt-7 space-y-5" noValidate>
              {error ? (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
                  {error}
                </p>
              ) : null}
              <Field label="Email address" htmlFor="email">
                <Input
                  id="email"
                  type="email"
                  autoComplete="username"
                  autoFocus
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setError(null);
                  }}
                  placeholder="name@bpms.local"
                />
              </Field>
              <Field label="Password" htmlFor="password">
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setError(null);
                    }}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute inset-y-0 right-2 flex items-center px-1 text-slate-400 hover:text-slate-700"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </Field>
              <Button type="submit" size="lg" className="w-full" iconRight={ArrowRight}>
                {selected ? `Sign in as ${selected.name}` : "Sign in"}
              </Button>
              {BACKEND_ON ? (
                <p className="text-center text-sm">
                  <Link href={routes.staffForgotPassword} className="font-medium text-teal-700 underline-offset-4 hover:underline">
                    Forgot your password?
                  </Link>
                </p>
              ) : null}
            </form>

            <div className="my-7 flex items-center gap-3" aria-hidden>
              <span className="h-px flex-1 bg-slate-200" />
              <span className="text-xs font-medium text-slate-400">or</span>
              <span className="h-px flex-1 bg-slate-200" />
            </div>

            <section aria-labelledby="role-account-heading">
              <h3 id="role-account-heading" className="text-sm font-semibold text-slate-900">
                Sign in with a role account
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Choose an account to fill in the form, then press Sign in. Password:{" "}
                <code className="rounded bg-slate-100 px-1 py-0.5 text-slate-700">{DEMO_PASSWORD}</code>
              </p>
              <div className="mt-3">
                <label htmlFor="role-account" className="sr-only">
                  Role account
                </label>
                <AccountSelect id="role-account" groups={ACCOUNT_OPTIONS} placeholder="Choose an account…" onChange={selectAccount} />
              </div>
              <div aria-live="polite" aria-atomic="true">
                {chosen ? (
                  <div className="mt-3 flex animate-fade-in items-start gap-3 rounded-xl border border-brand-100 bg-brand-50/40 p-3">
                    <Avatar name={chosen.name} size="md" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900">{chosen.name}</p>
                      <p className="text-xs text-slate-500">
                        {chosenRole?.name} · {officeName(chosen.officeId, true)} · {SCOPE_LABELS[chosen.scope]}
                      </p>
                      {chosenRole ? <p className="mt-1.5 line-clamp-2 text-xs text-slate-600">{chosenRole.description}</p> : null}
                    </div>
                  </div>
                ) : null}
              </div>
            </section>
          </div>

          <div className="mt-8 space-y-2 px-1 text-center text-sm text-slate-500">
            <p>
              Are you a supplier?{" "}
              <Link href={routes.portalLogin} className="text-link">
                Go to the supplier portal
              </Link>
            </p>
            <p>
              Looking for bid opportunities?{" "}
              <Link href={routes.publicOpportunities} className="text-link">
                Browse published opportunities
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
