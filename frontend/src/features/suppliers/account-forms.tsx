"use client";

import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight, CircleCheck } from "lucide-react";
import { BrandMark } from "@/components/shell/brand";
import { Button, LinkButton } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { routes } from "@/config/routes";
import { requestPasswordReset, resetSupplierPassword, verifySupplierEmail } from "@/lib/api/portal-sync";

/**
 * Supplier account pages that work without a session: email verification and
 * password reset. The codes come by email from the backend; the backend
 * answers a reset request the same way whether or not the email is registered.
 */

const MIN_PASSWORD = 12;

function Frame({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-[#f6f8fa]">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href={routes.portalLogin}>
            <BrandMark subtitle="Supplier Portal" />
          </Link>
          <Link href={routes.portalLogin} className="text-sm font-medium text-slate-600 hover:text-slate-900">
            Supplier sign in
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-12">
        <section className="animate-page-in rounded-lg border border-slate-200 bg-white p-6 sm:p-8">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">{title}</h1>
          <p className="mt-1 text-sm text-slate-500">{description}</p>
          <div className="mt-6">{children}</div>
        </section>
      </main>
    </div>
  );
}

function ErrorLine({ message }: { message: string | null }) {
  return message ? (
    <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
      {message}
    </p>
  ) : null;
}

function Done({ message, children }: { message: string; children?: ReactNode }) {
  return (
    <div className="text-center">
      <CircleCheck className="mx-auto size-8 text-brand-600" aria-hidden />
      <p className="mt-3 text-sm text-slate-700">{message}</p>
      <div className="mt-5 flex justify-center">{children ?? <LinkButton href={routes.portalLogin}>Go to supplier sign in</LinkButton>}</div>
    </div>
  );
}

export function VerifyEmailForm({ email }: { email: string | null }) {
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [verified, setVerified] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();

    if (token.trim() === "") {
      setError("Enter the code from the email.");
      return;
    }

    setSaving(true);
    const outcome = await verifySupplierEmail(token.trim());
    setSaving(false);

    if (!outcome.ok) {
      setError(outcome.error);
      return;
    }

    setVerified(true);
  }

  return (
    <Frame title="Verify your email" description={email ? `Enter the code sent to ${email}.` : "Enter the code sent to your company email."}>
      {verified ? (
        <Done message="Your email address is verified. Sign in to upload your documents and submit the registration." />
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <ErrorLine message={error} />
          <Field label="Verification code" htmlFor="verify-token">
            <Input id="verify-token" autoComplete="one-time-code" value={token} onChange={(event) => (setToken(event.target.value), setError(null))} />
          </Field>
          <Button type="submit" className="w-full" iconRight={ArrowRight} loading={saving}>
            Verify email
          </Button>
          <p className="text-center text-xs text-slate-500">No code? Sign in and ask for a new one from your company profile.</p>
        </form>
      )}
    </Frame>
  );
}

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();

    if (email.trim() === "") {
      setError("Enter your company email address.");
      return;
    }

    setSaving(true);
    const outcome = await requestPasswordReset(email.trim());
    setSaving(false);

    if (!outcome.ok) {
      setError(outcome.error);
      return;
    }

    setSent(true);
  }

  return (
    <Frame title="Reset your password" description="We email a reset code to the address registered for your company.">
      {sent ? (
        <Done message="If the email is registered, a reset code has been sent. It expires in one hour.">
          <LinkButton href={routes.portalResetPassword}>Enter the reset code</LinkButton>
        </Done>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <ErrorLine message={error} />
          <Field label="Company email" htmlFor="forgot-email">
            <Input id="forgot-email" type="email" autoComplete="username" value={email} onChange={(event) => (setEmail(event.target.value), setError(null))} />
          </Field>
          <Button type="submit" className="w-full" iconRight={ArrowRight} loading={saving}>
            Send reset code
          </Button>
        </form>
      )}
    </Frame>
  );
}

export function ResetPasswordForm() {
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [reset, setReset] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();

    if (token.trim() === "") {
      setError("Enter the code from the email.");
      return;
    }

    if (password.length < MIN_PASSWORD) {
      setError(`Use at least ${MIN_PASSWORD} characters.`);
      return;
    }

    if (password !== confirm) {
      setError("The passwords do not match.");
      return;
    }

    setSaving(true);
    const outcome = await resetSupplierPassword(token.trim(), password);
    setSaving(false);

    if (!outcome.ok) {
      setError(outcome.error);
      return;
    }

    setReset(true);
  }

  return (
    <Frame title="Set a new password" description="Enter the reset code from the email and choose a new password.">
      {reset ? (
        <Done message="Your password has been changed. Sign in with the new password." />
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <ErrorLine message={error} />
          <Field label="Reset code" htmlFor="reset-token">
            <Input id="reset-token" autoComplete="one-time-code" value={token} onChange={(event) => (setToken(event.target.value), setError(null))} />
          </Field>
          <Field label="New password" htmlFor="reset-password" hint={`At least ${MIN_PASSWORD} characters.`}>
            <Input id="reset-password" type="password" autoComplete="new-password" value={password} onChange={(event) => (setPassword(event.target.value), setError(null))} />
          </Field>
          <Field label="Confirm new password" htmlFor="reset-confirm">
            <Input id="reset-confirm" type="password" autoComplete="new-password" value={confirm} onChange={(event) => (setConfirm(event.target.value), setError(null))} />
          </Field>
          <Button type="submit" className="w-full" iconRight={ArrowRight} loading={saving}>
            Change password
          </Button>
        </form>
      )}
    </Frame>
  );
}
