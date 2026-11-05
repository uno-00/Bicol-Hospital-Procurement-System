"use client";

import { useState } from "react";
import { PenLine, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Alert } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { useToast } from "@/components/ui/toast";
import { BACKEND_ON } from "@/config/env";
import { formatDate } from "@/lib/format";
import { designateSignatory, endDesignation, useSignatories, type Designation } from "@/lib/api/signatory-sync";
import { BASE_ROLES_BY_CODE } from "@/mock/access/roles";
import { USERS } from "@/mock/people";
import { useSession } from "@/mock/session";
import { adminCrumbs } from "../lib";

/** Where each position appears on the printed forms, and the rule it comes from. */
const POSITION_BASIS: Record<string, string> = {
  hope: "Approves the APP, the award, the NOA, the contract and the NTP (IRR Sec. 7.7.5, 66).",
  chief_accountant: "Certifies the availability of funds (CAF) and witnesses the contract (PD 1445 Sec. 86).",
  budget_head: "Certifies the allotment on the Obligation Request and Status, Box B (COA GAM Appendix 11).",
  bac_secretariat_head: "Prepares the APP (IRR Sec. 7.7.5).",
  supply_custodian: "Signs the acceptance part of the Inspection and Acceptance Report (COA GAM Appendix 62).",
  pr_approver: "Signs “Approved by” on Purchase Requests (COA GAM Appendix 60).",
};

/** Staff who may sign: active, not a platform administrator, never the person recording it. */
function eligibleStaff(selfId: string | undefined) {
  return USERS.filter((user) => user.status === "active" && user.id !== selfId && !user.roleCodes.some((code) => BASE_ROLES_BY_CODE.get(code)?.isPlatformAdmin));
}

function DesignateModal({ position, label, onClose }: { position: string; label: string; onClose: () => void }) {
  const toast = useToast();
  const { user } = useSession();
  const [email, setEmail] = useState("");
  const [title, setTitle] = useState("");
  const [from, setFrom] = useState(new Date().toISOString().slice(0, 10));
  const [basis, setBasis] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const chosen = USERS.find((candidate) => candidate.email === email);

  function check() {
    if (!email || !from || basis.trim().length < 3) {
      setError("Choose the person, the start date and the office order it rests on.");
      return;
    }

    setError(null);
    setConfirmOpen(true);
  }

  return (
    <>
      <Modal
        open
        onClose={onClose}
        title={`Designate: ${label}`}
        description="Record who BRHMC designated, from the office order. The current holder's designation ends the day before. You cannot designate yourself."
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={check}>Designate</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Person" htmlFor="sig-user" required>
            <Select
              id="sig-user"
              value={email}
              placeholder="Choose…"
              onChange={(event) => {
                setEmail(event.target.value);
                setTitle(USERS.find((candidate) => candidate.email === event.target.value)?.title ?? "");
              }}
              options={eligibleStaff(user?.id).map((candidate) => ({ value: candidate.email, label: `${candidate.name} — ${candidate.title}` }))}
            />
          </Field>
          <Field label="Position title as printed" htmlFor="sig-title" hint="For example Accountant IV / Chief Accountant">
            <Input id="sig-title" value={title} onChange={(event) => setTitle(event.target.value)} />
          </Field>
          <Field label="Effective from" htmlFor="sig-from" required>
            <Input id="sig-from" type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
          </Field>
          <Field label="Basis (office order or designation)" htmlFor="sig-basis" required error={error ?? undefined}>
            <Input id="sig-basis" value={basis} onChange={(event) => setBasis(event.target.value)} placeholder="e.g. Office Order No. 2026-050" />
          </Field>
        </div>
      </Modal>
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Record this designation?"
        confirmLabel="Designate"
        stepUp
        message={
          <p>
            {chosen?.name ?? email} signs as {label} from {formatDate(from)}.
          </p>
        }
        onConfirm={async () => {
          const outcome = await designateSignatory({ position, email, title, effectiveFrom: from, basis: basis.trim() });

          if (!outcome.ok) return outcome.error;

          toast.success("Designation recorded", "Printed forms use it from its start date.");
          onClose();
        }}
      />
    </>
  );
}

function PositionCard({ position, label, rows, canManage }: { position: string; label: string; rows: Designation[]; canManage: boolean }) {
  const toast = useToast();
  const [designating, setDesignating] = useState(false);
  const [ending, setEnding] = useState<Designation | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const current = rows.find((row) => row.effectiveFrom <= today && (row.effectiveTo === null || row.effectiveTo >= today));

  return (
    <Card
      title={label}
      description={POSITION_BASIS[position]}
      actions={
        canManage ? (
          <Button size="sm" variant="secondary" icon={PenLine} onClick={() => setDesignating(true)}>
            Designate
          </Button>
        ) : undefined
      }
    >
      {current ? (
        <p className="flex items-center gap-2 text-sm text-slate-800">
          <UserCheck className="size-4 text-teal-700" aria-hidden />
          <span className="font-medium">{current.name}</span>
          <span className="text-slate-500">
            {current.title} · since {formatDate(current.effectiveFrom)} · {current.basis}
          </span>
        </p>
      ) : (
        <p className="text-sm text-slate-500">No one designated. Printed forms leave this signature line blank.</p>
      )}
      {rows.length > 0 ? (
        <ul className="mt-3 space-y-1 text-xs text-slate-500">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center gap-2">
              <span>
                {row.name} · {formatDate(row.effectiveFrom)} – {row.effectiveTo ? formatDate(row.effectiveTo) : "present"} · {row.basis}
                {row.endReason ? ` · ended: ${row.endReason}` : ""}
              </span>
              {canManage && row === current ? (
                <Button size="xs" variant="ghost" onClick={() => setEnding(row)}>
                  End
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {designating ? <DesignateModal position={position} label={label} onClose={() => setDesignating(false)} /> : null}
      <ConfirmDialog
        open={ending !== null}
        onClose={() => setEnding(null)}
        title="End this designation?"
        confirmLabel="End designation"
        requireReason
        reasonLabel="Reason"
        stepUp
        message={<p>{ending?.name} will no longer sign as {label} after today.</p>}
        onConfirm={async ({ reason }) => {
          if (!ending) return;

          const outcome = await endDesignation(ending.id, reason);

          if (!outcome.ok) return outcome.error;

          toast.success("Designation ended", label);
        }}
      />
    </Card>
  );
}

/**
 * Administration → Signatories: the people who sign as each position on the printed forms, recorded
 * from BRHMC's office orders. The administrator records them but can never be one of them.
 */
export function SignatoriesView() {
  const { can } = useSession();
  const { positions, designations } = useSignatories();
  const canManage = can("identity.role.assign");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Signatories"
        description="Who signs as each position on the printed forms, from the office orders. A new designation ends the previous one; earlier forms keep the name that was in force on their date."
        breadcrumbs={adminCrumbs({ label: "Signatories" })}
      />
      {!BACKEND_ON ? <Alert tone="info">Signatories are kept on the server; this screen works when BPMS is connected to it.</Alert> : null}
      <div className="grid gap-4 lg:grid-cols-2">
        {Object.entries(positions).map(([position, label]) => (
          <PositionCard key={position} position={position} label={label} rows={designations.filter((row) => row.position === position)} canManage={canManage} />
        ))}
      </div>
    </div>
  );
}
