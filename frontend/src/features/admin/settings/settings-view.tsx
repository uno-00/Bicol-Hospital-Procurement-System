"use client";

import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Alert } from "@/components/ui/feedback";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { useToast } from "@/components/ui/toast";
import { BACKEND_ON } from "@/config/env";
import { formatDate } from "@/lib/format";
import { changeSetting, useBrhmcSettings, type BrhmcSetting } from "@/lib/api/settings-sync";
import { useSession } from "@/mock/session";
import { adminCrumbs } from "../lib";

const SECURITY_FORMS: Array<[string, string]> = [
  ["cash", "Cash, cashier's or manager's check"],
  ["bank", "Bank draft, guarantee or irrevocable letter of credit"],
  ["surety", "Surety bond"],
  ["declaration", "Performance Securing Declaration (Sec. 76 sectors only)"],
];

const SIGNERS: Record<string, string> = { supplier: "Supplier", end_user_head: "Head of the end-user office", hope: "HoPE" };

/** What is in force, in words; "IRR default" when BRHMC has not recorded a choice. */
function describe(setting: BrhmcSetting): string {
  const v = setting.value;

  if (v === null) {
    return {
      "platform.signature_method": "Not set: BPMS records approvals; printed forms are signed on paper.",
      "contract.performance_security_forms": "Not set: every form the IRR allows is accepted (Sec. 68.4).",
      "contract.signature_ladder": "Not set: the supplier signs, then the HoPE.",
      "contract.performance_rating": "Not set: no supplier rating is asked at close-out.",
    }[setting.code] ?? "Not set.";
  }

  switch (setting.code) {
    case "platform.signature_method":
      return v.method === "electronic" ? "Electronic: the recorded approval is the signature (RA 8792, COA Circular 2021-006)." : "Wet: printed forms are signed on paper.";
    case "contract.performance_security_forms":
      return "Accepted: " + ((v.forms as string[]) ?? []).map((f) => SECURITY_FORMS.find(([k]) => k === f)?.[1] ?? f).join("; ");
    case "contract.signature_ladder":
      return ((v.steps as string[]) ?? []).map((s) => SIGNERS[s] ?? s).join(" → ");
    case "contract.performance_rating":
      return `${((v.criteria as string[]) ?? []).join(", ")} · scale 1–${String(v.scale_max)}`;
    default:
      return JSON.stringify(v);
  }
}

