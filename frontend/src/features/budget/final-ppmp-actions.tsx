"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FilePlus2, GitBranch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, Input, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { BUDGET_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { prepareFinalPpmp, reviseFinalPpmp, updateFinalPpmpItem } from "@/lib/api/budget-commands";
import { isValidAmount, multiplyAmount } from "@/lib/decimal";
import { formatMoney } from "@/lib/format";
import { updateRecord } from "@/mock/actions";
import { BUDGET_FY, DIVISION_IDS, QUARTERS } from "@/mock/modules/budget/constants";
import type { FinalPpmp, Fund, PpmpItem, Quarter } from "@/mock/modules/budget/types";
import { canSeeOffice, officeName } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";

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

/**
 * Edits one line of a draft or returned Final PPMP: fund, quarter, quantity
 * and unit cost. On the backend the change is checked again on submission
 * against the division's allocation; in sample-data mode it updates the store.
 */
export function EditPpmpLineModal({ ppmp, item, funds, onClose }: { ppmp: FinalPpmp; item: PpmpItem | null; funds: Fund[]; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const [fundId, setFundId] = useState("");
  const [quarter, setQuarter] = useState<Quarter>("Q1");
  const [quantity, setQuantity] = useState("1");
  const [unitCost, setUnitCost] = useState("0");
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (item && loadedFor !== item.id) {
    setLoadedFor(item.id);
    setFundId(item.fundId ?? "");
    setQuarter(item.quarter);
    setQuantity(String(item.quantity));
    setUnitCost(item.unitCost);
    setError(null);
  }

  const fundOptions = funds.filter((fund) => fund.fiscalYear === ppmp.fiscalYear && fund.status !== "draft").map((fund) => ({ value: fund.id, label: `${fund.classCode} · ${fund.title}` }));
  const quantityValue = Number(quantity);
  const valid = fundId !== "" && Number.isFinite(quantityValue) && quantityValue > 0 && isValidAmount(unitCost);
  const amount = valid ? multiplyAmount(unitCost, quantityValue) : "0";

  async function save() {
    if (!item || !user) return;

    setBusy(true);
    setError(null);

    if (BUDGET_FROM_API) {
      const outcome = await updateFinalPpmpItem(ppmp, item.id, { fundId, quarter, quantity: quantityValue, unitCost });
      setBusy(false);

      if (!outcome.ok) {
        setError(outcome.error);
        return;
      }
    } else {
      updateRecord<FinalPpmp>(
        "finalPpmps",
        ppmp.id,
        (record) => ({ items: record.items.map((line) => (line.id === item.id ? { ...line, fundId, quarter, quantity: quantityValue, unitCost, amount } : line)) }),
        actorOf(user),
        `Edited ${item.id.toUpperCase()} on ${ppmp.number}`,
        { historyAction: `Edited line ${item.id.toUpperCase()}` },
      );
      setBusy(false);
    }

    toast.success("Line updated", "The plan is checked against the division's allocation when it is submitted.");
    onClose();
  }

  return (
    <Modal
      open={item !== null}
      onClose={onClose}
      title={item ? `Edit ${item.description}` : "Edit line"}
      description="Planning details inherited from the project stay as they are. Set the fund, quarter, quantity and unit cost."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={busy || !valid}>
            Save line
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Fund" htmlFor="ppmp-line-fund" required>
          <Select id="ppmp-line-fund" value={fundId} onChange={(event) => setFundId(event.target.value)} options={fundOptions} placeholder="Choose a recorded fund" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Quarter" htmlFor="ppmp-line-quarter" required>
            <Select id="ppmp-line-quarter" value={quarter} onChange={(event) => setQuarter(event.target.value as Quarter)} options={QUARTERS.map((value) => ({ value, label: value }))} />
          </Field>
          <Field label={`Quantity (${item?.unit ?? "unit"})`} htmlFor="ppmp-line-quantity" required>
            <Input id="ppmp-line-quantity" inputMode="decimal" value={quantity} onChange={(event) => setQuantity(event.target.value)} invalid={!(quantityValue > 0)} />
          </Field>
          <Field label="Unit cost" htmlFor="ppmp-line-cost" required>
            <Input id="ppmp-line-cost" inputMode="decimal" value={unitCost} onChange={(event) => setUnitCost(event.target.value)} invalid={!isValidAmount(unitCost)} />
          </Field>
        </div>
        <p className="text-sm text-slate-600">
          Line amount <span className="font-semibold tabular-nums text-slate-900">{formatMoney(amount)}</span>
        </p>
        {error ? (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
