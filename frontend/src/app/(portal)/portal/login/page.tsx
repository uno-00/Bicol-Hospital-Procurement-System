"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, BadgeCheck, Building2, Check, FileSearch, LockKeyhole, Receipt } from "lucide-react";
import { FullPageLoader } from "@/components/access/guards";
import { BrandMark } from "@/components/shell/brand";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DEMO_PASSWORD } from "@/components/ui/confirm-dialog";
import { Field, Input } from "@/components/ui/form";
import { routes, safeInternalPath } from "@/config/routes";
import { cn } from "@/lib/cn";
import { SUPPLIER_ACCOUNTS, supplierById } from "@/mock/directory";
import { supplierSignIn, useSupplierSession } from "@/mock/supplier-session";
import type { SupplierAccountDemo, Tone } from "@/mock/types";

const BENEFITS = [
  { icon: FileSearch, title: "Find opportunities", body: "Search published bid opportunities and download bidding documents." },
  { icon: LockKeyhole, title: "Submit sealed bids", body: "Your bid stays encrypted and unreadable until the authorised opening." },
  { icon: Receipt, title: "Get instant receipts", body: "Every submission is time-stamped with a verifiable receipt." },
  { icon: BadgeCheck, title: "Keep documents current", body: "Upload eligibility documents once and get reminders before they expire." },
];

const STATUS: Record<string, { label: string; tone: Tone }> = {
  approved: { label: "Approved", tone: "success" },
  pending: { label: "Pending review", tone: "info" },
  returned: { label: "Returned", tone: "warning" },
  suspended: { label: "Suspended", tone: "danger" },
  blacklisted: { label: "Blacklisted", tone: "danger" },
  rejected: { label: "Rejected", tone: "danger" },
};

function PortalLoginContent() {
  const router = useRouter();
  const params = useSearchParams();
  const requested = safeInternalPath(params.get("next"), routes.portal);
  const next = requested.startsWith("/portal") ? requested : routes.portal;
  const { status } = useSupplierSession();
  const formRef = useRef<HTMLFormElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status === "signed_in") {
      router.replace(next);
    }
  }, [status, router, next]);

  function fill(account: SupplierAccountDemo) {
    setEmail(account.email);
    setPassword(DEMO_PASSWORD);
    setError(null);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    formRef.current?.querySelector<HTMLButtonElement>("button[type=submit]")?.focus({ preventScroll: true });
  }

  function submit(event: FormEvent) {
    event.preventDefault();

    if (email.trim() === "" || password === "") {
      setError("Enter your company email address and password.");
      return;
    }

    const account = SUPPLIER_ACCOUNTS.find((candidate) => candidate.email.toLowerCase() === email.trim().toLowerCase());

    if (!account || password !== DEMO_PASSWORD) {
      setError("The email address or password is incorrect.");
      return;
    }

    supplierSignIn(account.id);
    router.replace(next);
  }

  if (status === "signed_in") {
    return <FullPageLoader label="Signing you in…" />;
  }

  const selectedEmail = email.trim().toLowerCase();

  return (
    <div className="flex min-h-screen flex-col bg-[#f6f8fa]">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <BrandMark subtitle="Supplier Portal" />
          <Link href={routes.publicOpportunities} className="text-sm font-medium text-slate-600 hover:text-slate-900">
            Browse opportunities
          </Link>
        </div>
      </header>
      <main className="mx-auto grid w-full max-w-6xl flex-1 items-start gap-10 px-4 py-12 sm:px-6 lg:grid-cols-2">
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-8">
            <span className="flex size-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <Building2 className="size-6" aria-hidden />
            </span>
            <h1 className="mt-4 text-2xl font-semibold tracking-tight text-slate-900">Supplier sign in</h1>
            <p className="mt-1 text-sm text-slate-500">Supplier accounts are separate from hospital staff accounts.</p>
            <form ref={formRef} onSubmit={submit} className="mt-6 space-y-4" noValidate>
              {error ? (
                <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
                  {error}
                </p>
              ) : null}
              <Field label="Company email" htmlFor="supplier-email">
                <Input
                  id="supplier-email"
                  type="email"
                  autoComplete="username"
                  autoFocus
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setError(null);
                  }}
                  placeholder="bids@company.com"
                />
              </Field>
              <Field label="Password" htmlFor="supplier-password">
                <Input
                  id="supplier-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setError(null);
                  }}
                />
              </Field>
              <Button type="submit" size="lg" className="w-full" iconRight={ArrowRight}>
                Sign in
              </Button>
            </form>
            <div className="mt-6 space-y-2 border-t border-slate-100 pt-5 text-sm text-slate-600">
              <p>
                New supplier?{" "}
                <Link href={routes.portalRegister} className="font-medium text-brand-700 hover:underline">
                  Register your company
                </Link>
              </p>
              <p>
                Hospital staff?{" "}
                <Link href={routes.home} className="font-medium text-brand-700 hover:underline">
                  Staff sign in
                </Link>
              </p>
            </div>
          </section>

          <section aria-labelledby="supplier-accounts-heading">
            <h2 id="supplier-accounts-heading" className="text-sm font-semibold text-slate-900">
              Supplier accounts
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">Select a company to fill in the sign-in form. Each registration status shows what that supplier can do.</p>
            <div className="mt-3 grid gap-2">
              {SUPPLIER_ACCOUNTS.map((account) => {
                const supplier = supplierById(account.supplierId);
                const status = STATUS[supplier?.status ?? "approved"];
                const selected = selectedEmail === account.email.toLowerCase();

                return (
                  <button
                    key={account.id}
                    type="button"
                    onClick={() => fill(account)}
                    aria-pressed={selected}
                    className={cn(
                      "flex items-center gap-3 rounded-xl border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50",
                      selected ? "border-brand-500 bg-brand-50 ring-1 ring-brand-500" : "border-slate-200 bg-white hover:border-brand-300 hover:bg-brand-50/40",
                    )}
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                      <Building2 className="size-5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-900">{supplier?.name}</span>
                      <span className="block truncate text-xs text-slate-500">
                        {account.name} · {supplier?.category}
                      </span>
                    </span>
                    <StatusBadge label={status.label} tone={status.tone} />
                    {selected ? <Check className="size-4 shrink-0 text-brand-600" aria-hidden /> : null}
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        <section className="hidden lg:sticky lg:top-12 lg:block">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Do business with BRHMC</h2>
          <p className="mt-2 text-slate-600">Participate in Bicol Regional Hospital and Medical Center procurement opportunities online — transparently and securely.</p>
          <ul className="mt-8 space-y-5">
            {BENEFITS.map((benefit) => {
              const Icon = benefit.icon;

              return (
                <li key={benefit.title} className="flex gap-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-white text-brand-600 shadow-card ring-1 ring-slate-200">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">{benefit.title}</span>
                    <span className="block text-sm text-slate-600">{benefit.body}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      </main>
    </div>
  );
}

export default function PortalLoginPage() {
  return (
    <Suspense fallback={null}>
      <PortalLoginContent />
    </Suspense>
  );
}