function ChangeModal({ setting, onClose }: { setting: BrhmcSetting; onClose: () => void }) {
  const toast = useToast();
  const v = setting.value ?? {};
  const [method, setMethod] = useState(String(v.method ?? "wet"));
  const [forms, setForms] = useState<string[]>((v.forms as string[]) ?? ["cash", "bank", "surety"]);
  const [steps, setSteps] = useState<string[]>((v.steps as string[]) ?? ["supplier", "hope"]);
  const [criteria, setCriteria] = useState(((v.criteria as string[]) ?? ["quality", "timeliness", "compliance"]).join(", "));
  const [scale, setScale] = useState(String(v.scale_max ?? 5));
  const [basis, setBasis] = useState("");
  const [from, setFrom] = useState(new Date().toISOString().slice(0, 10));
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  function value(): Record<string, unknown> {
    switch (setting.code) {
      case "platform.signature_method":
        return { method };
      case "contract.performance_security_forms":
        return { forms };
      case "contract.signature_ladder":
        return { steps };
      default:
        return { criteria: criteria.split(",").map((c) => c.trim()).filter(Boolean), scale_max: Number(scale) };
    }
  }

  function check() {
    if (basis.trim().length < 3 || !from) {
      setError("Give the BRHMC instruction this rests on and the start date.");
      return;
    }

    setError(null);
    setConfirmOpen(true);
  }

  const toggle = (list: string[], item: string) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

  return (
    <>
      <Modal
        open
        onClose={onClose}
        title={setting.title}
        description={setting.help}
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={check}>Save</Button>
          </>
        }
      >
        <div className="space-y-4">
          {setting.code === "platform.signature_method" ? (
            <Field label="Approvals count as" htmlFor="set-method" required>
              <Select
                id="set-method"
                value={method}
                onChange={(event) => setMethod(event.target.value)}
                options={[
                  { value: "wet", label: "Wet signatures on the printed forms" },
                  { value: "electronic", label: "Electronic signatures (the recorded approval)" },
                ]}
              />
            </Field>
          ) : null}
          {setting.code === "contract.performance_security_forms" ? (
            <div className="space-y-2">
              {SECURITY_FORMS.map(([key, label]) => (
                <Checkbox key={key} label={label} checked={forms.includes(key)} onChange={() => setForms(toggle(forms, key))} />
              ))}
            </div>
          ) : null}
          {setting.code === "contract.signature_ladder" ? (
            <div className="space-y-2">
              <p className="text-sm text-slate-600">Tick in signing order. The supplier and the HoPE always sign.</p>
              {Object.entries(SIGNERS).map(([key, label]) => (
                <Checkbox key={key} label={steps.includes(key) ? `${steps.indexOf(key) + 1}. ${label}` : label} checked={steps.includes(key)} onChange={() => setSteps(toggle(steps, key))} />
              ))}
            </div>
          ) : null}
          {setting.code === "contract.performance_rating" ? (
            <>
              <Field label="Criteria (comma-separated, up to 8)" htmlFor="set-criteria" required>
                <Input id="set-criteria" value={criteria} onChange={(event) => setCriteria(event.target.value)} />
              </Field>
              <Field label="Top of the scale (3–10)" htmlFor="set-scale" required>
                <Input id="set-scale" type="number" min={3} max={10} value={scale} onChange={(event) => setScale(event.target.value)} />
              </Field>
            </>
          ) : null}
          <Field label="Effective from" htmlFor="set-from" required>
            <Input id="set-from" type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
          </Field>
          <Field label="Basis (BRHMC instruction)" htmlFor="set-basis" required error={error ?? undefined}>
            <Input id="set-basis" value={basis} onChange={(event) => setBasis(event.target.value)} placeholder="e.g. Office Order No. 2026-060" />
          </Field>
        </div>
      </Modal>
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Save this setting?"
        confirmLabel="Save"
        stepUp
        message={<p>A new version of “{setting.title}” takes effect on {formatDate(from)}. The previous one stays on record.</p>}
        onConfirm={async () => {
          const outcome = await changeSetting(setting.code, value(), basis.trim(), from);

          if (!outcome.ok) return outcome.error;

          toast.success("Setting saved", setting.title);
          onClose();
        }}
      />
    </>
  );
}

/**
 * Administration → BRHMC settings: the choices the law leaves to BRHMC, recorded from its instruction.
 * Each change is a new dated version with its basis; IRR rules are not here and cannot be changed.
 */
export function SettingsView() {
  const { can } = useSession();
  const settings = useBrhmcSettings();
  const [editing, setEditing] = useState<BrhmcSetting | null>(null);
  const canManage = can("policy.version.activate");

  return (
    <div className="space-y-6">
      <PageHeader
        title="BRHMC settings"
        description="Choices the law leaves to BRHMC. Record them from the office order or memo; each change is dated and kept. Rules fixed by the IRR are under Policies & Rules and are not changed here."
        breadcrumbs={adminCrumbs({ label: "BRHMC settings" })}
      />
      {!BACKEND_ON ? <Alert tone="info">Settings are kept on the server; this screen works when BPMS is connected to it.</Alert> : null}
      <div className="grid gap-4 lg:grid-cols-2">
        {settings.map((setting) => (
          <Card
            key={setting.code}
            title={setting.title}
            description={setting.help}
            actions={
              canManage ? (
                <Button size="sm" variant="secondary" icon={SlidersHorizontal} onClick={() => setEditing(setting)}>
                  Change
                </Button>
              ) : undefined
            }
          >
            <p className="text-sm text-slate-800">{describe(setting)}</p>
            {setting.source ? (
              <p className="mt-2 text-xs text-slate-500">
                {setting.source}
                {setting.effectiveFrom ? ` · from ${formatDate(setting.effectiveFrom)}` : ""}
              </p>
            ) : null}
          </Card>
        ))}
      </div>
      {editing ? <ChangeModal setting={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}
