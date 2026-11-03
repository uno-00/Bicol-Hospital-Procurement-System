"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { UserPlus } from "lucide-react";
import { Alert } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, Input, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { routes } from "@/config/routes";
import { assignAccountRole, createAccount, IDENTITY_FROM_API, updateAccount } from "@/lib/api/admin-sync";
import { formatDate } from "@/lib/format";
import { allRoles, roleByCode, SCOPE_LABELS } from "@/mock/access/roles";
import { newId, nowIso, recordAudit } from "@/mock/actions";
import { DEMO_TODAY } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import type { NotificationDelivery, RoleAssignment, UserAccount } from "@/mock/modules/admin/types";
import { OFFICES, officeName } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import type { HistoryEntry, ScopeType } from "@/mock/types";
import { isIsoDate } from "../lib";
import { addAdminRecord, updateAdminRecord } from "../store";

interface FormState {
  name: string;
  position: string;
  email: string;
  number: string;
  phone: string;
  officeId: string;
  scope: ScopeType;
  roleCode: string;
  effectiveFrom: string;
  basis: string;
}

type Errors = Partial<Record<keyof FormState, string>>;

const SCOPE_OPTIONS = (Object.keys(SCOPE_LABELS) as ScopeType[]).map((value) => ({ value, label: SCOPE_LABELS[value] }));

const OFFICE_OPTIONS = OFFICES.map((office) => ({ value: office.id, label: office.name }));

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const EMPLOYEE_PATTERN = /^[A-Z]{2,6}-\d{4}-\d{3,4}$/;
const PHONE_PATTERN = /^\+?[\d\s-]{7,20}$/;

function validate(form: FormState, accounts: UserAccount[], mode: "create" | "edit", accountId?: string): Errors {
  const errors: Errors = {};
  const others = accounts.filter((account) => account.id !== accountId);

  if (form.name.trim().length < 3) errors.name = "Enter the person’s full name.";
  if (form.position.trim().length < 3) errors.position = "Enter the position title.";

  if (!EMAIL_PATTERN.test(form.email.trim())) {
    errors.email = "Enter a valid email address, e.g. name@bpms.local.";
  } else if (others.some((account) => account.email.toLowerCase() === form.email.trim().toLowerCase())) {
    errors.email = "Another account already uses this email address.";
  }

  if (mode === "create") {
    if (!EMPLOYEE_PATTERN.test(form.number.trim())) {
      errors.number = "Use the employee number format, e.g. BRHMC-2026-0940.";
    } else if (others.some((account) => account.number === form.number.trim())) {
      errors.number = "Another account already has this employee number.";
    }
  }

  if (form.phone.trim() !== "" && !PHONE_PATTERN.test(form.phone.trim())) errors.phone = "Enter a phone number such as +63 917 555 0100.";
  if (!form.officeId) errors.officeId = "Choose the office the person belongs to.";

  if (mode === "create" && form.roleCode) {
    if (!isIsoDate(form.effectiveFrom)) {
      errors.effectiveFrom = "Enter a valid date.";
    } else if (form.effectiveFrom < DEMO_TODAY) {
      errors.effectiveFrom = "Role assignments cannot be backdated — use today or a later date.";
    }

    if (form.basis.trim().length < 5) errors.basis = "Record the appointment or designation the role rests on.";
  }

  return errors;
}

function initialState(account?: UserAccount): FormState {
  return {
    name: account?.name ?? "",
    position: account?.position ?? "",
    email: account?.email ?? "",
    number: account?.number ?? "",
    phone: account?.phone ?? "",
    officeId: account?.officeId ?? "",
    scope: account?.scope ?? "own_office",
    roleCode: "",
    effectiveFrom: DEMO_TODAY,
    basis: "",
  };
}

export interface UserFormModalProps {
  open: boolean;
  onClose: () => void;
  mode: "create" | "edit";
  account?: UserAccount;
}

/** Create or edit a staff account. Mounted fresh on every open so fields reset. */
export function UserFormModal(props: UserFormModalProps) {
  if (!props.open) {
    return null;
  }

  return <UserFormBody {...props} />;
}

