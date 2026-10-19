"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field, Input, MoneyInput, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { compareAmounts, fromCentavos, isValidAmount, sumAmounts, toCentavos } from "@/lib/decimal";
import { formatMoney } from "@/lib/format";
import { BUDGET_FROM_API } from "@/config/env";
import { createAllocation, updateAllocation } from "@/lib/api/budget-commands";
import { addRecord, newId, nowIso, updateRecord } from "@/mock/actions";
import { useCollection } from "@/mock/hooks";
import { fundUnallocated, nextAllocationNumber, sumLines } from "@/mock/modules/budget/balances";
import { BUDGET_FY, DIVISION_CODES, DIVISION_IDS } from "@/mock/modules/budget/constants";
import type { Allocation, AllocationLine, Fund } from "@/mock/modules/budget/types";
import { canSeeOffice, officeName } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import { newHistoryEntry } from "./effects";
import { FundClassBadge } from "./ui";

function normalise(value: string): string {
  return fromCentavos(toCentavos(value.replaceAll(",", "")));
}

/** Create an allocation draft, or edit the fund lines of a draft or an allocation under revision. */
export function AllocationFormModal({ open, onClose, allocation, onSaved }: { open: boolean; onClose: () => void; allocation?: Allocation; onSaved?: (id: string) => void }) {
  // Mounting a fresh body each time the dialog opens resets its fields.
  return open ? <AllocationFormBody onClose={onClose} allocation={allocation} onSaved={onSaved} /> : null;
}

type Errors = { division?: string; kind?: string; title?: string; purpose?: string; lines?: string; fund: Record<string, string> };

