"use client";

import { useState } from "react";
import { Lock, Pencil, Plus, Save, UserRound, X } from "lucide-react";
import { Badge, MockBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DescriptionList, RefCode } from "@/components/ui/data-display";
import { EmptyState } from "@/components/ui/feedback";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { declarePortalBeneficialOwners, updatePortalProfile } from "@/lib/api/portal-sync";
import { RequirePortalPermission, usePortal, type PortalActor } from "@/features/suppliers/portal";
import { formatDate, formatDateTime } from "@/lib/format";
import { addNotification, newId, nowIso, updateRecord } from "@/mock/actions";
import type { BeneficialOwner, OwnershipControl, SupplierProfile } from "@/mock/modules/suppliers/types";

const PROVINCES = ["Albay", "Camarines Norte", "Camarines Sur", "Catanduanes", "Masbate", "Sorsogon", "Metro Manila", "Other province"];
const CONTROLS: OwnershipControl[] = ["Direct shareholding", "Indirect shareholding", "Controlling officer", "Proprietor", "Partner"];
const RELATIONSHIPS = ["None declared", "Related within the third degree to a BRHMC official or employee", "Former BRHMC official or employee (within one year)"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type Fields = Pick<SupplierProfile, "tradeName" | "address" | "city" | "province" | "phone" | "email" | "website" | "lineOfBusiness" | "contactName" | "contactPosition">;
type Errors = Partial<Record<keyof Fields, string>>;

function fieldsOf(profile: SupplierProfile): Required<Fields> {
  return {
    tradeName: profile.tradeName ?? "",
    address: profile.address,
    city: profile.city,
    province: profile.province,
    phone: profile.phone,
    email: profile.email,
    website: profile.website ?? "",
    lineOfBusiness: profile.lineOfBusiness,
    contactName: profile.contactName,
    contactPosition: profile.contactPosition,
  };
}

function LegalIdentityCard({ profile }: { profile: SupplierProfile }) {
  return (
    <Card title="Legal identity" description="Changes need re-validation by the BAC Secretariat.">
      <DescriptionList
        columns={3}
        items={[
          { label: "Registered name", value: profile.name, span: 2 },
          { label: "Organization type", value: profile.organizationType },
          { label: "TIN", value: <RefCode>{profile.tin}</RefCode> },
          { label: "SEC / DTI / CDA", value: profile.secDtiNo },
          { label: "PhilGEPS", value: <RefCode>{profile.philgepsRef}</RefCode> },
          { label: "Category", value: profile.category, hint: "Changing the category changes your required documents." },
          { label: "Registration no.", value: <RefCode>{profile.number}</RefCode> },
        ]}
      />
    </Card>
  );
}

function CompanyDetailsForm({ profile, actor }: { profile: SupplierProfile; actor: PortalActor }) {
  const toast = useToast();
  const initial = fieldsOf(profile);
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Errors>({});
  const dirty = (Object.keys(initial) as Array<keyof Fields>).some((key) => values[key] !== initial[key]);
  // The backend accepts changes only before the registration is submitted or after it is returned.
  const locked = PROCUREMENT_FROM_API && profile.status !== "registering" && profile.status !== "returned";
  const provinceOptions = PROVINCES.includes(values.province) ? PROVINCES : [values.province, ...PROVINCES];

  function set<K extends keyof Fields>(key: K, value: string) {
    setValues((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => ({ ...previous, [key]: undefined }));
  }

  async function save() {
    const found: Errors = {};

    if (values.address.trim().length < 5) found.address = "Enter the street address of your principal office.";
    if (values.city.trim().length < 2) found.city = "Enter the city or municipality.";
    if (!values.province) found.province = "Choose the province.";
    if (values.phone.replace(/\D/g, "").length < 10) found.phone = "Enter a phone number with area code.";
    if (!EMAIL.test(values.email.trim())) found.email = "Enter a valid email address.";
    if (values.website.trim() && !/^[\w-]+(\.[\w-]+)+(\/.*)?$/.test(values.website.trim().replace(/^https?:\/\//, ""))) found.website = "Enter a valid website address, or leave it blank.";
    if (values.lineOfBusiness.trim().length < 10) found.lineOfBusiness = "Describe your line of business (at least 10 characters).";
    if (values.contactName.trim().length < 5) found.contactName = "Enter the full name of the authorised representative.";
    if (values.contactPosition.trim().length < 2) found.contactPosition = "Enter the representative's position.";

    setErrors(found);

    if (Object.values(found).some(Boolean)) {
      return;
    }

    const version = profile.profileVersion + 1;

    if (PROCUREMENT_FROM_API) {
      // The sign-in email is the account's and is not changed here.
      const outcome = await updatePortalProfile({
        trade_name: values.tradeName.trim() || null,
        address: values.address.trim(),
        city: values.city.trim(),
        province: values.province,
        contact_phone: values.phone.trim(),
        website: values.website.trim() || null,
        line_of_business: values.lineOfBusiness.trim(),
        contact_name: values.contactName.trim(),
        contact_position: values.contactPosition.trim(),
      });

      if (!outcome.ok) {
        toast.error("The profile was not saved", outcome.error);
        return;
      }

      toast.success("Company profile saved", "The BAC Secretariat sees the updated details.");
      return;
    }

    updateRecord<SupplierProfile>(
      "suppliers",
      profile.id,
      (record) => ({
        tradeName: values.tradeName.trim() || undefined,
        address: values.address.trim(),
        city: values.city.trim(),
        province: values.province,
        phone: values.phone.trim(),
        email: values.email.trim(),
        website: values.website.trim() || undefined,
        lineOfBusiness: values.lineOfBusiness.trim(),
        contactName: values.contactName.trim(),
        contactPosition: values.contactPosition.trim(),
        profileVersion: record.profileVersion + 1,
      }),
      actor,
      `Company profile updated by the supplier (v${version})`,
      { historyAction: `Company profile updated (v${version})` },
    );

    if (profile.status === "approved") {
      addNotification({
        title: "Supplier profile updated",
        body: `${profile.name} updated its company profile (version ${version}).`,
        href: routes.supplier(profile.id),
        tone: "info",
        module: "suppliers",
        recipientRoleCodes: ["bac_secretariat"],
      });
    }

    toast.success("Company profile saved", `Version ${version} is now on record. Earlier versions are kept.`);
  }

  return (
    <Card
      title="Company details"
      description={`Version ${profile.profileVersion} · last updated ${formatDateTime(profile.updatedAt)}${locked ? " · locked while the BAC Secretariat reviews your registration" : ""}`}
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {locked ? <p className="mr-auto text-xs text-slate-500">To change a detail now, ask the BAC Secretariat to return the registration for correction.</p> : null}
          <Button variant="secondary" disabled={!dirty || locked} onClick={() => { setValues(initial); setErrors({}); }}>
            Discard changes
          </Button>
          <Button icon={Save} disabled={!dirty || locked} onClick={() => void save()}>
            Save profile
          </Button>
        </div>
      }
    >
      <fieldset disabled={locked} className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Trade name" htmlFor="profile-trade" hint="Optional">
            <Input id="profile-trade" value={values.tradeName} onChange={(event) => set("tradeName", event.target.value)} />
          </Field>
          <Field label="Website" htmlFor="profile-website" error={errors.website} hint="Optional">
            <Input id="profile-website" value={values.website} invalid={Boolean(errors.website)} onChange={(event) => set("website", event.target.value)} />
          </Field>
          <Field label="Line of business" htmlFor="profile-line" required error={errors.lineOfBusiness} className="sm:col-span-2">
            <Textarea id="profile-line" rows={2} value={values.lineOfBusiness} invalid={Boolean(errors.lineOfBusiness)} onChange={(event) => set("lineOfBusiness", event.target.value)} />
          </Field>
          <Field label="Street address" htmlFor="profile-address" required error={errors.address} className="sm:col-span-2">
            <Input id="profile-address" value={values.address} invalid={Boolean(errors.address)} onChange={(event) => set("address", event.target.value)} />
          </Field>
          <Field label="City or municipality" htmlFor="profile-city" required error={errors.city}>
            <Input id="profile-city" value={values.city} invalid={Boolean(errors.city)} onChange={(event) => set("city", event.target.value)} />
          </Field>
          <Field label="Province" htmlFor="profile-province" required error={errors.province}>
            <Select id="profile-province" value={values.province} invalid={Boolean(errors.province)} options={provinceOptions.map((value) => ({ value, label: value }))} onChange={(event) => set("province", event.target.value)} />
          </Field>
          <Field label="Authorised representative" htmlFor="profile-contact" required error={errors.contactName}>
            <Input id="profile-contact" value={values.contactName} invalid={Boolean(errors.contactName)} onChange={(event) => set("contactName", event.target.value)} />
          </Field>
          <Field label="Position" htmlFor="profile-position" required error={errors.contactPosition}>
            <Input id="profile-position" value={values.contactPosition} invalid={Boolean(errors.contactPosition)} onChange={(event) => set("contactPosition", event.target.value)} />
          </Field>
          <Field label="Company email" htmlFor="profile-email" required error={errors.email}>
            <Input id="profile-email" type="email" value={values.email} readOnly={PROCUREMENT_FROM_API} invalid={Boolean(errors.email)} onChange={(event) => set("email", event.target.value)} />
          </Field>
          <Field label="Phone" htmlFor="profile-phone" required error={errors.phone}>
            <Input id="profile-phone" type="tel" value={values.phone} invalid={Boolean(errors.phone)} onChange={(event) => set("phone", event.target.value)} />
          </Field>
        </div>
      </fieldset>
    </Card>
  );
}

type OwnerDraft = { name: string; nationality: string; ownershipPercent: string; control: OwnershipControl | ""; position: string; tin: string; relationshipToBrhmc: string };
type OwnerErrors = Partial<Record<keyof OwnerDraft, string>>;

const EMPTY_OWNER: OwnerDraft = { name: "", nationality: "Filipino", ownershipPercent: "", control: "", position: "", tin: "", relationshipToBrhmc: "None declared" };

function OwnerDialog({ draft, others, onClose, onSave }: { draft: OwnerDraft; others: number; onClose: () => void; onSave: (draft: OwnerDraft) => void }) {
  const [values, setValues] = useState(draft);
  const [errors, setErrors] = useState<OwnerErrors>({});

  function set<K extends keyof OwnerDraft>(key: K, value: OwnerDraft[K]) {
    setValues((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => ({ ...previous, [key]: undefined }));
  }

  function submit() {
    const found: OwnerErrors = {};
    const percent = Number(values.ownershipPercent);

    if (values.name.trim().length < 3) found.name = "Enter the full name.";
    if (!values.ownershipPercent || Number.isNaN(percent) || percent <= 0 || percent > 100) found.ownershipPercent = "Enter a percentage between 0.01 and 100.";
    else if (others + percent > 100) found.ownershipPercent = `The total would be ${(others + percent).toFixed(2)}%. Declared ownership cannot exceed 100%.`;
    if (!values.control) found.control = "Choose the nature of ownership or control.";
    if (values.position.trim().length < 2) found.position = "Enter the position or role.";
    if (values.tin.trim() && !/^\d{3}-\d{3}-\d{3}-\d{3}$/.test(values.tin.trim())) found.tin = "Use the format 000-000-000-000, or leave blank to keep the TIN on file.";

    setErrors(found);

    if (Object.values(found).some(Boolean)) {
      return;
    }

    onSave(values);
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={draft.name ? `Edit ${draft.name}` : "Add a beneficial owner"}
      description="A natural person who ultimately owns or controls the company, directly or through other companies."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit}>Save owner</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" htmlFor="owner-name" required error={errors.name} className="sm:col-span-2">
          <Input id="owner-name" value={values.name} invalid={Boolean(errors.name)} onChange={(event) => set("name", event.target.value)} />
        </Field>
        <Field label="Nationality" htmlFor="owner-nationality" required>
          <Select id="owner-nationality" value={values.nationality} options={["Filipino", "Other"].map((value) => ({ value, label: value }))} onChange={(event) => set("nationality", event.target.value)} />
        </Field>
        <Field label="Ownership (%)" htmlFor="owner-percent" required error={errors.ownershipPercent}>
          <Input id="owner-percent" inputMode="decimal" value={values.ownershipPercent} invalid={Boolean(errors.ownershipPercent)} onChange={(event) => set("ownershipPercent", event.target.value.replace(/[^\d.]/g, ""))} />
        </Field>
        <Field label="Nature of ownership or control" htmlFor="owner-control" required error={errors.control}>
          <Select id="owner-control" value={values.control} placeholder="Choose…" invalid={Boolean(errors.control)} options={CONTROLS.map((value) => ({ value, label: value }))} onChange={(event) => set("control", event.target.value as OwnershipControl)} />
        </Field>
        <Field label="Position or role" htmlFor="owner-position" required error={errors.position}>
          <Input id="owner-position" value={values.position} invalid={Boolean(errors.position)} onChange={(event) => set("position", event.target.value)} />
        </Field>
        <Field label="TIN" htmlFor="owner-tin" error={errors.tin} hint="Only the last digits are shown after saving.">
          <Input id="owner-tin" value={values.tin} invalid={Boolean(errors.tin)} placeholder="000-000-000-000" onChange={(event) => set("tin", event.target.value)} />
        </Field>
        <Field label="Relationship to BRHMC officials or employees" htmlFor="owner-relationship" required className="sm:col-span-2">
          <Select id="owner-relationship" value={values.relationshipToBrhmc} options={RELATIONSHIPS.map((value) => ({ value, label: value }))} onChange={(event) => set("relationshipToBrhmc", event.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function BeneficialOwnersEditor({ profile, actor }: { profile: SupplierProfile; actor: PortalActor }) {
  const toast = useToast();
  const [owners, setOwners] = useState<BeneficialOwner[]>(profile.beneficialOwners);
  const [editing, setEditing] = useState<{ index: number | null; draft: OwnerDraft } | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const dirty = JSON.stringify(owners) !== JSON.stringify(profile.beneficialOwners);
  const total = owners.reduce((sum, owner) => sum + Number(owner.ownershipPercent), 0);

  function saveOwner(draft: OwnerDraft) {
    if (!editing) {
      return;
    }

    const existing = editing.index !== null ? owners[editing.index] : undefined;
    const owner: BeneficialOwner = {
      id: existing?.id ?? newId("bo"),
      name: draft.name.trim(),
      nationality: draft.nationality,
      ownershipPercent: Number(draft.ownershipPercent).toFixed(2),
      control: draft.control || "Direct shareholding",
      position: draft.position.trim(),
      tinMasked: draft.tin.trim() ? `•••-•••-${draft.tin.trim().slice(-7)}` : (existing?.tinMasked ?? "Not provided"),
      relationshipToBrhmc: draft.relationshipToBrhmc,
    };

    setOwners((previous) => (editing.index !== null ? previous.map((item, index) => (index === editing.index ? owner : item)) : [...previous, owner]));
    setEditing(null);
  }

  return (
    <Card
      title={
        <span className="inline-flex flex-wrap items-center gap-2">
          Beneficial ownership <Badge icon={Lock}>Restricted</Badge>
        </span>
      }
      description="Visible only to your company and to authorised BRHMC Legal staff for conflict-of-interest checks. Every staff access is recorded."
      actions={
        <Button size="sm" variant="secondary" icon={Plus} onClick={() => setEditing({ index: null, draft: EMPTY_OWNER })}>
          Add owner
        </Button>
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
            Last declared {formatDate(profile.beneficialOwnershipDeclaredAt)} · {total.toFixed(2)}% declared <MockBadge>Fields pending BRHMC and DPO confirmation · F3</MockBadge>
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" disabled={!dirty} onClick={() => setOwners(profile.beneficialOwners)}>
              Discard
            </Button>
            <Button size="sm" icon={Save} disabled={!dirty || owners.length === 0} onClick={() => setConfirmOpen(true)}>
              Submit declaration
            </Button>
          </div>
        </div>
      }
      padded={false}
    >
      {owners.length === 0 ? (
        <EmptyState icon={UserRound} title="No beneficial owners declared" description="Add every natural person who owns 25% or more, or otherwise controls the company (threshold pending validation)." compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {owners.map((owner, index) => (
            <li key={owner.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-slate-900">{owner.name}</span>
                <span className="block text-xs text-slate-500">
                  {owner.position} · {owner.control} · {owner.nationality} · TIN {owner.tinMasked}
                </span>
                <span className="block text-xs text-slate-500">Relationship to BRHMC: {owner.relationshipToBrhmc}</span>
              </span>
              <span className="text-sm font-semibold tabular-nums text-slate-900">{Number(owner.ownershipPercent).toFixed(2)}%</span>
              <span className="flex gap-1">
                <Button
                  size="xs"
                  variant="ghost"
                  icon={Pencil}
                  onClick={() =>
                    setEditing({
                      index,
                      draft: { name: owner.name, nationality: owner.nationality, ownershipPercent: owner.ownershipPercent, control: owner.control, position: owner.position, tin: "", relationshipToBrhmc: owner.relationshipToBrhmc },
                    })
                  }
                >
                  Edit
                </Button>
                <Button size="xs" variant="ghost" icon={X} onClick={() => setOwners((previous) => previous.filter((_, position) => position !== index))}>
                  Remove
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}

      {editing ? (
        <OwnerDialog
          draft={editing.draft}
          others={owners.reduce((sum, owner, index) => (index === editing.index ? sum : sum + Number(owner.ownershipPercent)), 0)}
          onClose={() => setEditing(null)}
          onSave={saveOwner}
        />
      ) : null}

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Submit the beneficial ownership declaration?"
        message="The declaration replaces the one on file. The earlier declaration is kept in the record's history. False declarations are grounds for disqualification."
        confirmLabel="Submit declaration"
        onConfirm={async () => {
          if (PROCUREMENT_FROM_API) {
            const outcome = await declarePortalBeneficialOwners(owners);

            if (!outcome.ok) {
              return outcome.error;
            }

            toast.success("Declaration submitted", "BRHMC Legal staff can review it for conflict-of-interest checks.");
            return;
          }

          updateRecord<SupplierProfile>(
            "suppliers",
            profile.id,
            { beneficialOwners: owners, beneficialOwnershipDeclaredAt: nowIso() },
            actor,
            "Beneficial ownership declaration updated by the supplier",
            { historyAction: "Beneficial ownership declaration updated", auditAction: "suppliers.beneficial_ownership.update" },
          );
          addNotification({
            title: "Beneficial ownership declaration updated",
            body: `${profile.name} submitted an updated declaration (${owners.length} person${owners.length === 1 ? "" : "s"}).`,
            href: `${routes.supplier(profile.id)}?tab=ownership`,
            tone: "info",
            module: "suppliers",
            recipientRoleCodes: ["legal_officer"],
          });
          toast.success("Declaration submitted", "BRHMC Legal staff can review it for conflict-of-interest checks.");
        }}
      />
    </Card>
  );
}

function ProfileContent() {
  const portal = usePortal();

  if (!portal.profile || !portal.actor) {
    return null;
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Company profile" description="The BAC Secretariat and bid notices use these details, so keep them current." />
      <LegalIdentityCard profile={portal.profile} />
      <CompanyDetailsForm key={`details-${portal.profile.profileVersion}`} profile={portal.profile} actor={portal.actor} />
      <BeneficialOwnersEditor key={`owners-${portal.profile.beneficialOwnershipDeclaredAt ?? "none"}`} profile={portal.profile} actor={portal.actor} />
    </div>
  );
}

export default function SupplierProfilePage() {
  return (
    <RequirePortalPermission anyOf={["portal.profile.manage"]}>
      <ProfileContent />
    </RequirePortalPermission>
  );
}
