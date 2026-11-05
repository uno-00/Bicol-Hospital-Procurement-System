"use client";

import { useState } from "react";
import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { assignToActivity, releaseAssignment } from "@/lib/api/procurement-commands";
import { formatDate } from "@/lib/format";
import { useCollection } from "@/mock/hooks";
import { USERS } from "@/mock/people";
import { useSession } from "@/mock/session";

interface ActivityAssignment {
  id: string;
  status: "active" | "released";
  activityId: string;
  role: "inspector" | "observer";
  userId?: string;
  email: string;
  name: string;
  assignedAt: string;
  assignedByName: string;
}

/** People who hold the inspection role and can be assigned to inspect deliveries. */
/** Read on each use: the directory grows when the server's staff list arrives. */
const inspectors = () => USERS.filter((user) => user.status === "active" && user.roleCodes.includes("inspection_officer"));

function AssignModal({ activityId, assignedEmails, onClose }: { activityId: string; assignedEmails: Set<string>; onClose: () => void }) {
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const options = inspectors().filter((user) => !assignedEmails.has(user.email)).map((user) => ({ value: user.email, label: user.title ? `${user.name} — ${user.title}` : user.name }));

  async function submit() {
    if (!email) {
      setError("Choose the inspector.");
      return;
    }

    setSaving(true);
    const outcome = await assignToActivity(activityId, { email, role: "inspector" });
    setSaving(false);

    if (!outcome.ok) {
      setError(outcome.error);
      return;
    }

    toast.success("Inspector assigned", "They can now open this contract and record its deliveries and inspections.");
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Assign an inspector"
      description="The inspector sees this procurement's contract and deliveries, not its bids."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={saving}>
            Assign inspector
          </Button>
        </>
      }
    >
      <Field label="Inspector" htmlFor="insp-user" required error={error} hint={options.length === 0 ? "Every inspection officer is already assigned." : undefined}>
        <Select id="insp-user" value={email} placeholder="Choose the inspector…" invalid={Boolean(error)} options={options} onChange={(event) => setEmail(event.target.value)} />
      </Field>
    </Modal>
  );
}

/** The inspectors assigned to the contract's procurement (bac.twg.assign, role "inspector"). */
export function InspectorsCard({ activityId }: { activityId: string }) {
  const { can } = useSession();
  const toast = useToast();
  const assignments = useCollection<ActivityAssignment>("activityAssignments");
  const [assigning, setAssigning] = useState(false);
  const [releasing, setReleasing] = useState<ActivityAssignment>();
  const canAssign = can("bac.twg.assign");
  const active = assignments.filter((item) => item.activityId === activityId && item.role === "inspector" && item.status === "active");

  // Assignments are served to those who can see BAC activity; others would see an empty list.
  if (!canAssign && !can("bac.activity.view")) {
    return null;
  }

  return (
    <>
      <Card
        title="Inspectors"
        description="Assigned to inspect and accept the deliveries."
        padded={false}
        actions={
          canAssign ? (
            <Button size="sm" variant="secondary" icon={UserPlus} onClick={() => setAssigning(true)}>
              Assign
            </Button>
          ) : undefined
        }
      >
        {active.length === 0 ? (
          <p className="px-5 py-4 text-sm text-slate-500">No inspector assigned yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {active.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">{item.name}</p>
                  <p className="text-xs text-slate-500">
                    Assigned {formatDate(item.assignedAt)}
                    {item.assignedByName ? ` by ${item.assignedByName}` : ""}
                  </p>
                </div>
                {canAssign ? (
                  <Button size="sm" variant="ghost" onClick={() => setReleasing(item)}>
                    Release
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {assigning ? <AssignModal activityId={activityId} assignedEmails={new Set(active.map((item) => item.email))} onClose={() => setAssigning(false)} /> : null}

      <ConfirmDialog
        open={Boolean(releasing)}
        onClose={() => setReleasing(undefined)}
        title={`Release ${releasing?.name ?? "the inspector"}?`}
        message="They will no longer see this contract. The assignment stays on record with your reason."
        confirmLabel="Release"
        tone="danger"
        requireReason
        onConfirm={async ({ reason }) => {
          if (!releasing) {
            return;
          }

          const outcome = await releaseAssignment(releasing.id, reason);

          if (!outcome.ok) {
            return outcome.error;
          }

          toast.success("Inspector released");
          setReleasing(undefined);
        }}
      />
    </>
  );
}
