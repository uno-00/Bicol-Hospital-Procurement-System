"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FilePlus2, GitBranch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { BUDGET_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { prepareFinalPpmp, reviseFinalPpmp } from "@/lib/api/budget-commands";
import { BUDGET_FY, DIVISION_IDS } from "@/mock/modules/budget/constants";
import type { FinalPpmp } from "@/mock/modules/budget/types";
import { canSeeOffice, officeName } from "@/mock/people";
import { useSession } from "@/mock/session";

/**
 * Starting a Final PPMP and revising an approved one, on the backend. The
 * backend builds the lines from the division's HoPE-selected projects in the
 * locked Indicative APP and checks the division's allocation.
 */

export function PrepareFinalPpmpButton() {
  const { user, can } = useSession();
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const divisions = user ? DIVISION_IDS.filter((divisionId) => canSeeOffice(user, divisionId)) : [];
  const [divisionId, setDivisionId] = useState<string>(divisions[0] ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!BUDGET_FROM_API || !can("budget.final_ppmp.manage") || divisions.length === 0) {
    return null;
  }

  async function prepare() {
    setBusy(true);
    const outcome = await prepareFinalPpmp(BUDGET_FY, divisionId);
    setBusy(false);

    if (!outcome.ok) {
      setError(outcome.error);
      return;
    }

    toast.success("Final PPMP prepared", "Check the fund and quarter of each line, then submit it for budget approval.");
    setOpen(false);
    router.push(routes.finalPpmpDetail(outcome.value));
  }

  return (
    <>
      <Button icon={FilePlus2} onClick={() => setOpen(true)}>
        Prepare Final PPMP
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`Prepare the FY ${BUDGET_FY} Final PPMP`}
        description="Built from the division's projects selected by the HoPE in the locked Indicative APP, within the division's confirmed allocation."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void prepare()} disabled={busy || !divisionId}>
              Prepare draft
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Division" htmlFor="fppmp-division" required>
            <Select id="fppmp-division" value={divisionId} onChange={(event) => setDivisionId(event.target.value)} options={divisions.map((id) => ({ value: id, label: officeName(id, true) }))} />
          </Field>
          {error ? (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      </Modal>
    </>
  );
}

export function ReviseFinalPpmpButton({ ppmp }: { ppmp: FinalPpmp }) {
  const { can } = useSession();
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);

  if (!BUDGET_FROM_API || ppmp.status !== "approved" || ppmp.supersededById || !can("budget.final_ppmp.manage")) {
    return null;
  }

  return (
    <>
      <Button variant="secondary" icon={GitBranch} onClick={() => setOpen(true)}>
        Start a revision
      </Button>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        title={`Revise ${ppmp.number}?`}
        message="A new draft version is created from this one. This version stays approved and unchanged until the revision is approved."
        confirmLabel="Start revision"
        requireReason
        reasonLabel="Reason for the revision"
        onConfirm={async ({ reason }) => {
          const outcome = await reviseFinalPpmp(ppmp, reason);

          if (!outcome.ok) {
            return outcome.error;
          }

          toast.success("Revision started", "Change the lines, then submit it for budget approval.");
          router.push(routes.finalPpmpDetail(outcome.value));
        }}
      />
    </>
  );
}
