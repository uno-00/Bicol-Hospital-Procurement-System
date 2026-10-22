"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CircleCheck, Paperclip } from "lucide-react";
import { MockBadge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DescriptionList, RefCode, Stepper } from "@/components/ui/data-display";
import { Alert } from "@/components/ui/feedback";
import { Checkbox, Field, FileChip, Input, Select, Textarea, type PickedFile } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { registerSupplierAccount } from "@/lib/api/portal-sync";
import { cn } from "@/lib/cn";
import { addNotification, addRecord, newId, nowIso } from "@/mock/actions";
import { DEMO_TODAY } from "@/mock/clock";
import { SUPPLIER_ACCOUNTS } from "@/mock/directory";
import { useCollection } from "@/mock/hooks";
import { requirementsFor, SUPPLIER_CATEGORIES, type DocumentRequirement } from "@/mock/modules/suppliers/rules";
import type { OrganizationType, SupplierDocument, SupplierProfile } from "@/mock/modules/suppliers/types";
import { getMockState } from "@/mock/store";
import { SampleChecklistNote } from "./disclosure";
import { sha256Hex } from "./hash";

const ALL_STEPS = [
  { id: "company", label: "Company" },
  { id: "contact", label: "Contact & account" },
  { id: "documents", label: "Documents" },
  { id: "review", label: "Review & submit" },
];

/** With the backend, documents are uploaded after the email is verified and the supplier signs in. */
const STEPS = PROCUREMENT_FROM_API ? ALL_STEPS.filter((item) => item.id !== "documents") : ALL_STEPS;

/** The backend password rule (SupplierPortalController::register). */
const MIN_PASSWORD = PROCUREMENT_FROM_API ? 12 : 8;

const ORGANIZATION_TYPES: OrganizationType[] = ["Corporation", "Sole proprietorship", "Partnership", "Cooperative"];

const PROVINCES = ["Albay", "Camarines Norte", "Camarines Sur", "Catanduanes", "Masbate", "Sorsogon", "Metro Manila", "Other province"];

interface RegistrationForm {
  name: string;
  tradeName: string;
  organizationType: OrganizationType | "";
  secDtiNo: string;
  tin: string;
  yearEstablished: string;
  philgepsRef: string;
  category: string;
  lineOfBusiness: string;
  address: string;
  city: string;
  province: string;
  contactName: string;
  contactPosition: string;
  email: string;
  phone: string;
  website: string;
  password: string;
  passwordConfirm: string;
  consentPrivacy: boolean;
  consentTruth: boolean;
}

interface DocumentDraft {
  file: PickedFile | null;
  referenceNo: string;
  issuedAt: string;
  expiresAt: string;
}

const EMPTY: RegistrationForm = {
  name: "",
  tradeName: "",
  organizationType: "",
  secDtiNo: "",
  tin: "",
  yearEstablished: "",
  philgepsRef: "",
  category: "",
  lineOfBusiness: "",
  address: "",
  city: "",
  province: "",
  contactName: "",
  contactPosition: "",
  email: "",
  phone: "",
  website: "",
  password: "",
  passwordConfirm: "",
  consentPrivacy: false,
  consentTruth: false,
};

type Errors = Record<string, string>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TIN = /^\d{3}-\d{3}-\d{3}-\d{3}$/;
const PHILGEPS = /^PG-\d{4}-\d{7}$/;

function fileTypeOf(name: string): PickedFile["fileType"] {
  const extension = name.split(".").pop()?.toLowerCase() ?? "";

  if (extension === "docx" || extension === "doc") return "docx";
  if (extension === "xlsx" || extension === "xls") return "xlsx";
  if (extension === "jpg" || extension === "jpeg") return "jpg";
  if (extension === "png") return "png";

  return "pdf";
}

