"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { useToast } from "@/components/ui/toast";
import { BACKEND_ON } from "@/config/env";
import { routes } from "@/config/routes";
import { apiPost, errorMessage } from "@/lib/api/client";
import { loadServerPermissions, useSession } from "@/mock/session";

/**
 * The signed-in person changes their own password. After an administrator issues a one-time
 * password, the server accepts nothing else until it is changed here.
 */
export default function ChangePasswordPage() {
  const router = useRouter();
  const toast = useToast();
  const { user } = useSession();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (next.length < 12) {
      setError("Choose a new password of at least 12 characters.");
      return;
    }

    if (next !== confirm) {
      setError("The two new passwords do not match.");
      return;
    }

    setBusy(true);

    try {
      await apiPost("/auth/password", { current_password: current, new_password: next });
    } catch (failure) {
      setError(errorMessage(failure));
      setBusy(false);
      return;
    }

    if (user) {
      await loadServerPermissions(user.id);
    }

    toast.success("Password changed", "Use the new password from now on.");
    router.replace(routes.dashboard);
  }

  return (
    <div className="max-w-xl space-y-6">
      <PageHeader title="Change password" description="Your password is yours alone. Never share it, and never use the one-time password an administrator gave you beyond the first sign-in." />
      <Card>
        <div className="space-y-4">
          {!BACKEND_ON ? <Alert tone="info">Passwords are managed on the server; this screen works when BPMS is connected to it.</Alert> : null}
          <Field label="Current password" htmlFor="pw-current" required>
            <Input id="pw-current" type="password" autoComplete="current-password" value={current} onChange={(event) => setCurrent(event.target.value)} />
          </Field>
          <Field label="New password" htmlFor="pw-new" required hint="At least 12 characters.">
            <Input id="pw-new" type="password" autoComplete="new-password" value={next} onChange={(event) => setNext(event.target.value)} />
          </Field>
          <Field label="New password again" htmlFor="pw-confirm" required error={error ?? undefined}>
            <Input id="pw-confirm" type="password" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} />
          </Field>
          <Button icon={KeyRound} disabled={busy || !BACKEND_ON} onClick={() => void submit()}>
            Change password
          </Button>
        </div>
      </Card>
    </div>
  );
}
