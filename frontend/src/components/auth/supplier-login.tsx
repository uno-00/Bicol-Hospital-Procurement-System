"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { FullPageLoader } from "@/components/access/guards";
import { AccountSelect, type AccountOptionGroup } from "@/components/auth/account-select";
import { BrandMark } from "@/components/shell/brand";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DEMO_PASSWORD } from "@/components/ui/confirm-dialog";
import { Field, Input } from "@/components/ui/form";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { supplierStatusMeta } from "@/features/suppliers/labels";
import { portalSignIn } from "@/lib/api/portal-sync";
import { SUPPLIER_ACCOUNTS, supplierById } from "@/mock/directory";
import { supplierSignIn, useSupplierSession } from "@/mock/supplier-session";

const BENEFITS = [
  { title: "Find opportunities", body: "Search published bid opportunities and download bidding documents." },
  { title: "Submit sealed bids", body: "Your bid stays encrypted and unreadable until the authorised opening." },
  { title: "Keep a receipt for every bid", body: "Every submission is time-stamped with a verifiable receipt." },
  { title: "Keep documents current", body: "Upload eligibility documents once and get reminders before they expire." },
];

/** Dropdown groups in registration-status order, with what each status lets the supplier do. */
const STATUS_GROUPS: Array<{ status: string; group: string; note: string }> = [
  { status: "approved", group: "Approved suppliers", note: "Can join opportunities and submit sealed bids." },
  { status: "pending", group: "Pending review", note: "Can complete the profile and documents; bidding opens once approved." },
  { status: "returned", group: "Returned for correction", note: "Must correct the flagged items and resubmit the registration." },
  { status: "suspended", group: "Suspended", note: "Cannot join opportunities or submit bids while suspended." },
  { status: "blacklisted", group: "Blacklisted", note: "Barred from participating in procurement." },
  { status: "rejected", group: "Rejected", note: "Registration was rejected; the company may apply again." },
];

function supplierOf(accountId: string) {
  const account = SUPPLIER_ACCOUNTS.find((candidate) => candidate.id === accountId);

  return account ? { account, supplier: supplierById(account.supplierId) } : undefined;
}

/** Company names only, so labels fit the closed dropdown; the contact shows in the preview. */
const ACCOUNT_OPTIONS: AccountOptionGroup[] = STATUS_GROUPS.map((group) => ({
  label: group.group,
  options: SUPPLIER_ACCOUNTS.filter((account) => (supplierById(account.supplierId)?.status ?? "approved") === group.status).map((account) => ({
    value: account.id,
    label: supplierById(account.supplierId)?.name ?? account.name,
  })),
})).filter((group) => group.options.length > 0);

