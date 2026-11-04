"use client";

import { useState } from "react";
import { Eye, UserPlus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Avatar } from "@/components/ui/data-display";
import { EmptyState } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { recordObserver, recordObserverInvitation } from "@/lib/api/procurement-commands";
import { formatDate, formatDateTime } from "@/lib/format";
import { Alert } from "@/components/ui/feedback";
import { DEMO_TODAY } from "@/mock/clock";
import { newId, nowIso } from "@/mock/actions";
import { OBSERVER_ACCOUNTS, OBSERVER_KIND_LABELS } from "@/mock/modules/bidding/constants";
import type { BidOpening, ObserverKind, OpeningObserver } from "@/mock/modules/bidding/types";
import { actorOf, useSession } from "@/mock/session";
import { patchBiddingRecord } from "../store-ops";

const OTHER = "__other__";

function ObserverForm({ opening, onClose }: { opening: BidOpening; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  // Connected mode records name and organization only, so an account already signed in is matched by name.
  const available = OBSERVER_ACCOUNTS.filter((account) => !opening.observers.some((observer) => observer.userId === account.userId || observer.name === account.name));
  const [choice, setChoice] = useState(available[0]?.userId ?? OTHER);
  const [name, setName] = useState("");
  const [organization, setOrganization] = useState("");
  const [kind, setKind] = useState<ObserverKind>("private_sector");
  const [errors, setErrors] = useState<{ name?: string; organization?: string }>({});

  async function save() {
    if (!user) {
      return;
    }

    let observer: OpeningObserver;

    if (choice === OTHER) {
      const nextErrors: typeof errors = {};

      if (name.trim().length < 5) nextErrors.name = "Enter the observer's full name.";
      if (organization.trim().length < 3) nextErrors.organization = "Enter the organization the observer represents.";
      if (opening.observers.some((item) => item.name.toLowerCase() === name.trim().toLowerCase())) nextErrors.name = "This observer is already recorded for this opening.";

      if (Object.keys(nextErrors).length > 0) {
        setErrors(nextErrors);
        return;
      }

      observer = { id: newId("obs"), name: name.trim(), organization: organization.trim(), kind, signedInAt: nowIso(), recordedBy: user.name };
    } else {
      const account = OBSERVER_ACCOUNTS.find((item) => item.userId === choice);

      if (!account) {
        return;
      }

      observer = { id: newId("obs"), name: account.name, organization: account.organization, kind: account.kind, userId: account.userId, signedInAt: nowIso(), recordedBy: user.name };
    }

    if (PROCUREMENT_FROM_API) {
      const outcome = await recordObserver(opening.activityId, { name: observer.name, organization: observer.organization, kind: observer.kind });

      if (!outcome.ok) {
        toast.error("Observer not recorded", outcome.error);
        return;
      }

      toast.success("Observer recorded", `${observer.name} signed in.`);
      onClose();
      return;
    }

    patchBiddingRecord<BidOpening>("bidOpenings", opening.id, { observers: [...opening.observers, observer] }, actorOf(user), `Recorded observer ${observer.name} for ${opening.activityRef}`, {
      historyAction: `Recorded observer attendance: ${observer.name} (${observer.organization})`,
    });
    toast.success("Observer recorded", `${observer.name} signed in at ${formatDateTime(observer.signedInAt)}.`);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Record observer attendance"
      description="Observers sign in at the venue; the BAC Secretariat records their attendance here."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()}>Record observer</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Observer" htmlFor="observer-choice">
          <Select
            id="observer-choice"
            value={choice}
            onChange={(event) => {
              setChoice(event.target.value);
              setErrors({});
            }}
            options={[...available.map((account) => ({ value: account.userId, label: `${account.name} — ${account.organization}` })), { value: OTHER, label: "Another invited observer…" }]}
          />
        </Field>
        {choice === OTHER ? (
          <>
            <Field label="Full name" htmlFor="observer-name" required error={errors.name}>
              <Input
                id="observer-name"
                value={name}
                invalid={Boolean(errors.name)}
                onChange={(event) => {
                  setName(event.target.value);
                  setErrors((current) => ({ ...current, name: undefined }));
                }}
              />
            </Field>
            <Field label="Organization" htmlFor="observer-org" required error={errors.organization}>
              <Input
                id="observer-org"
                value={organization}
                invalid={Boolean(errors.organization)}
                onChange={(event) => {
                  setOrganization(event.target.value);
                  setErrors((current) => ({ ...current, organization: undefined }));
                }}
              />
            </Field>
            <Field label="Type" htmlFor="observer-kind">
              <Select
                id="observer-kind"
                value={kind}
                onChange={(event) => setKind(event.target.value as ObserverKind)}
                options={(Object.keys(OBSERVER_KIND_LABELS) as ObserverKind[]).map((value) => ({ value, label: OBSERVER_KIND_LABELS[value] }))}
              />
            </Field>
          </>
        ) : null}
        <p className="text-xs text-slate-500">The sign-in time is recorded as now.</p>
      </div>
    </Modal>
  );
}

