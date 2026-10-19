"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Checkbox, Field, Input, MoneyInput, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { BUDGET_FROM_API } from "@/config/env";
import { amendFund, createFund } from "@/lib/api/budget-commands";
import { compareAmounts, fromCentavos, isValidAmount, toCentavos } from "@/lib/decimal";
import { formatMoney } from "@/lib/format";
import { addRecord, newId, nowIso, updateRecord } from "@/mock/actions";
import { useCollection } from "@/mock/hooks";
import { fundDrawn } from "@/mock/modules/budget/balances";
import { BUDGET_FY, FUND_CLASS_LABELS } from "@/mock/modules/budget/constants";
import type { Allocation, Fund, FundClassCode } from "@/mock/modules/budget/types";
import { actorOf, useSession } from "@/mock/session";
import { newHistoryEntry } from "./effects";
import { PendingNote } from "./ui";

const SOURCES = ["General Appropriations Act", "Continuing Appropriations", "Retained Hospital Income"];
const CLASS_CODES = Object.keys(FUND_CLASS_LABELS) as FundClassCode[];
const YEARS = [BUDGET_FY - 1, BUDGET_FY, BUDGET_FY + 1, BUDGET_FY + 2];

function classificationFor(code: FundClassCode): string {
  return code === "RHI" ? "Retained Income — Special Provision" : `${FUND_CLASS_LABELS[code]} (${code})`;
}

function normalise(value: string): string {
  return fromCentavos(toCentavos(value.replaceAll(",", "")));
}

function nextFundNumber(funds: Fund[], fiscalYear: number): string {
  const prefix = `FUND-${fiscalYear}-`;
  const highest = funds.reduce((max, fund) => {
    const value = fund.number.startsWith(prefix) ? Number(fund.number.slice(prefix.length)) : 0;

    return Number.isFinite(value) && value > max ? value : max;
  }, 0);

  return `${prefix}${String(highest + 1).padStart(2, "0")}`;
}

/** Record a new fund (as a draft) or amend a fund's details before it is allocated. */
export function FundFormModal({ open, onClose, fund, onSaved }: { open: boolean; onClose: () => void; fund?: Fund; onSaved?: (id: string) => void }) {
  // Mounting a fresh body each time the dialog opens resets its fields.
  return open ? <FundFormBody onClose={onClose} fund={fund} onSaved={onSaved} /> : null;
}

type Errors = Partial<Record<"title" | "amount" | "legalBasis" | "allotmentRef" | "description", string>>;