/** Supplier sign-in. `next` is a safe /portal path; `account` comes from a submit made before the scripts loaded. */
export function SupplierLogin({ next, account }: { next: string; account: string | null }) {
  const router = useRouter();
  const { status } = useSupplierSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [accountId, setAccountId] = useState("");
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    if (status === "signed_in") {
      router.replace(next);
    }
  }, [status, router, next]);

  // A company chosen and submitted before the page's JavaScript loaded arrives as ?account=<id>.
  useEffect(() => {
    if (account && supplierOf(account)) {
      supplierSignIn(account);
    }
  }, [account]);

  async function submit(event: FormEvent) {
    event.preventDefault();

    if (email.trim() === "" || password === "") {
      setError("Enter your company email address and password.");
      return;
    }

    if (PROCUREMENT_FROM_API) {
      // The backend checks the password and starts the supplier session (separate from staff).
      setSigningIn(true);
      const failure = await portalSignIn(email.trim(), password);
      setSigningIn(false);

      if (failure) {
        setError(failure);
        return;
      }

      router.replace(next);
      return;
    }

    const match = SUPPLIER_ACCOUNTS.find((candidate) => candidate.email.toLowerCase() === email.trim().toLowerCase());

    if (!match || password !== DEMO_PASSWORD) {
      setError("The email address or password is incorrect.");
      return;
    }

    supplierSignIn(match.id);
    router.replace(next);
  }

  function submitAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const id = String(new FormData(event.currentTarget).get("account") ?? "");

    if (supplierOf(id)) {
      setError(null);
      supplierSignIn(id);
      router.replace(next);
    }
  }

  if (status === "signed_in") {
    return <FullPageLoader label="Signing you in…" />;
  }

  const chosen = supplierOf(accountId);
  const chosenStatus = chosen?.supplier ? supplierStatusMeta(chosen.supplier.status) : undefined;
  const chosenNote = STATUS_GROUPS.find((group) => group.status === chosen?.supplier?.status)?.note;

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
        <section className="animate-page-in rounded-lg border border-slate-200 bg-white p-6 sm:p-8">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Supplier sign in</h1>
          <p className="mt-1 text-sm text-slate-500">Supplier accounts are separate from hospital staff accounts.</p>
          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            {error ? (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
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
            <Button type="submit" size="lg" className="w-full" iconRight={ArrowRight} loading={signingIn}>
              Sign in
            </Button>
            {PROCUREMENT_FROM_API ? (
              <p className="text-center text-sm">
                <Link href={routes.portalForgotPassword} className="text-link">
                  Forgot your password?
                </Link>
              </p>
            ) : null}
          </form>

          {/* Supplier accounts are the companies' own; the backend publishes no list of them. */}
          {PROCUREMENT_FROM_API ? null : (
          <>
          <div className="my-6 flex items-center gap-3" aria-hidden>
            <span className="h-px flex-1 bg-slate-200" />
            <span className="text-xs font-medium text-slate-500">or</span>
            <span className="h-px flex-1 bg-slate-200" />
          </div>

          <form method="get" action={routes.portalLogin} onSubmit={submitAccount} aria-labelledby="supplier-account-heading">
            <h2 id="supplier-account-heading" className="text-sm font-semibold text-slate-900">
              Sign in with a supplier account
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">Each registration status shows what that supplier can do in the portal.</p>
            {next !== routes.portal ? <input type="hidden" name="next" value={next} /> : null}
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <div className="min-w-0 flex-1">
                <label htmlFor="supplier-account" className="sr-only">
                  Supplier account
                </label>
                <AccountSelect
                  id="supplier-account"
                  name="account"
                  groups={ACCOUNT_OPTIONS}
                  placeholder="Choose a company…"
                  defaultValue={account && supplierOf(account) ? account : ""}
                  required
                  onChange={setAccountId}
                />
              </div>
              <Button type="submit" variant="secondary" iconRight={ArrowRight}>
                Continue
              </Button>
            </div>
            <div aria-live="polite" aria-atomic="true">
              {chosen && chosenStatus ? (
                <div className="mt-3 flex animate-fade-in flex-col-reverse items-start gap-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3 sm:flex-row sm:justify-between sm:gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900">{chosen.supplier?.name}</p>
                    <p className="text-xs text-slate-500">
                      {chosen.account.name} · {chosen.supplier?.category}
                    </p>
                    {chosenNote ? <p className="mt-1.5 text-xs text-slate-600">{chosenNote}</p> : null}
                  </div>
                  <StatusBadge label={chosenStatus.label} tone={chosenStatus.tone} />
                </div>
              ) : null}
            </div>
          </form>
          </>
          )}

          <div className="mt-6 space-y-2 border-t border-slate-100 pt-5 text-sm text-slate-600">
            <p>
              New supplier?{" "}
              <Link href={routes.portalRegister} className="text-link">
                Register your company
              </Link>
            </p>
            <p>
              Hospital staff?{" "}
              <Link href={routes.home} className="text-link">
                Staff sign in
              </Link>
            </p>
          </div>
        </section>

        <section className="hidden lg:sticky lg:top-12 lg:block">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Do business with BRHMC</h2>
          <p className="mt-2 text-slate-600">Participate in Bicol Regional Hospital and Medical Center procurement opportunities online — transparently and securely.</p>
          <ul className="mt-8 space-y-4 border-l border-slate-200 pl-5">
            {BENEFITS.map((benefit) => (
              <li key={benefit.title}>
                <span className="block text-sm font-semibold text-slate-900">{benefit.title}</span>
                <span className="block text-sm text-slate-600">{benefit.body}</span>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