function AllocationFormBody({ onClose, allocation, onSaved }: { onClose: () => void; allocation?: Allocation; onSaved?: (id: string) => void }) {
  const { user } = useSession();
  const toast = useToast();
  const funds = useCollection<Fund>("funds");
  const allocations = useCollection<Allocation>("allocations");
  const fiscalYear = allocation?.fiscalYear ?? BUDGET_FY;
  const recordedFunds = funds.filter((fund) => fund.fiscalYear === fiscalYear && fund.status !== "draft");
  const divisions = DIVISION_IDS.filter((divisionId) => (user ? canSeeOffice(user, divisionId) : false));

  const [divisionId, setDivisionId] = useState<string>(allocation?.officeId ?? "");
  const [kind, setKind] = useState<Allocation["kind"]>(allocation?.kind ?? "augmentation");
  const [title, setTitle] = useState(allocation?.title ?? "");
  const [purpose, setPurpose] = useState(allocation?.purpose ?? "");
  const [lines, setLines] = useState<Record<string, string>>(() => Object.fromEntries((allocation?.lines ?? []).map((line) => [line.fundId, line.amount])));
  const [errors, setErrors] = useState<Errors>({ fund: {} });

  const hasAnnual = (candidate: string) => allocations.some((item) => item.officeId === candidate && item.fiscalYear === fiscalYear && item.kind === "annual" && item.id !== allocation?.id);
  const validLines: AllocationLine[] = recordedFunds
    .map((fund) => ({ fundId: fund.id, amount: isValidAmount(lines[fund.id] ?? "") ? normalise(lines[fund.id] ?? "") : "0.00" }))
    .filter((line) => compareAmounts(line.amount, "0") > 0);
  const total = sumAmounts(validLines.map((line) => line.amount));
  const inForce = allocation ? sumLines(allocation.confirmedLines) : "0.00";

  function validate(): Errors {
    const next: Errors = { fund: {} };

    if (!divisionId) next.division = "Choose the division.";
    if (kind === "annual" && divisionId && hasAnnual(divisionId)) next.kind = `${officeName(divisionId, true)} already has an annual allocation for FY ${fiscalYear}. Use an augmentation.`;
    if (title.trim().length < 5) next.title = "Enter a title (at least 5 characters).";
    if (purpose.trim().length < 10) next.purpose = "Explain the purpose and basis (at least 10 characters).";

    for (const fund of recordedFunds) {
      const raw = (lines[fund.id] ?? "").trim();

      if (raw === "") continue;

      if (!isValidAmount(raw)) {
        next.fund[fund.id] = "Enter an amount in pesos, e.g. 850,000.00.";
        continue;
      }

      const unallocated = fundUnallocated(fund, allocations, allocation?.id);

      if (compareAmounts(normalise(raw), unallocated) > 0) {
        next.fund[fund.id] = `Exceeds the fund's unallocated balance of ${formatMoney(unallocated)}.`;
      }
    }

    if (validLines.length === 0) next.lines = "Enter an amount on at least one fund line.";

    return next;
  }

  async function save() {
    if (!user) {
      return;
    }

    const found = validate();
    setErrors(found);

    if (found.division || found.kind || found.title || found.purpose || found.lines || Object.keys(found.fund).length > 0) {
      return;
    }

    const actor = actorOf(user);

    if (BUDGET_FROM_API) {
      const input = { title: title.trim(), kind, purpose: purpose.trim(), requestedAmount: total, lines: validLines };
      const outcome = allocation ? await updateAllocation(allocation, input) : await createAllocation(fiscalYear, divisionId, input);

      if (!outcome.ok) {
        toast.error(allocation ? "Allocation not updated" : "Allocation not saved", outcome.error);
        return;
      }

      toast.success(allocation ? "Allocation updated" : "Allocation draft created", "Submit it for confirmation when the amounts are final.");
      onSaved?.(allocation ? allocation.id : (outcome.value as string));
      onClose();

      return;
    }

    if (allocation) {
      updateRecord<Allocation>(
        "allocations",
        allocation.id,
        { title: title.trim(), purpose: purpose.trim(), lines: validLines, amount: total },
        actor,
        `Edited ${allocation.number}: ${formatMoney(total)} proposed`,
        { historyAction: `Edited fund lines — ${formatMoney(total)} proposed` },
      );
      toast.success("Allocation updated", `${allocation.number} now proposes ${formatMoney(total)}. Submit it for confirmation when ready.`);
      onSaved?.(allocation.id);
      onClose();

      return;
    }

    const at = nowIso();
    const id = newId("alloc");
    const number = nextAllocationNumber(allocations, fiscalYear, DIVISION_CODES[divisionId] ?? "DIV");
    const record: Allocation = {
      id,
      number,
      title: title.trim(),
      fiscalYear,
      kind,
      purpose: purpose.trim(),
      requestedAmount: total,
      lines: validLines,
      amount: total,
      confirmedLines: null,
      confirmedAmount: null,
      preparedById: user.id,
      status: "draft",
      officeId: divisionId,
      history: [newHistoryEntry(actor, "Created allocation draft", { actionCode: "create", toStatus: "draft" })],
      createdAt: at,
      updatedAt: at,
    };

    addRecord("allocations", record, actor, `Created allocation draft ${number} for ${officeName(divisionId, true)} (${formatMoney(total)})`);
    toast.success("Allocation draft created", `${number} — submit it for confirmation when the amounts are final.`);
    onSaved?.(id);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={allocation ? `Edit ${allocation.number}` : "New division allocation"}
      description={allocation ? "Only the proposed amounts change. Amounts in force change when the Budget Officer confirms." : "Saved as a draft. It takes effect only after the Budget Officer confirms it."}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()}>{allocation ? "Save changes" : "Save draft"}</Button>
        </>
      }
    >
      <div className="space-y-4">
        {allocation?.status === "revision" ? (
          <Alert tone="info" title="Under revision">
            {formatMoney(inForce)} stays in force until the revised amounts are confirmed.
          </Alert>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Division" htmlFor="alloc-division" required error={errors.division}>
            <Select
              id="alloc-division"
              value={divisionId}
              disabled={allocation !== undefined}
              invalid={Boolean(errors.division)}
              onChange={(event) => setDivisionId(event.target.value)}
              placeholder="Choose a division…"
              options={divisions.map((id) => ({ value: id, label: officeName(id) }))}
            />
          </Field>
          <Field label="Kind" htmlFor="alloc-kind" required error={errors.kind}>
            <Select
              id="alloc-kind"
              value={kind}
              disabled={allocation !== undefined}
              invalid={Boolean(errors.kind)}
              onChange={(event) => setKind(event.target.value as Allocation["kind"])}
              options={[
                { value: "augmentation", label: "Augmentation" },
                { value: "annual", label: "Annual allocation" },
              ]}
            />
          </Field>
        </div>

        <Field label="Title" htmlFor="alloc-title" required error={errors.title}>
          <Input id="alloc-title" value={title} invalid={Boolean(errors.title)} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Augmentation — Neonatal incubators (Medical Service)" />
        </Field>

        <Field label="Purpose and basis" htmlFor="alloc-purpose" required error={errors.purpose}>
          <Textarea id="alloc-purpose" rows={3} value={purpose} invalid={Boolean(errors.purpose)} onChange={(event) => setPurpose(event.target.value)} />
        </Field>

        <div className="space-y-3 rounded-lg border border-slate-200 p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-semibold text-slate-900">Fund lines</p>
            <p className="text-sm text-slate-600">
              Total <span className="font-semibold tabular-nums text-slate-900">{formatMoney(total)}</span>
            </p>
          </div>
          {recordedFunds.length === 0 ? <p className="text-sm text-slate-500">No recorded fund for FY {fiscalYear} yet.</p> : null}
          {recordedFunds.map((fund) => (
            <Field
              key={fund.id}
              label={fund.title}
              htmlFor={`alloc-line-${fund.id}`}
              error={errors.fund[fund.id]}
              hint={`Unallocated ${formatMoney(fundUnallocated(fund, allocations, allocation?.id))}`}
            >
              <div className="flex items-center gap-3">
                <FundClassBadge code={fund.classCode} />
                <div className="flex-1">
                  <MoneyInput
                    id={`alloc-line-${fund.id}`}
                    value={lines[fund.id] ?? ""}
                    invalid={Boolean(errors.fund[fund.id])}
                    placeholder="0.00"
                    onChange={(value) => setLines((current) => ({ ...current, [fund.id]: value }))}
                  />
                </div>
              </div>
            </Field>
          ))}
          {errors.lines ? (
            <p className="text-xs font-medium text-red-600" role="alert">
              {errors.lines}
            </p>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}