const INVITATION_KINDS = [
  { value: "coa", label: "COA representative" },
  { value: "private_sector", label: "Private group of the sector (Sec. 43.1.1)" },
  { value: "cso", label: "CSO or people's organization (Sec. 43.1.2)" },
];

/** Connected mode: the written invitations IRR Sec. 43 requires, at least 5 calendar days before the opening. */
function InvitationsCard({ opening, editable }: { opening: BidOpening; editable: boolean }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState("coa");
  const [name, setName] = useState("");
  const [organization, setOrganization] = useState("");
  const [invitedOn, setInvitedOn] = useState("");
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (name.trim().length < 3 || organization.trim().length < 2 || !invitedOn || reference.trim().length < 3) {
      setError("Fill in the name, organization, invitation date and letter reference.");
      return;
    }

    const outcome = await recordObserverInvitation(opening.activityId, { kind, name: name.trim(), organization: organization.trim(), invitedOn, reference: reference.trim() });

    if (!outcome.ok) {
      setError(outcome.error);
      return;
    }

    toast.success("Invitation recorded", "Kept with the letter reference; it cannot be edited.");
    setOpen(false);
  }

  return (
    <Card
      title="Observer invitations"
      description="IRR Sec. 43: the COA and at least two observers — one from a private group of the sector, one from a CSO or people's organization — invited in writing at least 5 calendar days before. Their absence does not stop the opening; missing invitations do."
      actions={
        editable ? (
          <Button size="sm" variant="secondary" icon={UserPlus} onClick={() => setOpen(true)}>
            Record invitation
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-3">
        {(opening.invitationProblems?.length ?? 0) > 0 ? <Alert tone="warning" title="Invitations still missing">{opening.invitationProblems!.join(" ")}</Alert> : null}
        {(opening.invitations ?? []).length === 0 ? (
          <p className="text-sm text-slate-500">No invitations recorded yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm">
            {opening.invitations!.map((invitation) => (
              <li key={invitation.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <span className="font-medium text-slate-900">{invitation.name}</span>
                <span className="text-slate-500">{invitation.organization}</span>
                <Badge tone="neutral">{INVITATION_KINDS.find((item) => item.value === invitation.kind)?.label ?? invitation.kind}</Badge>
                <span className="w-full text-xs text-slate-500">
                  Invited {formatDate(invitation.invitedOn)} · {invitation.reference} · recorded by {invitation.recordedBy}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Record an observer invitation"
        description="Record the written invitation as sent. It is kept as evidence and cannot be edited."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void submit()}>Record invitation</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Observer" htmlFor="inv-kind" required>
            <Select id="inv-kind" value={kind} onChange={(event) => setKind(event.target.value)} options={INVITATION_KINDS} />
          </Field>
          <Field label="Name" htmlFor="inv-name" required>
            <Input id="inv-name" value={name} onChange={(event) => setName(event.target.value)} />
          </Field>
          <Field label="Organization" htmlFor="inv-org" required>
            <Input id="inv-org" value={organization} onChange={(event) => setOrganization(event.target.value)} />
          </Field>
          <Field label="Date invited" htmlFor="inv-date" required>
            <Input id="inv-date" type="date" max={DEMO_TODAY} value={invitedOn} onChange={(event) => setInvitedOn(event.target.value)} />
          </Field>
          <Field label="Invitation letter reference" htmlFor="inv-ref" required error={error ?? undefined}>
            <Input id="inv-ref" value={reference} onChange={(event) => setReference(event.target.value)} placeholder="e.g. BAC-INV-2027-014" />
          </Field>
        </div>
      </Modal>
    </Card>
  );
}

export function ObserversPanel({ opening, editable }: { opening: BidOpening; editable: boolean }) {
  const [adding, setAdding] = useState(false);

  return (
    <div className="space-y-4">
    {PROCUREMENT_FROM_API ? <InvitationsCard opening={opening} editable={editable} /> : null}
    <Card
      title="Observers"
      description={PROCUREMENT_FROM_API ? "Observers who attended, recorded as they sign in at the venue." : "Their absence does not block the opening. Observer requirements are pending BRHMC confirmation."}
      padded={false}
      actions={
        editable ? (
          <Button size="sm" variant="secondary" icon={UserPlus} onClick={() => setAdding(true)}>
            Record observer
          </Button>
        ) : undefined
      }
    >
      {opening.observers.length === 0 ? (
        <EmptyState icon={Eye} title="No observers recorded" description="Observers from civil society, COA or professional associations are recorded as they sign in at the venue." compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {opening.observers.map((observer) => (
            <li key={observer.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
              <Avatar name={observer.name} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900">{observer.name}</p>
                <p className="text-xs text-slate-500">{observer.organization}</p>
              </div>
              <Badge tone="neutral">{OBSERVER_KIND_LABELS[observer.kind]}</Badge>
              <span className="w-full text-xs text-slate-500 sm:w-auto">
                Signed in {formatDateTime(observer.signedInAt)} · recorded by {observer.recordedBy}
              </span>
            </li>
          ))}
        </ul>
      )}
      {adding ? <ObserverForm opening={opening} onClose={() => setAdding(false)} /> : null}
    </Card>
    </div>
  );
}
