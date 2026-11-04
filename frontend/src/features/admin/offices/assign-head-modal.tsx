"use client";

import { useState } from "react";
import { ShieldCheck, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { formatDate } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { DEMO_TODAY } from "@/mock/clock";
import { BASE_ROLES_BY_CODE } from "@/mock/access/roles";
import { HEAD_ROLE_LABELS } from "@/mock/modules/admin/data-org";
import type { HeadRole, OfficeHead } from "@/mock/modules/admin/types";
import { descendantOfficeIds, officeName, USERS } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import type { Office } from "@/mock/types";
import { addAdminRecord, readAdminCollection, updateAdminRecord } from "../store";

/** A designation is a procurement responsibility, so a platform-administration account can never hold one. */
/** Read on each use: the directory grows when the server's staff list arrives. */
const eligible = () => USERS.filter((user) => user.status === "active" && !user.roleCodes.some((code) => BASE_ROLES_BY_CODE.get(code)?.isPlatformAdmin));

function shiftIso(value: string, days: number): string {
  const date = new Date(`${value}T00:00:00+08:00`);

  date.setDate(date.getDate() + days);

  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(date);
}

interface Errors {
  userId?: string;
  effectiveFrom?: string;
  basis?: string;
  reason?: string;
}

function Body({ office, headRole, current, onClose }: { office: Office; headRole: HeadRole; current?: OfficeHead; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const [userId, setUserId] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState(DEMO_TODAY);
  const [basis, setBasis] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Errors>({});

  const label = HEAD_ROLE_LABELS[headRole];
  const inOffice = new Set(descendantOfficeIds(office.id));
  const ranked = [...eligible()].sort((a, b) => {
    const rank = (candidate: ReturnType<typeof eligible>[number]) => (candidate.officeId === office.id ? 0 : inOffice.has(candidate.officeId) ? 1 : 2);

    return rank(a) - rank(b) || a.name.localeCompare(b.name);
  });
  const chosen = ranked.find((candidate) => candidate.id === userId);

  function save() {
    if (!user) {
      return;
    }

    const next: Errors = {};

    if (!chosen) next.userId = `Choose the person designated as ${label}.`;
    else if (current && current.userId === chosen.id) next.userId = `${chosen.name} already holds this designation.`;
    if (!effectiveFrom) next.effectiveFrom = "Enter the date the designation takes effect.";
    else if (current && effectiveFrom <= current.effectiveFrom) next.effectiveFrom = `Must be after ${formatDate(current.effectiveFrom)}, when the designation in force took effect.`;
    if (basis.trim().length < 5) next.basis = "Record the Office Order or appointment the designation rests on.";
    if (current && reason.trim().length < 10) next.reason = "Record why the designation is changing (at least 10 characters).";

    setErrors(next);

    if (Object.keys(next).length > 0 || !chosen) {
      return;
    }

    const at = nowIso();
    const actor = actorOf(user);
    const id = newId("oh");

    // One designation of each kind is active per office: the earlier one is ended, never deleted.
    const active = readAdminCollection<OfficeHead>("officeHeads").filter((item) => item.officeId === office.id && item.headRole === headRole && item.status === "active");

    for (const item of active) {
      updateAdminRecord<OfficeHead>(
        "officeHeads",
        item.id,
        { status: "ended", effectiveTo: shiftIso(effectiveFrom, -1), endedAt: at, endedByName: user.name, endReason: reason.trim() || `Succeeded by ${chosen.name}.` },
        actor,
        `Ended the ${label} designation of ${item.userName} for ${office.name}`,
        { historyAction: `${label} designation ended`, reason: reason.trim() || undefined, auditAction: "identity.office.manage" },
      );
    }

    addAdminRecord<OfficeHead>(
      "officeHeads",
      {
        id,
        status: "active",
        officeId: office.id,
        headRole,
        userId: chosen.id,
        userName: chosen.name,
        position: chosen.title,
        effectiveFrom,
        effectiveTo: null,
        basis: basis.trim(),
        assignedById: user.id,
        assignedByName: user.name,
        history: [
          {
            id: newId("his"),
            at,
            actorId: user.id,
            actorName: user.name,
            actorRole: user.primaryRole.name,
            action: `${label} designated — ${chosen.name}`,
            toStatus: "active",
            reason: reason.trim() || undefined,
          },
        ],
        createdAt: at,
        updatedAt: at,
      },
      actor,
      `Designated ${chosen.name} as ${label} of ${office.name}`,
    );

    toast.success(`${label} designated`, `${chosen.name} takes the designation for ${office.name} on ${formatDate(effectiveFrom)}.`);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`${current ? "Change" : "Designate"} the ${label} — ${office.shortName}`}
      description="The person is chosen from the BPMS user directory; their position comes from their profile."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={UserCheck} onClick={save}>
            {current ? "Record the change" : `Designate ${label}`}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {current ? (
          <Alert tone="info" icon={ShieldCheck} title={`${current.userName} holds this designation`}>
            In force since {formatDate(current.effectiveFrom)} ({current.basis}). Only one {label} is active per office, so recording a new one ends this designation — it is kept in the history.
          </Alert>
        ) : null}

        <Field label={`${label} of ${office.name}`} htmlFor="head-user" required error={errors.userId} hint="People in this office and the units below it are listed first.">
          <Select
            id="head-user"
            value={userId}
            placeholder="Choose a BPMS user…"
            invalid={Boolean(errors.userId)}
            options={ranked.map((candidate) => ({ value: candidate.id, label: `${candidate.name} — ${candidate.title}, ${officeName(candidate.officeId, true)}` }))}
            onChange={(event) => setUserId(event.target.value)}
          />
        </Field>

        {chosen ? (
          <div className="grid gap-4 rounded-lg bg-slate-50 px-4 py-3 text-sm sm:grid-cols-2">
            <p>
              <span className="block text-xs text-slate-500">Position</span>
              {chosen.title}
            </p>
            <p>
              <span className="block text-xs text-slate-500">Home office</span>
              {officeName(chosen.officeId)}
            </p>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Effective date" htmlFor="head-from" required error={errors.effectiveFrom}>
            <Input id="head-from" type="date" value={effectiveFrom} invalid={Boolean(errors.effectiveFrom)} onChange={(event) => setEffectiveFrom(event.target.value)} />
          </Field>
          <Field label="Basis" htmlFor="head-basis" required error={errors.basis} hint="e.g. Office Order No. 2026-041.">
            <Input id="head-basis" value={basis} invalid={Boolean(errors.basis)} placeholder="Office Order No. 2026-041" onChange={(event) => setBasis(event.target.value)} />
          </Field>
        </div>

        {current ? (
          <Field label="Reason for the change" htmlFor="head-reason" required error={errors.reason}>
            <Textarea id="head-reason" rows={2} value={reason} invalid={Boolean(errors.reason)} placeholder="e.g. Reassignment of the previous head." onChange={(event) => setReason(event.target.value)} />
          </Field>
        ) : null}
      </div>
    </Modal>
  );
}

/** Designates the Head of Division or Head of Unit of one office (identity.office.manage). */
export function AssignHeadModal({ office, headRole, current, open, onClose }: { office: Office; headRole: HeadRole | null; current?: OfficeHead; open: boolean; onClose: () => void }) {
  return open && headRole ? <Body office={office} headRole={headRole} current={current} onClose={onClose} /> : null;
}