function UserFormBody({ onClose, mode, account }: UserFormModalProps) {
  const router = useRouter();
  const toast = useToast();
  const { user, can } = useSession();
  const accounts = useCollection<UserAccount>("userAccounts");
  const [form, setForm] = useState<FormState>(() => initialState(account));
  const [errors, setErrors] = useState<Errors>({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  /** The one-time password of an account just created on the server, shown once. */
  const [issued, setIssued] = useState<{ email: string; name: string; password: string } | null>(null);

  if (!user) {
    return null;
  }

  const actor = actorOf(user);
  const canAssignScope = can("identity.scope.assign");
  const canAssignRole = can("identity.role.assign");
  const role = form.roleCode ? roleByCode(form.roleCode) : undefined;

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  /** Connected mode: the server creates the account (and assigns the role), and returns a one-time password. */
  async function createOnServer(): Promise<string | void> {
    const email = form.email.trim();
    const name = form.name.trim();
    const created = await createAccount({ name, email, officeId: form.officeId, scope: canAssignScope ? form.scope : "own_office", number: form.number.trim(), position: form.position.trim(), phone: form.phone.trim() });

    if (!created.ok) return created.error;

    if (role) {
      const assigned = await assignAccountRole(created.value.email, role.code, form.effectiveFrom, null, form.basis.trim());

      if (!assigned.ok) {
        toast.error("Account created, role not assigned", assigned.error);
      }
    }

    setIssued({ email: created.value.email, name, password: created.value.temporaryPassword });
  }

  function create() {
    if (!user) return;

    if (IDENTITY_FROM_API) {
      void createOnServer().then((error) => {
        if (error) toast.error("Account not created", error);
      });
      return;
    }

    const at = nowIso();
    const id = newId("u");
    const email = form.email.trim();
    const name = form.name.trim();
    const assignments: RoleAssignment[] = role
      ? [
          {
            id: newId("ras"),
            roleCode: role.code,
            effectiveFrom: form.effectiveFrom,
            effectiveTo: null,
            basis: form.basis.trim(),
            assignedById: user.id,
            assignedByName: user.name,
            assignedAt: at,
          },
        ]
      : [];
    const history: HistoryEntry[] = [
      { id: newId("his"), at, actorId: user.id, actorName: user.name, actorRole: user.primaryRole.name, action: "Account created", note: `Invitation sent to ${email}.` },
      ...(role
        ? [
            {
              id: newId("his"),
              at,
              actorId: user.id,
              actorName: user.name,
              actorRole: user.primaryRole.name,
              action: `Role assigned: ${role.name}`,
              note: `Effective from ${formatDate(form.effectiveFrom)} — ${form.basis.trim()}`,
            },
          ]
        : []),
    ];

    const record: UserAccount = {
      id,
      status: "invited",
      officeId: form.officeId,
      number: form.number.trim(),
      name,
      position: form.position.trim(),
      email,
      phone: form.phone.trim(),
      scope: canAssignScope ? form.scope : "own_office",
      roleAssignments: assignments,
      signIns: [],
      lastSignInAt: null,
      invitedAt: at,
      isDemoAccount: false,
      history,
      createdAt: at,
      updatedAt: at,
    };

    addAdminRecord("userAccounts", record, actor, `Created the account of ${name} (${record.position}) and sent the invitation`);

    if (role) {
      recordAudit(actor, "identity.role.assigned", "userAccounts", id, `Assigned ${role.name} to ${name} effective ${formatDate(form.effectiveFrom)} (step-up confirmed)`);
    }

    const invitation: NotificationDelivery = {
      id: newId("dlv"),
      status: "queued",
      officeId: null,
      eventType: "identity.account_invitation",
      subject: "Invitation to the BRHMC Procurement Management System",
      moduleLabel: "Administration",
      recipientName: name,
      recipientUserId: id,
      address: email,
      channel: "email",
      queuedAt: at,
      lastAttemptAt: null,
      attempts: [],
      history: [],
      createdAt: at,
      updatedAt: at,
    };

    addAdminRecord("notificationDeliveries", invitation, actor, `Queued the invitation email to ${email}`);
    toast.success("Account created", `${name} will receive an invitation at ${email}.`);
    onClose();
    router.push(routes.adminUser(id));
  }

  async function saveEditOnServer(current: UserAccount): Promise<void> {
    if (form.email.trim() !== current.email) {
      setErrors((errors) => ({ ...errors, email: "The email of an existing account cannot be changed. Create a new account instead." }));
      return;
    }

    const outcome = await updateAccount(current, {
      name: form.name.trim(),
      position: form.position.trim(),
      phone: form.phone.trim(),
      number: form.number.trim(),
      ...(form.officeId !== current.officeId ? { officeId: form.officeId } : {}),
      ...(canAssignScope && form.scope !== current.scope ? { scope: form.scope, officeId: form.officeId } : {}),
    });

    if (!outcome.ok) {
      toast.error("Account not updated", outcome.error);
      return;
    }

    toast.success("Account updated", "The changes are recorded in the audit trail.");
    onClose();
  }

  function saveEdit() {
    if (!account) return;

    if (IDENTITY_FROM_API) {
      void saveEditOnServer(account);
      return;
    }

    const changes: string[] = [];
    const patch: Partial<UserAccount> = {};

    if (form.name.trim() !== account.name) {
      changes.push(`name “${account.name}” → “${form.name.trim()}”`);
      patch.name = form.name.trim();
    }

    if (form.position.trim() !== account.position) {
      changes.push(`position “${account.position}” → “${form.position.trim()}”`);
      patch.position = form.position.trim();
    }

    if (form.email.trim() !== account.email) {
      changes.push(`email ${account.email} → ${form.email.trim()}`);
      patch.email = form.email.trim();
    }

    if (form.phone.trim() !== account.phone) {
      changes.push("phone number");
      patch.phone = form.phone.trim();
    }

    if (form.officeId !== account.officeId) {
      changes.push(`office ${officeName(account.officeId, true)} → ${officeName(form.officeId, true)}`);
      patch.officeId = form.officeId;
    }

    if (canAssignScope && form.scope !== account.scope) {
      changes.push(`scope ${SCOPE_LABELS[account.scope]} → ${SCOPE_LABELS[form.scope]}`);
      patch.scope = form.scope;
    }

    if (changes.length === 0) {
      toast.info("Nothing to save", "No details were changed.");
      onClose();
      return;
    }

    updateAdminRecord<UserAccount>("userAccounts", account.id, patch, actor, `Updated the account of ${account.name}: ${changes.join("; ")}`, {
      historyAction: `Account details updated (${changes.map((change) => change.split(" ")[0]).join(", ")})`,
      auditAction: patch.scope ? "identity.scope.assigned" : "identity.user.updated",
    });
    toast.success("Account updated", changes.length === 1 ? "1 detail changed." : `${changes.length} details changed.`);
    onClose();
  }

  function submit() {
    const found = validate(form, accounts, mode, account?.id);
    const clean = Object.fromEntries(Object.entries(found).filter(([, value]) => value)) as Errors;

    setErrors(clean);

    if (Object.keys(clean).length > 0) {
      return;
    }

    if (mode === "edit") {
      saveEdit();
    } else if (role) {
      setConfirmOpen(true);
    } else {
      create();
    }
  }

  if (issued) {
    return (
      <Modal
        open
        onClose={onClose}
        title="Account created"
        description="Give the person this one-time password in person or through a channel only they can read. It is shown only now; BPMS keeps only a protected copy."
        footer={
          <Button
            onClick={() => {
              onClose();
              router.push(routes.adminUser(issued.email));
            }}
          >
            Done
          </Button>
        }
      >
        <dl className="grid grid-cols-[8rem_1fr] gap-y-2 text-sm">
          <dt className="text-slate-500">Name</dt>
          <dd className="font-medium text-slate-800">{issued.name}</dd>
          <dt className="text-slate-500">Sign-in email</dt>
          <dd className="text-slate-800">{issued.email}</dd>
          <dt className="text-slate-500">Password</dt>
          <dd className="font-mono text-base tracking-wide text-slate-900">{issued.password}</dd>
        </dl>
      </Modal>
    );
  }

  return (
    <>
      <Modal
        open
        onClose={onClose}
        size="lg"
        title={mode === "create" ? "New user account" : `Edit ${account?.name ?? "account"}`}
        description={
          mode === "create"
            ? IDENTITY_FROM_API
              ? "BPMS creates the account with a one-time password to hand to the person. Roles are permission bundles; office scope is stored per person."
              : "The person receives an invitation and sets their password at first sign-in. Roles are permission bundles; office scope is stored per person."
            : "Changes are recorded in the account history and the audit trail."
        }
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button icon={mode === "create" ? UserPlus : undefined} onClick={submit}>
              {mode === "create" ? "Create account" : "Save changes"}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" htmlFor="user-name" required error={errors.name}>
              <Input id="user-name" value={form.name} invalid={Boolean(errors.name)} onChange={(event) => set("name", event.target.value)} placeholder="e.g. Ma. Cristina Oliva, RN" />
            </Field>
            <Field label="Position title" htmlFor="user-position" required error={errors.position}>
              <Input id="user-position" value={form.position} invalid={Boolean(errors.position)} onChange={(event) => set("position", event.target.value)} placeholder="e.g. Nurse III" />
            </Field>
            <Field label="Email address" htmlFor="user-email" required error={errors.email}>
              <Input id="user-email" type="email" value={form.email} invalid={Boolean(errors.email)} onChange={(event) => set("email", event.target.value)} placeholder="name@bpms.local" />
            </Field>
            <Field label="Employee number" htmlFor="user-number" required={mode === "create"} error={errors.number} hint={mode === "edit" ? "Fixed once the account exists." : undefined}>
              <Input
                id="user-number"
                value={form.number}
                disabled={mode === "edit"}
                invalid={Boolean(errors.number)}
                onChange={(event) => set("number", event.target.value.toUpperCase())}
                placeholder="BRHMC-2026-0940"
              />
            </Field>
            <Field label="Mobile number" htmlFor="user-phone" error={errors.phone}>
              <Input id="user-phone" value={form.phone} invalid={Boolean(errors.phone)} onChange={(event) => set("phone", event.target.value)} placeholder="+63 917 555 0100" />
            </Field>
            <Field label="Office" htmlFor="user-office" required error={errors.officeId}>
              <Select id="user-office" value={form.officeId} invalid={Boolean(errors.officeId)} onChange={(event) => set("officeId", event.target.value)} options={OFFICE_OPTIONS} placeholder="Choose an office" />
            </Field>
            <Field
              label="Office scope"
              htmlFor="user-scope"
              className="sm:col-span-2"
              hint={
                canAssignScope
                  ? "Which records the person may see and act on. Agency-wide access must be granted explicitly — it is never implied by a job title (docs/10 §2)."
                  : "Changing scope needs the permission “Assign office scope to a user”."
              }
            >
              <Select id="user-scope" value={form.scope} disabled={!canAssignScope} onChange={(event) => set("scope", event.target.value as ScopeType)} options={SCOPE_OPTIONS} />
            </Field>
          </div>

          {mode === "create" ? (
            <div className="rounded-lg border border-slate-200 p-4">
              <p className="text-sm font-semibold text-slate-900">Initial role (optional)</p>
              <p className="mt-0.5 text-xs text-slate-500">Assigning a role is a high-risk action: you will be asked to re-enter your password.</p>
              {canAssignRole ? (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Field label="Role" htmlFor="user-role" className="sm:col-span-2">
                    <Select
                      id="user-role"
                      value={form.roleCode}
                      onChange={(event) => set("roleCode", event.target.value)}
                      options={allRoles().map((item) => ({ value: item.code, label: item.name }))}
                      placeholder="No role yet — assign later"
                    />
                  </Field>
                  {role ? (
                    <>
                      <Field label="Effective from" htmlFor="user-role-from" required error={errors.effectiveFrom}>
                        <Input id="user-role-from" type="date" value={form.effectiveFrom} min={DEMO_TODAY} invalid={Boolean(errors.effectiveFrom)} onChange={(event) => set("effectiveFrom", event.target.value)} />
                      </Field>
                      <Field label="Basis (appointment or designation)" htmlFor="user-role-basis" required error={errors.basis}>
                        <Input id="user-role-basis" value={form.basis} invalid={Boolean(errors.basis)} onChange={(event) => set("basis", event.target.value)} placeholder="e.g. Hospital Order No. 2026-071" />
                      </Field>
                      {role.scope !== form.scope ? (
                        <Alert tone="warning" className="sm:col-span-2">
                          {role.name} is normally used with the scope “{SCOPE_LABELS[role.scope]}”, but this account is set to “{SCOPE_LABELS[form.scope]}”. Scope is stored per person — adjust it above if needed.
                        </Alert>
                      ) : null}
                    </>
                  ) : null}
                </div>
              ) : (
                <p className="mt-3 text-sm text-slate-600">Your role cannot assign roles. Another administrator can add one after the account is created.</p>
              )}
            </div>
          ) : null}
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Create the account and assign the role?"
        confirmLabel="Create account"
        stepUp
        message={
          <p>
            <span className="font-medium text-slate-800">{form.name.trim()}</span> will be invited at {form.email.trim()} and given the role{" "}
            <span className="font-medium text-slate-800">{role?.name}</span> from {formatDate(form.effectiveFrom)}.
          </p>
        }
        onConfirm={() => (IDENTITY_FROM_API ? createOnServer() : create())}
      />
    </>
  );
}
