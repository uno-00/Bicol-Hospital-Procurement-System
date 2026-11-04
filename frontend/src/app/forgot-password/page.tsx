"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { BACKEND_ON } from "@/config/env";
import { routes } from "@/config/routes";
import { apiPost, errorMessage } from "@/lib/api/client";

/**
 * Staff who forgot their password: a code is emailed to the account's address (one hour, single
 * use), then a new password is set with it. The first step never says whether the email exists.
 */
export default function StaffForgotPasswordPage() {
  const [step, setStep] = useState<"request" | "reset" | "done">("request");
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function request(event: FormEvent) {
    event.preventDefault();

    if (email.trim() === "") {
      setError("Enter your email address.");
      return;
    }

    setBusy(true);

    try {
      await apiPost("/auth/password/forgot", { email: email.trim() });
      setError(null);
      setStep("reset");
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  async function reset(event: FormEvent) {
    event.preventDefault();

    if (token.trim() === "" || password.length < 12 || password !== confirm) {
      setError(token.trim() === "" ? "Enter the code from the email." : password.length < 12 ? "Use at least 12 characters." : "The passwords do not match.");
      return;
    }

    setBusy(true);

    try {
      await apiPost("/auth/password/reset", { token: token.trim(), password });
      setError(null);
      setStep("done");
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Reset your password</h1>
        <p className="mt-1 text-sm text-slate-500">
          {step === "request" ? "We email a reset code to your hospital account's address." : step === "reset" ? "If the email belongs to an active account, a code has been sent. It expires in one hour." : "Your password is changed."}
        </p>

        {error ? (
          <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {error}
          </p>
        ) : null}

        {!BACKEND_ON ? <p className="mt-4 text-sm text-slate-600">Passwords are reset on the server; this page works when BPMS is connected to it.</p> : null}

        {step === "request" && BACKEND_ON ? (
          <form onSubmit={(event) => void request(event)} className="mt-6 space-y-4" noValidate>
            <Field label="Email address" htmlFor="fp-email">
              <Input id="fp-email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@bpms.local" />
            </Field>
            <Button type="submit" className="w-full" iconRight={ArrowRight} loading={busy}>
              Send reset code
            </Button>
          </form>
        ) : null}

        {step === "reset" ? (
          <form onSubmit={(event) => void reset(event)} className="mt-6 space-y-4" noValidate>
            <Field label="Code from the email" htmlFor="fp-token">
              <Input id="fp-token" autoComplete="one-time-code" value={token} onChange={(event) => setToken(event.target.value)} />
            </Field>
            <Field label="New password" htmlFor="fp-new" hint="At least 12 characters.">
              <Input id="fp-new" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
            </Field>
            <Field label="New password again" htmlFor="fp-confirm">
              <Input id="fp-confirm" type="password" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} />
            </Field>
            <Button type="submit" className="w-full" loading={busy}>
              Set new password
            </Button>
          </form>
        ) : null}

        <p className="mt-6 text-sm">
          <Link href={routes.home} className="font-medium text-teal-700 underline-offset-4 hover:underline">
            {step === "done" ? "Sign in with your new password" : "Back to sign in"}
          </Link>
        </p>
      </div>
    </main>
  );
}
