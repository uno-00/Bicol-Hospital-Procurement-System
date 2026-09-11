"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Check, Eye, EyeOff, GitBranch, LockKeyhole, ScrollText, ShieldCheck } from "lucide-react";
import { FullPageLoader } from "@/components/access/guards";
import { BrandMark } from "@/components/shell/brand";
import { Button } from "@/components/ui/button";
import { DEMO_PASSWORD } from "@/components/ui/confirm-dialog";
import { Avatar } from "@/components/ui/data-display";
import { Field, Input } from "@/components/ui/form";
import { routes, safeInternalPath } from "@/config/routes";
import { cn } from "@/lib/cn";
import { ROLES_BY_CODE } from "@/mock/access/roles";
import { officeName, USERS } from "@/mock/people";
import { signInAs, useSession } from "@/mock/session";
import type { DemoUser } from "@/mock/types";

const HIGHLIGHTS = [
  { icon: GitBranch, text: "Every purchase request comes from an approved plan item." },
  { icon: ShieldCheck, text: "You see and act only within your role and office." },
  { icon: LockKeyhole, text: "Sealed bids stay unreadable until the authorised opening." },
  { icon: ScrollText, text: "Every action is recorded permanently for audit." },
];

const ACCOUNT_GROUPS: Array<{ title: string; description: string; userIds: string[] }> = [
  { title: "Requesting offices", description: "Proposals and purchase requests; division endorsement.", userIds: ["u-villanueva", "u-morales", "u-umali", "u-castillo", "u-banez"] },
  { title: "Planning & budget", description: "Budget Call, consolidation, allocations, CAF, payments.", userIds: ["u-mercado", "u-ramos", "u-aquino"] },
  { title: "Procurement & BAC", description: "Postings, bid openings, evaluation, contracts, inspection.", userIds: ["u-deguzman", "u-bautista", "u-navarro", "u-reyes", "u-salvador", "u-mendoza", "u-villareal"] },
  { title: "Leadership & oversight", description: "Approvals, legal review, audit, administration.", userIds: ["u-lim", "u-cruz", "u-tan", "u-dizon"] },
];

/** Addresses from the original backend seed (project README), still accepted. */
const LEGACY_EMAILS: Record<string, string> = {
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

/** Staff sign-in — served at "/" and "/login". */
export function StaffLogin() {
  const searchParams = useSearchParams();
  const next = safeInternalPath(searchParams.get("next"));
  const { status } = useSession();
  const formRef = useRef<HTMLFormElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status === "signed_in") {
      window.location.replace(next);
    }
  }, [status, next]);

  function demoAccountHref(userId: string): string {
    const params = new URLSearchParams({ as: userId });

    if (next !== routes.dashboard) {
      params.set("next", next);
    }

    return `${routes.home}?${params.toString()}`;
  }

  function signInAccount(user: DemoUser, event?: { preventDefault: () => void }) {
    event?.preventDefault();
    setEmail(user.email);
    setPassword(DEMO_PASSWORD);
    setError(null);
    signInAs(user.id);
    window.location.assign(next);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();

    if (email.trim() === "" || password === "") {
      setError("Enter your email address and password.");
      return;
    }

    const user = findUser(email);

    if (!user || user.status !== "active" || password.trim() !== DEMO_PASSWORD) {
      setError("The email address or password is incorrect.");
      return;
    }

    signInAs(user.id);
    window.location.assign(next);
  }

  if (status === "signed_in") {
    return <FullPageLoader label="Signing you in…" />;
  }

  const selected = findUser(email);

  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-brand-700 via-brand-800 to-brand-950 p-10 text-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
        <div className="absolute -bottom-32 -right-32 size-96 rounded-full bg-white/5" aria-hidden />
        <div className="absolute -left-20 top-40 size-72 rounded-full bg-white/5" aria-hidden />
        <BrandMark inverted subtitle="Procurement Management System" />
        <div className="relative mt-auto max-w-md">
          <h1 className="text-3xl font-semibold leading-tight tracking-tight">Procurement you can trace from plan to payment.</h1>
          <p className="mt-3 text-brand-100">Planning, budget, bidding, awards and contracts for Bicol Regional Hospital and Medical Center in one accountable workflow.</p>
          <ul className="mt-8 space-y-4 text-sm">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;

              return (
                <li key={item.text} className="flex items-start gap-3">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/10">
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <span className="pt-1.5 text-brand-50">{item.text}</span>
                </li>
              );
            })}
          </ul>
        </div>
        <p className="relative mt-10 text-xs text-brand-200">Bicol Regional Hospital and Medical Center · Procurement under Republic Act No. 12009</p>
      </aside>

      <main className="flex flex-col px-4 py-12 sm:px-10 lg:px-16">
        <div className="mx-auto w-full max-w-xl">
          <div className="lg:hidden">
            <BrandMark subtitle="Procurement Management System" />
          </div>
          <h2 className="mt-10 text-2xl font-semibold tracking-tight text-slate-900 lg:mt-6">Sign in to BPMS</h2>
          <p className="mt-1 text-sm text-slate-500">Use your hospital account to continue.</p>

          <form ref={formRef} onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
            {error ? (
              <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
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
          </form>

          <section className="mt-12" aria-labelledby="accounts-heading">
            <div className="flex items-center gap-3">
              <span className="h-px flex-1 bg-slate-200" />
              <h3 id="accounts-heading" className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Accounts by role
              </h3>
              <span className="h-px flex-1 bg-slate-200" />
            </div>
            <p className="mt-3 text-center text-xs text-slate-500">
              Click an account to sign in immediately. Every account uses the password{" "}
              <code className="rounded bg-slate-100 px-1 py-0.5 text-slate-700">{DEMO_PASSWORD}</code>.
            </p>

            <div className="mt-6 space-y-6">
              {ACCOUNT_GROUPS.map((group) => (
                <div key={group.title}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <h4 className="text-sm font-semibold text-slate-900">{group.title}</h4>
                    <p className="text-xs text-slate-500">{group.description}</p>
                  </div>
                  <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                    {group.userIds.map((userId) => {
                      const user = USERS.find((candidate) => candidate.id === userId);

                      if (!user) {
                        return null;
                      }

                      const role = ROLES_BY_CODE.get(user.roleCodes[0]);
                      const isSelected = selected?.id === user.id;

                      return (
                        <a
                          key={user.id}
                          href={demoAccountHref(user.id)}
                          onClick={(event) => signInAccount(user, event)}
                          aria-current={isSelected ? "true" : undefined}
                          className={cn(
                            "group flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-left no-underline transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50",
                            isSelected ? "border-brand-500 bg-brand-50 ring-1 ring-brand-500" : "border-slate-200 bg-white hover:border-brand-300 hover:bg-brand-50/40",
                          )}
                        >
                          <Avatar name={user.name} size="md" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-slate-900">{user.name}</span>
                            <span className="block truncate text-xs font-medium text-brand-700">{role?.name}</span>
                            <span className="block truncate text-xs text-slate-500">{officeName(user.officeId, true)}</span>
                          </span>
                          {isSelected ? <Check className="size-4 shrink-0 text-brand-600" aria-hidden /> : null}
                        </a>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <div className="mt-10 space-y-2 border-t border-slate-100 pt-6 text-sm text-slate-500">
            <p>
              Are you a supplier?{" "}
              <Link href={routes.portalLogin} className="font-medium text-brand-700 hover:underline">
                Go to the supplier portal
              </Link>
            </p>
            <p>
              Looking for bid opportunities?{" "}
              <Link href={routes.publicOpportunities} className="font-medium text-brand-700 hover:underline">
                Browse published opportunities
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