function DocumentRow({
  requirement,
  draft,
  errors,
  onChange,
}: {
  requirement: DocumentRequirement;
  draft: DocumentDraft;
  errors: Errors;
  onChange: (next: DocumentDraft) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const prefix = `doc-${requirement.code}`;

  return (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <p className="text-sm font-semibold text-slate-900">{requirement.label}</p>
          <p className="mt-0.5 text-xs text-slate-500">
            {requirement.description} Validity: {requirement.validity}.
          </p>
        </div>
        {!draft.file ? (
          <Button size="sm" variant="secondary" icon={Paperclip} onClick={() => inputRef.current?.click()}>
            Attach file
          </Button>
        ) : null}
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.jpg,.png"
          className="sr-only"
          aria-label={`Attach ${requirement.label}`}
          onChange={(event) => {
            const picked = event.target.files?.[0];

            if (picked) {
              onChange({ ...draft, file: { name: picked.name, sizeKb: Math.max(1, Math.round(picked.size / 1024)), fileType: fileTypeOf(picked.name) } });
            }

            event.target.value = "";
          }}
        />
      </div>
      {draft.file ? (
        <div className="mt-3 space-y-3">
          <FileChip file={draft.file} onRemove={() => onChange({ file: null, referenceNo: "", issuedAt: "", expiresAt: "" })} />
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Reference no." htmlFor={`${prefix}-ref`} required error={errors[`${prefix}-ref`]}>
              <Input id={`${prefix}-ref`} value={draft.referenceNo} invalid={Boolean(errors[`${prefix}-ref`])} onChange={(event) => onChange({ ...draft, referenceNo: event.target.value })} />
            </Field>
            <Field label="Date issued" htmlFor={`${prefix}-issued`} required error={errors[`${prefix}-issued`]}>
              <Input id={`${prefix}-issued`} type="date" max={DEMO_TODAY} value={draft.issuedAt} invalid={Boolean(errors[`${prefix}-issued`])} onChange={(event) => onChange({ ...draft, issuedAt: event.target.value })} />
            </Field>
            <Field label={requirement.expires ? "Valid until" : "Valid until (if stated)"} htmlFor={`${prefix}-expires`} required={requirement.expires} error={errors[`${prefix}-expires`]}>
              <Input id={`${prefix}-expires`} type="date" min={DEMO_TODAY} value={draft.expiresAt} invalid={Boolean(errors[`${prefix}-expires`])} onChange={(event) => onChange({ ...draft, expiresAt: event.target.value })} />
            </Field>
          </div>
        </div>
      ) : null}
    </li>
  );
}

interface Done {
  number: string;
  name: string;
  email: string;
  uploaded: number;
  required: number;
  /** The backend sent an email verification code; documents follow after sign-in. */
  verify?: boolean;
}

/** Public supplier registration (docs/06 AUTH-03, FR-SUP-002/003). Creates a pending registration for the BAC Secretariat. */
export function RegistrationWizard() {
  const toast = useToast();
  const suppliers = useCollection<SupplierProfile>("suppliers");
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<RegistrationForm>(EMPTY);
  const [documents, setDocuments] = useState<Record<string, DocumentDraft>>({});
  const [errors, setErrors] = useState<Errors>({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<Done | null>(null);

  const stepId = STEPS[step].id;
  const requirements = useMemo(() => (form.category ? requirementsFor(form.category) : []), [form.category]);

  function update<K extends keyof RegistrationForm>(field: K, value: RegistrationForm[K]) {
    setForm((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: "" }));
  }

  function draftOf(code: string): DocumentDraft {
    return documents[code] ?? { file: null, referenceNo: "", issuedAt: "", expiresAt: "" };
  }

  function validate(id: string): Errors {
    const found: Errors = {};

    if (id === "company") {
      if (form.name.trim().length < 5) found.name = "Enter the registered business name exactly as on your SEC, DTI or CDA certificate.";
      if (!form.organizationType) found.organizationType = "Choose the type of organization.";
      if (form.secDtiNo.trim().length < 5) found.secDtiNo = "Enter the SEC, DTI or CDA registration number.";

      if (!TIN.test(form.tin.trim())) {
        found.tin = "Enter the TIN in the format 000-000-000-000.";
      } else if (!PROCUREMENT_FROM_API && suppliers.some((supplier) => supplier.tin === form.tin.trim() && supplier.status !== "rejected")) {
        found.tin = "A supplier with this TIN is already registered. Sign in with that account instead.";
      }

      const year = Number(form.yearEstablished);

      if (!Number.isInteger(year) || year < 1900 || year > Number(DEMO_TODAY.slice(0, 4))) found.yearEstablished = "Enter a valid year.";
      if (PROCUREMENT_FROM_API ? form.philgepsRef.trim().length > 64 : !PHILGEPS.test(form.philgepsRef.trim())) found.philgepsRef = "Enter your PhilGEPS registration number, for example PG-2026-0104512.";
      if (!form.category) found.category = "Choose the category that best describes what you supply.";
      if (form.lineOfBusiness.trim().length < 10) found.lineOfBusiness = "Describe your line of business (at least 10 characters).";
      if (form.address.trim().length < 5) found.address = "Enter the street address of your principal office.";
      if (form.city.trim().length < 2) found.city = "Enter the city or municipality.";
      if (!form.province) found.province = "Choose the province.";
    }

    if (id === "contact") {
      const email = form.email.trim().toLowerCase();

      if (form.contactName.trim().length < 5) found.contactName = "Enter the full name of the authorised representative.";
      if (form.contactPosition.trim().length < 2) found.contactPosition = "Enter the representative's position.";

      if (!EMAIL.test(email)) {
        found.email = "Enter a valid email address.";
      } else if (!PROCUREMENT_FROM_API && (suppliers.some((supplier) => supplier.email.toLowerCase() === email) || SUPPLIER_ACCOUNTS.some((account) => account.email.toLowerCase() === email))) {
        found.email = "This email is already used by a supplier account.";
      }

      if (form.phone.replace(/\D/g, "").length < 10) found.phone = "Enter a phone number with area code, for example +63 52 555 0100.";
      if (form.website.trim() && !/^[\w-]+(\.[\w-]+)+(\/.*)?$/.test(form.website.trim().replace(/^https?:\/\//, ""))) found.website = "Enter a valid website address, or leave it blank.";
      if (form.password.length < MIN_PASSWORD || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) found.password = `Use at least ${MIN_PASSWORD} characters with letters and numbers.`;
      if (form.passwordConfirm !== form.password) found.passwordConfirm = "The passwords do not match.";
    }

    if (id === "documents") {
      for (const requirement of requirements) {
        const draft = draftOf(requirement.code);
        const prefix = `doc-${requirement.code}`;

        if (!draft.file) continue;
        if (draft.referenceNo.trim().length < 3) found[`${prefix}-ref`] = "Enter the reference number.";
        if (!draft.issuedAt) found[`${prefix}-issued`] = "Enter the issue date.";
        else if (draft.issuedAt > DEMO_TODAY) found[`${prefix}-issued`] = "Cannot be in the future.";
        if (requirement.expires && !draft.expiresAt) found[`${prefix}-expires`] = "Enter the validity date.";
        else if (draft.expiresAt && draft.expiresAt < DEMO_TODAY) found[`${prefix}-expires`] = "Already expired — attach a current version.";
        else if (draft.expiresAt && draft.issuedAt && draft.expiresAt <= draft.issuedAt) found[`${prefix}-expires`] = "Must be after the issue date.";
      }
    }

    if (id === "review") {
      if (!form.consentPrivacy) found.consentPrivacy = "Your consent is needed to process this registration.";
      if (!form.consentTruth) found.consentTruth = "Confirm the declaration to submit.";
    }

    return found;
  }

  function next() {
    const found = validate(STEPS[step].id);
    setErrors(found);

    if (Object.values(found).some(Boolean)) {
      toast.warning("Please check the highlighted fields");
      return;
    }

    if (step < STEPS.length - 1) {
      setStep(step + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      setConfirmOpen(true);
    }
  }

  async function submitToBackend() {
    setSaving(true);
    const outcome = await registerSupplierAccount({
      legal_name: form.name.trim(),
      trade_name: form.tradeName.trim() || null,
      tin: form.tin.trim(),
      organization_type: form.organizationType,
      address: form.address.trim(),
      city: form.city.trim(),
      province: form.province,
      category: form.category,
      line_of_business: form.lineOfBusiness.trim(),
      sec_dti_no: form.secDtiNo.trim(),
      year_established: Number(form.yearEstablished),
      website: form.website.trim() || null,
      philgeps_reference: form.philgepsRef.trim() || null,
      contact_name: form.contactName.trim(),
      contact_position: form.contactPosition.trim(),
      contact_phone: form.phone.trim(),
      email: form.email.trim().toLowerCase(),
      password: form.password,
    });
    setSaving(false);

    if (!outcome.ok) {
      toast.error("Your registration could not be submitted", outcome.error);
      return;
    }

    setDone({ number: outcome.value.business_number, name: form.name.trim(), email: form.email.trim().toLowerCase(), uploaded: 0, required: 0, verify: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function submit() {
    if (PROCUREMENT_FROM_API) {
      return submitToBackend();
    }

    setSaving(true);

    try {
      const existing = (getMockState().collections.suppliers ?? []) as unknown as SupplierProfile[];
      const year = DEMO_TODAY.slice(0, 4);
      const sequence = Math.max(0, ...existing.map((supplier) => (supplier.number.startsWith(`SR-${year}-`) ? Number(supplier.number.slice(8)) : 0))) + 1;
      const number = `SR-${year}-${String(sequence).padStart(4, "0")}`;
      const id = newId("sup");
      const at = nowIso();
      const actor = { id: `${id}-rep`, name: form.contactName.trim(), roleName: "Supplier applicant" };
      const attached = requirements.filter((requirement) => draftOf(requirement.code).file);
      const savedDocuments: SupplierDocument[] = [];

      for (const requirement of attached) {
        const draft = draftOf(requirement.code);

        if (!draft.file) continue;

        savedDocuments.push({
          id: newId("sdoc"),
          requirement: requirement.code,
          version: 1,
          fileName: draft.file.name,
          fileType: draft.file.fileType,
          sizeKb: draft.file.sizeKb,
          referenceNo: draft.referenceNo.trim(),
          issuedAt: draft.issuedAt,
          expiresAt: draft.expiresAt || null,
          uploadedAt: at,
          uploadedBy: actor.name,
          uploadedVia: "portal",
          sha256: await sha256Hex(`${id}|${requirement.code}|${draft.file.name}|${draft.file.sizeKb}|${at}`),
          validation: "pending",
        });
      }

      const profile: SupplierProfile = {
        id,
        status: "pending",
        officeId: null,
        history: [
          {
            id: newId("his"),
            at,
            actorId: actor.id,
            actorName: actor.name,
            actorRole: "Supplier representative",
            action: "Registration submitted through the supplier portal",
            actionCode: "submit",
            toStatus: "pending",
          },
        ],
        createdAt: at,
        updatedAt: at,
        number,
        name: form.name.trim(),
        tradeName: form.tradeName.trim() || undefined,
        tin: form.tin.trim(),
        address: form.address.trim(),
        city: form.city.trim(),
        province: form.province,
        category: form.category,
        lineOfBusiness: form.lineOfBusiness.trim(),
        philgepsRef: form.philgepsRef.trim(),
        contactName: form.contactName.trim(),
        contactPosition: form.contactPosition.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        registeredAt: DEMO_TODAY,
        organizationType: form.organizationType || "Sole proprietorship",
        secDtiNo: form.secDtiNo.trim(),
        yearEstablished: Number(form.yearEstablished),
        website: form.website.trim() || undefined,
        submittedAt: at,
        profileVersion: 1,
        inDirectory: false,
        documents: savedDocuments,
        beneficialOwners: [],
        performance: [],
      };

      addRecord<SupplierProfile>("suppliers", profile, actor, `Supplier registration submitted: ${number}`);
      addNotification({
        title: "New supplier registration received",
        body: `${profile.name} (${number}) registered through the supplier portal with ${savedDocuments.length} of ${requirements.length} required documents.`,
        href: routes.supplier(id),
        tone: "info",
        module: "suppliers",
        recipientRoleCodes: ["bac_secretariat"],
      });

      setDone({ number, name: profile.name, email: profile.email, uploaded: savedDocuments.length, required: requirements.length });
      toast.success("Registration submitted", `${number} is now pending review by the BAC Secretariat.`);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      toast.error("Your registration could not be submitted", "Nothing was saved. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  if (done?.verify) {
    return (
      <Card>
        <div className="mx-auto max-w-xl py-6 text-center">
          <CircleCheck className="mx-auto size-8 text-brand-600" aria-hidden />
          <h2 className="mt-4 text-xl font-semibold text-slate-900">Account created</h2>
          <p className="mt-2 text-sm text-slate-600">
            {done.name} is registered as <RefCode className="font-semibold text-slate-900">{done.number}</RefCode>. The registration is not yet submitted for review.
          </p>
          <ol className="mx-auto mt-6 max-w-md space-y-2 text-left text-sm text-slate-700">
            <li>1. Enter the verification code sent to {done.email}.</li>
            <li>2. Sign in and upload the required documents.</li>
            <li>3. Submit the registration. The BAC Secretariat reviews it and may return it with reasons for correction.</li>
          </ol>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <LinkButton href={`${routes.portalVerifyEmail}?email=${encodeURIComponent(done.email)}`}>Enter the verification code</LinkButton>
            <LinkButton href={routes.portalLogin} variant="secondary">
              Go to supplier sign in
            </LinkButton>
          </div>
        </div>
      </Card>
    );
  }

  if (done) {
    return (
      <Card>
        <div className="mx-auto max-w-xl py-6 text-center">
          <CircleCheck className="mx-auto size-8 text-brand-600" aria-hidden />
          <h2 className="mt-4 text-xl font-semibold text-slate-900">Registration received</h2>
          <p className="mt-2 text-sm text-slate-600">
            {done.name} is registered as <RefCode className="font-semibold text-slate-900">{done.number}</RefCode>. Its status is <span className="font-medium">Pending review</span>.
          </p>
          <ol className="mx-auto mt-6 max-w-md space-y-2 text-left text-sm text-slate-700">
            <li>1. The BAC Secretariat validates each document and may return the registration with reasons for correction.</li>
            <li>
              2. {done.uploaded < done.required ? `Upload the remaining ${done.required - done.uploaded} required documents after signing in.` : "All required documents were attached."}
            </li>
            <li>3. Once approved, you may join opportunities and submit sealed bids. Each opportunity has its own eligibility requirements.</li>
          </ol>
          <Alert tone="info" className="mt-6 text-left" title="Your portal account">
            You can sign in with <span className="font-medium">{done.email}</span> once the BAC Secretariat has verified your company details. Keep your registration number for any follow-up with the Secretariat.
          </Alert>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <LinkButton href={routes.portalLogin}>Go to supplier sign in</LinkButton>
            <LinkButton href={routes.publicOpportunities} variant="secondary">
              Browse opportunities
            </LinkButton>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Register your company"
        description="The BAC Secretariat reviews every registration. Approval is not automatic eligibility for every procurement."
        breadcrumbs={[{ label: "Supplier portal", href: routes.portalLogin }, { label: "Register your company" }]}
      />

      <Card>
        <Stepper steps={STEPS} current={step} />
      </Card>

      {stepId === "company" ? (
        <Card title="Company details" description="As shown on your registration certificates.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Registered business name" htmlFor="reg-name" required error={errors.name} className="sm:col-span-2">
              <Input id="reg-name" value={form.name} invalid={Boolean(errors.name)} onChange={(event) => update("name", event.target.value)} />
            </Field>
            <Field label="Trade name" htmlFor="reg-trade" hint="Optional">
              <Input id="reg-trade" value={form.tradeName} onChange={(event) => update("tradeName", event.target.value)} />
            </Field>
            <Field label="Type of organization" htmlFor="reg-type" required error={errors.organizationType}>
              <Select
                id="reg-type"
                value={form.organizationType}
                invalid={Boolean(errors.organizationType)}
                placeholder="Choose…"
                options={ORGANIZATION_TYPES.map((value) => ({ value, label: value }))}
                onChange={(event) => update("organizationType", event.target.value as OrganizationType)}
              />
            </Field>
            <Field label="SEC, DTI or CDA registration no." htmlFor="reg-secdti" required error={errors.secDtiNo}>
              <Input id="reg-secdti" value={form.secDtiNo} invalid={Boolean(errors.secDtiNo)} placeholder="e.g. SEC Reg. No. CS201402817" onChange={(event) => update("secDtiNo", event.target.value)} />
            </Field>
            <Field label="Taxpayer Identification Number (TIN)" htmlFor="reg-tin" required error={errors.tin} hint="Format: 000-000-000-000">
              <Input id="reg-tin" value={form.tin} invalid={Boolean(errors.tin)} inputMode="numeric" onChange={(event) => update("tin", event.target.value)} />
            </Field>
            <Field label="Year established" htmlFor="reg-year" required error={errors.yearEstablished}>
              <Input id="reg-year" value={form.yearEstablished} invalid={Boolean(errors.yearEstablished)} inputMode="numeric" maxLength={4} onChange={(event) => update("yearEstablished", event.target.value.replace(/\D/g, ""))} />
            </Field>
            <Field label="PhilGEPS registration no." htmlFor="reg-philgeps" required={!PROCUREMENT_FROM_API} hint={PROCUREMENT_FROM_API ? "Optional" : undefined} error={errors.philgepsRef}>
              <Input id="reg-philgeps" value={form.philgepsRef} invalid={Boolean(errors.philgepsRef)} placeholder="PG-2026-0000000" onChange={(event) => update("philgepsRef", event.target.value.toUpperCase())} />
            </Field>
            <Field label="Category" htmlFor="reg-category" required error={errors.category} hint={PROCUREMENT_FROM_API ? undefined : "Your category decides which documents are required."}>
              <Select
                id="reg-category"
                value={form.category}
                invalid={Boolean(errors.category)}
                placeholder="Choose…"
                options={SUPPLIER_CATEGORIES.map((value) => ({ value, label: value }))}
                onChange={(event) => update("category", event.target.value)}
              />
            </Field>
            <Field label="Line of business" htmlFor="reg-line" required error={errors.lineOfBusiness} className="sm:col-span-2">
              <Textarea id="reg-line" rows={2} value={form.lineOfBusiness} invalid={Boolean(errors.lineOfBusiness)} onChange={(event) => update("lineOfBusiness", event.target.value)} />
            </Field>
            <Field label="Street address of the principal office" htmlFor="reg-address" required error={errors.address} className="sm:col-span-2">
              <Input id="reg-address" value={form.address} invalid={Boolean(errors.address)} onChange={(event) => update("address", event.target.value)} />
            </Field>
            <Field label="City or municipality" htmlFor="reg-city" required error={errors.city}>
              <Input id="reg-city" value={form.city} invalid={Boolean(errors.city)} onChange={(event) => update("city", event.target.value)} />
            </Field>
            <Field label="Province" htmlFor="reg-province" required error={errors.province}>
              <Select
                id="reg-province"
                value={form.province}
                invalid={Boolean(errors.province)}
                placeholder="Choose…"
                options={PROVINCES.map((value) => ({ value, label: value }))}
                onChange={(event) => update("province", event.target.value)}
              />
            </Field>
          </div>
        </Card>
      ) : null}

      {stepId === "contact" ? (
        <Card title="Authorised representative and portal account" description="This person receives notices and submits bids for the company.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" htmlFor="reg-contact" required error={errors.contactName}>
              <Input id="reg-contact" value={form.contactName} invalid={Boolean(errors.contactName)} autoComplete="name" onChange={(event) => update("contactName", event.target.value)} />
            </Field>
            <Field label="Position" htmlFor="reg-position" required error={errors.contactPosition}>
              <Input id="reg-position" value={form.contactPosition} invalid={Boolean(errors.contactPosition)} onChange={(event) => update("contactPosition", event.target.value)} />
            </Field>
            <Field label="Company email (used to sign in)" htmlFor="reg-email" required error={errors.email}>
              <Input id="reg-email" type="email" value={form.email} invalid={Boolean(errors.email)} autoComplete="email" onChange={(event) => update("email", event.target.value)} />
            </Field>
            <Field label="Phone" htmlFor="reg-phone" required error={errors.phone}>
              <Input id="reg-phone" type="tel" value={form.phone} invalid={Boolean(errors.phone)} autoComplete="tel" placeholder="+63 52 555 0100" onChange={(event) => update("phone", event.target.value)} />
            </Field>
            <Field label="Website" htmlFor="reg-website" error={errors.website} hint="Optional" className="sm:col-span-2">
              <Input id="reg-website" value={form.website} invalid={Boolean(errors.website)} placeholder="www.company.example" onChange={(event) => update("website", event.target.value)} />
            </Field>
            <Field label="Password" htmlFor="reg-password" required error={errors.password} hint={`At least ${MIN_PASSWORD} characters with letters and numbers.`}>
              <Input id="reg-password" type="password" value={form.password} invalid={Boolean(errors.password)} autoComplete="new-password" onChange={(event) => update("password", event.target.value)} />
            </Field>
            <Field label="Confirm password" htmlFor="reg-password-confirm" required error={errors.passwordConfirm}>
              <Input id="reg-password-confirm" type="password" value={form.passwordConfirm} invalid={Boolean(errors.passwordConfirm)} autoComplete="new-password" onChange={(event) => update("passwordConfirm", event.target.value)} />
            </Field>
          </div>
          <p className="mt-4 text-xs text-slate-500">Supplier accounts are separate from hospital staff accounts and can never open internal screens.</p>
        </Card>
      ) : null}

      {stepId === "documents" ? (
        <div className="space-y-6">
          <SampleChecklistNote />
          <Card title="Required documents" description={`For ${form.category}. You may attach them now or after signing in; the Secretariat cannot approve the registration until every required document is on file.`} padded={false}>
            <ul className="divide-y divide-slate-100">
              {requirements.map((requirement) => (
                <DocumentRow
                  key={requirement.code}
                  requirement={requirement}
                  draft={draftOf(requirement.code)}
                  errors={errors}
                  onChange={(draft) => setDocuments((previous) => ({ ...previous, [requirement.code]: draft }))}
                />
              ))}
            </ul>
          </Card>
        </div>
      ) : null}

      {stepId === "review" ? (
        <div className="space-y-6">
          <Card title="Review" actions={<Button size="xs" variant="ghost" onClick={() => setStep(0)}>Edit details</Button>}>
            <DescriptionList
              columns={2}
              items={[
                { label: "Business name", value: form.name },
                { label: "Trade name", value: form.tradeName || "—" },
                { label: "Organization", value: `${form.organizationType} · est. ${form.yearEstablished}` },
                { label: "SEC / DTI / CDA", value: form.secDtiNo },
                { label: "TIN", value: form.tin },
                { label: "PhilGEPS", value: form.philgepsRef },
                { label: "Category", value: form.category },
                { label: "Address", value: `${form.address}, ${form.city}, ${form.province}` },
                { label: "Representative", value: `${form.contactName}, ${form.contactPosition}` },
                { label: "Contact", value: `${form.email} · ${form.phone}` },
                {
                  label: "Documents attached",
                  value: `${requirements.filter((requirement) => draftOf(requirement.code).file).length} of ${requirements.length} required`,
                  span: 2,
                },
              ]}
            />
          </Card>
          <Card title="Consent and declaration">
            <div className="space-y-4">
              <div>
                <Checkbox
                  label="I consent to BRHMC processing the personal data in this registration"
                  description={
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      For supplier registration and procurement, under the Data Privacy Act of 2012 (Republic Act No. 10173). <MockBadge>Privacy notice pending DPO approval · F3</MockBadge>
                    </span>
                  }
                  checked={form.consentPrivacy}
                  onChange={(event) => update("consentPrivacy", event.target.checked)}
                />
                {errors.consentPrivacy ? <p className="ml-7 mt-1 text-xs font-medium text-red-600">{errors.consentPrivacy}</p> : null}
              </div>
              <div>
                <Checkbox
                  label="The information and documents are true and correct"
                  description="I am authorised to register this company. False statements lead to rejection and may be grounds for blacklisting."
                  checked={form.consentTruth}
                  onChange={(event) => update("consentTruth", event.target.checked)}
                />
                {errors.consentTruth ? <p className="ml-7 mt-1 text-xs font-medium text-red-600">{errors.consentTruth}</p> : null}
              </div>
            </div>
          </Card>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        {step > 0 ? (
          <Button variant="secondary" icon={ArrowLeft} onClick={() => setStep(step - 1)} disabled={saving}>
            Back
          </Button>
        ) : (
          <Link href={routes.portalLogin} className="text-sm font-medium text-slate-600 hover:text-slate-900">
            Already registered? Sign in
          </Link>
        )}
        <Button iconRight={step < STEPS.length - 1 ? ArrowRight : undefined} loading={saving} onClick={next} className={cn(step === STEPS.length - 1 && "min-w-44")}>
          {step < STEPS.length - 1 ? "Continue" : "Submit registration"}
        </Button>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Submit your registration?"
        message="The BAC Secretariat will review your company details and documents. You will be notified of the result in the supplier portal."
        confirmLabel="Submit registration"
        onConfirm={() => {
          void submit();
        }}
      />
    </div>
  );
}