function FundFormBody({ onClose, fund, onSaved }: { onClose: () => void; fund?: Fund; onSaved?: (id: string) => void }) {
  const { user } = useSession();
  const toast = useToast();
  const funds = useCollection<Fund>("funds");
  const allocations = useCollection<Allocation>("allocations");
  const [title, setTitle] = useState(fund?.title ?? "");
  const [fiscalYear, setFiscalYear] = useState(String(fund?.fiscalYear ?? BUDGET_FY));
  const [source, setSource] = useState(fund?.source ?? SOURCES[0]);
  const [classCode, setClassCode] = useState<FundClassCode>(fund?.classCode ?? "MOOE");
  const [amount, setAmount] = useState(fund ? fund.amount : "");
  const [legalBasis, setLegalBasis] = useState(fund?.legalBasis ?? "");
  const [allotmentRef, setAllotmentRef] = useState(fund && fund.allotmentRef !== "—" ? fund.allotmentRef : "");
  const [awaitingEnactment, setAwaitingEnactment] = useState(fund?.awaitingEnactment ?? false);
  const [availableUntil, setAvailableUntil] = useState(fund?.availableUntil ?? "");
  const [description, setDescription] = useState(fund?.description ?? "");
  const [errors, setErrors] = useState<Errors>({});

  const drawn = fund ? fundDrawn(fund, allocations) : "0.00";
  const lockedShape = fund !== undefined && fund.status !== "draft";

  function validate(): Errors {
    const next: Errors = {};

    if (title.trim().length < 5) next.title = "Enter the fund title (at least 5 characters).";

    if (!isValidAmount(amount) || compareAmounts(normalise(amount), "0") <= 0) {
      next.amount = "Enter the appropriated amount in pesos, e.g. 22,300,000.00.";
    } else if (compareAmounts(normalise(amount), drawn) < 0) {
      next.amount = `The amount cannot be less than the ${formatMoney(drawn)} already allocated to divisions.`;
    }

    if (legalBasis.trim().length < 5) next.legalBasis = "Enter the legal basis (GAA provision, board resolution or statement of appropriations).";
    if (!awaitingEnactment && allotmentRef.trim().length < 3) next.allotmentRef = "Enter the allotment or authority reference.";
    if (description.trim().length < 10) next.description = "Describe what the fund may be used for (at least 10 characters).";

    return next;
  }

  async function save() {
    if (!user) {
      return;
    }

    const found = validate();
    setErrors(found);

    if (Object.keys(found).length > 0) {
      return;
    }

    const actor = actorOf(user);
    const details = {
      title: title.trim(),
      fiscalYear: Number(fiscalYear),
      source,
      classCode,
      classification: classificationFor(classCode),
      amount: normalise(amount),
      legalBasis: legalBasis.trim(),
      allotmentRef: awaitingEnactment && allotmentRef.trim() === "" ? "—" : allotmentRef.trim(),
      awaitingEnactment,
      availableUntil: availableUntil || undefined,
      description: description.trim(),
    };

    if (BUDGET_FROM_API) {
      const input = { ...details, availableUntil: details.availableUntil ?? "" };
      const outcome = fund ? await amendFund(fund, input) : await createFund(details.fiscalYear, input);

      if (!outcome.ok) {
        toast.error(fund ? "Fund not amended" : "Fund not saved", outcome.error);
        return;
      }

      toast.success(fund ? "Fund details amended" : "Fund drafted", fund ? "The change is recorded in its history." : "Record it once the legal basis and allotment are confirmed.");
      onSaved?.(fund ? fund.id : (outcome.value as string));
      onClose();

      return;
    }

    if (fund) {
      updateRecord<Fund>("funds", fund.id, details, actor, `Amended ${fund.number}: ${details.title} (${formatMoney(details.amount)})`, { historyAction: "Amended fund details" });
      toast.success("Fund details amended", `${fund.number} was updated. The change is recorded in its history.`);
      onSaved?.(fund.id);
      onClose();

      return;
    }

    const at = nowIso();
    const id = newId("fund");
    const number = nextFundNumber(funds, details.fiscalYear);
    const record: Fund = {
      id,
      number,
      ...details,
      status: "draft",
      officeId: null,
      documents: [],
      history: [newHistoryEntry(actor, "Drafted fund record", { actionCode: "create", toStatus: "draft" })],
      createdAt: at,
      updatedAt: at,
    };

    addRecord("funds", record, actor, `Drafted fund ${number}: ${record.title} (${formatMoney(record.amount)})`);
    toast.success("Fund drafted", `${number} is saved as a draft. Record it once the legal basis and allotment are confirmed.`);
    onSaved?.(id);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={fund ? `Amend ${fund.number}` : "Record a new fund"}
      description={fund ? "Amendments are allowed until the fund is distributed to divisions." : "The fund is saved as a draft first, then recorded with its legal basis."}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()}>{fund ? "Save amendments" : "Save draft"}</Button>
        </>
      }
    >
      <div className="space-y-4">
        {lockedShape ? (
          <Alert tone="info" title="Recorded fund">
            The fiscal year, source and class of a recorded fund cannot change. {compareAmounts(drawn, "0") > 0 ? `${formatMoney(drawn)} is already allocated to divisions.` : null}
          </Alert>
        ) : null}

        <Field label="Fund title" htmlFor="fund-title" required error={errors.title}>
          <Input id="fund-title" value={title} invalid={Boolean(errors.title)} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Retained Hospital Income 2026 — Supplemental" />
        </Field>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Fiscal year" htmlFor="fund-fy" required>
            <Select id="fund-fy" value={fiscalYear} disabled={lockedShape} onChange={(event) => setFiscalYear(event.target.value)} options={YEARS.map((year) => ({ value: String(year), label: `FY ${year}` }))} />
          </Field>
          <Field label="Source" htmlFor="fund-source" required>
            <Select id="fund-source" value={source} disabled={lockedShape} onChange={(event) => setSource(event.target.value)} options={SOURCES.map((value) => ({ value, label: value }))} />
          </Field>
          <Field label="Class" htmlFor="fund-class" required>
            <Select
              id="fund-class"
              value={classCode}
              disabled={lockedShape}
              onChange={(event) => setClassCode(event.target.value as FundClassCode)}
              options={CLASS_CODES.map((code) => ({ value: code, label: `${code} — ${FUND_CLASS_LABELS[code]}` }))}
            />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Appropriated amount" htmlFor="fund-amount" required error={errors.amount} hint={compareAmounts(drawn, "0") > 0 ? `At least ${formatMoney(drawn)} (already allocated)` : undefined}>
            <MoneyInput id="fund-amount" value={amount} invalid={Boolean(errors.amount)} onChange={setAmount} placeholder="0.00" />
          </Field>
          <Field label="Available for obligation until" htmlFor="fund-until" hint="For continuing appropriations only.">
            <Input id="fund-until" type="date" value={availableUntil} onChange={(event) => setAvailableUntil(event.target.value)} />
          </Field>
        </div>

        <Field label="Legal basis" htmlFor="fund-basis" required error={errors.legalBasis}>
          <Input id="fund-basis" value={legalBasis} invalid={Boolean(errors.legalBasis)} onChange={(event) => setLegalBasis(event.target.value)} placeholder="e.g. GAA FY 2026 — Department of Health, BRHMC" />
        </Field>

        <Field label="Allotment / authority reference" htmlFor="fund-allotment" required={!awaitingEnactment} error={errors.allotmentRef}>
          <Input id="fund-allotment" value={allotmentRef} invalid={Boolean(errors.allotmentRef)} onChange={(event) => setAllotmentRef(event.target.value)} placeholder="e.g. GAAAO-2026-DOH-BRHMC-MOOE" />
        </Field>

        <Checkbox
          label="Awaiting enactment"
          description="The appropriation is not yet enacted. The fund stays a draft and cannot be recorded or allocated until this is cleared."
          checked={awaitingEnactment}
          onChange={(event) => setAwaitingEnactment(event.target.checked)}
        />

        <Field label="What the fund may be used for" htmlFor="fund-description" required error={errors.description}>
          <Textarea id="fund-description" rows={3} value={description} invalid={Boolean(errors.description)} onChange={(event) => setDescription(event.target.value)} />
        </Field>

        <PendingNote question="question B3">Legal basis wording and allotment reference formats are awaiting BRHMC confirmation.</PendingNote>
      </div>
    </Modal>
  );
}
